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
