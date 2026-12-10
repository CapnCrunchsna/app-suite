# Fit for the Realm

"Strength Earned. Legends Forged." One bodyweight task a day at Easy / Medium / Hard,
ladders that promote you when you keep choosing Hard, and an idle-RPG hero who gets
stronger only from exercise. Ionic + Angular + Capacitor, Android first, all data on the
device, no network.

- **Contract:** [`docs/fit-for-the-realm-spec.md`](../../docs/fit-for-the-realm-spec.md).
  It is normative and wins over everything else, including this file.
- **Why it is shaped this way:** `../../../artifacts/plans/fit-for-the-realm-concept.md`
  in the workspace.
- **Choices the spec left open:** [`DECISIONS.md`](DECISIONS.md).

## Layout

```
apps/fit-for-the-realm/              this app: pages, the database opener, android/
libs/fit-for-the-realm/content/      tracks, ladders, zones, item names — pure data
libs/fit-for-the-realm/domain/       offers, scaling, power, the idle simulation — pure TS
libs/fit-for-the-realm/data/         schema, migrations, repositories over a SqlDb port
libs/shared/sqlite/                  the SqlDb port and migration runner (shared)
libs/shared/sqlite-capacitor/        the SqlDb adapter over @capacitor-community/sqlite (shared)
```

## Running it

In the browser (the PWA build, for testing): start the `fit-for-the-realm` launch config
(dev server, port 4205) or `fit-for-the-realm-static` (the production build, port 4206).
The web build keeps its SQLite database in IndexedDB.

On Android:

```bash
npx nx run fit-for-the-realm:cap-sync
```

then build from `apps/fit-for-the-realm/android` with `./gradlew assembleDebug`, or open
that folder in Android Studio.

## Status

| Phase | State |
|---|---|
| 0 — Scaffold | Done 2026-12-10. `npm run check` green (Meal Planner included); schema v1 migrates in the data lib's tests against better-sqlite3; the Android debug APK builds. **Not yet seen running:** the web build in a browser, and the APK on a device. |
