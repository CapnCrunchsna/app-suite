# edgeline-api

> **Parked 2026-12-15.** The user called it after five months of paper betting. Football's detector
> beat the closing line only modestly, too few bets came through once college football ended, and
> at this bankroll the edge was worth a few dollars a week (`docs/edgeline-redesign-plan.md`).
> Nothing runs: the worker, the API, the "Edgeline watchdog" task and the Elasticsearch container
> were all stopped. The data is kept in the `edgeline-api_esdata` Docker volume, with a final
> backup in `G:/My Drive/Edgeline backups` (270,197 documents).
>
> **To bring it back:** start Docker Desktop, then run `node tools/edgeline-up.mjs` from
> `app-suite`. For the watchdog too, run `tools/install-edgeline-watchdog.ps1`. A new Odds API
> month needs nothing special: the month-rollover fix of 2026-12-09 handles it.

The Edgeline engine: odds ingest, +EV/arbitrage detection, staking, and Discord alerting.
FastAPI serves the JSON API; a second process (`worker`) runs the polling, closing-line and
grading jobs.

**The governing document is the Edgeline implementation spec**, at
[`../../docs/edgeline-spec.md`](../../docs/edgeline-spec.md) — in this repo, so it versions with
the code it governs and lands in the same commit. It is normative — the golden test numbers in
§14 and the prohibitions in §16 are not suggestions. The non-negotiable one: **this system
recommends bets and never places them.** The architecture plan
(`../../../artifacts/plans/sports-betting-intel-system-plan.md`) stays a workspace artifact: it
informs the code without versioning against it.

## Toolchain

| Need | Why | State on this machine (2026-09-04) |
| --- | --- | --- |
| Python 3.14 | Fixed decision, spec §1 | ✅ 3.14.7 via `winget install Python.Python.3.14` |
| [uv](https://docs.astral.sh/uv/) | Dependency + interpreter management; every Nx target shells through it | ✅ 0.12.9 via `winget install astral-sh.uv` |
| Docker (working daemon) | Runs the single-node Elasticsearch in `docker-compose.yml` | ✅ Docker Desktop 4.89.0, engine 29.7.2 |
| Elasticsearch 9.x | The datastore (spec §4) | ✅ 9.0.3, cluster green; Kibana available on :5601 |

The toolchain is complete. `uv sync` resolves 50 packages against 3.14.7 with `uv.lock`
committed, and `nx run edgeline-api:es-up` brings up a green Elasticsearch with Kibana.

**Two hard-won notes from getting Docker working on 2026-09-04**, kept because each cost real
time and either could recur on another machine here:

- **Never upgrade Docker Desktop in place from a very old build.** This machine sat at 3.0.0
  (Dec 2020). Every attempt to upgrade logged `Existing installation found: build=50684,
  version=3.0.0`, opened an "Installing Docker Desktop" window, and then sat at *zero CPU*
  indefinitely — surviving elevation, a reboot, and a WSL update. Uninstalling 3.0.0 first and
  installing 4.89.0 clean worked on the first attempt. Every `4294967291` (-5) exit code seen
  along the way was just the cancel from closing that hung window.
- **A small container is not a proxy for the real image.** Engine 20.10.0 denied the `clone3`
  syscall with `EPERM` instead of `ENOSYS`, which killed the ES 9 JVM in `pthread_create`
  (`Error occurred during initialization of VM`) — but `docker run --rm ubuntu:24.04 bash -c "…"`
  ran fine on that same engine, because `bash` forks via plain `clone`. Only Elasticsearch
  itself reproduced it. Docker fixed this in 20.10.10; engine 29.7.2 is far past it.

**When Docker Desktop will not start (2026-10-13).** After an unclean shutdown it failed with
`starting services: initializing Secrets Engine: listening on unix://…/docker-secrets-engine/engine.sock:
rename … engine.sock.stale: The file cannot be accessed by the system.` The socket file it left
behind is a dead Windows AF_UNIX reparse point. No process holds it, and nothing in user mode can
open, rename or delete it: `rm`, `del`, `rmdir /s`, `Remove-Item` and `fsutil reparsepoint` all
fail the same way. **Its parent folder can be renamed**, though, and Docker recreates the folder on
the next start:

```bash
node -e "const d=process.env.LOCALAPPDATA+'/docker-secrets-engine'; require('fs').renameSync(d, d+'.stale-'+Date.now())"
```

Then start Docker Desktop again. **It recurs on every shutdown, and a reboot does not clear it**:
on 2026-10-14 the restart left a fourth one, and the folders moved aside on 10-10 and 10-13 still
can't be deleted. So `es-up` now does this itself (`tools/docker-up.mjs`, workspace-level so this Python app has no JavaScript for Nx to infer an ESLint target over). With no daemon
answering, it gives a running Docker Desktop 90 s to finish starting. After that it kills it,
moves the folder aside if it holds a socket, and launches Docker Desktop. A live socket can't be
stat'ed either, so the file can't tell you whether it's dead; with no daemon and no Docker Desktop,
nothing is listening on it. While Elasticsearch is down, the API answers every route with a fast
`503 datastore_unavailable` and the UI shows the steps to bring it back. The API and the worker both
reconnect on their own once `es-up` has run.

**What kept killing it: the Claude desktop app's auto-update (2026-10-15).** The Claude app runs
every Code session inside a Windows job object that also contains `claude.exe` itself, and a
plain child process (`spawn`, `detached` included, and `cmd /c start`) stays in its parent's job.
When an update replaces the app, the job closes and everything a session had launched dies at
once: Docker Desktop, the API and worker consoles, and the Servers page. Docker's log, which
writes every 30 s, went silent 21 s before the Claude package install at 10-13 15:51 and 19 s
before the one at 10-15 08:24. Docker never gets a clean stop, which is also what leaves the dead
socket above. So `tools/docker-up.mjs`, and the workspace's `scripts/lib/servers.mjs` `start()`
behind the Servers page's Start button, now launch through WMI (`Win32_Process.Create`).
`IsProcessInJob` and the job's member list confirm the result sits outside the app's job, the
way anything started from Explorer does. The two other outages were Windows restarts (yours on
10-10, a Windows Update restart at 04:14 on 10-14); after one, nothing here restarts itself.

Nothing about that blocks engine work, and the suite stays honest with no datastore up: the math
is pure functions, the Odds API adapter is tested against recorded fixtures, and
`tests/conftest.py` skips `@pytest.mark.es` tests rather than failing them. Verified both ways on
2026-09-04 — **151 passed** with ES up, **149 passed / 2 skipped** with `ES_URL` pointed at a dead
port.

**Do not use uv's managed Python here.** `uv python install 3.14` downloads the interpreter and
then fails with "Missing expected target directory for Python minor version link", reproducibly,
`--reinstall` included. `pyproject.toml` pins `python-preference = "only-system"` so a plain
`uv sync` uses the winget interpreter and never re-enters that path.

## Bring-up

```bash
uv sync                        # creates .venv, resolves and writes uv.lock
cp .env.example .env           # then fill in ODDS_API_KEY (spec §17)
nx run edgeline-api:es-up      # single-node Elasticsearch on 127.0.0.1
nx run edgeline-api:test       # ES-backed tests skip themselves if ES is down
```

`.env` is gitignored, so a **git worktree does not inherit it** — copy it in from the main
checkout before running anything that needs the Odds API key.

**More than one Odds API key** (2026-10-01): put the others in `ODDS_API_KEYS`, comma-separated.
They are spent after `ODDS_API_KEY`, in order, as one pool — see Credits below.

**Elasticsearch comes back by itself** — `restart: unless-stopped` in `docker-compose.yml`
(§4.1, 2026-10-01). A laptop sleep that takes the Docker VM down used to leave the container
stopped: on 2026-09-29 it exited 255 at 23:26 with nothing in its own log and stayed down for 18
hours, and the next day's polls with it. A container created before that line picks the policy up
with `docker update --restart unless-stopped edgeline-es` (no restart needed), or from the next
`es-up`, which recreates it from the file; the data lives in the `esdata` volume either way.
`es-down` still stops it for good, because it removes the container rather than stopping it.

Kibana is the window into every index — there is no other admin UI, by design — but it is
**opt-in**: it costs about a gigabyte in the WSL VM and is rarely open, so `es-up` leaves it down.
`nx run edgeline-api:kibana-up` brings it up on <http://localhost:5601>, `kibana-down` stops it.

**A §3.2 default only applies to a datastore that has never been seeded.** §4.4 rule 1 writes the
settings document once at bootstrap and never overwrites it, so changing a default in `config.py`
leaves an existing install on the old value — silently, because both values are valid. That is
how the worker came to refuse to start on 2026-09-09 at 720 credits against a 500 budget: the
code had moved to a 12-hour dev interval when `us2` was added, and the seeded document was still
on 6 hours. Change a setting on a running install through the API, which validates it against
§3.2 and rewrites the document whole:

```bash
curl -X PUT http://127.0.0.1:8000/api/settings -H "Content-Type: application/json" -d "{\"poll_interval_dev_s\": 43200}"
```

`uv run python -m edgeline.scheduler --check-budget` prints what the **stored** settings cost, so
it is the fastest way to tell a stale document from a current one.

**A key the stored document does not carry at all is the exception** — it reads as its default.
That is how `poll_schedule` (2026-09-23) reaches an install seeded before it existed: the worker
runs the default weekly plan from its first start on the new code. Write it once through the API
anyway, so the plan is in the document rather than in the code and a later change to the default
cannot move it silently. An **empty patch** does exactly that — it changes nothing, and the route
stores the merged document whole, filling in every key the document lacked:

```bash
curl -X PUT http://127.0.0.1:8000/api/settings -H "Content-Type: application/json" -d "{}"
curl http://127.0.0.1:8000/api/settings
```

The second command should show `poll_schedule` with the plan's seven rows. Edit it from
Settings → Polling afterwards, not by hand.

## Nx targets

| Target | Command |
| --- | --- |
| `serve` | `uv run uvicorn edgeline.api.main:app --port 8000` |
| `worker` | `uv run python -m edgeline.scheduler` |
| `test` | `uv run pytest` |
| `es-up` / `es-down` | `node ../../tools/docker-up.mjs` (starts Docker Desktop if needed), then `docker compose up -d` / `down` |

**Stop the worker before running `npm run check`.** The suite and the worker share the one
single-node Elasticsearch on a 1 GB heap, and `_fresh_cluster` in `tests/test_engine.py` already
records what that cluster does under load: "index already exists" on a create that had just
checked, "no such index" mid-test, and a *different* test failing each run. Measured 2026-09-09 —
three `test_engine` failures with the worker up, each passing on its own, and the whole suite green
the moment the worker was stopped. The failures point at ES lifecycle code and look nothing like
the change under test, so this is worth knowing before debugging the wrong thing.

**A second `pytest` run does the same thing, and more directly — check for one before blaming
the worker.** `TEST_INDEX_PREFIX` in `tests/conftest.py` is a module constant with no env
override, so two runs against this machine's one Elasticsearch are creating and deleting the
*same* index names, not merely competing for heap. A worktree and the main checkout collide
exactly this way. Measured 2026-09-09 with **no worker running at all**: two `pytest.exe`
processes from the main checkout, `resource_already_exists_exception` on one run and
`index_not_found_exception` on the next, and 383 passed the moment they finished. Anyone who
reads only the paragraph above will stop a worker that is not running and still be red.

```bash
powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='python.exe'\" | ForEach-Object { '{0} :: {1}' -f $_.ProcessId, $_.CommandLine }"
```

Wait for it rather than killing it — it is usually another session's verification run, and the
suite is ninety seconds. `tests/test_api.py` already uses its own prefix and never
participates; giving the rest of the suite an env-overridable prefix would retire this whole
class and has not been done.

## Credits, and what actually spends them

Written down because three separate wrong guesses were made about this in one
session, each of which cost real credits or real time.

| Endpoint | Cost | Who calls it |
| --- | --- | --- |
| `/v4/sports` | **0** — free, and `x-requests-last: 0` confirms it | diagnostics only |
| `/v4/sports/{sport}/events` | **0** — every listed game with its start time | diagnostics only |
| `/v4/sports/{sport}/odds` | **markets × regions** (6 for `us,us2`), or **markets × ceil(named books / 10)** with `bookmakers=` (3 for the ten enabled books); **0 when the answer is empty** | `run_once` (named books), `capture_closing_lines` (regions) |
| `/v4/sports/{sport}/scores?daysFrom=` | **2** | `grading.grade` |

**An empty `/odds` answer is free** (measured 2026-09-23: `baseball_mlb_preseason`, inactive,
returned `[]` with `x-requests-last: 0`). So a weekly-plan slot for a sport with nothing listed
costs nothing — MLB slots left in after the World Series, say. Careful what "empty" means:
`basketball_wnba` had no games *upcoming* but three in play, returned them, and cost 1. **And the
NBA is not empty before its opener** (corrected 2026-09-29): `/events` lists its games as far out
as 12-25, so every NBA slot since 2026-09-23 has paid full price for them, and one recommended the
Christmas Day game 91 days before tip-off.

**Named books cost half, and a window makes an idle sport free (measured 2026-09-30, live).** An
NCAAF h2h `/odds` call naming the ten enabled books with `bookmakers=` cost **1 credit**; the same
call over `regions=us,us2` cost 2 — ten or fewer named books bill as one region. The same seven
Maryland books (ballybet, betmgm, betparx, betrivers, draftkings, espnbet, fanduel) came back on
all 65 events either way; williamhill_us, fanatics and bet365 are enabled and never returned. An
NBA call limited with `commenceTimeFrom`/`commenceTimeTo` to the next 24 hours returned 0 events
and cost 0. Since 2026-10-01 a featured poll does both (§3.2 `poll_bookmakers`, `poll_lookahead_h`
— 96 hours by default): the default plan is **180 credits a month instead of 360**, NBA slots are
free until the window reaches the 2026-10-20 opener, and nothing is recommended months out. Two
things follow. A poll stores prices from the named books only, so a game graded without a closing
snapshot gets a Maryland-only consensus where it used to include the offshore books two regions
returned; closing snapshots keep asking for `regions` (§12). And §7.4 no longer closes an
opportunity on a game beyond the window — the poll did not ask about it.

Two consequences that are not obvious from §8.4:

- **The §13 budget guard counts the polls and, since 2026-10-01, the closing checks — not
  grading.** `plan_budget` projects `(86400/interval) × markets × units × 30`, or on the
  weekly plan `polls a week × markets × units × 30/7` — units being the regions, or one per
  ten named books. The closing sweep's cost depends on how many start times have something
  due, so it is measured instead (`projected_closing_credits`): the sweep replayed over the
  last seven days' games at the current `closing_capture_mode`, ×30/7. It once reported a
  comfortable 360/500 while the real spend was about 6 credits a minute, from a sweep it did
  not count. Treat its number as a floor, not a bill.
- **`closing_capture_mode = opportunities` (2026-10-01)** buys a closing line for every game
  carrying an opportunity of any status, five minutes before it starts, in only those
  opportunities' markets and over the broad `regions`. On the week to 2026-10-01 that
  replayed to ~155 credits a month (`recommended` 180, `all` 1,466); Saturday 09-26's NCAAF
  slate alone had 9 start times with an opportunity, 22 credits for the markets due against
  54 for all three. It is what gives a detection days out a price from after it was found.
- **A game the window's answer leaves out is fetched by id, once (2026-10-07).** Sunday 10-04's
  13:00 ET NFL window came back with 2 of 8 games and the 20:05 and 00:20 windows with none, on
  an awake machine with the sweep on time. Each such game carrying an opportunity now gets one
  `/events/{id}/odds` request (`markets x regions`, ~2 credits), and the miss is kept in
  `edgeline-unmatched` as `closing_window_miss` with what both answers held. The projection does
  not count these. **The cause (2026-10-12) was kickoffs moved 3-10 minutes later than the stored
  start**, so the window now asks 15 minutes past the offset (free: billed per request), every
  closing answer refreshes the stored `commence_time`, and a moved game is captured five minutes
  before its real start. Expect the by-id requests to become rare.
- **Grading costs 2 credits a sport, but only when there is a bet to settle.** Until
  2026-09-23 every run fetched scores for every enabled sport — including the catch-up
  grade 15 seconds after each worker start — whatever there was to grade. With the
  weekly plan's four sports that would have been ~240 credits a month, so `_grade`
  now asks the datastore which sports have a recommendation on a started game with no
  result (`sports_awaiting_settlement`, free) and fetches scores for those alone.

**Two keys are one pool (2026-10-01).** With a second free-tier key in `ODDS_API_KEYS`, October is
1,000 credits. The adapter arms each key with a free `/sports` call at startup, spends key 1 until
the provider reports nothing left on it — or refuses it as spent, in which case the same request
goes to key 2 — and then key 2, and goes back to key 1 when a new month starts. Everything that
reads the quota reads the pool's sum: `providers.quota_used`, `/health`, the dashboard's meter and
the pace guard. **Raise `quota_monthly_budget` to 1000 once the second key is in `.env`** (Settings →
Polling), or the guard stops at the first key's 500; the Providers page keeps its own budget for
the meter, so set that to 1000 too. The weekly plan stays in effect at 1000: the free tier's line
is 500 credits per key in `.env` (corrected 2026-10-02 — a flat 500 read the raised budget as the
paid tier, swapped the plan for the 120 s interval, and `--check-budget` refused it at 64,800).
With the headroom, this install's plan adds five polls where edges live days out — NCAAF Thu/Fri
17:30 and Sat 14:00, NFL Fri/Sat 17:30 — for 19 a week, 245 credits plus ~155 for closing checks,
~400 of the 1,000; the default below is unchanged. A key that is rejected outright is reported as "key 2 of 2",
never by value, and every key is masked in the request log.

**The enforcement is a pace guard, not the projection.** `_check_pace` in the adapter refuses a
request locally — nothing sent — when `x-requests-used` is past `quota_monthly_budget`, or past
`elapsed_month_fraction + 15%` of it. It compares two facts and models nothing, so it catches a
job nobody modelled, a second worker, or someone looping `--once`. On the failure that prompted
it — 80% of the budget gone with 30% of the month elapsed — it trips within the first hour. Free
endpoints are never refused, and the worker arms the guard at startup with a free `/sports` call
so its first *paid* request is already covered.

`uv run python -m edgeline.scheduler --check-budget` prints the projection.
Actual remaining credits only come from a response header — the dashboard at
<https://dash.the-odds-api.com/> is where the balance and the monthly reset date
live.

## Working with no credits

Set `offline_mode` (§3.2, in the UI under Safety, or by API):

```bash
curl -X PUT http://127.0.0.1:8000/api/settings -H "Content-Type: application/json" -d "{\"offline_mode\": true}"
```

No job makes a provider request; the worker, API, UI, grading and the §7.4
lifecycle all keep running on stored data. `--check-budget` reports 0, so any
cadence starts. Nothing new is ingested, including closing lines, which cannot be
recovered afterwards.

It is enforced at each seam that reaches the provider rather than by not
registering jobs, so an offline job still appears in the logs saying what it
declined to do. **The seams are not enumerated anywhere on purpose** —
`test_no_scheduled_job_touches_the_provider_while_offline` drives every
registered job against a recording provider and asserts it was never touched,
because enumerating them by hand is exactly what missed `grading.grade` the first
time.

**`worker` polls once at startup, then on the cadence.** An APScheduler interval job first fires a
*full* interval after start — twelve hours at the dev cadence — so without a catch-up job a worker
run in short bursts on a laptop that sleeps would poll on the way to never. `poll_startup` runs a
cycle three seconds in, but only when one is actually due: §8.4's budget pays for the cadence, not
for how often the process is restarted, so it stands down if a poll already landed inside the
current interval. On the weekly plan (below) it runs only a slot that came due in the last ninety
minutes — the grace a slot gets for a sleep, extended to a restart — so starting the worker at
14:00 buys nothing, and starting it at 17:45 on a Tuesday still buys the 17:30 slate.

**A slot that landed inside a sleep used to be dropped rather than delayed, and the worker looked
perfectly healthy while it happened (2026-09-15).** APScheduler's default `misfire_grace_time` is
*one second*: a run that fires later than that is discarded with a warning and rescheduled a full
interval away. This laptop sleeps for hours at a time — measured that day, 03:36–19:35 UTC — so the
14:01 poll slot fell inside the sleep and the worker then sat up for **21 hours on a 12-hour cadence
without polling once**. Nothing in `/health` said so, because the heartbeat is a separate 60-second
job whose missed beat is replaced a minute later: the stamp stayed fresh while the job that fetches
odds never ran. The nightly 06:00 UTC grade is inside a sleep most nights for the same reason, and a
`quota_reset` skipped for lateness is skipped for a *month*, after which the pace guard refuses every
paid request against last month's spend. Those four jobs now pass `misfire_grace_time=None`
(`RUN_WHEN_LATE`), so a missed slot runs on wake, with `coalesce=True` so a long sleep costs one
cycle rather than one per slot. The heartbeat deliberately keeps the default — it stamps *now*, not
its slot, so a late beat says nothing the next one won't.

**A cycle that fires on wake fires into a network that is not up yet, and used to lose the day for
it (2026-09-17).** The catch-up poll ran seconds after a resume and got `[Errno 11001] getaddrinfo
failed` from DNS — not a provider outage, just a lookup a minute too early. `_poll` logged the
traceback and APScheduler's next attempt was **ten hours away**, which on a 12-hour cadence is the
whole day's second cycle gone. `_poll` and `_grade` now book a one-shot retry at 60 s, 300 s and
900 s before giving up, and a retry whose own slot lands inside another sleep still runs on wake.
A pace-guard refusal is never retried: nothing was sent, and the guard will not answer differently
in a minute — it gets one warning line now instead of a traceback.

**The same sleep breaks whatever Elasticsearch request is in flight**, because the cluster is in a
container: a 21-second suspend timed out the heartbeat and the settings read beside it, ten seconds
apart, on a cluster that was up the whole time. The client now sets `retry_on_timeout`, and
`load_settings` treats **only** a `NotFoundError` as "not seeded" — anything else raises. It used to
answer §3.2 defaults for any exception, which is worse than an error: `kill_switch` and
`offline_mode` both default to off, so a blocked read could quietly resume a system someone had
paused, and it logged "no seeded settings" against a datastore that was fully seeded.
`PUT /api/settings` stayed on the API's own lenient loader until 2026-09-23, where it did more harm:
a save merges into the stored map and writes it whole, so a dropped read would have stored the
defaults over every key the patch did not name. It reads through `load_settings` now and answers
503 with nothing written; `GET /api/settings` and `/health` still fall back, since they only display.

**`test-py` was renamed to `test` in Phase 0 T0.5**, which is the moment the previous note in
this file reserved for it: the target now has 151 tests behind it rather than a smoke test.
The consequence is deliberate and worth stating plainly — `npm run check` runs
`nx run-many -t lint typecheck test build`, so **`uv` on `PATH` is now a hard requirement of the
workspace green bar**. A shell without it fails `check` for all 13 projects, not just this one.
If that ever bites, the cause is almost always a shell inherited from before uv was installed;
a fresh one has it.

## Layout

```
src/edgeline/
  config.py      ✅ pydantic-settings; .env + the settings document
  es.py          ✅ AsyncElasticsearch factory + ensure_indices()
  indices.py     ✅ index names, mappings, seeds (spec §4.3)
  schemas.py     ✅ pydantic models (spec §5)
  normalizer.py  ✅ provider payloads -> canonical rows (spec §7.2)
  providers/     ✅ odds provider adapters; the_odds_api.py first (spec §8)
  oddsmath.py    ✅ conversions, de-vig, consensus, EV, arb, staleness (spec §6)
  staking.py     ✅ fractional Kelly + guardrails (spec §6.7)
  engine.py      ✅ detection pipeline + the --once CLI (spec §7.1)
  dedup.py       ✅ opportunity hashing + lifecycle (spec §7.4)
  deeplink.py    ✅ per-book link ladder (spec §9.4) — still returns no link; the
                 …rung that can be filled is `league`, and only a person can fill it
  notify/        ✅ message.py + sink.py (spec §9.2, channel-agnostic)
                 …a channel adapter is still to come (spec §9.1/§9.3)
  grading.py     ✅ settlement, P&L, CLV, ledger, daily loss stop (spec §12)
  clv.py         ✅ CLV for every opportunity, and its report (spec §12)
  audit.py       ✅ which settled results may count as evidence (spec §12)
  scheduler.py   ✅ polling, closing capture, grading, budget guard (spec §13)
  api/           ✅ FastAPI app + one router per §10 resource group
tests/
  fixtures/      ✅ recorded Odds API responses; tests never call the live API
```

✅ marks what has landed (Phases 0 and 1, plus §7.4's lifecycle and T2.4/T2.5). The rest appears
as its phase does; the tree is the destination, not the current state.

## The API

```bash
nx run edgeline-api:serve      # uvicorn on :8000
```

Every route is under `/api`, and OpenAPI is at `/api/openapi.json` — that document is what §11.3's
generated TypeScript client is built from, so it is the contract, not a by-product. Interactive
docs at `/api/docs`.

Two things worth knowing before using it:

- **`POST /api/recommendations/{id}/confirm` records that a human placed a bet.** It does not
  place one and cannot (§16.1). The stake and odds in the body are the *actual* ones you got,
  which will differ from what was recommended — that difference is why §10 asks for them.
  Recording a bet is what promotes a recommendation from paper to executed, which is what lets
  grading move the bankroll ledger.
- **`PUT /api/settings` rejects unknown keys** rather than storing them. The settings index is
  `dynamic: false`, so a typo would be saved, ignored by every reader, and look like it worked.
- **`POST /api/system/poll` runs one cycle now** — §8.4's manual trigger, added 2026-09-16, and
  the dashboard's "Poll now" button calls it. It exists because no cadence knows about the news
  that makes a cycle worth buying *now*, and §7.4 refuses an event that has already started. On
  the weekly plan it buys **today's sports in the plan** (Eastern calendar) — a Tuesday press
  buys NHL and NBA — and `sports_enabled` on a day the plan has nothing; the button names the
  leagues and prices them from `GET /api/system/health`'s `poll_plan`. It spends `markets ×
  regions` credits per sport through the usual pace guard, stamps `last_poll_at` and the
  per-sport stamps like any poll (a manual cycle *is* a poll, or `poll_is_due` pays for another
  at the next restart), answers 409 while one is already running, and 409 with the guard's own
  message when the guard refuses. The API process makes the provider request, so **the API has
  to be restarted to pick up a change here** — the button is in the UI bundle, the route is in
  the server.
- **A manual poll stands in for the next scheduled one of the same sport.** On the weekly plan, a
  slot stands down when a poll from outside the plan — this button, `engine --once` — bought its
  sport in the last three hours (§13, 2026-09-23). On the interval, `poll_realign` (added
  2026-09-16) moves each `poll_featured` job to one interval past `last_poll_at` instead.
  `engine --once` is seen by both since 2026-09-23; before that it stamped nothing, whatever this
  file said. **Both live in the worker**, so the worker needs restarting to get them.

When a UI bundle has been built, it is served at `/`; set `EDGELINE_UI_DIST` to point elsewhere.
So the whole app is two commands:

```bash
npx nx build edgeline-ui       # writes dist/apps/edgeline-ui/browser
npx nx run edgeline-api:serve  # serves the API and that bundle on :8000
```

**That path had never actually worked, and it failed three times over — each one
invisible in the server log (2026-09-12).** Worth knowing before debugging the Angular app,
which is where all three symptoms point:

1. **Wrong bundle path.** `DEFAULT_UI_BUNDLE` was app-relative
   (`apps/edgeline-ui/dist/...`) while Nx's `outputPath` is workspace-relative
   (`dist/apps/edgeline-ui`). `_mount_ui` checks `is_dir()`, finds nothing, logs at INFO and
   returns — so the API is healthy, `/api/*` answers, and every UI route is a 404.
2. **`StaticFiles(html=True)` is not an SPA fallback.** It serves `index.html` for a
   *directory* request and 404s everything else, so `/` worked and `/sportsbooks` did not.
   There is now an explicit fallback, which excludes `/api/*` so a mistyped API path stays a
   JSON 404 rather than becoming a page of HTML.
3. **`.js` is `text/plain` on this machine.** `mimetypes` seeds from the Windows registry,
   Starlette asks `mimetypes`, and a browser refuses an ES module served as text/plain. The
   page renders blank with a 200 in the network tab. `.css` is correct in the same registry,
   so the styles load and only the app is missing — which reads like an Angular bootstrap
   error. The types are now registered explicitly at mount time.

`tests/test_ui_bundle.py` pins all three, and needs no cluster.

**`serve` had `--reload` and it does not work on Windows — it kills the server (2026-09-13).**
Not "reloads unreliably": the watcher fires, tries to restart through the npm/batch wrapper,
and the wrapper asks `Terminate batch job (Y/N)?` of a console nobody is typing into. The
process then exits. What you see is an app that was fine a minute ago and is now refusing
connections, with the last log line a cheerful `WatchFiles detected changes … Reloading…`.
Editing any file under `src/edgeline/` did it, including files the API never imports — the
watcher covers the tree, not the import graph, so touching `scheduler.py` took down the API.

The flag is gone. Reload was never delivering anything on this platform, and this is the
process left running for weeks while paper recommendations accumulate. Restart by hand after
a change; `nx run edgeline-api:serve` is one command.

### The generated client

`libs/edgeline/api-client` (`@metrum/edgeline-api-client`) is emitted from `openapi.json`, and
§11.3 is strict about the consequence: **UI code imports only from it — no hand-written
`HttpClient` calls.** After changing a route:

```bash
cd apps/edgeline-api && uv run python -m edgeline.api.openapi
npx nx run edgeline-api-client:generate-client
```

Both artefacts are committed and both are checked by `npm run check` — a pytest compares
`openapi.json` against the live app, and the lib's `test` target compares the emitted client
against `openapi.json`. A stale client cannot reach a commit.

Every route carries an explicit `operation_id` because the emitter refuses to invent names: the
`operationId` *is* the client's method name, so `getSettings` is chosen rather than derived from
a function name and a path.

## The worker

```bash
nx run edgeline-api:worker                        # the long-running process (§13)
uv run python -m edgeline.scheduler --check-budget # what it would cost, without starting
```

Runs §13's jobs: featured polling per sport, a closing-line sweep, nightly grading at 06:00 UTC,
a monthly quota reset, and a heartbeat onto the `runtime` settings document.

**Its log is also on disk**, at `apps/edgeline-api/logs/worker.log` (rotated at 5 MB, five kept,
git-ignored; `EDGELINE_LOG_DIR` moves it), including a line when it starts and stops. Until
2026-11-26 the console window was the only log. The worker stopped unnoticed from 11-23 to 11-26,
and the crash that ended it closed that window, so the cause was lost.

### Keeping it up: `edgeline-up.mjs` and the watchdog

`node tools/edgeline-up.mjs` (from `app-suite`) brings everything up in order after a reboot or
crash: `es-up`, the API through the Servers page's `start()`, the worker outside the Claude app's
job object, a fresh heartbeat, and a backup if the last is over a day old. It leaves anything
already up alone.

The **"Edgeline watchdog"** scheduled task runs it with `--watchdog` at logon and every 15
minutes, through `tools/edgeline-watchdog.vbs` so no console window flashes.
- **When healthy**, meaning Elasticsearch answers, a worker console exists and its heartbeat is
  under 10 minutes old, it exits in about a second and writes nothing.
- **Otherwise** it repairs whatever is down and records what it did in
  `apps/edgeline-api/logs/watchdog.log`.
- **A hung worker** (console open, heartbeat stale) gets three more minutes before it is killed and
  relaunched, so one waking from sleep is left alone.
- **A stalled worker** (heartbeating, but no poll for 30 hours, though the plan polls daily) is
  restarted, at most once a day (`logs/watchdog-state.json`). From 12-01 to 12-09 the worker ran
  but its budget guard refused every poll on November's spend. A restart re-arms the guard, and
  `the_odds_api._request` now rolls the month over before judging the pace.

`tools/install-edgeline-watchdog.ps1` registers the task, and re-running it replaces the task.
`Unregister-ScheduledTask -TaskName 'Edgeline watchdog'` removes it.

**It refuses to start if the cadence would blow the credit budget**, and that refusal is the
point rather than a nicety. §8.4's production cadence costs ~64,800 credits a month against a
free tier of 500 — a worker started on the wrong interval exhausts the month in about four hours
and takes the system dark silently. `--check-budget` prints the §8.4 arithmetic and exits, so the
number can be seen before anything runs. The dev cadence is selected automatically while
`quota_monthly_budget` is still the free tier's 500; raising it is T4.1 and needs the paid tier
approved.

### The weekly poll plan (2026-09-23)

On the free tier the featured cadence is `poll_schedule` (§3.2): fixed **Eastern** times per sport
and weekday, one cron job each (`poll_scheduled:<day>:<HHMM>:<sport>`), replacing the 12-hour
interval that landed its two polls wherever the worker last started. The default, placed from
data in §8.4 — each poll about ninety minutes before its sport's first big window of starts:

| Day | Polls (ET) |
| --- | --- |
| Sun | NFL 11:30, NFL 15:00 |
| Mon | NBA 17:30, NFL 18:45 |
| Tue, Wed, Fri | NHL 17:30, NBA 17:30 |
| Thu | NHL 17:30, NFL 18:45 |
| Sat | NCAAF 10:30, NCAAF 17:30 |

14 polls a week at 6 credits was **360 credits a month**, what the interval cost. Since 2026-10-01
a poll names the ten enabled books, which bill as one region, so it is 3 credits and the plan
**180**; `--check-budget` prints it:

```
poll plan          14 polls/week at fixed America/New_York times
sports             4 (basketball_nba, americanfootball_nfl, icehockey_nhl, americanfootball_ncaaf)
markets x units    3 x 1 (10 named books, ten bill as one region) = 3 a poll, events up to 96 h ahead
polls              180/month
closing checks     155/month (closing_capture_mode=opportunities, the last 7 days' games x 30/7)
projected credits  335/month
budget             500
verdict            OK
```

(The closing line reads `none` while `closing_capture_mode` is `off`, its default.)

What to know before changing it:

- **It is a setting, and seasons are edits.** Settings → Polling edits it as rows and prices the
  result against the budget as you type. MLB is not in the default because its regular season
  ends 2026-09-27; its postseason is one row. An edit takes effect **when the worker restarts**.
- **Empty restores the interval** (`poll_interval_dev_s`, over `sports_enabled`); a budget above
  the free tier's selects the production interval and ignores the plan.
- **A slot runs up to ninety minutes late and no later.** A sleep across 17:30 still buys the
  slot on a 18:45 wake; a wake at 23:00 does not, because the games it was placed for have
  started. The Monday/Thursday 18:45 NFL slot, ninety minutes before its one kickoff, is why the
  ceiling is not two hours.
- **The button stands in for a slot, the plan never does.** A slot stands down when its sport was
  polled from outside the plan in the last three hours, or was already polled since the slot came
  due. Every poll stamps `last_poll_at_by_sport` and `last_poll_source_by_sport` on the runtime
  document for this.
- **The heartbeat stamps `next_poll_at` / `next_poll_sports`** from the jobs the running worker
  registered, and the dashboard shows it while the heartbeat is fresh — the stored plan and the
  running one differ until a restart, and this is the one that will actually fire.
- **Grading and the closing sweep follow along.** The sweep covers `sports_enabled` plus the
  plan's sports; grading covers whatever has a bet to settle.

## Alerting: the channel is not decided yet

Spec §1 names Discord, and §9.1 needs a bot token that does not exist. Rather than block, the
dispatch layer is **channel-agnostic**: `notify/message.py` renders §9.2's exact formats into an
`AlertMessage` (title, lines, footer, colour, buttons carrying §9.3's `custom_id`s), and
`notify/sink.py` defines `AlertSink` — a one-method protocol that is the only seam a channel
plugs into. `run_once(..., sink=...)` takes it.

`LogSink` is the default and writes fully rendered alerts to the log, so the seven days of paper
recommendations Phase 1's exit wants accumulate now rather than waiting on a token. Whichever
channel lands is one adapter over `AlertMessage`, not a rewrite. Changing the spec's named
channel needs the user's approval (§16.7).

**Decided 2026-09-08: stay on `LogSink` for now; Discord is the intended channel when logs stop
being enough.** While the system runs in short attended bursts, reading the log *is* the alert —
a push channel earns its keep only once nobody is watching the terminal. Discord is the fallback
of choice because it is what §1 and §9 already name, it has an official API with real buttons,
and it carries no maintenance treadmill. No spec change is needed to act on that; it is what §9
already says.

**Where the options stand (2026-09-08):**

| Option | Setup | Confirm tap | Notes |
| --- | --- | --- | --- |
| **Discord** (spec's choice) | Developer portal → app → bot → invite → token, ~10 min | Buttons, official | Holds a gateway websocket |
| ~~Telegram~~ | — | — | **Ruled out by the user, 2026-09-08** |
| **ntfy** | Pick a topic, no account | Weak — the button calls a URL, so it only works where the phone can reach this machine | Plainest formatting |
| **Signal** | Phone number + possible CAPTCHA, or link as a second device | Unconfirmed; would be the ✅ reaction path §9.3 already allows | See below |
| **Leave it** | Nothing | None | `LogSink`; alerts land in the log |

**On Signal specifically.** There is no official bot API — it would go through
[`signal-cli`](https://github.com/AsamK/signal-cli), which is community-maintained, unofficial,
and has a JSON-RPC daemon mode that would suit a worker. The disqualifying detail for unattended
use is in its own README: it *"needs to be kept up-to-date"* because **official Signal clients
expire after three months**. An alerting system that silently stops every quarter unless someone
updates it is a poor fit for the one job it has. Its real argument is privacy — Discord bot
messages are not end-to-end encrypted, and these alerts say what is being bet and how the
bankroll is doing.

## Running a cycle

```bash
uv run python -m edgeline.engine --once
```

Fetches one poll cycle, normalizes it, stores snapshots and events, runs +EV and arbitrage
detection, and prints what it found. It spends a poll's credits per sport — `markets ×
ceil(named books / 10)`, 3 with the ten enabled books, or 0 when no game is in the window — and
**never places a bet** (§16.1).

**Zero detections was the expected output for a while, and the reason was structural rather than
a quiet market.** Measured 2026-09-09 against a live `baseball_mlb` feed with §4.3's eight
Maryland books enabled: 784 snapshots, 15 events, **0 detections**.

The cause was a mismatch between who The Odds API returns and who you can bet with:

| `regions` | books returned | of which MD-legal | credits |
| --- | --- | --- | --- |
| `us` | 9 | **4** — draftkings, fanduel, betmgm, betrivers | ×1 |
| `us,us2` | 14 | **5** — adds espnbet | ×2 |

`bet365`, `fanatics` and `williamhill_us` (Caesars) appear in **neither** region for MLB, so the
seed list overstates real coverage by three books.

That collides with `min_books_for_consensus = 4`, which §6.4 measures against the *other* books:
with 4 MD books each one sees only 3 others, so **no selection is ever priced** and the gate can
never open. Replaying the committed fixture proves it — 724 selections priced across all 9 books,
**0** across the MD 4.

Three ways out, all of them the user's call under §16.2 — do not just lower a threshold:

1. **Add `us2`** (5 MD books, consensus becomes exactly satisfiable). Doubles regions, so §8.4's
   projection goes 360 → **720 credits/month against a 500 budget**, and the worker's budget
   guard will refuse to start. Pair it with a 12-hour dev interval and it lands back at 360.
2. **Lower `min_books_for_consensus` to 3**, which works on the current feed at no extra cost —
   but a fair value from three books is a weaker estimate, so expect more false edges.
3. Accept that MLB featured markets will not produce +EV at these settings.

**Resolved by (1), and by two books that came with it.** `us2` also surfaced `betparx` and
`ballybet`, both confirmed Maryland-legal by the user on 2026-09-09 and now seeded — which takes
the books actually present in an MLB response from five to **seven**, clear of the threshold
rather than exactly on it.

**The detections that followed were not real, and this section said they were.** The first cycle
at that coverage produced 14 detections and 2 recommendations, recorded here and in `d1b411e` as
the first time the system found anything. It was not: **every one of the 27 opportunities ever
stored was detected after its event had already started**, by 8 to 158 minutes (measured
2026-09-11). They were dead pre-game lines books had not taken down — betPARX showing 7.5 on the
Marlins 3h40m after first pitch, against a market of 1.80. `detect_opportunities` now refuses an
event that has started, so the count above is the honest one: **this system has not yet detected
a real edge.** It has not had the chance — no cycle has run against a live pre-game market with
the current book coverage.

**Those five settled results are now excluded from every figure, and say so (2026-09-23).**
They were still most of the Results page — −$39.03 and a 33% hit rate over a real record of one
win — and that is the page the go-live report is read from. `python -m edgeline.audit` lists
results whose bet was detected after first pitch; `--apply` marks them `excluded_reason:
detected_after_start`. It decides from the data (opportunity `detected_at` against the event's
`commence_time`), never from a list of ids, and it marks rather than deletes: the rows stay, the
summary leaves them out, and `totals.excluded` lets the page say how many were set aside.

**Re-alerts are measured against the last alert, and one opportunity counts once
(2026-10-01).** §7.4's re-alert gate compared a new edge with the last poll's, which every cycle
overwrites, so an edge that dipped one poll read as improved the next: Utah State at betPARX was
alerted at 12.5 (16.64%) at 18:00 ET on 2026-09-30, fell to 11.0 (2.64%) at 18:45, and was alerted
again at 13.0 (21.30%) at 19:30 against the 2.64. Opportunities now carry `alerted_edge_pct`,
written with each alert, and a re-alert needs `edge_improve_delta_pct` over *that* (the 19:30
alert clears it; a return to 12.5 would not); an opportunity alerted before the field existed
never re-alerts on improvement alone, and one that lost a cooldown race to a bigger edge now alerts
on a later cycle instead of never. Grading values every recommendation of an opportunity at the
opportunity's first-detection leg — both Utah State alerts at 11.5 — so a later recommendation of
the same opportunity is the same evidence twice: grading writes it with `excluded_reason:
duplicate_alert`, `python -m edgeline.audit` applies the same rule to results graded before, and
the summary's `totals.excluded_by_reason` says which rule set each row aside. The **worker** runs
the alert gate and grading, so it needs a restart to get either; the API needs one for the
summary.

**CLV is measured for every opportunity, not only the recommendations (2026-10-01).** The
cooldown let 144 opportunities produce 26 recommendations, so grading recommendations alone saw a
sixth of what was found. Every opportunity whose game has started is now measured with grading's
own `closing_consensus_prob`, at its first-detection leg price, and stored on it (`clv_pct`,
`clv_source`, `clv_staleness_s`, `clv_priced_at`, `clv_circular`, `clv_lead_s`). A measurement
whose closing price was fetched at or before the detection is **circular** — the detecting poll's
own price, re-measuring its edge, as 7 of the first 8 graded recommendations did — and is counted
but kept out of the figures. The nightly grade does it first, for free, even offline; on demand:

```bash
uv run python -m edgeline.clv
```

measures what is missing and prints count, mean, median and share positive, overall and by sport,
odds band and lead time. `GET /api/results/summary` carries the same figures as
`opportunity_clv`, shown on the Results page under the recommendations. It is supporting evidence:
T4.4 still asks for 200 paper recommendations and their CLV distribution.

**It has now, and the first one won (2026-09-18).** A catch-up poll fired **70 seconds after the
laptop woke** — precisely the cycle the pre-2026-09-15 scheduler dropped — and priced Minnesota
Twins -1.5 at 2.63 across betrivers, ballybet and betPARX, **4h10m before first pitch**: +EV
2.39% against a de-vigged fair value of 0.363. §7.4's cooldown picked one book of the three,
staking put $4.00 on it at quarter-Kelly with no guardrail triggered, and §9.4's ladder produced
an `event`-level deep link rather than a bare homepage. It settled a **win** on 2026-09-20,
+$6.52, at **CLV +2.71%** — `derived`, measured against a price 4.2 hours old, because
`closing_capture_mode` is `off`; §12.4 is why that provenance travels with the figure rather than
being averaged into it. One bet is not evidence of an edge. What it is evidence of is that the
whole path — poll, normalize, de-vig, detect, stake, link, alert, settle, CLV — works end to end
against a live pre-game market.

Not every book in the feed made it. `hardrockbet` is confirmed **not** MD-legal (user, same day);
`fliff` is a sweepstakes product, not a licensed sportsbook; and `bovada`, `lowvig`, `mybookieag`,
`betonlineag`, `betus` are offshore. §6.4/§6.5 filter all of them out, and `EXCLUDED_BOOKS` in
`indices.py` records the first two with their reason so the question is not re-asked.

Arbitrage is separate and genuinely rare rather than blocked: it needs only 2 books, and the
tightest market in the recorded fixture had an inverse sum of 1.000400 — the books keeping
0.04% of vig, four hundredths of a percent from being an arb.

## Fixtures

`tests/fixtures/` holds **real** The Odds API v4 responses for `baseball_mlb`, recorded
2026-09-04: featured odds (16 events × 9 books × h2h/spreads/totals), the event list, one event's
player props, and scores. Tests match them by glob and take the newest, so re-recording refreshes
what the suite replays without editing a test.

To re-record, set the debug flag and drive the adapter — it writes
`{sport}_{endpoint}_{timestamp}.json` (spec §8):

```bash
EDGELINE_RECORD_FIXTURES=1 uv run python -c "import asyncio; from edgeline.providers.the_odds_api import TheOddsApiProvider as P; asyncio.run(P().fetch_odds('baseball_mlb', ['h2h','spreads','totals']))"
```

That spends real credits (the featured call is ~3 of the free tier's 500/month) and is the **only**
thing here that may touch the live API. Tests never do — spec §16 rule 4. The recorder writes
response bodies only; the API key travels as a query parameter and must never reach a committed
file.

## The UI

`edgeline-ui` (Angular, spec §11) was scaffolded in commit bbd1125 and now has §11.1's eight
pages (T3.3). **`apps/edgeline-ui/README.md` is the one to read** for how to run it and how it
reaches this API — the short version is that the dev server proxies `/api` to `:8000`, so this
app needs no CORS middleware and the UI's base URL is the same empty string in dev and in
production, where §10 has FastAPI serve the bundle at `/`.

Getting it in took a bypass worth knowing about. `nx g @nx/angular:application` refuses in this
workspace: the generator asserts against Nx's TS solution setup, which is exactly what this
monorepo uses (a root `tsconfig.json` of project references over `tsconfig.base.json`, plus npm
workspaces). `ledgerline-ui` only exists because it predates that assertion. So the app was
generated with `NX_IGNORE_UNSUPPORTED_TS_SETUP=true` and then reconciled against `ledgerline-ui`,
which is the proven shape here. Four things the generator got wrong for this workspace, all
fixed in that commit:

1. Its `tsconfig.json` inherited the base config's `emitDeclarationOnly` (Angular rejects it,
   NG4006), a Node-only `lib` with no `dom`, and the `@metrum/source` condition that resolves
   workspace deps to `src/index.ts`.
2. It emitted a `lint` target on the deprecated `@nx/eslint:lint` executor instead of relying on
   the inferred `@nx/eslint/plugin`.
3. It never added the project to the root `tsconfig.json` references.
4. It never wrote the `package.json` that npm workspaces expects.

Do the same reconciliation if you ever regenerate it.
