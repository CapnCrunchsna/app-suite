# App Suite — Nx Monorepo

Child of `../CLAUDE.md` (inherits the artifact system, **Elasticsearch-first** datastore
preference, and branding). This folder is the **Nx monorepo** that houses all Angular/TypeScript
UIs and Ionic/Capacitor mobile apps, with polyglot backends (Python) wired via Nx `run-commands`.

Initialize here with `npx create-nx-workspace@latest` (Angular preset), then generate apps/libs
inside it.

## Projects that live here
- **Ledgerline** — Angular UI + Node/TS Fastify API bound to `127.0.0.1`; local statement
  analyzer. **This app bootstraps the workspace.** On-disk store is **SQLite** via
  `better-sqlite3` behind a repository layer — the documented ES exception for a single-user
  local desktop app, with an Elasticsearch re-index planned for the home server. Spec:
  `docs/ledgerline-spec.md`.
- **Meal Planner** — Ionic + Capacitor (Android-first) + PWA; local-first **SQLite on device**
  (the ES exception for local-first mobile; keep the data model sync-friendly). App at
  `apps/meal-planner`, libs under `libs/meal-planner/`. Spec: `docs/meal-planner-spec.md` —
  normative, phases strict, §13 prohibitions are hard rules. Open choices go in the app's
  `DECISIONS.md`. Phone playtests use its web build on the workspace Playtest Hub
  (`scripts/playtest-hub/build.mjs meal-planner` in the workspace; procedure in
  `../games/CLAUDE.md`).
- **Fit for the Realm** — exercise game: daily bodyweight tasks at three tiers powering an idle
  RPG hero. Ionic + Capacitor (Android-first) + PWA, local-first SQLite on device, no network.
  App at `apps/fit-for-the-realm`, libs under `libs/fit-for-the-realm/`. Spec:
  `docs/fit-for-the-realm-spec.md` — normative, phases strict, §14 prohibitions are hard
  rules. Open choices go in the app's `DECISIONS.md`. **Phases 0–5 built** (the daily loop;
  the hero; gear; weeks and the daily reminder; then boss duels the player fights); Phase 4 still
  waits on the reminder firing on a real device. Phase 6 (village and polish) is under way: the
  village, export and delete all are built, and since the round 9 design revisit bosses demand
  stats (spec §7.7).
  Playtests: its web build on the Playtest Hub, opened with `?playtest=1` for the day-skip
  controls, practice duels with any boss and the mini-games to practise (`scripts/playtest-hub/build.mjs fit-for-the-realm`); the reminder is native only.
- **Shared SQLite** — `libs/shared/sqlite` (the `SqlDb` port, `runMigrations`, and a
  better-sqlite3 `SqlDb` at `@metrum/shared-sqlite/testing`) and
  `libs/shared/sqlite-capacitor` (the Capacitor adapter). Used by Meal Planner and Fit for
  the Realm; a data lib depends on the port only, never on a driver.
- **Photo-to-Calendar** — Ionic + Capacitor (Android); Claude vision API (Haiku); Android
  CalendarProvider.
- **Edgeline** — **parked 2026-12-15** by the user: nothing runs (no worker, API, watchdog task or
  Elasticsearch container). The data is in the `edgeline-api_esdata` Docker volume and in nightly
  backups on Google Drive; `apps/edgeline-api/README.md` says how to bring it back. Sports betting
  intelligence: +EV/arbitrage detection with Discord alerts and
  sportsbook deep links. Python engine at `apps/edgeline-api` (FastAPI API + APScheduler worker);
  Angular `edgeline-ui` is scaffolded as a shell, its pages are Phase 3 (that app's README records
  the generator bypass its creation needed, which any regeneration will need too).
  Datastore is **Elasticsearch**, single-node via `apps/edgeline-api/docker-compose.yml`.
  Spec: `docs/edgeline-spec.md` — normative, and its §16 prohibitions are hard rules, first
  among them that the system recommends bets and **never places them**. The architecture plan
  (`../artifacts/plans/sports-betting-intel-system-plan.md`) stays a workspace artifact.

- **Portfolio Check** — advisor vs. index fee comparison at `apps/portfolio-check`; Angular,
  no backend, inputs in browser **localStorage** only (the ES exception for a single-user tool
  with kilobytes of data, and the privacy guarantee). Method: `docs/portfolio-check.md`.
  Comparisons and education only — never advice, never timing signals, never brokerage logins.

## Cross-project conventions
- A shared `ui` library and a generated `api-client` library.
- Backends serve pure JSON APIs; UIs consume generated TypeScript clients.

## Worktrees: never `npm install` in one

A worktree under `.claude/worktrees/` shares the root `node_modules` for free — it sits inside
the repo, so Node's resolver walks up and finds it. `npm install` there would read the
`workspaces` field, treat the worktree as its own install root, and re-materialize half a
gigabyte.

The one thing a worktree does *not* inherit is npm's links to this workspace's **own** packages:
`node_modules/@metrum/*` hold absolute paths into the main checkout, so a cross-package import
compiles the wrong copy of the source — silently, with both symptoms pointing elsewhere. The
`SessionStart` hook repairs that before anything can run. **A worktree created mid-session has
not been through that hook**, so run it by hand there, from the worktree root:

```bash
node ../../../../scripts/link-workspace-packages.mjs
```
