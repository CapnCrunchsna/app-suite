# Fit for the Realm — implementation decisions

The spec (`docs/fit-for-the-realm-spec.md` §0) asks for this file: every choice the spec
left open, recorded where the next implementer will look. Where the spec itself had to
change, it was changed in place.

## Phase 0 — scaffold (2026-12-10)

### Storage

- **The Capacitor `SqlDb` adapter moved to a shared lib, not copied.** It had no
  Meal-Planner-specific code, so it now lives in `libs/shared/sqlite-capacitor`
  (`@metrum/shared-sqlite-capacitor`), a separate lib from `libs/shared/sqlite` so the port
  stays driver-free. Its tests moved with it and run under Node with no changes but the
  import extension.
- **The app-side opener is copied, not shared.** `src/app/data/database.ts` (jeep-sqlite
  setup, connection, `migrate`) is Meal Planner's with the database name
  (`fit_for_the_realm`) and the migration list changed. It is an Angular service and names
  one app's database and migrations; sharing it would mean an Angular lib with its own
  build for twenty lines.
- **The better-sqlite3 test `SqlDb` is shared too**, as the `@metrum/shared-sqlite/testing`
  entry, so both apps' data libs test against the same strict stand-in (it throws where the
  phone would deadlock). better-sqlite3 is an optional peer of the shared lib; the main
  entry never imports it.
- **The migration runner is `runMigrations(db, clock, migrations)`** in the shared lib.
  Each app's data lib keeps a `migrate(db, clock, migrations = MIGRATIONS)` wrapper, so
  Meal Planner's call sites and tests did not change.
- **Migration 1 is §4's DDL verbatim**, comments included, and nothing else.
- **`settings` and `hero` are not seeded.** §4 and §13 don't say to, and
  `settings.hero_name` has no default, so first run (Phase 1) writes both rows.
- **Module boundaries:** new tags `scope:fftr`, `type:content` (a leaf), `type:sqlite`
  (the port, a leaf) and `type:sqlite-adapter` (may use `type:sqlite`). `type:data-access`
  may use `type:sqlite` and `type:content`; `type:domain` may use `type:content`, because
  Phase 1's rules read the ladders.

### App

- **Component prefix `ffr`**, dev server on port 4205, `serve-static` (the production build)
  on 4206. Launch configs `fit-for-the-realm` and `fit-for-the-realm-static` are in both
  the app-suite and the workspace `.claude/launch.json`.
- **Tab icons** (ionicons): Today `barbell`, Hero `shield`, Progress `trending-up`, Settings
  `settings`. **Accent colour** amber (`#b45309` light, `#f59e0b` dark). Both are
  placeholders that Phase 5's polish can replace.
- **App icon**: a placeholder sword from `node tools/make-app-icon.mjs fit-for-the-realm`.
- **Each empty tab says which phase fills it.** §11's empty-state rule (name the action
  that fills it) can't apply before the actions exist.
- **Dependencies are only what Phase 0 needs**: `@capacitor/core`, `@capacitor/android`,
  `@capacitor/app` (Back button), `@capacitor-community/sqlite` and `jeep-sqlite`.
  `@capacitor/local-notifications` waits for Phase 4, and `@capacitor/filesystem` and
  `@capacitor/share` for Phase 5's export.
- **Startup logs the schema version** (`Database ready at schema version 1`) to the
  console, the one sign on the web build that migrations ran.

### Android

- **`android/` is committed**, made with `npx cap add android`, as Meal Planner's is.
  Capacitor's own `.gitignore` keeps build output and the copied web bundle out. App id
  `com.metrumdigital.fitfortherealm`.
- **`./gradlew assembleDebug` succeeded on the laptop** (2026-12-10, JDK 17, SDK at
  `%LOCALAPPDATA%\Android\Sdk`). The APK has not yet been run on a device or emulator.

## Phase 1 — the daily loop (2026-12-10)

### Rules and data

- **Logging does only Phase 1's parts of §5.4 step 4**: insert the session, apply the scaling
  rules, advance the rotation. The simulation, rewards (`last_session_at`, conditioning,
  tokens) and the week join the same `GameRepo.logSession` transaction in Phases 2–4.
- **The window query is a timestamp comparison**: sessions on the track at the current level
  with `done_at` later than the track's newest `level_changes.at`. A change is stamped with
  the causing session's `done_at`, so that session drops out. It relies on timestamps being
  strictly increasing per device, which a phone's clock is at millisecond resolution.
- **Comeback "once per gap" is detected through the journal**, not `level_changes`: a
  `comeback` journal entry newer than the newest session means it has been applied. A
  `level_changes` row would not work for a player whose tracks are all at rung 1, where §6.2
  says nothing is written.
- **Comeback sets `comeback_pending` only on tracks whose level actually dropped.** A track
  already at rung 1 stays unpending; otherwise its "return" would promote it above where
  it was before the break.
- **The comeback check runs on app start and on `visibilitychange` → visible**, which fires
  on Android resume in the WebView as well as in a browser tab, rather than `@capacitor/app`'s
  `resume` (native only).
- **A swap (§5.2) lives in page state, not the database.** Restarting the app on the same day
  returns to the rotation's track; nothing was logged, so nothing is lost.
- **First run writes everything in one transaction at the last step**: the settings row
  (`disclaimer_seen = 1`, head on walk), the hero row (`sim_at` = now, defaults otherwise), the
  three starting tracks and their placement rows. Leaving half way writes nothing.
- **The weekly goal and reminder time are editable now** but do nothing until Phase 4; the
  Settings page says so.

### Screens

- **Phase 1 shows the logging result as a card on Today** (level up, back after a break,
  recalibrated, or a plain "well done"). Phase 2's reward screen replaces it.
- **Comeback is a dismissable card on Today**, from the unseen `comeback` journal entry.
- **First run is a route (`/welcome`) outside the tabs**, guarded both ways: the tabs send an
  unfinished player there, and it sends a finished one to Today.
- **The placement list is re-created per track** in first run. A single Ionic radio group
  reused across tracks kept the previous track's selection on screen without reporting it,
  which left Continue disabled.
- **Progress folds the ladder and the level history into `<details>`**, so five tracks fit on
  a phone without scrolling past fourteen-rung lists.

### Playtest mode

- **The Playtest Hub opens the app with `?playtest=1`** (`scripts/playtest-hub/apps.json`).
  `main.ts` reads it before the router drops the query and keeps it in localStorage.
- **Playtest mode adds a Playtest section to Settings**: the game date, "Skip to tomorrow",
  "Skip 10 days" (to try the comeback) and "Back to the real date". The skip is a day offset in
  localStorage applied by `appClock`/`today()` (`src/app/platform/playtest.ts`), so every
  timestamp the game writes moves with it. The installed app never shows it.
- **Verified on the web build (2026-12-10)**: first run, eleven days of logging through the
  rotation with walking promoting on its fourth Hard, Progress, and a 10-day skip giving the
  comeback card and a Medium returning Push's level. No console errors.
