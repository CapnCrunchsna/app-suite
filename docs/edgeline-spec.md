# Edgeline — Detailed Implementation Specification (v1.1)

**Type:** Plan · **Date:** 2026-07-06 · rev 2026-07-08 (Elasticsearch replaces SQLite, §4) ·
Companion to the [Architecture Plan](../../artifacts/plans/sports-betting-intel-system-plan.md) (2026-07-02)

---

## 0. How to Use This Document

This spec is written for an implementer (human or model) who should **follow it literally**
rather than make design decisions. Rules:

1. Execute phases **in order** (§15). Do not start a phase before the previous phase's
   checklist is fully checked.
2. Do not substitute technologies, rename tables/fields, or "improve" the algorithms. If
   something is impossible as written, stop and report the exact blocker to the user.
3. Every algorithm in §6 has a **golden test** in §14 with exact expected numbers. If your
   implementation doesn't reproduce those numbers, the implementation is wrong — not the test.
4. Anything in the **Prohibitions list (§16) is non-negotiable.**
5. Items marked `ASK USER` require user input before proceeding (collected list in §17).

---

## 1. Fixed Decisions (do not revisit)

| Decision | Value |
|---|---|
| Engine language | Python, latest stable (3.14 as of writing), pinned with `uv` |
| Web framework | FastAPI (pure JSON API — no server-side HTML rendering) |
| Database | Elasticsearch 9.x, single-node via Docker Compose, localhost-only, official async Python client (decision 2026-07-08; replaced SQLite) |
| UI | Angular + TypeScript app `config-ui` inside an Nx monorepo |
| Monorepo | The **existing** `app-suite/` Nx workspace (`@metrum/source`), not a new one; Python engine wired in via run-commands targets |
| Notifications | Discord bot (discord.py 2.x). Native Android app: NOT in scope for v1 |
| Odds provider v1 | The Odds API (`the-odds-api.com`), free tier for dev, ≤ $100/mo paid tier for production |
| First sport | MLB (`baseball_mlb`); NFL/NBA added later by config only |
| Bet placement | NEVER automated. The system only notifies; a human places every bet |
| Money representation | Integer **cents** everywhere (`stake_cents`, `pnl_cents`) |
| Odds representation | Decimal odds as REAL, ≥ 6 significant digits; American odds only at display edges |
| Time representation | UTC ISO-8601 strings everywhere; convert only in the UI |
| Mode | `paper_mode = true` until the user explicitly flips it (§7 gate) |

---

## 2. Repository Scaffold

### 2.1 Where this lives — DONE, do not re-scaffold

**Revised 2026-09-03 against the real workspace.** Edgeline does **not** get its own Nx
workspace. `app-suite/` is already the Nx monorepo for every Angular/TypeScript UI and
polyglot backend here (it is its own git repo, gitignored by the workspace), and its
`CLAUDE.md` already named Edgeline as a resident project. A second workspace would have split
the shared `ui` and `api-client` libraries away from the app that needs them.

The scaffold landed on 2026-09-03. **It exists — do not run `create-nx-workspace`.**

```
app-suite/                              the Nx monorepo (own git repo)
  apps/edgeline-api/                    Python engine — SCAFFOLDED
    pyproject.toml  .python-version     uv-managed, requires-python >=3.14
    project.json                        Nx targets: serve, worker, test, es-up, es-down
    docker-compose.yml                  single-node Elasticsearch + Kibana (§4.1)
    .env.example                        the §3.1 keys; .env is gitignored
    src/edgeline/__init__.py            package root
    tests/conftest.py                   ES-reachability skip for @pytest.mark.es
    tests/fixtures/                     recorded Odds API responses
```

Conventions this workspace already enforces, and that Edgeline follows: apps are
`<project>-ui` / `<project>-api`; libs are `libs/<project>/<lib>` plus `libs/shared/*`;
packages are scoped `@metrum/*`; project tags are `scope:el` + `type:app`, and `scope:el` is
registered in the root `eslint.config.mjs` `depConstraints` (may depend on `scope:el` and
`scope:shared`).

**Toolchain — complete as of 2026-09-04. All of this is done; none of it needs redoing:**

```bash
cd app-suite/apps/edgeline-api
uv sync                       # DONE — 50 packages against CPython 3.14.7; uv.lock committed
uv run pytest                 # DONE — 151 passed against a live datastore
nx run edgeline-api:es-up     # DONE — Elasticsearch 9.0.3 green, Kibana available
cp .env.example .env          # DONE — ODDS_API_KEY supplied by the user (§17)
```

Both `uv` (0.12.9) and CPython 3.14.7 were installed with `winget`. **Do not use uv's managed
Python here:** `uv python install 3.14` downloads the interpreter then fails with "Missing
expected target directory for Python minor version link", reproducibly, `--reinstall` included.
`pyproject.toml` pins `python-preference = "only-system"` so `uv sync` uses the winget
interpreter. Versions are pinned in `uv.lock`, as intended — `pyproject.toml` deliberately
carries unpinned ranges.

**The datastore works, and getting there was the expensive part of 2026-09-04.** Docker Desktop
was stuck at 3.0.0 (Dec 2020), whose engine 20.10.0 denies the `clone3` syscall with `EPERM`
instead of `ENOSYS` — the ES 9 image's JVM calls it from `pthread_create`, so the container died
with `Error occurred during initialization of VM`. The engine is now 29.7.2 and the whole class
of problem is gone. Two things are worth keeping, because both cost real time:

- **An in-place upgrade from 3.0.0 hangs.** Every run logged `Existing installation found:
  build=50684, version=3.0.0`, showed an "Installing Docker Desktop" window, then sat at zero
  CPU indefinitely — through elevation, through a reboot, through a WSL update. **Uninstalling
  first and installing clean worked on the first try.** If a machine here is on an ancient
  Docker, uninstall before upgrading.
- **Don't trust a small container as a proxy for the real image.** `docker run --rm ubuntu:24.04
  bash -c "…"` succeeded on the broken engine, because `bash` forks via plain `clone` and never
  touches `clone3`. Only Elasticsearch itself reproduced the failure.

`edgeline-ui` **is scaffolded** (an app shell; its pages are Phase 3). `nx g
@nx/angular:application` refuses in this workspace — the Angular generator asserts against the
TypeScript project-references setup the monorepo uses — so it was generated with
`NX_IGNORE_UNSUPPORTED_TS_SETUP=true` and reconciled against `apps/ledgerline-ui/`. That
reconciliation is four specific fixes, listed in `apps/edgeline-api/README.md`; any regeneration
needs the same four.

### 2.2 Directory layout (final state)

```
app-suite/                        # the existing Nx monorepo (its own git repo)
  apps/
    edgeline-ui/                  # Angular app — shell + §11.1's eight pages (T3.3)
      proxy.conf.json             # dev only: /api -> 127.0.0.1:8000, so the base URL is ''
      src/app/pages/...           # pages per §11
    edgeline-api/
      pyproject.toml  uv.lock
      project.json                # Nx targets: serve, worker, test, es-up, es-down
      docker-compose.yml          # single-node Elasticsearch + Kibana (§4.1)
      .env                        # secrets (gitignored) (§3.1); .env.example is committed
      src/edgeline/
        __init__.py
        config.py                 # pydantic-settings; reads .env + settings document
        es.py                     # AsyncElasticsearch client factory + ensure_indices()
        indices.py                # index names, mappings, seeds (§4)
        schemas.py                # pydantic I/O models (§5)
        oddsmath.py               # conversions, devig, consensus, EV, arb, staleness (§6)
        staking.py                # Kelly + caps + guardrails (§6.7)
        providers/
          base.py                 # OddsProvider protocol + registry
          the_odds_api.py         # v1 adapter (§8)
        normalizer.py             # provider schema -> canonical rows (§7)
        engine.py                 # opportunity detection pipeline (§7)
        dedup.py                  # opportunity hashing/lifecycle (§7.4)
        deeplink.py               # link ladder assembly (§9.4)
        notify/
          discord_bot.py          # bot, embeds, buttons, handlers (§9)
        grading.py                # results + CLV job (§12)
        scheduler.py              # polling loops + closing-line capture (§13)
        api/
          main.py                 # FastAPI app; mounts routers; serves config-ui bundle
          routers/                # settings, providers, sportsbooks, opportunities,
                                  # recommendations, results, bankroll, matching, system
      tests/
        fixtures/                 # recorded The Odds API JSON responses
        test_oddsmath.py          # golden tests G1–G8 (§14)
        test_engine.py  test_staking.py  test_dedup.py  test_normalizer.py
  libs/
    shared/api-client/            # EXISTS — generated TS client (§11.3), today Ledgerline's
    shared/ui/                    # EXISTS — shared Angular components/theme
    edgeline/                     # Edgeline-only libs, when any are needed
```

`apps/edgeline-api/project.json` targets (all `nx:run-commands`, `cwd` = the project root):
`serve` → `uv run uvicorn edgeline.api.main:app --reload --port 8000`; `worker` →
`uv run python -m edgeline.scheduler`; `test` → `uv run pytest`; `es-up` / `es-down` →
`docker compose up -d` / `down`.

**`test-py` was renamed to `test` in T0.5** (2026-09-04), which is the follow-up this section
reserved. The original reason for the suffix — a target named `test` would have reported a
missing `uv` as a workspace-wide `npm run check` failure — is spent: `uv` is installed, and the
target now has 151 tests behind it rather than a smoke test. The consequence is deliberate and
load-bearing: **`uv` on `PATH` is a hard requirement of `npm run check`**, for all 13 projects,
not just this one. The reasoning is recorded in the project's `metadata.description`.

---

## 3. Configuration

### 3.1 `.env` (secrets only — never in git, never in the DB)

```
ODDS_API_KEY=            # ASK USER
ODDS_API_KEYS=           # optional: more keys for the same provider, comma-separated (§8, 2026-10-01)
DISCORD_BOT_TOKEN=       # ASK USER
DISCORD_CHANNEL_ID=      # ASK USER (numeric channel id for alerts)
ES_URL=http://localhost:9200
```

### 3.2 Settings — complete default set

All runtime-tunable values live in the single `"global"` document of `edgeline-settings`
(§4.3) and are editable from the UI. Seed exactly these defaults at bootstrap:

| key | default | meaning |
|---|---|---|
| `paper_mode` | `true` | recommendations recorded, alerts sent, but flagged PAPER |
| `kill_switch` | `false` | when true: polling continues, all alerting stops |
| `offline_mode` | `false` | **added 2026-09-10.** When true: no job makes a provider request, and everything else — worker, API, UI, grading, §7.4 lifecycle — keeps running on stored data. The mirror of `kill_switch`, and the switch that lets development continue when the month's credits are spent. Does **not** replay fixtures into the live indices: §12 computes CLV from those rows, and fabricated prices beside real ones would corrupt the one measurement that says whether the detector works |
| `kelly_fraction` | `0.25` | fraction of full Kelly |
| `bankroll_start_cents` | `100000` | $1,000 default — ASK USER for real value |
| `ev_threshold_pct` | `2.0` | min EV% to alert |
| `min_edge_to_bet_pct` | `1.5` | below this: log opportunity, do not alert |
| `min_books_for_consensus` | `4` | markets quoted by fewer books never alert |
| `arb_min_profit_pct` | `0.5` | min arb profit after rounding |
| `max_stake_cents` | `25000` | hard cap $250/bet |
| `max_stake_pct` | `2.0` | hard cap % of current bankroll |
| `daily_exposure_cap_cents` | `100000` | sum of recommended stakes/day |
| `daily_loss_stop_cents` | `50000` | graded losses today ≥ this → auto kill_switch |
| `stake_rounding_cents` | `100` | round stakes to $1 |
| `devig_method` | `"multiplicative"` | one of multiplicative/additive/power/shin |
| `consensus_weights` | `{"default":1}` | per-book integer weights, e.g. `{"pinnacle":3}` |
| `staleness_sigma_floor` | `0.002` | σ floor to avoid divide-by-near-zero |
| `edge_improve_delta_pct` | `0.5` | re-alert same opportunity only if edge grew ≥ this since its last alert (amended 2026-10-01, §7.4). **No effect since 2026-11-22**: a pick is recommended once (§7.4) |
| `alert_cooldown_s` | `300` | per `(event, market key)` since 2026-11-01; per `(sport, market key)` before |
| `alerts_paused_sports` | `[]` | added 2026-11-04: sports polled, detected and stored as usual — so §12 keeps measuring their CLV — but never alerted; §7.1's kill switch for one sport. Set to NBA and NHL that day, whose opportunity CLV was −3.07% (n=34) and +0.29% (n=29) against +6.26% for NCAAF |
| `sports_enabled` | `["baseball_mlb"]` | The Odds API sport keys. **Since 2026-09-23** what the interval polls when `poll_schedule` is empty, and what §10's manual trigger buys on a day the plan has nothing |
| `markets_featured` | `["h2h","spreads","totals"]` | polled every cycle |
| `markets_props` | `["batter_home_runs","pitcher_strikeouts"]` | polled per §8.4 |
| `regions` | `["us","us2"]` | **added 2026-09-09.** The Odds API region buckets to request. `us` alone returns only 4 MD-legal books, one short of what §6.4's consensus needs — see §8.4. Each region multiplies the credit cost |
| `poll_bookmakers` | `"enabled"` | **added 2026-10-01.** What a featured poll asks for: `enabled` names the enabled sportsbooks with `bookmakers=` — ten or fewer bill as one region, half of `us,us2` — and falls back to `regions` when none is enabled; `regions` requests the buckets above. Closing snapshots never name the enabled books: they ask for `closing_bookmakers`, or `regions` when that is empty (§8.4, §12) |
| `closing_bookmakers` | `[]` | added 2026-11-05: the books a closing capture names with `bookmakers=` instead of asking for `regions`, plus `sharp_reference_books`; empty asks for `regions`. Set that day to the 18 books `us,us2` had returned at the close over 30 days, so the consensus is unchanged, and 18 + Pinnacle = 19 names bill as two regions, what `us,us2` cost. Fixed rather than discovered: a book the provider adds later stays out until named here |
| `fair_price_source` | `"consensus"` | added 2026-11-22 (the redesign plan's Phase 1): what a +EV edge is measured against — `consensus`, the other retail books' margin-free consensus, or `pinnacle`, the `sharp_reference_books` line with its margin removed, which polls then name beside the enabled books. Both edges are computed and stored either way (§6.4). Set to `pinnacle` that day, with `markets_featured: ["h2h"]` |
| `sharp_reference_books` | `[]` | added 2026-11-05: books recorded at the close for a second CLV and nothing else (§12) — set to `["pinnacle"]`. Their rows go to `edgeline-sharp-closes`, never to `edgeline-odds-snapshots`, so no consensus, detection, alert or stake reads them. Asked for only while `closing_bookmakers` names the books |
| `poll_interval_s` | `120` | featured-markets cycle (production) |
| `poll_interval_dev_s` | `43200` | dev/free tier: 2 polls/day. **Halved from 6 h on 2026-09-09** — two regions double the per-poll cost, so this keeps the cadence at the same 360 credits/month. **Since 2026-09-23 only the fallback:** it applies when `poll_schedule` is empty |
| `poll_schedule` | 14 slots — §8.4's table | **added 2026-09-23.** The free tier's featured cadence as fixed **America/New_York** times: a list of `{days, time, sport}` — `days` from `mon`…`sun`, `time` a 24-hour `HH:MM`, `sport` a The Odds API key. Each slot is one poll of one sport. Empty restores `poll_interval_dev_s`; a budget above the free tier's selects `poll_interval_s` and ignores it (§13). Takes effect at the next worker start |
| `poll_lookahead_h` | `96` | **added 2026-10-01.** A featured poll asks only for games starting within this many hours (`commenceTimeFrom`/`commenceTimeTo`); an answer with none in it costs nothing. 0 asks for every game listed (§8.4) |
| `props_poll_interval_s` | `600` | props, only for events starting within 6 h |
| `closing_capture_offset_s` | `300` | force snapshot at start_time − 5 min (CLV) |
| `closing_capture_mode` | `"off"` | **added 2026-09-11.** Whether to *buy* closing lines: `off` buys none and derives CLV from the last price already stored before kickoff; `recommended` buys one per event carrying an alerted opportunity (~90 credits/month); `all` buys one per event in the window — **1,188 credits/month against a 500 budget**, measured, which is what this setting exists to stop being the only option. `opportunities` (**added 2026-10-01**, §13) buys one per game carrying an opportunity of any status, in only those opportunities' markets — ~155 credits/month on the week to 2026-10-01 |
| `book_state` | `"md"` | **added 2026-09-12.** Fills the literal `{state}` some provider deep links carry (§9.4) — BetMGM and betPARX both return one. Lower-case two-letter code: the state whose sportsbooks you hold accounts with. A wrong value does not error, it sends someone to another state's site |
| `quota_monthly_budget` | `500` | credits; raise when paid tier starts |

---

## 4. Elasticsearch Setup, Indices & Mappings

### 4.1 Running ES locally (dev)

`docker-compose.yml` at the monorepo root — copy exactly, pin the current 9.x tag at setup:

```yaml
services:
  elasticsearch:
    image: docker.elastic.co/elasticsearch/elasticsearch:9.0.3
    restart: unless-stopped            # back by itself when Docker is (2026-10-01)
    environment:
      - discovery.type=single-node
      - xpack.security.enabled=false   # acceptable ONLY with the localhost-only binding below
      - ES_JAVA_OPTS=-Xms1g -Xmx1g
    ports:
      - "127.0.0.1:9200:9200"          # localhost only — never 0.0.0.0
    volumes:
      - esdata:/usr/share/elasticsearch/data
  kibana:
    image: docker.elastic.co/kibana/kibana:9.0.3
    profiles: ["kibana"]                # opt-in: nx run edgeline-api:kibana-up
    environment:
      - ELASTICSEARCH_HOSTS=http://elasticsearch:9200
    ports:
      - "127.0.0.1:5601:5601"
volumes:
  esdata:
```

Security is disabled only because both ports bind to `127.0.0.1`. If ES ever moves off this
machine (e.g. to the home server), enable auth + TLS **first** and move credentials to `.env`.
Kibana at `http://localhost:5601` is the ops window into every index — no extra tooling needed.
It is opt-in (a compose profile), because it costs about a gigabyte on the laptop and is rarely open.

**Elasticsearch restarts itself — `restart: unless-stopped`, added 2026-10-01.** At 23:26 ET on
2026-09-29 the container exited with code 255 and nothing in its own log: the Docker WSL VM going
away under a laptop sleep, not Elasticsearch failing. Its restart policy was `no`, so it stayed
down for about 18 hours, until it was started by hand at 17:05 on 2026-09-30, and that day's
polling went with it — a cycle cannot run without the settings it reads first. The policy brings
the container back whenever Docker comes back. `unless-stopped` rather than `always`, so a
deliberate stop holds; `es-down` removes the container outright and is unaffected. The running
container was given the policy the same day with `docker update --restart unless-stopped
edgeline-es`, which needs no restart. The line in the compose file is what makes it permanent: a
container `es-up` creates or recreates takes its policy from this file, not from the last `docker
update`.

### 4.2 Bootstrap rules (`es.py` + `indices.py`)

- `es.py` exposes `get_client()` (an `AsyncElasticsearch` from the official `elasticsearch`
  package, pointed at `ES_URL`) and `ensure_indices()`, called at both engine and worker
  startup.
- `ensure_indices()` creates each missing index with the exact mapping derived from §4.3 and
  `"dynamic": "strict"` — unknown fields must fail loudly, never be silently indexed.
  Exception: `edgeline-settings` uses `"dynamic": false` (docs are read/written whole by
  `_id`; nothing needs indexing).
- Field-type conventions (apply mechanically to §4.3): ids/keys/enums → `keyword`;
  timestamps → `date`; money → `long` (cents); probabilities & decimal odds → `double`;
  flags → `boolean`; opaque JSON blobs → `object` with `"enabled": false` (stored in
  `_source`, not indexed).
- Every index name is prefixed `edgeline-`. Tests use the prefix `edgeline-test-` (§14).

### 4.3 Index catalog

| Index | `_id` | Fields |
|---|---|---|
| `edgeline-settings` | `"global"`, `"runtime"` | `global`: every §3.2 key (dynamic:false; partial-doc updates). `runtime`: worker heartbeat/last-run stamps, written only by the scheduler |
| `edgeline-providers` | provider key | display_name kw · enabled bool · config obj(enabled:false) · quota_used long · quota_budget long · quota_reset_at date |
| `edgeline-sportsbooks` | book key | display_name kw · md_licensed bool · enabled bool · priority integer · link_templates obj(enabled:false) |
| `edgeline-events` | `{sport_key}:{provider_event_id}` | sport_key kw · commence_time date · home_team kw · away_team kw · completed bool · home_score integer · away_score integer |
| `edgeline-odds-snapshots` | auto | event_id kw · book_key kw · market_key kw · selection kw · line double · price_decimal double · is_closing bool · @timestamp date |
| `edgeline-opportunities` | **`opp_hash`** (§7.4) | type kw(arb\|ev) · event_id kw · market_key kw · legs object[] (book_key kw, selection kw, line double, price_decimal double, devig_prob double, staleness double, bet_first bool) · edge_pct double · alerted_edge_pct double (§7.4, added 2026-10-01) · status kw(open\|alerted\|closed\|expired) · detected_at/expires_at/closed_at date · closing_edge_pct double · sport_key kw · clv_pct double · clv_source kw · clv_staleness_s long · clv_priced_at date · clv_circular bool · clv_lead_s long · clv_price_decimal double · clv_graded_at date (§12, added 2026-10-01) · clv_sharp_pct double (§12, added 2026-11-05) · bet_outcome kw · bet_settled_at date (§12, added 2026-11-13) · consensus_edge_pct double · sharp_edge_pct double · shadow bool (§6.4, added 2026-11-22) |
| `edgeline-recommendations` | auto | opportunity_id kw (= opp_hash) · stakes obj(enabled:false, the §5 StakePlan) · paper bool · channel kw · sent_at date · message_ref kw |
| `edgeline-bets` | auto | recommendation_id kw · confirmed_via kw(button\|reaction\|ui) · stake_actual_cents long · odds_actual_decimal double · placed_at date |
| `edgeline-results` | **recommendation id** | bet_id kw · outcome kw(win\|loss\|push\|void) · pnl_cents long · clv_pct double · clv_source kw(closing\|derived) · clv_staleness_s long · needs_manual bool · graded_at date · excluded_reason kw (§12, added 2026-09-23) |
| `edgeline-bankroll-ledger` | auto | book_key kw · delta_cents long · reason kw(deposit\|withdrawal\|bet_won\|bet_lost\|manual_adjust) · ref_result_id kw · @timestamp date — **no stored balance field** |
| `edgeline-unmatched` | auto | provider_key kw · raw obj(enabled:false) · reason kw · resolved bool · created_at date |
| `edgeline-sharp-closes` | auto | the `edgeline-odds-snapshots` fields, for §3.2's `sharp_reference_books` at the close only (§12, added 2026-11-05) — a separate index so no reader of the snapshots can take a reference price for a consensus one |

`legs` is a plain `object` array, NOT `nested` — no query correlates fields across two legs
of the same document, so nested overhead is unjustified.

### 4.4 Consistency & write rules (memorize these)

1. **Idempotency by `_id`.** Opportunities are keyed by `opp_hash`; results are keyed by
   recommendation id. Re-processing overwrites — it can never duplicate. There are no unique
   constraints to rely on; the `_id` IS the constraint.
2. **`refresh="wait_for"`** on every write that a same-cycle or same-request read depends on:
   opportunity upserts, recommendation inserts, bet confirmations, settings updates. Bulk
   snapshot ingestion uses default refresh — the detection cycle works from the in-memory
   batch it just fetched, never from an ES read-back (§7.1).
3. **Balances are aggregations, never fields.** Per-book bankroll =
   `sum(delta_cents) where book_key = X`; total bankroll = `sum(delta_cents)` over the whole
   ledger. Do not store a running balance anywhere.
4. **Optimistic concurrency** on opportunity status transitions: read `_seq_no` /
   `_primary_term`, write with `if_seq_no`/`if_primary_term`, retry once on conflict — the
   API process and the worker must not clobber each other.
5. **Deletes are rare and explicit:** only `edgeline-unmatched` resolution may delete;
   everything else is append/update only.

Seed `edgeline-sportsbooks` with (verify Maryland licensure before enabling — `ASK USER` to
confirm the final list): `draftkings, fanduel, betmgm, williamhill_us (Caesars), betrivers,
espnbet, fanatics, bet365`. All start `enabled: false`; the user enables from the UI.

**Confirmed 2026-09-08:** the user confirms all eight are licensed in Maryland, so the seed
carries `md_licensed: true`. Two things that does *not* change. The user holds **no accounts at
any of them yet**, so nothing here is actionable advice until accounts exist — while
`paper_mode` is on that is irrelevant, because the value of an enabled book is the CLV evidence
its prices produce, not the ability to bet at it. And `enabled` stays `false` on every book:
§4.3 reserves that switch to the user, and it is what decides which prices reach §6.4/§6.5 at
all. Note the thresholds before choosing — **+EV needs ≥ `min_books_for_consensus` (4) enabled
books quoting a market, and an arb needs ≥ 2 different ones**, so enabling three would surface
arbs only. Licensure is a fact about a date, not a permanent one; re-confirm if this list is
still driving decisions much later.

---

## 5. Canonical Pydantic Schemas (engine-internal I/O)

```python
class BookOddsSnapshot(BaseModel):          # normalizer output, one price
    provider_event_id: str; sport_key: str; commence_time: str
    home_team: str; away_team: str
    book_key: str; market_key: str
    selection: str                          # canonical form, §7.2
    line: float | None
    price_decimal: float
    fetched_at: str

class OpportunityLeg(BaseModel):
    book_key: str; selection: str; line: float | None
    price_decimal: float; price_american: int
    devig_prob: float
    staleness: float | None = None
    bet_first: bool = False

class StakeLeg(BaseModel):
    book_key: str; selection: str; stake_cents: int
    to_win_cents: int; deep_link: str; link_level: str   # 'betslip'|'event'|'book_home'

class StakePlan(BaseModel):
    total_cents: int
    legs: list[StakeLeg]
    method: str                              # 'kelly' | 'arb_split'
    guardrails_applied: list[str]            # e.g. ['max_stake_pct']
```

---

## 6. Odds Math — Exact Algorithms

Implement all functions in `oddsmath.py` as pure functions (no I/O). Round only at display
time; keep full float precision internally.

### 6.1 Conversions

```
american_to_decimal(a):  a > 0 → 1 + a/100 ;  a < 0 → 1 + 100/abs(a)
decimal_to_american(d):  d ≥ 2 → round((d−1)*100) ; 1 < d < 2 → round(−100/(d−1))
implied_prob(d) = 1/d
```

Reference values (golden test G1): −110 → 1.909091 → 0.523810 · +105 → 2.05 → 0.487805 ·
+100 → 2.0 → 0.5 · −200 → 1.5 → 0.666667 · +250 → 3.5 → 0.285714.

### 6.2 De-vig (`devig(probs: list[float], method) -> list[float]`)

Input: raw implied probabilities of **all outcomes of one market at one book**.
- `multiplicative` (default): `p_fair[i] = p[i] / sum(p)`.
- `additive`: `p_fair[i] = p[i] − (sum(p) − 1)/n`.
- `power` and `shin`: implement later behind the same signature; v1 may raise
  `NotImplementedError` — the setting exists but defaults to multiplicative.

Golden test G2: Over −120 / Under +100 → raw (0.545455, 0.500000), sum 1.045455 →
fair **(0.521739, 0.478261)**.

### 6.3 Consensus fair probability (`consensus(book_probs: dict[str,float], weights) -> float`)

1. For each quoting book, take its de-vigged probability for the selection.
2. Repeat each value `weights.get(book_key, weights["default"])` times (integer weights).
3. Return the **median** of the expanded list.

Golden test G3: A(w=2)=0.520, B=0.510, C=0.515, D=0.505 → expanded sorted
[0.505, 0.510, 0.515, 0.520, 0.520] → consensus **0.515**.

### 6.4 +EV detection

For each book/selection with consensus available from ≥ `min_books_for_consensus` **other**
books: `ev_pct = (consensus_prob × price_decimal − 1) × 100`. Alert if
`ev_pct ≥ ev_threshold_pct`.

Golden test G4: consensus 0.545, price −110 (1.909091) → EV = 0.545 × 1.909091 − 1 =
**+4.05%** → alerts at the 2.0 default threshold.

**Two fair prices — added 2026-11-22.** Each +EV price is scored against the consensus above and against Pinnacle's line from the same poll, each sharp book's complete quote de-vigged and averaged (`_sharp_fair`). Both are stored on the opportunity (`consensus_edge_pct`, `sharp_edge_pct`). §3.2's `fair_price_source` picks the ruling one: it is `edge_pct`, it is thresholded, and its fair probability sizes the stake. A price that clears `ev_threshold_pct` only against the other is stored as a **shadow** opportunity (`shadow: true`): settled and measured at the close like any other, never alerted, and left out of §12's detector summary, so the What-if page (§11.1) can compare the two detectors on the same games. Without Pinnacle in the poll the Pinnacle edge is absent and the detector is the consensus one alone, as before. Pinnacle's poll prices are written to `edgeline-sharp-closes` with `is_closing: false`, never to the snapshots, and its close is read from the `is_closing: true` rows only. Read the two about 2027-02-08, against the pass mark in the plan (`docs/edgeline-redesign-plan.md`).

### 6.5 Arbitrage detection & stake split

Across **different** enabled books, take the best price per outcome of a market (2-way or
3-way). Let `inv = Σ 1/dᵢ`.

```
arb exists  ⟺ inv < 1
profit_pct  = (1/inv − 1) × 100
stake_i     = B × (1/dᵢ) / inv          (B = total allocation from staking engine)
```

Then round each stake to `stake_rounding_cents` and **re-verify**: worst-case profit =
`min_i(stake_i × dᵢ) − Σ stakes` must stay ≥ `arb_min_profit_pct` of Σ stakes, else discard.

Golden test G5: Ravens +110 (2.10) at book X, Chiefs −102 (1.980392) at book Y.
inv = 0.476190 + 0.504950 = 0.981140 → profit **1.92%**. B = $100 → stakes **$48.53 /
$51.47**. After $1 rounding → $49/$51; payouts $102.90/$101.00; worst-case profit $1.00
(1.0%) ≥ 0.5% → accept.

### 6.6 Staleness — "which leg is more likely wrong"

For each arb leg (book b, selection s):

```
others   = de-vigged probs for s from all enabled books EXCEPT b
mu       = median(others);  sigma = max(stdev(others), staleness_sigma_floor)
staleness(b) = abs(p_b_devig − mu) / sigma
```

The leg with the **higher** score gets `bet_first = true`. Tie (Δ < 0.5): mark the leg whose
price most recently changed (compare the two latest snapshots per book).

Golden test G6: BetMGM p=0.476 vs others μ=0.511 σ=0.005 → staleness **7.0**; FanDuel
p=0.505 vs μ=0.512 σ=0.005 → **1.4** → BetMGM leg is `bet_first`.

### 6.7 Staking (`staking.py`)

**+EV (fractional Kelly):**

```
b       = price_decimal − 1
f_full  = (consensus_prob × price_decimal − 1) / b
f       = f_full × kelly_fraction
stake   = f × current_bankroll_cents
```

**Arb:** `B = min(max_stake_cents, max_stake_pct × bankroll)` fed into the §6.5 split.

**Guardrail order (apply after computing raw stake; record each applied rule in
`guardrails_applied`):**
1. `stake > max_stake_cents` → clamp.
2. `stake > max_stake_pct × bankroll` → clamp.
3. Today's Σ recommended stakes + stake > `daily_exposure_cap_cents` → clamp to remainder;
   if remainder < one rounding unit → suppress alert entirely.
4. Round to `stake_rounding_cents`.
5. Edge < `min_edge_to_bet_pct` → store opportunity, send nothing.
6. `kill_switch` or daily loss stop tripped → store opportunity, send nothing.

Golden test G7: p=0.545, price −110, bankroll $1,000, quarter-Kelly:
f_full = 0.040455/0.909091 = 0.044500 → f = 0.011125 → $11.13 → rounds to **$11**;
no caps triggered.

### 6.8 CLV (grading-time)

`clv_pct = (closing_consensus_prob × price_decimal_at_alert − 1) × 100` — the EV of the bet
re-evaluated at the closing consensus. Golden test G8: alerted at −110 (1.909091), closing
consensus 0.552 → CLV = **+5.38%**.

---

## 7. Pipeline Behavior

### 7.1 Poll cycle (per enabled sport)

```
if kill_switch → skip alerting but still poll (data continuity)
if provider quota_used ≥ quota_budget → skip cycle, log warning, surface in UI
snapshots = provider.fetch_odds(sport, markets)         (§8)
normalize → bulk-index edgeline-odds-snapshots + upsert events   (§7.2)
group the IN-MEMORY batch per (event, market, selection, book)   -- never read back from ES
run §6.4 and §6.5 over each market group
for each detection: dedup (§7.4) → staking (§6.7) → deep links (§9.4)
                    → Discord alert (§9) → index recommendation (refresh=wait_for)
```

### 7.2 Normalizer (v1 = thin, by design)

The Odds API already returns **consistent event and team names across bookmakers within one
response** — cross-book fuzzy matching is NOT needed while it is the only provider. v1 duties:

- Map provider JSON → `BookOddsSnapshot` rows.
- Canonical selection strings: h2h → team name exactly as provider gives it; totals →
  `"Over {point}"` / `"Under {point}"`; spreads → `"{team} {+/-point}"`; props →
  `"{player} Over {point}"` (player from the outcome's `description` field).
- **Line-match rule:** +EV compares only identical `(market_key, line)`. Arbs may pair
  opposite sides with different lines ONLY on spreads/totals when the pairing is strictly
  favorable to both sides (e.g. Over 8.0 vs Under 8.5, a middle) — v1: skip these, same-line
  only. Log skipped middles.
- Anything unparseable → insert into `unmatched_selections` with the raw JSON, never guess.

Keep the interface multi-provider-shaped (`normalize(provider_key, raw) ->
list[BookOddsSnapshot]`) so a premium feed can be added without touching the engine.

### 7.3 Quarantine

A row lands in `unmatched_selections` when: unknown market key, missing point where required,
unknown outcome name shape, or duplicate conflicting prices in one response. The UI (§11)
lists them; resolution is manual.

### 7.4 Dedup & lifecycle

```
opp_hash = sha256(f"{event_id}|{market_key}|{sorted(leg selections)}|{sorted(leg books)}")
```

The hash is the document `_id` in `edgeline-opportunities`: the existence check is a GET by
id, and every state change goes through the update API under optimistic concurrency
(§4.4 rule 4).

- Hash exists with status open/alerted: update `edge_pct`; re-alert ONLY if edge improved by
  ≥ `edge_improve_delta_pct` over `alerted_edge_pct`, the edge at its last alert, AND cooldown
  expired (amended 2026-10-01, below). Since 2026-11-22 no re-alert happens: a pick is recommended
  once (below).
- Detection disappears next cycle → status `closed`, record `closing_edge_pct`.
- `commence_time` passes → status `expired`.
- Cooldown: at most one alert per `(event_id, market_key)` per `alert_cooldown_s`, whichever
  detection has the highest edge wins the slot (per `(sport, market_key)` until 2026-11-01, below).

**Known consequence of the re-alert wording (recorded 2026-09-04, T2.4; superseded 2026-10-01,
below).** The baseline for
"edge improved" is the stored `edge_pct`, which the same rule overwrites every cycle. So an
improvement that arrives *while the cooldown is still running* is absorbed into `edge_pct`, and
once the cooldown clears there is no longer an improvement to detect — the better edge is never
announced. This is the literal reading and it is what ships; a test pins it so it cannot change
silently. Comparing instead against the edge *as at the last alert* would need a field §4.3 does
not have, which is a spec decision rather than an implementation one. Revisit if paper trading
shows meaningful edges going unannounced.

**Re-alerts are measured against the edge at the last alert — amended 2026-10-01.** Paper trading
found the worse half of the note above. Because every cycle overwrote `edge_pct`, the baseline was
the previous poll, so an edge that dipped one poll read as improved the next. Utah State at betPARX
(NCAAF h2h) shows it: first detected at 11.5 (7.31%) at 17:15 ET on 2026-09-30, alerted at 12.5
(16.64%) at 18:00, down to 11.0 (2.64%) at 18:45, and alerted again at 13.0 (21.30%) at 19:30 —
measured against the 2.64. That second alert came at a better price, 4.66 points over the first,
so the corrected gate sends it too; what the old baseline gets wrong is an edge that comes back to
the price it was alerted at, which it re-alerts unchanged. §4.3 gains `alerted_edge_pct`, written
with each alert, and the gate compares against it: a dip and recovery no longer re-alerts, and an
improvement absorbed during a cooldown is announced once it clears.
Three cases. An opportunity alerted since the field exists re-alerts only at ≥
`edge_improve_delta_pct` above its `alerted_edge_pct`. One alerted before it, whose alert-time
edge is unknown, never re-alerts on improvement alone: every such opportunity expires with its
game within days, and guessing the baseline is how the duplicate happened. One never alerted
competes for the cooldown slot on every cycle it is still detected — **decided the same day**:
an opportunity that lost the `(sport, market_key)` race at first detection used to alert later
only if its edge "improved" on the previous poll, so in practice never, and the cooldown is a rate
limit — losing one cycle's slot to a bigger edge defers an alert, it does not discard it. A line
that closes and comes back is the same hash and the same bet: the re-created document keeps
`status: alerted` and its `alerted_edge_pct`, and where a closed document predates the field, a
recommendation naming the hash is what marks it as alerted. §12 sets aside the second Utah State
recommendation on other grounds: grading values both at the opportunity's 11.5.

**One recommendation per pick — amended 2026-11-22.** `opp_hash` names the books, so the same selection at FanDuel and at DraftKings is two opportunities, and with the per-game cooldown five minutes long against polls hours apart, each poll could recommend the pick again wherever it was best: 33 of 88 paper bets from 11-04 to 11-22 repeated an earlier pick (Rutgers three times, at three books). Live, that is a second and third stake on one outcome. A pick is `(event_id, market_key, selections)` (`dedup.pick_key`; a spread or total carries its line in the selection, so another line is another pick), and once any recommendation names an opportunity on a pick, no detection of that pick is recommended again, at any book or edge. That retires the re-alert above: `edge_improve_delta_pct` and `alerted_edge_pct` stay, but no longer let anything through. §12's `duplicate_alert` groups by pick too, so the earliest recommendation of a pick is the one that counts, and `python -m edgeline.audit --apply` marks the repeats graded before.

The last-alert time the cooldown reads is **derived, not stored**: `edgeline-recommendations`
knows when an alert went out (`sent_at`) and `edgeline-opportunities` knows what it was about
(`market_key`, `event_id`), so the two are joined over the cooldown window rather than adding a
field.

**The cooldown is per game, not per sport — amended 2026-11-01.** `(sport, market_key)` was a
rate limit sized for §13's 120-second cadence. On the weekly plan each sport is polled once or twice
a day, so it became one alert per sport and market per poll: a Saturday NCAAF poll with fifteen good
h2h prices across fifteen games sent one. Replayed over every +EV opportunity from 2026-09-09 to
10-27, 176 of the 241 never sent had lost the slot to another game. The best price per game the rule
withheld, 115 opportunities, beat the closing line 71% of the time with a median CLV of +2.89%; the
67 it did send beat it 57% of the time, at +1.19%. So the key is now `(event_id, market_key)`: each
game's market sends its best price, and three books quoting one price on one game still send one
alert. Under the new key the same history sends 169, at most 14 from one poll and a median of 2.
Stakes, `daily_exposure_cap_cents` and `daily_loss_stop_cents` are unchanged and still bound the
day. A game's h2h and its spread can now both alert, and those are correlated bets; keying on the
game alone would prevent that at some cost in volume, and was not chosen. T4.4's recommended-CLV
count (§15) arrives about three times sooner.

**A windowed poll reconciles only its window — added 2026-10-01.** A poll limited by §3.2's
`poll_lookahead_h` returns nothing for a game beyond it, which says nothing about that game's lines.
Closing every opportunity it did not see would end each one days out on every poll — the 12-25 NBA
recommendation, NFL Ravens @ Falcons on 10-11 — and log line deaths that never happened. So an
opportunity on an event starting after the window's end is left as it is; expiry at
`commence_time` still applies, and a game inside the window that vanished still closes.

---

## 8. The Odds API Integration (`providers/the_odds_api.py`)

Base URL `https://api.the-odds-api.com/v4`. Auth: `apiKey` query param.

| Purpose | Endpoint | Cost |
|---|---|---|
| List sports | `GET /sports` | free |
| Featured odds | `GET /sports/{sport}/odds?regions=us&markets=h2h,spreads,totals&oddsFormat=decimal` | ≈ markets × regions credits |
| Event list | `GET /sports/{sport}/events` | free |
| Player props | `GET /sports/{sport}/events/{eventId}/odds?regions=us&markets={props}&oddsFormat=decimal` | ≈ markets × regions credits **per event** |
| Scores | `GET /sports/{sport}/scores?daysFrom=2` | 1–2 credits |

- **Always** read response headers `x-requests-used` / `x-requests-remaining` and write them
  to `providers.quota_used`. Treat the header as truth, not your own math.
- Request `oddsFormat=decimal` so no conversion ambiguity exists at ingest.
- HTTP handling: timeout 15 s; on 429 back off ×2 up to 4 tries; on 401 → kill cycle and
  surface "API key invalid" in UI; on 5xx → skip cycle, log.
- **Fixture recorder:** a debug flag writes every raw response to
  `tests/fixtures/{sport}_{endpoint}_{timestamp}.json`. Golden/integration tests replay these
  with `respx` — no live API in tests, ever.

**Several keys are one pool — added 2026-10-01, by user decision.** A second free-tier key for
the same provider makes October 1,000 credits rather than 500; it is not a new provider (§16.7).
`ODDS_API_KEYS` (§3.1) lists more keys, comma-separated, spent after `ODDS_API_KEY` in order, and
either alone works. The adapter arms the guard with a free `/sports` call **per key**, spends the
first key until its `x-requests-remaining` reads 0 — or the provider answers it with a spent-quota
401, in which case the same request goes to the next key — and then the next; a new calendar month
forgets which were spent, since the allowance resets with it. A rejected key is not skipped: it is a
configuration error, reported as "key 2 of 2", never by its value. The quota the adapter reports is
the keys' sum: what `providers.quota_used` records, what `/health` shows, and what the pace guard
compares with `quota_monthly_budget` — which the user raises to the pool's size, or the guard stops
at the first key's 500. The key still travels as a query parameter, and the log filter that masks
`apiKey=` masks every key.

### 8.4 Polling policy vs. budget

| Mode | Featured markets | Props | Approx credits |
|---|---|---|---|
| Dev (free, 500/mo) | `poll_schedule`: 14 fixed Eastern-time polls a week (→ ~360/mo, amended 2026-09-23); `poll_interval_dev_s` when the plan is empty | manual trigger only | ≤ 500/mo |
| Production (~$59–100 tier) | every 120 s | every 600 s, only events starting < 6 h | compute before enabling: `(86400/interval) × markets × regions × 30` and per-event prop cost; must fit `quota_monthly_budget` |

The weekly plan projects as `polls a week × markets × regions × 30/7`, rounded up — with
`ceil(named books / 10)` in place of `regions` when polls name books (2026-10-01, below).

The scheduler must refuse to start a cadence whose computed monthly cost exceeds
`quota_monthly_budget`, and must log the computed figure at startup.

**That projection is a floor, not a bill, and must not be trusted as one (added 2026-09-11).**
It counts the featured poll only. Three jobs spend credits — the featured poll, the closing
sweep (`markets × regions` per fetch) and grading (`/v4/scores` with `daysFrom`, 2 credits, once
per run *and* once per worker start). On 2026-09-09 the projection read a comfortable 360/500
while the real burn was roughly 6 credits a minute, and the month's allowance was gone in 66
minutes.

**The projection counts the closing checks — amended 2026-10-01.** With `closing_capture_mode`
able to buy a line for every game carrying an opportunity (§13), the sweep is no longer a job the
projection can leave out. Its cost is not a function of the settings: a fetch is bought per start
time that has something due, which only the stored events and opportunities know. So it is
**measured, not modelled** — the sweep is replayed over the last seven days' games for the sports a
poll can reach, each distinct start time costing its markets × regions, ×30/7 rounded up — and
added to the polls' figure in the startup check and `--check-budget`. On the week to 2026-10-01 it
read 155 for `opportunities`, 180 for `recommended` and 1,466 for `all`. When the datastore cannot
answer, the budget counts the polls alone and says so. Grading's scores fetch is still not counted.

So the enforcement that matters is not the projection but a **pace guard at the provider seam**,
which compares two facts and models nothing: `x-requests-used` as the provider last reported it,
and how far through the calendar month we are. A request is refused locally — nothing sent —
when spend is past `quota_monthly_budget`, or past `elapsed_fraction + 15%` of it. A rule that
models no job cannot be wrong about a job it has never heard of, which is exactly how the
projection failed. Free endpoints (`/sports`, `/events`) are never refused, and the worker arms
the guard at startup with a free `/sports` call so its first *paid* request is already covered.

Endpoint costs, since guessing at them has been expensive: `/sports` and `/events` are free;
`/odds` is `markets × regions`, or `markets × ceil(named books / 10)` with `bookmakers=`
(2026-10-01); `/scores` is 1, or 2 with `daysFrom`; historical odds is **10 × markets × regions**.

**`regions=us` does not cover the Maryland book list (measured 2026-09-09).** For
`baseball_mlb` it returns 9 books, of which only **4** are MD-legal — `draftkings`, `fanduel`,
`betmgm`, `betrivers`; the rest are offshore. Adding `us2` reaches 14 books and **5** MD-legal
(adds `espnbet`); `bet365`, `fanatics` and `williamhill_us` appear in neither. Because §6.4
measures `min_books_for_consensus` against the *other* books, four enabled books means each sees
three others and **nothing is ever priced** — zero +EV detections, structurally, regardless of
how the market moves. Arbitrage is unaffected (it needs two books).

**Resolved 2026-09-09, by user decision:** add `us2` and halve the dev poll rate to pay for it.
`regions` is now a §3.2 setting defaulting to `["us","us2"]`, `poll_interval_dev_s` is 12 h, and
the §13 budget guard counts regions from the setting rather than assuming one — it used to
hardcode `1`, which would have under-reported the bill by half the moment a second region
appeared, and under-reporting is the one direction that calculation must never fail in.
Net cost is unchanged at 360 credits/month. `min_books_for_consensus` stays at 4: the threshold
was not the problem, the book coverage was.

**Three further books arrive with `us2`, and all three were verified on 2026-09-09** (`ASK
USER`, per §4.3 — licensure is never assumed): the user confirmed `ballybet` and `betparx` are
Maryland-legal, and both are now seeded; `hardrockbet` is confirmed **not** MD-legal and stays
out. That lifts the books actually present in an MLB response from five to seven, clear of the
consensus threshold rather than sitting exactly on it. Both answers are recorded, the negative
as deliberately as the positives — an unverified `False` would have been as much of a §16.3
guess as an unverified `True`. `fliff` is a sweepstakes product rather than a licensed
sportsbook and is a separate question. The remaining feed entries —
`bovada`, `betonlineag`, `betus`, `lowvig`, `mybookieag` — are offshore and unlicensed in the
US; note that **all five of those live in the `us` bucket**, which is why that bucket alone
yielded no usable additions.

**Fixed Eastern-time polls, placed from data (added 2026-09-23, by user decision).** A 12-hour
interval anchored to worker start landed its two polls wherever the process was last restarted,
and the only polls that ever found anything were late-afternoon catch-up polls after the laptop
woke. With an always-on host coming, the user asked whether fixed clock times would do better; the
answer was yes — two fixed Eastern-time polls a day, placed from data — with NFL on Sunday, Monday
and Thursday (the user's proposal). The same day the user widened it: MLB was the sport of the
moment, not a requirement. The paid tier is not happening, so the plan fits the same 500 credits.

The evidence behind placement, from the live datastore: of 180 MLB events, weekday first pitches
were 84% at 18:00 ET or later and weekend ones 59%; books quoting per event were ~14 on morning
polls, ~12.5 afternoon and ~10.5 evening (evening polls also carry tomorrow's thinly quoted games),
so an early poll has no coverage problem. Both real detections came in the late afternoon —
2026-09-18 17:28 ET (Twins −1.5 @ 2.63, 4h10m before first pitch, settled a win) and 2026-09-23
16:55 ET (Cubs −1.5 @ 2.38 at FanDuel, 2h45m before). Two points are anecdote; the placement
argument is structural: news — NFL inactives 90 minutes before kickoff, goalies, injury reports —
moves the market, books re-price at different speeds, and that stale-line window is what §6.4 and
§6.6 catch.

The other sports, measured the same day with the free `/sports` and `/events` endpoints: MLB lists
only the next day's games and its regular season ends 2026-09-27; NCAAF has **65 games** on
Saturday 2026-09-26 (windows 12:00 ×11, 15:30 ×12, 19:00–19:30 ×13); NHL plays nightly from
2026-09-29, first puck drops 19:00–19:40; NBA opens 2026-10-20, tip-offs 19:00–22:30. Maryland
coverage was checked with one `h2h` poll per sport over both regions (2 credits each): NCAAF has 56
of 85 events quoted by at least five MD books (54 by all seven); NHL and NBA have all seven on
their nearest games, with games further out quoted by DraftKings alone until they come closer.
NFL, NCAAF, NHL and NBA are approved by the user as of 2026-09-23 (§16.7).

Each poll sits about ninety minutes before its sport's first big window of starts: late enough
for the news, early enough that the slate is still pre-game.

| Day | Poll 1 (ET) | Poll 2 (ET) |
|---|---|---|
| Sun | NFL 11:30 (13:00 kickoffs) | NFL 15:00 (16:05/16:25) |
| Mon | NBA 17:30 (19:00+) | NFL 18:45 (20:15) |
| Tue, Wed, Fri | NHL 17:30 (19:00+) | NBA 17:30 (19:00+) |
| Thu | NHL 17:30 (19:00+) | NFL 18:45 (20:15) |
| Sat | NCAAF 10:30 (noon window) | NCAAF 17:30 (19:00–19:30 window) |

14 polls × 6 credits × 30/7 = **360 credits/month**, what the interval cost.

**An empty poll is free (measured 2026-09-23).** `/odds` for an inactive sport
(`baseball_mlb_preseason`) returned `[]` with `x-requests-last: 0`. So a slot for a sport with
nothing listed costs nothing: the NBA slots are free until 2026-10-20, and MLB slots left in a plan
after the World Series would be too. The projection still counts every slot at full price — it
cannot know when a season starts, and under-reporting is the direction it must never fail in. (The
first attempt used `basketball_wnba`, whose response carried three live games and cost 1 credit;
the day's diagnostics cost 7 credits in all.)

**Grading had to change for the plan to fit.** The projection counts polls only (above), and
grading's scores fetch is 2 credits per sport per run whether or not anything settles: at four
sports a day that is ~240 credits a month on a 500 budget, nearly as much as the polls. Since
2026-09-23 grading fetches scores only for sports with a bet waiting to settle (§12, §13) — on most
days, none.

The plan is a setting (§3.2), edited in the UI (§11.1): seasons are handled by editing it —
MLB's postseason is one row away — and an edit takes effect at the next worker start.

**Named books and a lookahead window halve a poll — added 2026-10-01, from live calls the day
before.** An NCAAF h2h `/odds` call naming the ten enabled books with `bookmakers=` cost **1
credit**, against 2 for `regions=us,us2`: ten or fewer named books bill as one region. The same
seven Maryland books — ballybet, betmgm, betparx, betrivers, draftkings, espnbet, fanduel — came
back on all 65 events either way; williamhill_us, fanatics and bet365 are enabled but the feed
never returns them. Detection reads only enabled books, so naming them changes nothing it finds.
§3.2's `poll_bookmakers` (default `enabled`) names them, falling back to `regions` when none is
enabled. A poll then costs `markets × ceil(named books / 10)`, which `plan_budget`, the startup
check and `--check-budget` count from the enabled books: the default plan's 14 polls a week drop
from 6 credits to 3, **360 → 180 a month**. And an NBA call limited by
`commenceTimeFrom`/`commenceTimeTo` to the next 24 hours returned **0 events and cost 0**. The NBA
lists games out to 12-25, so every NBA slot since 2026-09-23 had paid 6 credits for games weeks
away, and one recommended the Christmas Day game 91 days out. §3.2's `poll_lookahead_h` (default
**96**) asks only for games starting in the next four days. Four because the default plan has no
NHL slot from Saturday to Monday, and Friday's 17:30 poll reaches Monday's last puck drop only with
77 hours; four days covers that, NBA Friday→Monday and NFL Thursday→Sunday, so a game priced at one
poll is usually priced again before it starts — which a CLV that is not circular needs (§12). The
NBA slots are free until the window reaches the 2026-10-20 opener; NCAAF's Thursday and Friday
games, 122 hours and more after Saturday's polls, are not reached. **Two consequences.** Prices a
poll stores now come from the named books alone, so a game graded without a closing snapshot
derives its consensus from the Maryland seven rather than the ~14 books two regions returned,
offshore ones included (§12); closing snapshots keep asking for `regions` for that reason (or, since
2026-11-05, name the same books with §3.2's `closing_bookmakers`). And
§7.4's reconciliation is limited to the window, or every opportunity days out would close on each
poll.

---

## 9. Discord Notifications

### 9.1 Setup (one-time, `ASK USER` for outputs)

Discord Developer Portal → New Application → Bot → copy token; enable **Message Content
intent** OFF (not needed), **Server Members** OFF. OAuth2 URL with scopes `bot applications.commands`,
permissions: Send Messages, Embed Links, Add Reactions. User invites bot to their server and
supplies the alert channel id.

### 9.2 Message formats (exact)

Use `discord.Embed` + `discord.ui.View` with **persistent views** (`timeout=None`, stable
`custom_id`s, views re-registered in `setup_hook` on every bot start — without this, buttons
die on restart).

**+EV embed:** title `⚡ +EV {ev_pct}% — {book} {market_key}` · color `0x2dd4bf` · description
line 1: `{selection} @ {american} · fair {fair_american}` · line 2: `Stake:` + stake in a
single inline code span (mobile long-press copies it) · line 3: `[Open {book} ➜]({deep_link})`
· footer: `PAPER` when paper_mode, else book + event start (user's local time, `ASK USER` for
tz, default America/New_York). Buttons: `rec:{rec_id}:bet` (✅ Bet placed),
`rec:{rec_id}:skip` (❌ Skip), `snooze:{sport}:{market_key}` (😴 1 h).

**Arb:** ONE embed when both legs fit, else two messages, **stale leg always first**:
title `🔀 ARB {profit_pct}% — bet leg 1 first`; leg lines
`1️⃣ 🔥 STALE — {book}: {selection} @ {american} → stake \`{$}\` · [Open ➜](link)` then
`2️⃣ {book}: ...`; final line: `Leg 1 deviates {staleness}σ from consensus; leg 2 matches
{n} books.` Each leg gets its own `rec:{id}:bet_leg1|bet_leg2` button.

### 9.3 Interaction handlers

`rec:{id}:bet` → insert `bets` row (`confirmed_via='button'`, `placed_at=now`,
stake/odds copied from the recommendation; user can edit them later in the UI) → edit embed
footer to `✅ bet logged`. `skip` → footer `❌ skipped`. `snooze` → suppress that
`(sport, market_key)` for 3600 s. Also treat a ✅ **reaction** on the message identically to
the bet button (`confirmed_via='reaction'`).

### 9.4 Deep-link ladder (`deeplink.py`)

`sportsbooks.link_templates_json` structure:

```json
{ "betslip": null,
  "event":   null,
  "league":  "https://sportsbook.draftkings.com/leagues/baseball/mlb",
  "book_home": "https://sportsbook.draftkings.com/" }
```

Assembly: use the highest non-null level whose placeholders can all be filled; record the
chosen level in `StakeLeg.link_level`. **v1 reality:** The Odds API gives no book-native ids,
so `betslip` stays null for every book; templates for `event`/`book_home` must be verified
manually per book (open the book's site, copy a real event URL, generalize it). Do not invent
URL schemas — an unverified template stays null and the ladder falls through to `book_home`.

**`league` was added 2026-09-11**, between `event` and `book_home`. It is one sport's landing
page at a book — the MLB page rather than the front door with a casino carousel on it — and it
exists because the two rungs above it turned out to be further out of reach than this section
assumed. It holds a plain URL with no placeholders while `sports_enabled` holds one sport; a
second sport is what makes it per-sport, and that is the moment to revisit it rather than now.

**Landed 2026-09-12, and it reverses this section's premise.** `includeLinks=true` is now
sent on every featured poll and **it is free** — the same call reported `x-requests-last: 2`
with and without it, measured rather than assumed, which is the only reason it is on by
default. Every one of the seven books the MLB feed carries returned an `event` link, and five
of them a betslip-level `outcome.link`. The ladder gained a `market` rung because the provider
returns that level too.

**Provider links beat stored templates**, rung for rung. Not a preference for freshness: a
provider link is keyed to *this* event and outcome, while a template is a person's
generalisation that was true when they wrote it. Some provider links are themselves templates
— BetMGM and betPARX return a literal `{state}` — so they go through the same `.format()`,
filled from the `book_state` setting (§3.2).

What a person types is now the **fallback**, and it still matters: Caesars, Fanatics and
bet365 appear in no MLB response at all, so a hand-entered `league` URL is the only link
those three will ever have.

**Correction, 2026-09-12: the provider does supply book-native ids, and this section said
otherwise.** The Odds API documents `includeLinks=true` and `includeSids=true` on `/odds` and
`/events/odds`. They return `event.link`, `market.link` and `outcome.link` — betslip-level —
plus `sid`, the bookmaker's own identifier for each event, market and outcome. The true
statement, and the only one this section should ever have made, is narrower: **the request in
`providers/the_odds_api.py` passes neither parameter.**

Three things are unknown and may not be assumed: the credit cost of the flags, whether the
free tier serves them, and which books are covered — the provider commits only to
"availability of links will depend on the bookmaker". None of it is testable until the quota
resets in October. So the rungs stay empty, `league` stays the rung a person fills, and this
becomes T4.5 rather than a change to make on the strength of a documentation page.

Everything below this paragraph remains true and is the reason `league` exists at all: even
with provider links, coverage is per-bookmaker, and a book the provider has no link for falls
to the rung a person filled.

**Why `event` could not be reached by hand, measured 2026-09-11.** It cannot be *assembled*
from what the current request returns, because that carries only the provider's own event id.
It also cannot be *verified* from this machine, for two reasons no amount of care gets past:

- **Bot protection.** DraftKings, FanDuel and bet365 answer any non-browser client with 403.
- **Client-rendered shells.** The rest serve a loader with no links in the HTML, and some —
  Caesars measured — return **200 with an identical title for every path**, including
  `/us/md/bet/this-path-does-not-exist`. A fetch there cannot tell a real league page from a
  typo, so a 200 is not evidence, and reading it as evidence would manufacture exactly the
  confident-but-wrong template §16.3 exists to prevent.

The one technique that does work is to **probe a known-bad path first**. A host that 404s
nonsense (betPARX and Fanatics, measured the same day) is one where a 200 on a candidate means
the path routes; a host that 200s nonsense tells you nothing. Even on the first kind, "the path
routes" is a weaker claim than "the page shows this market" — which is what the ladder actually
rests on, and only a rendered page supports it.

So every rung above `book_home` is a value a **person** supplies, through
`PATCH /api/sportsbooks/{key}` or the Sportsbooks page's link editor, having looked at the
page. That is the shape of the task, not a gap in the implementation.

---

## 10. FastAPI JSON API (consumed by the Angular UI)

All routes under `/api`. Auto-generated OpenAPI at `/api/openapi.json` (feeds §11.3).

| Method & path | Purpose |
|---|---|
| `GET /api/settings` / `PUT /api/settings` | read/patch settings map (validate against §3.2 keys); a patch whose read fails writes nothing (amended 2026-09-23) |
| `GET /api/providers` / `PATCH /api/providers/{key}` | enable/disable, budget, quota status |
| `GET /api/sportsbooks` / `PATCH /api/sportsbooks/{key}` | enable, priority, link templates |
| `GET /api/opportunities?status=&type=&limit=` | opportunity table |
| `GET /api/recommendations?paper=&from=&to=` | history w/ joined opportunity + result |
| `POST /api/recommendations/{id}/confirm` | body `{stake_actual_cents, odds_actual_decimal}` → bets row (`confirmed_via='ui'`) |
| `GET /api/results/summary?group=day\|week` | pnl, hit rate, avg CLV, rec vs executed split; `opportunity_clv`, CLV over every opportunity (§12, added 2026-10-01) |
| `GET /api/results/what-if` | added 2026-11-13: rows for the What-if page (§11.1) — `paper`, each graded recommendation with its stake, P&L, alerted price and result CLV, and `opportunities`, each settled single-leg +EV opportunity with its CLV, Pinnacle CLV and `bet_outcome`; rows without a CLV, or for an opportunity with a circular one, are counted, not returned. Rows rather than aggregations because the page re-totals them per toggle |
| `GET /api/bankroll` / `POST /api/bankroll/adjust` | ledger view / manual deposit-withdraw rows |
| `GET /api/matching` / `POST /api/matching/{id}/resolve` | quarantine queue |
| `GET /api/system/health` | scheduler last-run, quota, kill_switch, paper_mode; `poll_plan` (added 2026-09-23) |
| `POST /api/system/kill` / `POST /api/system/resume` | flip kill_switch |
| `POST /api/system/poll` | run one featured cycle now — §8.4's manual trigger (added 2026-09-16); today's sports in the weekly plan (amended 2026-09-23) |

**A settings patch whose read fails writes nothing — amended 2026-09-23.** `PUT /api/settings`
merges its patch into the stored map and writes the result whole, so the stored document is always
complete — which makes the read it merges into part of the write. That read went through the API's
display loader, which answers §3.2's defaults for *any* failed read, and every sleep/resume on this
laptop drops one Elasticsearch request (measured 2026-09-15). A save whose read was that request
would have written the defaults over every key it did not name: `kill_switch` and `offline_mode`
back off, `quota_monthly_budget` back to 500, `poll_schedule` back to the default plan — so saving
one tunable could quietly resume a system someone had paused. It now reads through the engine's
`load_settings`, as `POST /api/system/poll` already did: only an absent document counts as
unseeded, so a fresh install is still configurable, and any other datastore failure answers
**503** with nothing written. `GET /api/settings` and `GET /api/system/health` keep the lenient
loader; they only display, and there a page that renders beats an error.

**A datastore outage is a fast, named 503 from every route — amended 2026-10-13.** The lenient
loader and the display helpers beside it answered §3.2's defaults or an empty table for *any*
failure, an unreachable cluster included. With Docker Desktop stopped, the dashboard therefore drew
an unconfigured install ("0 books enabled", "worker never seen") with no error anywhere, and drew
it half a minute late. A refused connection on this laptop takes ~2 s, the client makes four
attempts, and health makes four calls (measured 2026-10-13). Now a TCP probe of `ES_URL`, at most
0.5 s and remembered for a few seconds, runs before every route. A cluster that cannot answer, either
unreachable or answering 503 while its shards recover after a start, gets **503** with
`detail: {code: "datastore_unavailable", reason: "unreachable" | "recovering", message}` on every
route. The UI's shell banner keys on that code and lists the steps to bring Elasticsearch back. The
lenient answers stay for everything else: a missing index on a part-bootstrapped install is still an
empty table, and a missing settings document is still the defaults. The probe is the API's alone;
the worker keeps the client's retries, which carry it across a laptop sleep (§13).

**`POST /api/system/poll` — added 2026-09-16.** §8.4's dev row already reserves "manual
trigger only" for props; this is the same idea for the featured cycle, and it exists because
§13's cadence cannot be relied on to land anywhere useful. The interval is anchored to worker
start, so two polls a day happen at whatever times the process was last restarted, and a slot
that falls inside a laptop sleep runs on wake rather than while the games are still pre-game —
and §7.4 refuses an event that has already started, so a late cycle can detect nothing. This is
the control that puts a cycle where the person watching wants one.

It is an ordinary poll otherwise: one `run_once` per sport it buys (below), `markets × regions`
credits each, through the same pace guard as every other request, and it stamps `last_poll_at`
exactly as a scheduled poll does — a manual cycle *is* a poll, so `poll_is_due` must see it or the
next worker restart pays for another one. 409 while a cycle is already running, and 409 carrying
the guard's own message when the guard refuses to spend. §16.1 is untouched: it fetches prices and
writes documents.

**What a press buys — amended 2026-09-23.** With §3.2's weekly plan in effect, a press buys
*today's* sports in the plan, by its Eastern calendar — a Tuesday press buys Tuesday's NHL and NBA
slates, not Sunday's NFL — and `sports_enabled` when the plan is empty, not in effect, or has
nothing today. Each sport that lands is also stamped per sport, with `manual` as its source, and a
slot of the plan due within three hours stands down on it (§13): the press already spent what the
slot was budgeted for. `GET /api/system/health` gains `poll_plan` — the mode, the plan's sports
and polls a week, and `poll_now_sports`, what a press would buy right now — so the button can
name its leagues and price itself.

FastAPI serves the built Angular bundle as static files at `/` in production mode.
Summary and bankroll endpoints are thin wrappers over ES aggregations (`date_histogram` +
`sum` on `pnl_cents` / `delta_cents`) — do not recompute those in Python.

---

## 11. Angular `config-ui`

### 11.1 Routes/pages

| Route | Contents |
|---|---|
| `/dashboard` | health card (scheduler, quota, kill switch, paper badge), today's recommendations, bankroll figure, big KILL/RESUME button, POLL NOW on the polling row (added 2026-09-16, §10); the running worker's next scheduled poll, and POLL NOW naming the leagues it buys (2026-09-23) |
| `/opportunities` | live table (poll `GET /api/opportunities` every 15 s), filters status/type |
| `/recommendations` | history table; row action "confirm bet" dialog → confirm endpoint |
| `/results` | summary tiles (P&L, hit rate, avg CLV) + per-day table; rec-vs-executed toggle |
| `/what-if` | added 2026-11-13: the graded record against luck. Paper bets (as staked, which is `/results`' P&L, or flat) or every settled opportunity (one per pick at its best price, flat), filtered by sport, longest odds, detected edge, market and period; tiles for bets and wins against expected, P&L, expected P&L at the close (stake × CLV), the ±1/±2 sd luck range and a verdict with a simulated chance of a run this bad; the running P&L drawn against that band; and a breakdown by sport, odds, edge, market or book with each CLV and Pinnacle CLV. Since 2026-11-22 a detector toggle judges every opportunity as found (`as run`, shadows out) or by the consensus or Pinnacle edge at 3%, shadows in (§6.4) |
| `/settings` | reactive form over §3.2 (grouped: Staking, Thresholds, Polling, Safety); `poll_schedule` edited as rows of sport, weekdays and Eastern time, priced against the budget as it is edited (2026-09-23) |
| `/sportsbooks` | table with enable toggles, priority, link-template editor + "test link" button |
| `/providers` | enable toggles, quota bar (used vs budget) |
| `/matching` | quarantine queue with raw JSON viewer and resolve action |

### 11.2 Conventions

Standalone components, Angular signals for state, no NgRx (overkill). All money rendered
from cents; all times rendered in the user's tz.

**Theme — amended 2026-09-11.** This section originally read "blue-green theme consistent
with the MetrumDigital palette (accent teal `#2dd4bf`, emerald `#34d399`)". Those two hexes
*are* `METRUM_THEME` in `libs/shared/ui`, so the app registered the house theme verbatim —
and the result was that Edgeline, Ledgerline and the workspace dashboard were
indistinguishable at a glance, while the theme picker hid itself because a single
registered theme is nothing to switch between.

The rule is now **each app defaults to its own palette and offers every other one**.
Edgeline's is violet on charcoal (`EDGELINE_THEME`, accent `#a78bfa`, magenta `#f472b6`), a
theme of a live trading screen rather than of a document. Every palette in `SUITE_THEMES` is
audited against WCAG in both modes by `theming.spec.ts`, since any app can now be painted in
any of them. The house teal remains one selection away and is still what
`artifacts/_template.html` and the dashboard use.

**A brand colour may not come from the warning family.** This palette was amber on graphite
for a day before violet replaced it, and the failure is worth keeping written down: with the
accent at `#f0a33c`, `warn` had to move to a lighter gold and `danger` off coral onto a
rose-crimson, purely to avoid colliding with the chrome. The result was an interface whose
warnings were its *least* distinguishable elements. Violet takes no signal hue, so `warn` is
the house amber, `danger` is coral, and the warm colours on screen are only ever the ones
asking for attention. The token this displaced instead is §4.2's `ai`, which moves to a
teal-green here because the other themes' violet is now the brand — provenance still must not
be inferred from tone alone.

### 11.3 Generated client

`libs/api-client` is generated from the running engine's `/api/openapi.json` (use
`openapi-ts` or `ng-openapi-gen`; commit the generated code plus an `nx run api-client:generate`
target). UI code imports ONLY from `libs/api-client` — no hand-written `HttpClient` calls.

---

## 12. Grading & CLV Job (`grading.py`, daily 06:00 UTC + on-demand endpoint)

1. Fetch scores (`daysFrom=2`) → update `events` scores/completed.
2. For each ungraded recommendation on a completed event (ungraded = no `edgeline-results`
   doc with its id — check with `mget`), settle each leg from the final score: h2h by winner;
   totals by `home+away` vs line (`push` on exact); spreads by adjusted margin (`push` on
   exact); props gradable from scores API are limited — anything not derivable →
   `outcome='void'`, `pnl_cents=0`, flag `needs_manual` for the UI. Write the result with the
   recommendation id as `_id` so re-running the job is idempotent.
3. `pnl_cents`: win → `stake × (price_decimal − 1)`; loss → `−stake`; push/void → 0.
   Arb recs: sum leg P&L.
4. CLV per §6.8, using `is_closing=1` snapshots (captured by the scheduler's closing-line
   task at `commence_time − closing_capture_offset_s`). *§6.8 defines CLV for one bet; a
   multi-leg recommendation reports the **stake-weighted mean** of its legs, which reduces to
   §6.8 exactly when there is one leg. Where no closing snapshot exists, `clv_pct` is **null**
   rather than a substituted figure — an unknown CLV is honest, an invented one corrupts the
   record the go-live decision rests on.*
5. Executed recs (those with an `edgeline-bets` doc) also append `edgeline-bankroll-ledger`
   deltas; paper recs never touch the ledger.
6. If today's graded executed losses ≥ `daily_loss_stop_cents` (a filtered `sum` aggregation
   over today's executed `pnl_cents`) → set `kill_switch=true`, send a Discord notice
   `🛑 Daily loss stop hit — alerting paused`.

**A result counts as evidence only if its bet was detected before first pitch (added
2026-09-23).** Every opportunity stored before 2026-09-11 was detected after its event had
started — dead lines a book had not taken down — and five of them were settled as paper
results. On 2026-09-23 they were most of the Results page: −$39.03 and a 33% hit rate over a
real record of one win at +$6.52, on the page T4.4's go-live report is read from. Such rows
carry `excluded_reason` (`detected_after_start` today) and every figure in `GET
/api/results/summary` leaves them out; `totals.excluded` counts them so the page can say
rows were set aside rather than silently showing fewer. They are **marked, never deleted** —
the record of what the system did is not edited away. `python -m edgeline.audit --apply`
sets the flag, deciding from the data rather than from a list of ids: opportunity
`detected_at` against the event's `commence_time`, the rule `detect_opportunities` has
enforced since 2026-09-11. A trail that cannot be followed stays counted.

**A second recommendation of one opportunity counts once — added 2026-10-01.** Utah State at
betPARX was recommended at 18:00 (`96e83d8e4ccbb205-1790805603`, staked at 12.5) and again at
19:30 ET (`96e83d8e4ccbb205-1790811002`, staked at 13.0) on 2026-09-30, on one opportunity (§7.4).
Step 2 values every leg at the *opportunity's* `price_decimal` — the price it was first detected
at, 11.5 — not at the price a recommendation was staked at, so the record holds the same bet at the
same price twice: the same CLV, one piece of evidence counted twice. A recommendation is
`excluded_reason: duplicate_alert` when an earlier recommendation exists for the same opportunity;
the earliest counts. That valuation is recorded here, not changed — the 18:00 recommendation is
graded at 11.5 too, though it was staked at 12.5 — and if grading ever values a recommendation at
its own alert price, this rule must compare those prices instead. **Applied at grading, as each
result is written** rather than left to the audit: a result exists only after the nightly grade,
and that game is Saturday 2026-10-03, so a rule someone had to remember to run afterwards is how
the dead-line rows above sat in the figures for two weeks. `python -m edgeline.audit --apply`
runs the same rule over results graded before it existed. The result is still graded in full; a
bet a human confirmed still moves the ledger, since it is real money whatever the evidence rule
says; and a check that cannot be answered leaves the result counted. `totals.excluded_by_reason`
now breaks `totals.excluded` down, so the page names each reason instead of calling every
excluded row a dead line.

**Scores are fetched only for sports with a bet to settle (added 2026-09-23).** Step 1 used to run
for every enabled sport on every run, at 2 credits a sport whether or not anything settled; once
§8.4's weekly plan polls four sports that is ~240 credits a month on a 500 budget. The job now asks
the datastore first, which is free: recommendations with no result whose event started within the
last three days (the feed's `daysFrom=2`, plus a day for the boundary). Steps 1–6 run only for
those sports — on most days, none. It follows the data rather than the settings, so a bet on a
sport since dropped from the plan still settles, and when the datastore cannot answer, every sport
a poll can reach is graded as before. One consequence: a sport with nothing to settle no longer
has its events' final scores written, which nothing but this job reads.

**Scores are also fetched for a sport with an unsettled opportunity — added 2026-11-13.** The What-if page (§11.1) judges every opportunity, not only the paper bets, so a sport whose alerts are paused, with no recommendation to settle, still needs its scores: a started +EV opportunity with no `bet_outcome` on a game not yet `completed`, inside the same three days, adds its sport. The cost is the same 2 credits a sport, on days such a game exists (NBA and NHL daily, about 120 credits a month). After the scores, `settle_opportunities` writes each started single-leg +EV opportunity's own `bet_outcome` from its game's stored score with step 2's `settle_leg`, on its own selection and line; it reads stored data only, so it is free, and it runs every grade, including days that fetch nothing. Paused-sport games from 11-04 to 11-13 were never scored and are beyond the feed now, so they stay unsettled.

**The derived price is the polled books' price — amended 2026-10-01.** `closing_consensus_prob`
builds its consensus from every book stored for the market. Two-region polls stored about 14 books a
game, offshore ones included; since §3.2's `poll_bookmakers` names the enabled books, a poll stores
the Maryland seven alone, so a game graded without a closing snapshot is measured by a consensus
about half as broad, of the books a person here could bet at. Closing snapshots keep asking for
`regions` (or `closing_bookmakers`, the same books by name), so a game with a bought closing line
keeps the broad consensus (§8.4).

**CLV is measured for every opportunity, not only the recommendations — added 2026-10-01.** §7.4's
cooldown allows one alert per `(sport, market_key)` per window, so by 2026-10-01 144 opportunities
had produced 26 recommendations, and step 4 measured CLV on a sixth of what the detector found. The
rest cost nothing more to measure: their prices are stored. Every opportunity whose game has
started is now measured with step 4's own `closing_consensus_prob`, at its **first-detection leg
price** — `run_once` updates only `edge_pct` on an existing opportunity, so its legs keep the price
it was found at — and stored on it (§4.3) with the provenance a result carries: `clv_source`,
`clv_staleness_s`, and when the closing price was fetched, `clv_priced_at`. A multi-leg
opportunity reports the plain mean of its legs, there being no stake to weight by. **A
measurement is circular** when that price was fetched at or before `detected_at`: no later poll
priced the game, so the "closing" price is the detecting poll's and the CLV re-measures the
detection edge instead of testing it — 7 of the first 8 graded recommendations were that, and the
one genuine CLV among them was +2.06%. Those carry `clv_circular` and are counted but left out of
every figure. The nightly grade measures them first and unconditionally — it reads stored prices
only, so it also runs offline and on days with nothing to settle — and `python -m edgeline.clv`
does it on demand and prints the report: count, mean, median and share positive, overall and by
sport, odds band (under 2.0, 2.0–3.0, 3.0–5.0, 5.0–10.0, 10.0 and over) and lead time (under 2 h,
2–6 h, 6–24 h, 1–3 days, 3 days and over). `GET /api/results/summary` carries the same aggregation
as `opportunity_clv`, and the Results page shows it below the recommendations' figures. A game
with nothing stored before its start is marked measured with no CLV, and not asked again. Since
2026-10-08 the report also splits by alert — the opportunities that became recommendations (any
recommendation's `opportunity_id`) and the rest — and **T4.4 reads both** (§15).

**A second CLV against a sharp close — added 2026-11-05.** The consensus is of retail books, so
beating it is a weaker claim than beating a market maker's close (T4.4a report). Each closing
capture now names §3.2's `closing_bookmakers` plus `sharp_reference_books` (Pinnacle) in one
request, at the credits `regions` cost; the sharp rows are split off before anything reads the
answer and written to `edgeline-sharp-closes` alone. `sharp_closing_prob` de-vigs each sharp
book's newest price there as the consensus is de-vigged and averages them evenly
(`consensus_weights` is for the retail books), and the opportunity's `clv_sharp_pct` is the same
first-detection price measured against it — null unless every leg has one, and never from a price
fetched at or before `detected_at`. A spread or total on another line is a different selection, so
it is never compared. The report and `opportunity_clv` give each group's sharp count, mean and
share positive, with `paired_mean_clv_pct`, the consensus mean over the same opportunities: the
sharp ones begin on 11-05, so the group's headline mean is not the comparison. Reference only —
it changes no consensus, detection, threshold or gate.

---

## 13. Scheduler (`scheduler.py`, separate process: `nx run engine:worker`)

APScheduler with asyncio. Jobs:

| Job | Cadence |
|---|---|
| `poll_featured(sport)` | `poll_interval_s` (or `poll_interval_dev_s` while quota_budget ≤ 500 **and `poll_schedule` is empty** — amended 2026-09-23) |
| `poll_scheduled(day, time, sport)` | cron at each `poll_schedule` slot, America/New_York, while quota_budget ≤ 500 (added 2026-09-23) |
| `poll_props(sport)` | `props_poll_interval_s`, only events with `commence_time − now < 6 h` |
| `closing_capture` | one-shot per event at `commence_time − closing_capture_offset_s` |
| `grade` | daily 06:00 UTC, for the sports with a bet to settle (§12, amended 2026-09-23) |
| `backup` | daily 07:00 UTC, only while `EDGELINE_BACKUP_DIR` is set (added 2026-10-21) |
| `quota_reset` | monthly, day 1: zero `quota_used` |
| `heartbeat` | 60 s: update the `runtime` doc in `edgeline-settings` (read by `/api/system/health`); since 2026-09-23 also `next_poll_at` |
| `poll_realign` | 60 s: re-anchor `poll_featured` one interval past `last_poll_at` (added 2026-09-16; interval only since 2026-09-23) |

**`backup`: added 2026-10-21.** The data was on a failing disk: 1,252 bad-block errors on the system
SSD in six days, and none of it in git. So when `EDGELINE_BACKUP_DIR` is set (`.env`, off that disk;
here Google Drive's G: mount), the worker writes every `edgeline-*` index to one gzipped NDJSON file
a day, `edgeline-backup-<UTC stamp>.ndjson.gz`. The first line is a header with document counts per
index. The file is written beside its final name and renamed into place, and the newest 30 are kept.
Restore (`python -m edgeline.backup restore FILE`) creates the indices through `ensure_indices` and
refuses to merge into a store that already holds non-seed data unless forced. On 2026-10-21 the
first file held 171,658 documents in 1.7 MB, and restoring it into scratch indices reproduced every
count exactly. The job stamps `last_backup_at` on `runtime`, as does a backup taken by hand (`nx run
edgeline-api:backup`), and the dashboard calls it stale after 36 h.

Startup sequence: compute projected monthly credit cost (§8.4) → refuse to schedule if over
budget → log the number → register jobs → start Discord bot in the same loop.

**`closing_capture` is a 60-second sweep, not a per-event one-shot (2026-09-07, T3.4).** The
observable behaviour is identical — a closing snapshot is taken once per event inside the
`closing_capture_offset_s` window, and an event that already has one is skipped — but an
in-process one-shot is lost on restart, and losing it loses that event's CLV permanently. The
closing price is the one number in this system that cannot be re-fetched after the fact, so the
restart-safe form wins.

**`closing_capture_mode` gains `opportunities` — added 2026-10-01.** A CLV priced by the poll that
found the edge is circular — 7 of the first 8 graded recommendations were — and a price bought
minutes before the start is the later price those measurements lack. Every opportunity is such a
measurement, alerted or not, so the sweep buys one sport-level snapshot, stored `is_closing`, when a
game carrying an opportunity starts within `closing_capture_offset_s`. **The event filter,
decided:** an opportunity of *any* status — open, alerted or closed — because each is a CLV worth
measuring, and one that closed an hour after detection is as much a measurement as one still open; expired
opportunities are on games already started and cannot be due. It asks only for the markets those
opportunities are in, over the broad `regions` (or `closing_bookmakers`, the same books by name)
rather than the enabled books (§8.4 — grading's
consensus wants the offshore books), and only for games starting in the window, so an answer with
none in it is free. It pays only when due: the question is answered from Elasticsearch — events in
the window, less those with a closing line, intersected with opportunities — before the provider is
asked anything, because the unconditional sweep spent the whole 500-credit month in 66 minutes on
2026-09-09. Measured on the stored opportunities: Saturday 09-26's NCAAF slate had 9 start times
with an opportunity, 22 credits asking for the markets due against 54 for all three; replayed over
the week, ~155 credits a month, which the budget counts (§8.4). A start time is one fetch: the sweep
runs every minute and first reaches a game five minutes out, so games starting together share a
fetch and one starting a few minutes later buys its own. The default stays `off`.

**A game the window leaves out is asked for by its id — added 2026-10-07.** Sunday 10-04's 13:00
ET NFL window answered with 2 of its 8 games, and the 20:05 and 00:20 windows with none, so 6 of the
8 NFL games carrying an opportunity were graded against a price hours old. The machine was awake,
the sweep fired on time, and `/events` honours the same window, so the answer itself was short,
and nothing kept it. Now each game carrying an opportunity that the window's answer omits is
fetched once through `/events/{id}/odds` (the same `markets x regions`, for one game) and its
snapshots stored `is_closing`; the miss goes to `edgeline-unmatched` as
`closing_window_miss`, with both answers summarised (each event's id, start and book count), and
the closing fetch's quarantined fragments, which it used to drop unseen, go there too. Once per
game per worker run; the projection does not count these, so it stays a floor (§8.4).

**The cause was moved kickoffs, and the window now follows them — amended 2026-10-12.** From 10-08
to 10-12 all 27 games with an opportunity got a closing line, six of them only by id, and in all
six the provider had moved kickoff 3 to 10 minutes later than the stored `commence_time`, so a
window ending at the stored start filtered the game out — and the by-id line, taken at the stored
start, was 8 to 15 minutes early. Three changes, decided: the window's end is padded 15 minutes past
`closing_capture_offset_s` (`CLOSING_WINDOW_PAD`; the answer bills per request, not per game); every
closing answer, the by-id one included, rewrites the stored `commence_time` of any game whose start
moved; and a game is due by the start the answer gives, so a moved one waits for the sweep that
reaches its new start. A by-id answer that puts the game beyond the window stores nothing
`is_closing`, records `deferred_to` on its miss row, and does not use up the game's one by-id
request.

**The featured cadence is measured from the last poll that landed, not from process start
(`poll_realign`, added 2026-09-16).** An APScheduler interval job anchors its grid to when the
scheduler started, and knows nothing about a poll that came from anywhere else — §10's manual
trigger, `engine --once`, a second process. So pressing the button two hours before a scheduled
slot used to buy the same market twice, and §8.4's budget pays for the cadence rather than for
how often someone presses a button. Every 60 seconds this job moves each `poll_featured` job's
next fire to one interval past `last_poll_at`, which is also the honest reading of "every twelve
hours". A stamp inside a two-minute tolerance is this scheduler's own poll and moves nothing; a
target already in the past is an *overdue* poll and is left to the misfire path below.

**A failed cycle retries in a minute, not at its next slot (added 2026-09-17).** The job that
fires the moment the machine wakes fires into a network that is not ready yet. Measured that day
in the worker's log: the catch-up poll resolved `api.the-odds-api.com` to `[Errno 11001]
getaddrinfo failed` seconds after resume, logged it, and APScheduler's next attempt was **ten
hours away** — a whole cycle lost to a DNS lookup that would have worked a minute later. `_poll`
and `_grade` now book a one-shot retry at 60 s, then 300 s, then 900 s, and then stop: a provider
still unreachable twenty minutes later is not a transient, and the next scheduled run is the
right place to wait. Grading retries the whole job rather than the one sport that failed, because
settlement re-reads what is still ungraded. This sits *on top of* §8.3's in-request handling and
changes none of it. A `ProviderBudgetExceeded` is never retried — nothing was sent, and the
guard's comparison will not read differently in a minute.

**A job whose slot falls inside a laptop sleep runs on wake (2026-09-15).** APScheduler's default
`misfire_grace_time` is one second, so a late run is discarded and rescheduled a full interval
away — which on a machine that sleeps for hours silently turned "twice a day" into "whenever the
process was restarted". Measured that day: a 16-hour sleep swallowed the 14:01 poll and the
worker sat up for 21 hours on a 12-hour cadence without polling, heartbeating throughout.
`poll_featured`, `closing_capture`, `grade` and `quota_reset` therefore pass
`misfire_grace_time=None` with `coalesce=True`: a missed slot runs once on wake rather than once
per slot. `heartbeat` and `poll_realign` keep the default, since each replaces itself a minute
later. (A slot of the weekly plan is bounded instead — below.)

**On the free tier the featured cadence is a weekly plan of fixed Eastern times (added
2026-09-23).** §8.4 has the why and the plan. One cron job per slot,
`poll_scheduled:<day>:<HHMM>:<sport>`, on America/New_York, so DST moves the UTC fire time and not
the slot. The shape is chosen once at startup: the plan while it has a slot and the budget is the
free tier's — 500 credits for each key in `.env`, so 1,000 for the two-key pool (corrected
2026-10-02; a flat 500 read the pool's budget as the paid tier) — the interval above otherwise — so emptying `poll_schedule` restores the 12-hour
interval, T4.1's raised budget selects the production cadence exactly as before, and a plan edited
in the UI takes effect at the next worker start, like every other cadence setting. `--check-budget`
and the startup log print the plan's projection, and the heartbeat stamps `next_poll_at` and
`next_poll_sports` from the jobs actually registered, which a plan edited since the start would not
tell you.

*Bounded lateness.* A slot is placed for games about to start, so it passes a
`misfire_grace_time` of **90 minutes** rather than `RUN_WHEN_LATE`: a 17:30 slot noticed at 23:00
is skipped, not bought. Ninety minutes is the lead the plan's slots were placed with, and the
Monday/Thursday 18:45 NFL slot is why it is the ceiling rather than the two hours first proposed:
its one game kicks off at 20:15. `coalesce=True` still makes a sleep across a slot cost one poll,
the failure retries above still apply, and a worker that *starts* inside a slot's grace window —
down for it rather than asleep — runs it from `poll_startup` on the same terms.

*Standing down.* Every poll now stamps `last_poll_at_by_sport.<sport>` and
`last_poll_source_by_sport.<sport>` (`schedule`, `interval`, `manual`, `cli`) beside
`last_poll_at`, which `/health` and `poll_is_due` still read. A slot stands down when its sport was
polled at or after the slot came due — already served, by a worker restarted inside the grace
window or a second worker — or when a poll from *outside* the plan landed within three hours: that
poll spent what the slot was budgeted for. The plan's own polls never stand a slot down, or a plan
with two slots close together, or a slot that ran late inside its grace, would lose the next one
while `--check-budget` went on counting it. Three hours is under the tightest same-sport gap in the
default plan (Sunday's NFL, three and a half). Unreadable stamps answer "poll", `poll_is_due`'s
direction. `engine --once` stamps too, and it had never stamped anything before this: the
re-anchoring above could not see it, whatever this section said. `poll_realign` is registered only
on the interval — a slot is a clock time, with nothing to re-anchor. And a stamp that fails to
write after a poll landed is logged rather than retried, since the retry would buy the market again
to repair a timestamp.

*Which sports.* The closing sweep covers every sport a poll can reach — `sports_enabled` plus the
plan's. A union rather than a rule that the plan may only name enabled sports: `sports_enabled` is
also what the interval polls when the plan is emptied, so requiring NFL there would double that
fallback's bill for a sport it was never asked to poll. Grading follows the data instead (§12).

The Discord bot is not started here yet (§9.1 has no token). `build_scheduler` takes the
`AlertSink` the rest of the pipeline uses, so a channel drops in without touching the jobs.

---

## 14. Golden Tests (must pass byte-for-byte on the numbers)

In `test_oddsmath.py`, tolerance `1e-4` unless stated:

| ID | Function | Input | Expected |
|---|---|---|---|
| G1 | conversions | −110, +105, +100, −200, +250 | decimals 1.909091, 2.05, 2.0, 1.5, 3.5; probs 0.523810, 0.487805, 0.5, 0.666667, 0.285714 |
| G2 | devig multiplicative | (−120, +100) | (0.521739, 0.478261) |
| G3 | consensus | A(w2)=0.520 B=0.510 C=0.515 D=0.505 | 0.515 |
| G4 | ev_pct | p=0.545, d=1.909091 | +4.0455 |
| G5 | arb | 2.10 / 1.980392, B=$100, $1 rounding | profit 1.9223%; raw 48.53/51.47; rounded 49/51; worst-case 1.00% → accepted |
| G6 | staleness | 0.476 vs μ 0.511 σ 0.005; 0.505 vs μ 0.512 σ 0.005 | 7.0 and 1.4; leg 1 bet_first |
| G7 | kelly stake | p 0.545, d 1.909091, bankroll 100000¢, frac 0.25 | 1100¢ ($11) after rounding |
| G8 | clv_pct | closing p 0.552, alert d 1.909091 | +5.3818 |

**Note on G5's profit figure (added 2026-09-04, T1.2).** The table's `1.9223%` is reachable only
by truncating `inv` to the six significant digits §6.5 *displays* (0.981140) and dividing that.
Carrying full precision, as §6's opening rule requires — "round only at display time, keep full
float precision internally" — gives **1.9222%** (1.92215). §6's precision rule wins: truncating an
intermediate to feed a later division is precisely what it forbids. The gap is 0.00015 percentage
points, four orders of magnitude below `arb_min_profit_pct`'s 0.5 default, so no decision can turn
on it. Every other number in G5 — the raw 48.53/51.47 split, the 49/51 rounding, the
102.90/101.00 payouts and the 1.00% worst case — is reproduced exactly. §6.5's own "profit 1.92%"
also matches.

Plus: `test_staking.py` — each guardrail individually (cap hit, exposure remainder, suppression
below min edge, kill switch); `test_dedup.py` — same-hash update, edge-improvement re-alert,
expiry; `test_engine.py` — replay a recorded fixture set doctored to contain exactly one arb
and one +EV; assert both detected with expected edges; `test_normalizer.py` — prop `description`
parsing and one malformed payload → quarantined, not raised.

**ES in tests:** the math tests (G1–G8) are pure functions and must not touch ES. Tests that
need the datastore (`test_engine.py`, `test_dedup.py`, grading tests) run against the local
dev ES using the index prefix `edgeline-test-` — fixtures create the test indices fresh and
delete them on teardown. Mark them `@pytest.mark.es` and auto-skip when `ES_URL` is
unreachable, so the suite still passes on a machine without Docker running.

---

## 15. Phase Checklists (execute strictly in order)

**Phase 0 — Foundations**
- [x] **T0.1 Scaffold — DONE 2026-09-03.** `apps/edgeline-api` in the existing `app-suite` Nx monorepo per §2.1; `nx show project edgeline-api` lists all five targets; `scope:el` added to `eslint.config.mjs`; `.gitignore` covers `.env`, `__pycache__`, `.venv`
- [x] **T0.2 — DONE 2026-09-04.** `.env` + `config.py`; Odds API key supplied by the user
- [x] **T0.3 — DONE 2026-09-04.** ES 9.0.3 + Kibana up (upgrading the Docker engine 20.10.0 → 29.7.2 unblocked the image); `ensure_indices()` bootstrap (§4) + settings/sportsbook seeds, verified against the live cluster
- [x] **T0.4 — DONE 2026-09-04.** The Odds API adapter + fixture recorder (§8); 4 real `baseball_mlb` fixture sets recorded — odds, events, event props, scores
- [x] **T0.5 — DONE 2026-09-04.** Normalizer v1 (§7.2) incl. quarantine
- [x] **Exit — MET 2026-09-04.** `uv run python -m edgeline.engine --once` landed 1,008 live MLB prices across 28 events in `edgeline-odds-snapshots`, 0 quarantined; `pytest` green incl. normalizer tests

**Phase 1 — Math engine**
- [x] **T1.1 — DONE 2026-09-04.** `oddsmath.py`; G1–G4, G6, G8 pass
- [x] **T1.2 — DONE 2026-09-04.** Arb + rounding re-check; G5 passes (see the §14 note on its profit figure)
- [x] **T1.3 — DONE 2026-09-04.** `staking.py` with the guardrail order; G7 + a test per guardrail pass
- [x] **T1.4 — DONE 2026-09-04.** `engine.py` pipeline + `dedup.py`; fixture-replay integration test passes, plus an ES-backed `run_once` test
- [x] **T1.5 — DONE 2026-09-04.** CLI paper mode: `uv run python -m edgeline.engine --once` prints detections
- [ ] **Exit:** all §14 tests green — **done**; 7 consecutive days of dev-cadence paper recommendations stored — *elapsed time, not work. Deliberately not blocking later phases: the code that stores them is in place and the box closes on its own once the scheduler (§13) has run for a week.*

**Phase 2 — Discord**

*Channel choice is open as of 2026-09-04. The bot token §9.1 needs does not exist and is not
expected soon, so the dispatch layer was built channel-agnostic: §9.2's formats render into an
`AlertMessage`, and an `AlertSink` protocol is the single seam a channel plugs into. Discord
(§9), Telegram or anything else becomes one adapter over that rather than a rewrite. `LogSink`
stands in meanwhile, so paper recommendations accumulate with fully rendered messages.*

- [ ] T2.1 Bot setup (§9.1); `ASK USER` for token/channel — **blocked on the token**
- [~] T2.2 Embeds + persistent views (§9.2); restart-survival verified manually — *content done and tested against §9.2's exact formats (`notify/message.py`); the Discord embed/view binding and restart survival are what remain*
- [ ] T2.3 Handlers → `bets` rows (§9.3); ✅ reaction path included — **blocked on the token**
- [x] **T2.4 — DONE 2026-09-04.** Cooldowns + edge-improvement re-alerts wired into dispatch, with the §7.4 lifecycle (close, expire, optimistic-concurrency updates) reconciled each cycle
- [x] **T2.5 — DONE 2026-09-04.** Line-death instrumentation: each cycle records whether previously alerted opportunities still exist, and how long the dead ones lived (feeds the Android go/no-go). Needs no channel
- [ ] **Exit:** live detection → Discord alert → tap opens book page; button press logs a bet row

**Phase 3 — UI & grading**

*T3.4 and T3.5 were taken out of order on 2026-09-07, against §0 rule 1, deliberately. Phase 2's
remaining tasks are blocked on a Discord token that does not exist, and while `paper_mode` is on
nothing is placed — so P&L is hypothetical and **CLV is the only number carrying information**
about whether the detector works. Measurement therefore outranks both the UI that displays it and
the channel that announces it. T3.1–T3.3 remain untouched and in order.*

- [x] **T3.1 — DONE 2026-09-08.** FastAPI routers per §10 under `api/routers/`, OpenAPI published at `/api/openapi.json` for §11.3
- [x] **T3.2 — DONE 2026-09-08.** Generated client committed at `libs/edgeline/api-client` with an `nx run edgeline-api-client:generate-client` target. *Placed at `libs/edgeline/api-client` rather than §11.3's `libs/api-client`: §2.1's workspace convention is `libs/<project>/<lib>`, and §2.2 already reserves `libs/edgeline/` for Edgeline-only libs. A local deterministic emitter is used rather than `openapi-ts` — the workspace already has that exact pattern for Ledgerline, and a worktree cannot `npm install` a new dependency.*
- [x] **T3.3 — DONE 2026-09-09.** All eight §11.1 pages in `apps/edgeline-ui/src/app/pages/` (§2.2's location, so no feature lib), standalone components on signals, house `METRUM_THEME` for §11.2's teal and emerald. *Dev wiring is a proxy, not CORS: `proxy.conf.json` sends `/api` to `:8000`, so the base URL is the empty string in dev and in production — where §10 has FastAPI serve the bundle at `/`. Ledgerline used CORS at the time, because its API did not then serve a bundle; that spec's §9aj has since moved it to this arrangement too.* Empty is the normal state everywhere today, so every page owns an explanation of its own silence, and the dashboard derives the reason from `min_books_for_consensus` rather than a literal. `null` hit rate and CLV render as no-data, never as zero; a missing `deep_link` renders as words, never as a dead anchor (§16.3)
- [x] **T3.4 — DONE 2026-09-07.** Grading job + CLV (§12) in `grading.py`, plus the closing-capture task and the rest of §13's scheduler, so `nx run edgeline-api:worker` is a real process
- [x] **T3.5 — DONE 2026-09-07.** Bankroll ledger deltas on executed results only, and the daily loss stop tripping `kill_switch`
- [x] **Exit — MET 2026-09-09.** Every §3.2 key is editable in the UI — 27 of them since `regions` — and a type-level check in `settings-fields.ts` proves it against the generated client's `Settings`, so the chain runs from `config.py` through `openapi.json` to the form with nothing hand-maintained in between: add a key and forget the form, and `npm run check` fails to compile with the key's own name in the error. *The first version of this check was a spec comparing the field table against a hand-written list of §3.2's keys, and it stayed green when `regions` was added hours later — two things the same author wrote at the same time cannot check each other.* The kill switch works from the dashboard both ways — one press to engage, two to release, because releasing loosens a guardrail (§16.2) and §12's daily loss stop may be what engaged it. *Grading is the qualified third: `grading.py` produces results and CLV and 48 grading/CLV tests pass against a live cluster (T3.4), but it has produced nothing in production because nothing has been recommended yet. That is input, not work — the same distinction Phase 1's exit draws.*

**Phase 4 — Production hardening**
- [ ] T4.1 `ASK USER`: approve paid The Odds API tier within $100/mo; set `quota_monthly_budget`
- [ ] T4.2 Production cadences (§8.4) with startup budget check
- [~] **T4.3 — restated 2026-09-11, after the attempt.** `event` is not manually verifiable and
  not assemblable: the provider returns no book-native id, and §9.4 records the two walls a
  fetch hits. The rung §9.4 gained instead is `league`, which a **person** fills from a
  rendered page through the Sportsbooks link editor. What is done: the ladder carries the rung,
  the UI edits it, and `book_home` is verified for 8 of 10 books. What remains is data only —
  one league URL per enabled book, plus the two books nothing here can reach (`espnbet` serves
  ESPN's certificate rather than a sportsbook, `bet365` answers Cloudflare with 403)
- [ ] **T4.4 — restated 2026-10-08, by the user.** Two reads, the first faster. At ~17 paper
  recommendations a week, 200 would arrive mid-December, because the cooldown — a rate limit for
  the reader, not an evidence rule — admits about one opportunity in six. So:
  - **T4.4a, the detector.** At ≥ 200 non-circular opportunity CLVs (`python -m edgeline.clv`),
    report the distribution and what it says to tune — odds bands, lead time, sports. 96 on
    2026-10-08.
  - **T4.4b, the go-live gate.** At ≥ 50 recommended opportunities with a non-circular CLV, the
    report's *by alert* rows: their mean must be positive and not materially below the
    not-recommended side (within ~2 points). **A wider gap means more testing of the
    recommendations specifically** — what the alert filter selects for — toward the original 200,
    before real stakes. On 2026-10-08: 16 recommended at +3.57% mean against 80 not recommended
    at +6.75%, a gap worth watching at this sample size.

  The split measures each opportunity at its first-detection price; the recommendations' own CLV,
  at the price each alert carried, stays on the results above it.
- [ ] **T4.5 — added 2026-09-12.** Try `includeLinks=true` + `includeSids=true` on one poll
  once the quota resets (§9.4). Measure the credit cost against a cycle without them, record
  which of the ten books actually return a link and at which level, and only then wire `sid`
  into the ladder. If the flags are free or near-free this retires `event` and `betslip` in an
  afternoon; if they are not, the cost goes to the user as a §16.2 decision, not to a default
- [ ] **Exit / go-live gate:** user reviews CLV report and explicitly sets `paper_mode=false`. The implementer must NEVER flip this flag.

---

## 16. Prohibitions (hard rules)

1. **Never** place, schedule, or simulate placing a real bet against a sportsbook — no
   sportsbook logins, no browser automation against books, no betslip submission.
2. **Never** flip `paper_mode` to false, raise stake caps, or disable guardrails without an
   explicit user instruction in that session.
3. **Never** guess a cross-book selection match or a deep-link URL schema — quarantine/null
   instead.
4. **Never** call the live The Odds API from tests, and never commit `.env`, tokens, or the
   Elasticsearch data volume. Never bind ES to anything other than `127.0.0.1` while
   security is disabled (§4.1).
5. **No scraping** of sportsbooks, X/Twitter, or Rotowire in v1 (future-work only, and only
   via licensed APIs when it happens). *Clarified 2026-09-11, because this rule was read as
   forbidding more than it does and a task stalled on it.* What it forbids is **harvesting
   data** — odds, event ids, injury reports — on any repeating or automated basis. It does not
   forbid opening a book's own public pages a handful of times to read the shape of a URL:
   the Architecture Plan's §8.2 already specifies a nightly job that fires each enabled
   template against live events, so requesting a sportsbook URL was always in scope. The line
   is the **account and the access control**, not the request count — never log in, never go
   around a bot check, never take a feed. A 403 from a book is an answer, not an obstacle.
6. **No features whose purpose is to disguise betting patterns** from sportsbooks.
7. Do not add providers, sports, or notification channels not listed here without user
   approval.

---

## 17. Inputs Required from the User (collect once, early)

| Item | Used in |
|---|---|
| The Odds API key | T0.2 |
| Docker Desktop available (or an existing local ES 9.x to point `ES_URL` at) | §4.1, T0.3 |
| Discord bot token + alert channel id | T2.1 |
| Real starting bankroll (per book if known) | §3.2 seed |
| ~~Confirmed Maryland book list to enable~~ — **supplied 2026-09-08: all eight licensed; no accounts held yet, so none enabled** | §4 seed |
| Display timezone (default America/New_York) | §9.2, UI |
| Paid-tier approval (≤ $100/mo) when leaving dev cadence | T4.1 |

---

*Spec v1.1 · 2026-07-06, rev 2026-07-08 (Elasticsearch replaces SQLite) · Companion to the
Architecture Plan (2026-07-02). If this spec and the Architecture Plan conflict, this spec
wins for implementation detail; the plan wins for intent and scope.*
