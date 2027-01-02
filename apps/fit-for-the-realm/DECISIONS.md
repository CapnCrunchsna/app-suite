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
  placeholders that Phase 6's polish can replace.
- **App icon**: a placeholder sword from `node tools/make-app-icon.mjs fit-for-the-realm`.
- **Each empty tab says which phase fills it.** §11's empty-state rule (name the action
  that fills it) can't apply before the actions exist.
- **Dependencies are only what Phase 0 needs**: `@capacitor/core`, `@capacitor/android`,
  `@capacitor/app` (Back button), `@capacitor-community/sqlite` and `jeep-sqlite`.
  `@capacitor/local-notifications` waits for Phase 4, and `@capacitor/filesystem` and
  `@capacitor/share` for Phase 6's export.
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

## Phase 2 — the hero (2026-12-10)

### Rules

- **`advance(state, inputs, until)` takes power as a function of conditioning**, built by the
  data layer from the placed levels and the equipped-gear sum (§7.1). Base and gear can't
  change during a run (nothing is logged mid-run), and T7 injects a fixed power through the
  same seam. `gearSum` reads `items.equipped`, which stays empty until Phase 3; T4 and a data
  test use fixture rows.
- **Journal events are stamped at the end of the simulated hour they happen in**; the run's
  one `gold` entry is stamped at the new `sim_at`. Entries of the same hour keep insertion
  order (`ORDER BY at, rowid`).
- **A boss that falls clears `boss_blocked_k`**, which §7.4 implies ("set while camped") but
  doesn't say.
- **"Camped" means `boss_blocked_k = zone`.** A hero at the end of a *cleared* zone, waiting
  for the power to hold the next one, is not camped: they still "travel" and are clamped back
  to the zone's end each hour, as step 5 says. The Hero tab says "at the border; <zone> needs
  power D".
- **Logging awards §8.1's effort tokens now**, alongside conditioning and `last_session_at`.
  Nothing spends them until Phase 3's tempering, but §8.1 is the only place they're earned,
  and Phase 1's DECISIONS put them in Phase 2's share of the logging transaction. The week's
  tier points wait for Phase 4 and the drop for Phase 3.
- **On open and resume the catch-up runs before the comeback check**, so the days away are
  simulated on the levels the hero had during them; the comeback's −1 applies from then on.
  Concurrent calls (start plus an immediate `visibilitychange`) share one run.
- **Sessions logged before Phase 2 never set `last_session_at`**, so a Phase 1 playtest
  database has no drain until its first Phase 2 session. Only playtest data is affected.
- **"Back to the real date" (playtest) doesn't rewind the hero.** `sim_at` stays where it was,
  and `advance` runs zero steps until the clock passes it again. Settings says so.

### Screens

- **The canvas is placeholder shapes**, drawn in code (no sprite set, so no licence to
  record): a zone-coloured backdrop with a paler sky, a brown road, the hero as a small
  figure with a sword, a tent beside them while camped, the boss as a dark peak with eyes,
  and a green ✓ over it once beaten. Redrawn on input change and on resize
  (`ResizeObserver`), which also covers the tab being laid out after it was rendered hidden.
- **Zone backdrop colours live with the zones in `content`** (`Zone.colour`), as data.
- **The Hero tab has no equipment slots yet**: §11 lists them, but they are Phase 3's. The
  power breakdown shows gear as ×1.00 until then.
- **The journal shows the newest 50 entries.** A catch-up on every resume writes a `gold`
  entry, so the full list grows by several a day.
- **The Hero tab doesn't mark entries seen; only the reward screen does** (§11: "closing it
  marks them seen").
- **"While you were away" folds every unseen `gold` entry into one line**, "+N gold on the
  road · M in the purse", with the other entries above it oldest first. Listed one by one,
  a day of resumes would bury the boss news in gold lines.
- **The reward screen is a full-screen Ionic modal**, closed with "Onward". The bar renders
  at the old conditioning and transitions to the new one 150 ms after it opens. The
  promotion, comeback-return and recalibration headlines are Phase 1's result card moved
  into it, which it replaces.
- **Copy stays neutral (§14.6)**: a retreat is "fell back to <zone> to regroup", a boss that
  holds is "made camp", and the empty conditioning state is just "Empty".
- **Each catch-up logs "Simulated N h in X ms" to the console** (only when it ran a step),
  so the §13 budget can be read off a phone's WebView with remote debugging.

### Verified

- **Golden tests T4–T8 pass**, with a 720-step timing test in `domain` and data tests that
  run the simulation against SQLite (catch-up, logging's catch-up and rewards, a month's
  drain with a retreat that keeps the cleared boss).
- **On the web build (2026-12-10)**, at 375×812 in playtest mode, on Phase 1's playtest
  database: the hero had camped at the Old Boar on power 53; a Hard Legs session (a
  comeback return) showed the reward screen with +336 conditioning, +3 tokens and "While you
  were away"; a day's skip felled the boar and entered Brackenwood; a 10-day skip drained
  conditioning to Empty, retreated the hero to Hearthfield with the boss still ✓, and applied
  the comeback after the catch-up. A 30-day catch-up took 6 ms, SQLite writes included. No
  console errors. Not yet timed on a phone.

### After the Phase 2 phone playtest (2026-12-10)

The playtest (feedback ask `2026-12-10-fit-for-the-realm-phase-2`) rated drain, boss pacing,
placement and promotion pace "about right", and the hero as clearly tied to the exercise
(5/5). The reward screen got 3/5, the daily pull 2/5, and the feel question was annoying.

- **The feel answer is the logging tap.** "I did it" and its sheet became three buttons under
  the cards (*Too easy* / **About right** / *Too much*), enabled once a card is selected. Same
  data, one tap fewer; the spec's §5.4 changed in place.
- **The promotion outlook is on Today and on the reward screen**: "About N more Hard days to
  level up push", from `hardDaysToPromote` (domain), which counts the Hard/*About right*
  sessions that would fire rule 2 with the window sliding. "I didn't see anything about
  promotion": at three tracks in rotation a promotion takes about two weeks, so a week's play
  showed none, and nothing said how close one was. "About" because fast-track or a "Too much"
  changes it. §11 changed in place.
- **The reward screen says how far the hero went** since the last reward screen closed
  ("from Hearthfield (12%) to Brackenwood (8%)", or floors). The point it was closed at is
  kept in localStorage (`ffr.roadSeen`), not the database: it is presentation memory, and a
  missing one falls back to where the logging catch-up started.
- **Hero names are capitalised per word**, by the keyboard (`autocapitalize="words"`) and on
  save (`heroNameOf` in the data layer), at first run and in Settings.
- **The Hero tab says what gold and tokens are for** ("Gold will build your village, and
  effort tokens temper your gear, in later builds"), since nothing spends them yet.
- **Playtest mode links back to the Playtest Hub** from Settings › Playtest (`../index.html`
  against the page's base, since the hub serves the app one folder down).
- **The floors view is a playtest option, not a decision.** The playtester suggested
  "continual floor levels with a boss every 10". Settings › Playtest › *Road view* shows the
  same road as floors: each zone is ten floors with its boss on the tenth (`floorOf`), on the
  Hero tab (floor counter, ten markers on the canvas, floor ranges on the road) and the reward
  screen. The simulation and its golden tests are unchanged; whether floors replace zones,
  and whether the road continues past the Dragon, are left to the next ask.
- **Logging exercise outside the three choices** is recorded as future work in spec §16.

### After the Phase 2 follow-up playtest (2026-12-11)

The follow-up ask (`2026-12-10-fit-for-the-realm-p2-followup`) rated the outlook line 4/5 and
the reward screen 3/5 again; the logging taps were "better, still a bit much". Decisions:
floors, ten a zone; the road past the Dragon is decided after Phase 3; Phase 3 gear is next,
as planned. Only the first protocol step was played, so floors were chosen from the last
build's option, not from a session in floors view.

- **Floors replace the zones view outright.** The playtest toggle and `RoadView` are gone;
  the Hero tab always shows "Floor N · <zone>", the canvas always draws the ten markers, the
  road lists each zone's floor range, and the reward screen says "from floor A to floor B".
  The zones stay as the backdrop, the boss and the road's ten rows, and the simulation is
  untouched. Spec §3.3, §11 and §12 changed in place.
- **Done logs *About right*; the feel became optional.** Asked what was still too much, the
  playtester picked "too much on screen" and "answering the feel at all", and said the feel
  "appears to serve no purpose". It does (fast-track, promotion, ease-off all read it), so it
  stays, as two small buttons beside Done with one line saying what they do. The cue shows
  only on the selected card, and the outlook moved into the Hard card's subtitle ("Hard ·
  about 3 more to level up"). Spec §5.4 and §11 changed in place.
- **Reset progress** (the playtester's request) is in Settings for every build, not only
  playtest mode, behind a typed "RESET" like Delete all data. It goes back to the end of first
  run: the settings row stays (name, reminder, goal; the rotation head and the goal-exceed
  run reset), each starting track keeps its latest placement as a fresh `placement` row,
  and every other table is emptied, the hero row rewritten with `sim_at` = now. Unlocked
  tracks (Phase 4) go too, since an unlock is progress. Spec §4, §11 and §14.5 now name it
  as the player's own exception to "never take earned things away". The reward screen's
  remembered road point (`ffr.roadSeen`) is cleared with it; the playtest day offset is not.
- **The reward screen's 3/5 is left to Phase 3**, whose item drop is the reveal §11 already
  puts there.

## Phase 3 — gear (2026-12-11)

### Rules and data

- **The rules are `domain/src/lib/gear.ts`**: `hardDrop`, `promotionDrop`, `rollRarity`,
  `itemName`, `autoEquips`, `temperCost`. §3.4's names are `ITEM_NAMES` in `content`, with
  `RARITY_PREFIX` and the `Slot` and `Rarity` types.
- **The seeded rng is FNV-1a over the session id driving mulberry32** (`seededRng`, in
  `domain` since it is pure). One stream per session: the Hard drop takes the first roll and
  the promotion drop the next, so a Medium comeback return's promotion drop takes the first.
- **The promotion drop's `e` is read after the Hard drop's auto-equip.** §8.2 orders the
  drops (Hard first) and calls the promotion drop "the guaranteed upgrade"; reading `e`
  before would let a strong Hard drop leave the promotion item unequipped. Spec §8.2 says so
  now.
- **A comeback return gets the promotion drop too**: §8.2 says rules 1–3, and rule 3 is the
  comeback return.
- **Drops join `logSession`'s transaction after the scaling rules**, since the promotion drop
  needs the new level. `LogResult` now carries `drops` (each with the item it
  was compared against) and `power` (the hero's power after the session without and with the
  drops, at the same levels and conditioning) for the reveal.
- **Each drop writes an `item` journal entry marked seen.** The Hero tab's journal keeps the
  history ("Found a Fine Wooden Sword (power 6), equipped."); the reward screen reveals the
  drop itself, so "While you were away" doesn't list it a second time.
- **Equipping and tempering run the simulation up to now first**, in the same transaction.
  Otherwise the next catch-up would apply the new gear to hours before the change, which is
  power exercise didn't earn (§14.4). Spec §8.3 says so now.
- **Any owned item can be tempered**, equipped or not; tempering never auto-equips (only a
  new drop does, §8.2). There is no unequip: §8.2 only lets the player equip another item.
- **A refused temper is `CannotTemperError`** (maxed, or too few tokens) and changes nothing;
  the Hero tab disables the button in both cases, so it only shows on a race.

### Screens

- **The drop is a face-down card that flips when tapped** (650 ms 3D flip, then a glow in the
  rarity's colour: grey common, blue rare, purple epic). The back pulses amber and says what
  dropped it ("Your Hard push dropped something", or "A level-up reward"); the face shows the
  slot glyph, rarity, name, power and the verdict ("Equipped, in place of Worn Boots (3)" or
  "In your pack: your Iron Sword (8) is stronger"). Once every card is open, "Hero power
  60 → 63" shows what the gear did. It sits right under the headline, above the conditioning
  bar, since it is the screen's news. Reduced motion turns the flip and glows off. Onward
  isn't blocked by an unopened card; the item is already owned.
- **Slot glyphs are emoji** (🥾 🗡️ 🧥 📿 🛡️), Phase 2's placeholder-art rule applied to
  items; Phase 6's polish can replace them.
- **The Hero tab's Equipment card lists one slot per placed track** (§9.3's unlock adds an
  empty slot), showing the equipped item and its power ("6 + 2" with tempers). Tapping a slot
  opens its owned items in place, strongest first, each with Equip and "Temper +1 · N tokens".
  An empty slot says what fills it ("a Hard push task drops one"). The card's subtitle gives
  the gear power `G`, and the power breakdown's gear factor follows it.
- **The Hero tab's note on gold and tokens** now says tokens temper gear and gold waits for
  the village.

### Verified

- **T9 passes**, with data tests for the Hard drop (seeded by the session id, auto-equipped
  into an empty slot), no drop on Easy or Medium, the double drop on a promotion, the comeback
  return's drop, auto-equip against a stronger item, equipping by hand, tempering's costs and
  limits, the catch-up before equip and temper, items read by a fresh repository, and Reset
  progress clearing items.
- **On the web build (2026-12-11)**, at 375×812 in playtest mode, on a Phase 2 playtest
  database: a Hard walk dropped Leather Boots (power 6) on a face-down card that flipped to
  "Equipped" and "Hero power 86 → 91"; the Hero tab showed gear ×1.06 and the boots slot,
  and a temper for 3 tokens made it "6 + 1" with the next temper (6) disabled at 0 tokens;
  both survived a page reload. Three Hard legs days rated *Too easy* gave a common Leather
  Jerkin "just as strong" left in the pack, then a fast-track with two cards: a common jerkin
  and a Fine Leather Jerkin (power 9, equipped in place of the first). No console errors.

## Phase 4 — weeks and reminders (2026-12-11)

### Rules and data

- **The rules are `domain/src/lib/weeks.ts` and `reminders.ts`**: `weekStartOf`,
  `addSession`, `lastClosedWeek`, `chestReward`, `nextGoalRun`, `goalOfferDue`,
  `weeksPlayed`, `unlocksDue` and `reminderSchedule`. The data layer applies them.
- **A week closes once no session can still join it**: from the Tuesday after, or from the
  Monday if its Sunday is logged. §9 said "when the app opens in a later week", but §5.5 lets
  Sunday be logged on Monday, and a chest opened or a goal run counted before that would miss
  the session. A player who leaves Sunday open sees the chest on Tuesday; one who logged
  Sunday sees it on Monday. Spec §9 changed in place.
- **Each rollover is applied once, through a new `settings.weeks_closed_through`** (migration
  2): the newest closed week. §4 had no marker, and recounting the goal run from history would
  need one for the last answer anyway. Before the first rollover it is null, and closing starts
  from the oldest week on record. Spec §4 changed in place.
- **Migration 2 rebuilds `weeks` from the sessions**, at the current goal, since Phases 1–3
  logged sessions without weeks. A playtest database gets its past weeks, their chests and its
  unlocks on the first open of this build.
- **The rollover runs on app open and resume** (after the catch-up and the comeback) **and after
  each session**, where a Sunday logged on Monday can close last week. A week with no row closes
  as unplayed: it resets the goal run and doesn't count toward `weeksPlayed`.
- **The week's row joins `logSession`'s transaction** (§5.4 step 4) as an upsert, created with
  the goal in force.
- **A changed goal applies from the current week**: Settings and the goal offer's Raise also
  update this week's row if it has one. Otherwise a goal raised on a Tuesday, after Monday's
  session made the row, would only count from next week. Spec §9.1 says so now.
- **The goal offer stands until answered** (`goal_exceed_run ≥ 4`), and is never made at goal
  7, which can't be beaten.
- **Opening a chest writes a `chest` journal entry, already seen**, as an item drop does: the
  player opened it on Today, so "While you were away" doesn't repeat it. An `unlock` entry is
  left unseen, so the reward screen lists it.
- **Unlocks insert the track at level 1, unplaced**; placement then works as §5.3 says, and
  the track joins the rotation, the hero's stats and the equipment slots once placed.

### Reminders

- **`@capacitor/local-notifications` 8.3**, driven by `platform/reminders.ts` on app start,
  on resume, after each session, after first run, and after a change to the reminder time, a
  placement or a reset. Each run cancels every pending notification, then schedules ids 1–7.
- **Native only.** The web build (Playtest Hub) schedules nothing, and Settings says the
  reminder comes from the installed app: a browser could only fire them while the page is
  open, and a permission prompt there would test nothing the phone does.
- **Inexact alarms** (`isExactNotification: false`, `allowWhileIdle`). The plugin's default
  opens Android's "Alarms & reminders" screen on every schedule until exact alarms are
  allowed, which would mean on every app open; a daily nudge can be a few minutes late.
- **The permission is asked when first run ends** (the plugin asks on its first `schedule` on
  Android 13+), right after the player picked a reminder time; an existing install asks on its
  first open of this build. Settings says so if notifications are off.
- **Later days follow the rotation**: each day's reminder names the track the rotation would
  reach if every earlier day did the track that was due. A swap or a missed day is corrected at
  the next reschedule, which the next app open does. Spec §10 says so now.
- **The text is split at its full stop**: "Today: Walking" as the title, "Easy 10 min · Medium
  12 min · Hard 15 min" as the body. Android shows the app's name above it already. Spec §10
  says so now.
- **The status-bar icon is a white sword vector** (`res/drawable/ic_stat_ffr.xml`), the
  plugin's `smallIcon`, tinted amber; without one Android draws a plain square.

### Screens

- **Today's cards sit above the task**: the goal offer (Raise to N+1 / Keep N); one card per
  waiting chest ("Week of 2 Mar", "4 active days, goal 3", Open the chest, then "+12 effort
  tokens · +150 gold" until dismissed); and one per unplaced track ("New track: Mobility. Your
  hero gains Agility and an empty trinket slot", Place Mobility). Placing there skips the redo
  dialog's confirm, since there is no level to reset.
- **Progress lists the recent weeks** (the newest eight on record): "3 of 3 days", with a ✓ for
  a goal met and nothing for one not met (§14.6). A week with no session has no row and isn't
  listed.
- **Today waits for the opening checks** (`Store.settled`) before reading, so a chest or an
  unlock found by this open shows at once.

### Verified

- **T10 and T11 pass**, with data tests for the week in the logging transaction, closing
  (Tuesday, or Monday once Sunday is logged), a chest paid once, the goal offer accepted (this
  week's row takes the new goal) and declined, an unplayed week resetting the run, the unlock
  inserted unplaced and joining the rotation once placed, a goal changed in Settings, migration
  2's backfill, and Reset progress clearing a week, an opened chest and an unlocked track.
- **On the web build (2026-12-11)**, at 375×812 in playtest mode, on the Phase 3 playtest
  database: migration 2 rebuilt its week (Dec 21, 4 of 3 days); with that Sunday logged, the
  chest showed on Monday and paid +17 tokens and +150 gold; a second played week unlocked
  Mobility on Today ("gains Agility and an empty trinket slot"), placed without a confirm, in
  the swap list and on the Hero tab, with "Mobility unlocked" in "While you were away"; four
  weeks of four days brought "Raise it to 4?" on the Tuesday after, and Raise set the goal to 4
  and the run to 0; Progress listed the weeks. Settings shows the web note in place of the
  reminder. No console errors from the app (the only errors were "overlay does not exist",
  from the test script clicking Onward again on a closing modal).
- **Not yet on a device**: the reminder firing, its permission prompt and its icon.

### After the Phase 4 phone playtest (2026-12-13)

The playtest (feedback ask `2026-12-11-fit-for-the-realm-phase-4`) rated the reveal 4/5 (it was
3) and the daily pull 4/5 (it was 2), and settled Done, Hard-only drops, the chest's day, the
unlock pace and the goal offer as they are. The week chest got 2/5 and the road 3/5: "Opening
the [chests] to get rewards I don't understand isn't great", "I need to see progression a bit
differently", "What am I striving for?". The reminder, the Android boot and Reset were not
answered. Decisions:

- **The road stops at the Dragon** (the playtester's answer). Spec §16.
- **The road is ten scenes instead of a list**, the playtester's "screenshots of the hero
  progressing through". `hero/scene.ts` draws each zone's land and boss and a hero wearing their
  gear, all from simple shapes (§12's placeholder art). A beaten zone's scene shows the gear worn
  the day its boss fell, read from the journal's `item` entries because those outlive an item
  that is let go. A swap made by hand isn't in the journal, so a past scene can miss one.
- **The next boss is always in view**, on Today and on the Hero tab: its name and floor, power
  against power, and about how many days' walk is left. It is the nearest answer to "what am I
  striving for" the rules already had; it only showed once the hero was camped.
- **The reward screen shows the walk and each fallen boss** as scenes, above the same journal
  lines.
- **Items can be let go**, one or all of a slot's spares, and **a tempered one gives back every
  token spent on it**. Full rather than part: the tokens were earned by exercise (§14.5), and
  nothing is gained by it, since an untempered item gives none (§14.4). An equipped item is
  refused, so letting go never changes power. Spec §4, §8.4 and §14.5.
- **Temper says what it does**: one line in the open slot, and "Temper to 11 · 3 tokens" on the
  button.
- **Tokens and gold say what they are for where they are earned** (`TOKEN_USE`, `GOLD_USE`): on
  the chest, the opened chest and the Hero tab. This explains gold but doesn't give it a use;
  only the Phase 6 village does.
- **Exercise names are explained before they are chosen**: placement shows each exercise's cue
  where it first appears, the dead bug's cue says where the name comes from, and the mobility
  card lists its six stretches with a cue each, which §3.2 asked for and Phase 1 had left out.
- **Skip day and Skip week are on Today** in playtest mode (the playtester's request). A week's
  skip is seven days with nothing logged, short of the ten that bring the comeback.
- **Is a mini-game a good idea? Yes, within limits**: opened by the week's active days, paying
  gold and curios and never power (§14.4), and never required. Two sketches are playable from
  Today in playtest mode (`sketches/`): a **duel**, reading the next boss's tells, and a
  **delve**, choosing doors and when to turn back. They save nothing and are not in the spec's
  v1; the next ask picks one, both or neither.
- **For Phase 6: gold outruns the village.** Two weeks of daily Hard tasks in the test game earned
  1990 gold, and §3.5's six buildings cost 2320 together, so the whole village would be built
  almost at once; a chest's 150 is also less than one day's 192 on the road in zone 4. The prices
  (or the chest) need another look when the village is built.

Verified on the web build at 375×812 in playtest mode, from a new game: first run with the cues,
fourteen game days of Hard tasks through three bosses to a camp at the Bog Hag, the reward
screen's walk and boss scenes, the chest, the Hero tab's scenes with the right gear for each
date, a temper and its refund (57 → 60 tokens), four spares let go at once, both sketches (gold
and tokens unchanged after), Skip week, and Mobility placed and opened. The later bosses' scenes
were checked by moving the test hero to the Dragon's Lair in the database. One "overlay does not
exist" console error came from clicking Save before the modal had finished opening; the next
click saved.

### After the round 5 phone playtest (2026-12-14)

The playtest (feedback ask `2026-12-13-fit-for-the-realm-road-and`) rated the scenes, the next
boss and the daily pull 4/5, the duel 4/5, the delve 3/5 ("a bit dull") and the week chest 2/5. It
chose the duel, with the player fighting every boss, and the mini-game before the village. Two
things were missing: "Didn't really see anything different when at the boss. No 'big fight'" and
"I want to see constant fights at a level in the RPG section". Decisions:

- **A new Phase 5, The fight; the village and polish become Phase 6** (the playtester's order).
- **A boss no longer falls in the simulation.** The hero camps and waits, however strong. A player
  who never fights stays in their zone; gold still accrues, and nothing nags (§14.6).
- **Winning opens the road and gives nothing else.** The next zone already pays more gold an hour,
  and a bounty would only add to gold that outruns the village.
- **Losing costs nothing and can be retried at once.** Failing at a game must never make a day's
  exercise feel wasted. Exercise still decides: power opens the duel, power to spare adds hearts.
- **Gear matters in the duel by slot, not by quality**, one plain perk each. Quality already counts
  through power.
- **The rules are stricter than the sketch's**: a wrong answer usually costs a heart, the tells
  change at half health, and T12 holds that hammering buttons loses. The tells are the skill, so
  each boss has its own six.
- **Time to answer starts at 6 seconds**, long enough to read a new line. It is a guess until
  the next playtest. With reduced motion there is no clock, so the duel can be played by anyone
  who needs longer.
- **The fights along the road are decoration**: no drops, no extra gold (§14.4). They go by faster
  as power rises, so getting stronger shows.
- **The road canvas decides for itself whether it is on screen.** Ionic detaches a hidden tab from
  change detection, so an input or effect never reached it and the loop ran on behind other tabs.
- **The duel sketch became the real thing and the delve was removed.** The playtester wants at
  least two mini-games; the second is to be designed (§16). Playtest mode has a practice duel with
  any boss, because the later ones are months away.
- **A chest no longer says what is in it before it is opened** (the playtester's note). Its opening,
  the let-go screen and better art are one later design pass ("those can come later"). §16.

Verified on the web build at 375×812 in playtest mode: a reset game walked to the Boar, "Fight" on
Today, the boss on the reward screen and its "Fight now", leaving and coming back, the win from the
Hero tab (saved over a reload, zone 2 entered), a rematch, practice duels with the Bog Hag won, lost
and left to time out, reduced motion (no clock, waits for the player), and the road's loop stopping
off the tab, scrolled away, and starting again. The browser pane was hidden, so motion was checked
frame by frame and not watched at speed.

The next playtest is feedback ask `2026-12-14-2026-12-14-fit-for-the`. It settles the time to
answer, how hard the duels are, the second mini-game and what is built next.

### After the round 6 phone playtest (2026-12-17)

The playtest (feedback ask `2026-12-14-2026-12-14-fit-for-the`) rated the boss moment and the duel
4/5 and the daily pull 4/5, the road's fights 3/5 ("closer… but still a bit on the boring side").
Every boss was too easy and the time too long; the first half's signs were "pretty obvious", and
"there was no point where it really felt like I was likely to lose". It asked for the fights on
Today too, and for the arena and the forge to be sketched. Decisions:

- **A heavy blow that lands costs two hearts** (the playtester's ask), and **hearts start at 3**.
- **About half the time to answer**: 3.5 s at the first boss down to 2.15 s at the Dragon, less
  while raging, boots +0.75 s. Reduced motion still has no clock.
- **A raging boss feints**, the "curveballs" made a rule: a wrong sign first, then the real one.
  It rewards waiting to be sure over answering at once, which more numbers could not.
- **Why not harder numbers alone**: simulated, a player right 90% of the time still beats the first
  boss 91% of the time on three hearts. The difficulty has to come from pressure that makes the
  player wrong more often, so the numbers stay forgiving and the time and feints do the work.
  T12 now holds that a careless player (one wrong in four) loses the first boss often.
- **The player can leave a duel mid-fight**: there was no way out but the phone's back button.
- **The road's fights show on Today too**, in place of the walking picture, with elites, hard blows
  and sparks for "a little something". What is still missing is the next ask's question.
- **The arena and the forge are sketched**, from Today's playtest bar, saving nothing. A tapper hitting
  one spot cleared six waves of the first arena draft without a scratch, so foes now come in pairs,
  waves speed up faster, and every strike has a moment's recovery.
- **No phone checks in the asks** until the playtester asks for them (the reminder and the Android
  boot wait "for quite some time"). Phase 4's acceptance waits with them.

Verified on the web build at 375×812 in playtest mode, from a new game: the fights on Today, a
real duel with the Boar won with a feint seen, a feint on screen against the Dragon, leaving a
duel mid-fight, the arena (a one-spot tapper now loses hearts by wave 6), the forge (blind timing
gives Rough), the playtest bar, and no console errors. The pane was hidden, so motion was checked
frame by frame.

Next ask: `2026-12-17-fit-for-the-realm-harder-duels` (the duel now, what the road still lacks, the arena
against the forge, and what gets built next).

### After the round 7 playtest (2026-12-17): the village

The playtest (feedback ask `2026-12-17-fit-for-the-realm-harder-duels`) rated the duel 5/5, with
the first boss, the late bosses and the time all "about right", the feints good, and "in a good
spot for now"; it had felt it might lose, though it always won. On what the road lacks, it
wanted all three (things to find, moments, variety); the daily pull held at 4/5. The arena got 2/5 ("not fun as it is"), the forge 4/5
("needs some slight variation so it isn't all the same"), and the caravan was asked for. The
village comes next. Decisions:

- **The duel stays as it is.** Nothing about it changes this round.
- **The village is built** (§3.5, Phase 6): the six buildings with their story cards in `content`,
  `GameRepo.village()` and `build()`, and a Hero | Village switch on the Hero tab. Building runs
  the simulation first, as equipping does, so gold walked in counts. Any order: the costs already
  make the Well first and the Watchtower last, and a forced order would only stop a player saving
  up for the one they want.
- **No journal entry for a building.** The journal's `kind` CHECK has no such kind, and widening it
  means rebuilding the table in a migration; the village table's `built_at` already records it,
  and the story card is the moment. Revisit if the journal should tell it.
- **The village picture** is placeholder art like the road's (§12): two rows of plots, each
  building drawn in shapes, and a villager beside each one so the green fills as the village grows.
  Each building says how much more gold it needs and about how long the road takes to find it,
  from the zone's gold an hour, so gold has a visible use at last.
- **Export data and Delete all data** (§11) are in Settings. Export hands a JSON dump of every
  table to the share sheet (Meal Planner's helper; a download in the browser), so
  `@capacitor/filesystem` and `@capacitor/share` join the app's own package.json. Delete all
  clears every table in one transaction and opens first run again.
- **The arena is dropped**, as the playtest asked. **The forge varies** each heat after the first: the
  heart moves, narrows by 8% a strike, and about half the heats surge (slow at the ends, quick
  through the middle, which the HUD names). The first heat stays plain to learn on.
- **The caravan is sketched.** Three guards start at the cart; raiders come from ahead and behind,
  a horn (and a red edge) warns which way and how many three seconds before; a tap sends the
  nearest free guard; a guard holds one raider at a time, so a group needs guards in depth. A
  first version caught raiders again after they had slipped past a guard, which made standing
  still win every crate; fixed. Simulated over 400 trips each: no taps brings home 2.75 crates of
  6, one guard sent toward the horn 3.85, a player who splits the guards by side and staggers them
  5.3 (all six in 53% of trips). Spreading the starting guards made standing still worth 4.2, so
  they start at the cart and placing them is the first choice.

Verified on the web build at 375×812 in playtest mode: the Village side, all five cheaper buildings
built with gold from skipped weeks, their story cards, and gold refusing what it can't cover; Export
data (all nine tables, the village rows included); Delete all data refusing a wrong word, then
clearing everything and opening first run; the forge's varied heats; and the caravan drawn before
the first tap, warning, holding and ending.

Next ask: `2026-12-17-fit-for-the-realm-the-village` (the village and what it should do next, the
caravan against the forge for the second mini-game, and what gets built next). Its last box still
calls the road answer missing; it was not: finds, moments and variety on the road wait for the
design pass.

### After the round 8 playtest (2026-12-19): revisit the design

The playtest (feedback ask `2026-12-17-fit-for-the-realm-the-village`) gave the village 2/5 ("a
sink for gold, but it is meaningless"), the caravan 3/5 (too easy), the forge 5/5, and the daily
pull 3/5, down from 4. It chose the forge as the second mini-game, asked for ten mini-game
concepts, and put the design pass next, with a note that the overall design needs revisiting: the
RPG should be what drives the exercise, and rewards walled off from progress feel worthless.

- **Nothing in the game's rules is changed this round.** The note questions spec §14.4 itself, the
  rule that kept every non-exercise reward from counting, so changing the rules before the player
  picks a direction would be guessing. Instead `docs/fit-for-the-realm-design-revisit.md` (a
  registered artifact) diagnoses why nothing pulls (one number, no choices, rewards walled off,
  nothing waiting), proposes restating §14.4 as "nothing raises power without exercise behind it",
  and offers six proposals (stats that bosses demand, choosing today's training, a village whose
  buildings act on exercise, quests, rewards that count, road events) and ten mini-game concepts.
- **The design pass waits** on that choice: art for rules that are about to change would be made
  twice. The next ask says so and asks for the order.
- **The forge's late strikes are eased:** the heart narrows 5% a strike (was 8%) and the glow
  quickens 15% a strike (was 25%), so the fifth strike is about 1.75 times as hard as the first,
  not 2.9.
- **The caravan stays a sketch** for now; the next ask asks whether to drop it.

Verified: the app's lint, typecheck and tests (the forge's widths and speed).

Next ask: `2026-12-19-fit-for-the-realm-design-revisit` (the restated rule, which proposals and in
what order, which mini-game concepts to sketch, the forge's late strikes).

### After the round 9 playtest (2026-12-20): stats that matter, choosing today's training

The playtest (feedback ask `2026-12-19-fit-for-the-realm-design-revisit`) took the restatement of
§14.4, "nothing raises power without exercise behind it"; wanted all five proposals (stats that
matter, choosing today's training, a village that does something, quests, rewards that count) and
**stats that matter and choosing today's training first**; asked for the caravan reworked now; found
the forge's late strikes about right; picked six mini-game concepts to sketch (archery, brewing,
the river, sparring, the map, the bells); and asked for research into what pulls players into
successful idle RPGs, since "the driver needs to be strong".

**What the research says** (read 2026-12-20):

- Idle and clicker players are driven most by **completion and power** and least by excitement
  (Quantic Foundry's motivation profile of the genre, via gamedeveloper.com, "The surprising
  profile of idle/clicker gamers"). A visible list of things to finish and a power number that
  keeps rising are the core of the pull, not twitch play.
- A **core loop alone has a finite draw**; the long tail comes from a meta loop that resets and
  re-frames progress (prestige, new game plus) (Machinations, "Idle games and how to design them";
  Anthony Pecorella, GDC Europe 2016, "Quest for Progress"). Reward pacing and where the first
  prestige falls are the main retention levers (onirealms.com, "How to design an idle game").
- **Something waiting at every return:** AFK Arena's chest fills while you are away, caps at 12
  hours and sits on the main screen, so every session opens on new possibilities; bounties give a
  short list of jobs to send out (gamedeveloper.com, "Flexible time session design in AFK Arena").
  The shape is log in, spend everything, log out.
- **Fitness gamification fades** over months unless it adapts to the person: personalised goals
  (player modelling) sustain activity, long-term persistence comes from habit and reward
  motivation, and too much gamification causes stress (JMIR Serious Games 2020, e19968; Frontiers
  in Psychology 2023, 1286463; PMC10807424).

What that means here: boss demands are a completion list tied to exercise (this round); quests and
a village that acts on exercise would be the "something waiting" (next); a prestige layer fits
after the Dragon and is a later question. Demands are relative to the player's own levels because
of the personalisation finding.

**Stats that matter: each boss demands stats (spec §7.7).**

- Each zone's boss demands one to three tracks (`Zone.demands` in `content`), first one at a time
  so each new track is introduced (legs, walk, push, mobility, core), then pairs, then walk, push
  and legs for the Dragon. Mobility and core only come into demands from the fourth boss, after
  they normally unlock; a demanded track not yet placed is left out rather than walling the road.
- **Targets are relative, set at zone entry, stored once** (`boss_demands`, `hero.demands_for`,
  migration 3): the level then plus one, capped at the ceiling. Absolute levels would punish a
  low placement and ignore a high one. Stored, so a target never moves under the player.
- **Calibration** (`r10-calib.mjs` in the session scratchpad, a steady player logging Hard five
  days a week in rotation): walk, push and legs stay within a level of each other, about L 2 at
  boss 1, L 4 at boss 4, L 6 at boss 7 and L 9 at the Dragon (about day 175). So +1 at entry is met
  by steady rotation by the time power arrives, and a player who trained one track only is about
  four Hard days short per demand: a nudge, not a wall.
- **The duel is unchanged.** Stats decide whether the duel opens, not how it plays: giving each
  stat a duel effect would undo the round 6 and 7 tuning that the player rated 5/5. The next ask
  asks whether stats should also act in the duel.
- Existing saves get their current boss's demands at the next catch-up; reset progress and first
  run set them for boss 1; delete all clears them with the rest.

**Choosing today's training.** §5.2's swap already let the player pick another track. What was
missing was a reason: Today now offers **"Train Legs today for Endurance"** while a demand is unmet
on another available track and today's task is open (the same swap, today only), and a task on a
demanded track says "Old Boar of the Barley demands this. Hard counts most." The Hero tab and
Today show each demand: level against target, ✓, or about how many Hard days to get there.

**The caravan, reworked** (round 8 found it too easy): groups every 3.5 to 5.5 s, larger as the
trip goes, from both sides more often, and **archers** from a quarter of the way: they stop out of
a guard's reach (0.55 of the road) and shoot a crate 1.5 s after stopping, then every 4 s, three
arrows, unless a guard goes out to them. Simulated 400 trips per strategy (`r8-sim.mjs`): a
careful player (guards split by the horn and staggered, then out to each archer) keeps 4.6 crates
of 6 and all six 27% of the time; one guard sent to each horn plus out to archers keeps 2.0; one
guard to each horn without chasing archers keeps 0.2; idle keeps 0.1.

**Mini-game sketches:** three of the six picks, archery, brewing and sparring, chosen to try three
different skills (aim and timing, a puzzle, memory). The river, the map and the bells are next
round's: six at once was more than one round could make well.

Verified: the libs' and the app's lint, typecheck and tests (T13; demands set at first run, reset,
catch-up and each win; a win refused while a demand is unmet; the caravan's archers; the brewing,
sparring and archery rules), and the production web build at phone size: a fresh game's Today shows
the Old Boar's Endurance demand, "Train Legs today for Endurance" swaps the task, and all five
sketches play, with no console errors.

### After the round 10 playtest (2026-12-27): the village does something, rewards that count

The playtest (feedback ask `2026-12-20-fit-for-the-realm-stats-that`) gave the demands 5/5 ("made me
want to do that exercise") and difficulty about right; kept stats out of the duel; picked **C and E**
of the design revisit next; rated the caravan 2/5 again, archery 4, brewing 5 and sparring 5, the last
too easy a way to learn a duel move; asked for a graphics pass, "especially for archery"; and said the
road "needs a bit more work, but no clue on what way". Daily pull 3/5.

**One rule for every effect:** it acts on exercise, on what exercise earned, or inside a duel. None
adds to the power number by itself, so §14.4 holds without exceptions to argue about.

**The village (spec §3.5).** Three levels a building, a level's effect replacing the one below.

- Prices (46,000 gold in all) are set so that a steady player's gold by the last third of the road
  buys most of it, not all: there is always a next thing, and an order to choose. The first levels keep
  their old prices, so a village already built keeps what it has, at level 1.
- The Tavern pays gold for each task until quests (proposal D) give it a job of its own.
- The Watchtower names coming demands, then the next boss's signs, then its raging signs. Knowing a
  sign beforehand makes a duel easier without playing it for you.
- The festival is gold by boss × levels built, so a grown village makes a win bigger.

**Relics (§3.6).** One worn at a time, so ten wins give a choice and not a pile. Which are owned
follows from `bosses_cleared`; only the one worn is stored (`hero.worn_relic`). A save that has
already beaten bosses owns their relics at once.

**The forge (§8.5)** moved from the sketches into the game. It opens the day the goal is reached, so
the third task of the week pays something the same evening, and stays a week more so nobody has to play
on the day. One try: the result is saved with the fifth strike, so closing the app can't buy another.
Less than a Masterwork still pays tokens, so lighting it is never wasted.

**The week chest (§9.1)** keeps its fixed grant and adds one pick of three. The gear is rolled from the
week's own seed and shown before choosing, so it is a choice and not a gamble (§14.4: no loot boxes).

**Tokens spent are stored per item** (`items.tokens_spent`, migration 4, filled in for old items by the
old price list). With the Smithy's discount and free tempers, letting an item go could otherwise give
back more than was paid.

**Balance.** With Chapel 3, Watchtower 3 and the best heart relic, a player who guesses still loses
most duels at bosses 5, 7 and 10 (T14).

**Mini-games.** The caravan is gone after two rounds at 2/5. Sparring starts at four, runs quicker, and
from six the trainer feints: a crossed-out drill to leave out, somewhere new each round. A move would now
take nine in a row, up from seven. A quick extra tap after a finished sequence
used to count as a slip in the next one; it no longer does. Archery is redrawn: a straw butt on a green,
a windsock and leaves that show the wind, arrows that fly and stay, and a bow that bends.

Verified: the libs' and the app's lint, typecheck and tests (T14 to T16, migration 4 on an old save,
relics, the forge and the chest's gear); and the production web build at phone size from a fresh game:
all six buildings raised, the forge lit by the third task and a Masterwork tempering the boots, a chest's
gear picked, the Old Boar beaten for its tusk and a 100-gold festival, the Watchtower's signs, archery,
and sparring to nine with its feints; no console errors.

### After the round 11 playtest (2026-12-28): something on the road

The playtest (feedback ask `2026-12-27-fit-for-the-realm-village-relics`) gave relics 5/5 and the forge
and gold 3/5 each; would "always take the tokens" from a week chest, since gear is only worth a pick when it
is new and "new gear every week [is] likely to power creep"; and picked **the road** next, with **meetings and
landmarks together**: "Maybe needs something interactive, like things to do that contribute to the fight,
helping you get further faster". Daily pull 4/5, up from 3.

**Stops on the road (spec §3.7, §7.8).** One for each session logged, never for time passed. That keeps
§14.4 simple (everything a stop gives has a session behind it), gives each task something to open the same
day, and leaves nothing to miss: a stop waits until it is answered.

- **Landmarks feed the duel, meetings feed the journey.** The user asked for both "contribute to the fight"
  and "get further faster". Archery, brewing and sparring move into the game as the landmarks' games, which
  also answers "how are we going to work them in?".
- **Having it done counts as a fair showing.** The mini-games stay optional (§16), and nobody loses a
  preparation for not wanting to play one.
- **Preparations survive a lost duel**, since losing costs nothing (§7.6).
- **Grades are 1 or 2, and a fine draught gives time and not a second heart.** With bigger numbers, guessing won
  55% of duels at boss 5 with everything prepared. Hearts help a player who guesses as much as one who
  reads; time helps only the reader. Now guessing wins at most about 41% (T17).
- **Sparring ends at seven at a landmark.** That is already a fine showing, so going on could only cost time.
- **Gold buys walking only.** Paid for tokens or conditioning, it would buy power.
- **Hours while camped are saved,** not lost, and the button says "once this boss falls". A hero held up by a
  demand for a week can cross much of the next zone at once when it opens. That is the "further faster"
  asked for, and the next boss's own demands still set the pace.

**The Tavern** gives 3 hours of walking a level at each stop in place of gold. Gold already came too easily
("still feels too easy to come by"), and the Tavern was the one building nobody wanted. In a model of a steady
player the whole village (46,000 gold) is now finished around day 140 to 151, from 131 to 143 with the old
Tavern; the Dragon falls between day 145 and 196. What gold is for after that is open, and asked.

**The week chest** swaps gear and gold for rations and a charm, so the three picks are different kinds of help
(stronger, further, readier) and none depends on what is worn. Items from old chests stay.

**Letting go** now says on each button what comes back, and "nothing back" when it is nothing.

**Not built: duel moves.** "Have we really thought through the new move part of sparring?" No. It is put as a
design question in the next ask, before any of it is made.

Verified: the libs' and the app's lint, typecheck and tests (T16, T17, migration 5 on an old save, stops,
banked hours, chest picks), the whole repo's check, and the production web build at phone size from a fresh
game: all three games at Hearthfield's landmarks, five meetings answered while camped, a chest's rations, the
Old Boar beaten with all four preparations showing in the duel, the saved hours walked into Brackenwood; no
console errors. Not seen in the browser: an older save opening (its migration has a test) and a paid choice
the hero can't afford.

### After the round 12 playtest (2026-12-31): quests, and power that moves

The playtest (feedback ask `2026-12-28-fit-for-the-realm-the-road`) gave the road 3/5 as a reason to look and
daily pull 3/5, down from 4: "It actually feels too busy now … a lot of them also look like they'd fall into easy
skip habits", "being able to advance an extra day at every event would make things way too fast". It picked
**quests** next, and reported "I logged a lot of days and gained no power. That doesn't feel right."

**Training (spec §7.1).** The report was right. In a model of a steady player, 74 to 85% of logged days left power
unchanged, with runs of 55 to 106 such days: conditioning fills in a week, and after that only a Hard task could
drop gear or lead to a promotion, and tokens do nothing until spent. Now every task adds 1 or 2 to its track's
share of base power.

- **Capped at 8 of the 10 a level is worth,** so a level up is always a step up and Hard is still what raises
  the ceiling. With it, the share of days that move nothing falls to about 15% for a mix of tiers.
- **Derived from the sessions,** not stored, so it needs no migration and an old save has its training at once.
- **Bosses weren't retuned.** Boss days in the model barely move; the demands (§7.7) set that pace.
- **The reward screen always says "Hero power X → Y" and why,** also when nothing moved. The Hero tab says what
  conditioning is, which the user had to ask.
- **"About N promotions away" shows only when power is short.** It also showed with power enough and a stat
  missing, where it was wrong.

**Quests replace giveaways (spec §3.7, §7.8).** The user's "Quests", "too busy" and "no apparent downside" have one
answer: the people on the road stop handing things out and ask for exercise instead.

- **From meetings, not a board at the Tavern:** the stories and their follow-ups are kept, and Today gains no
  new place to look.
- **About two a week, two at a time.** 60 hours between meetings falls on the third day whatever the hour.
- **No quest names more than three tasks,** and no deadline: §14.6 forbids anything that says "too late".
- **No walking as pay,** so nothing skips days. `banked_hours` stays in the schema, unused; what was owed became
  tokens.
- **The Tavern** now adds tokens to each quest, since its hours went with the walking.

**Landmarks are earned.** Having it done gave the same as a fair try, so skipping was the sensible choice. Now a
poor showing or walking past gives nothing, and fine is harder (22 points, nine in a row, recipes of four herbs or
more). What they prepare is unchanged.

**The week chest has no pick.** "I'd always take the tokens."

**Yesterday's log opens no stop** (§5.5): it is for a forgotten tap, and two meetings in a day was the complaint. The
exercise itself counts in full, quests too.

**Today puts the task first.** Everything that can wait is under it, and the road strip moved to the Hero tab.

**Migration 6 deletes nothing.** The first version removed old meetings with a DELETE. The tests passed, but on the
web build jeep-sqlite joins the lines of any script containing one, so its first `--` comment swallowed the rest,
and the version was still recorded: the save would not open. Found in the browser before it shipped. A test now
keeps deletes out of migrations.

**Not built, and asked next:** bosses that fight differently ("the current duels are all basically the same"), duel
moves and whether they fade, making the village yours, and a second journey.

Verified: the libs' and the app's lint, typecheck and tests (T4, T10, T16, T17, migration 6 on an old save, quests,
yesterday), the whole repo's check, and the production web build at phone size. There, a round 12 save opened and
migrated, and a fresh one got to the first screen; on the older save, a landmark walked past, a brew spoiled for
nothing, a quest taken, trained for and paid, yesterday logged with no stop, a chest opened, and a level up; no
console errors. Not seen in the browser: a ward quest, a follow-up meeting, and letting a quest go (each has a test).

### After the round 13 playtest (2027-01-02): bosses that fight differently, duel moves, and a hero for real days

The playtest (feedback ask `2026-12-31-fit-for-the-realm-quests`) found power right now, gave quests 4/5 and daily pull
4/5, up from 3, and called the game "still too busy". It picked **bosses that fight differently, with duel moves** ("feel
free to try a few at once"), moves that get better and are never forgotten, and asked for four other things in its notes.

**Three kinds of round, not ten (spec §7.6).** The answer was "a few different kinds of fight", with tricks as "a great
thread to pull". So signs, runs and a far boss, and four tricks laid over them; the Dragon uses all three. Each boss is told in a line before
the duel, because a new rule found out by losing would feel like a cheat.

- **Health is set per boss now,** not by a formula: a clean run deals three times what a sign does.
- **The balance was measured,** over simulated duels for every boss, move and rank. Guessing wins at most 6% bare and under half with every
  preparation; reading seven rounds in ten wins at least 60% prepared. Two things had to give for that: a round
  seen through charges nothing (the clear eye paid for itself), and the Troll heals 3.

**Duel moves.** Three, three ranks each. Eight lessons teach all there is (the great blow comes with the hero).

- **A lesson is spent on a move the player picks,** rather than each yard teaching its own: a choice, and no yard is the wrong one.
- **Lessons come from a fine showing at sparring or from a quest,** so sparring has a reason past the next boss, and
  exercise is behind both (§14.4). They add no power.

**Sparring was random, but each round kept the one before,** so it looked learned by heart. Now each round is new, which is harder: fine is seven
in a row, not nine.

**Quests: deeds and better pay.** "I always take the tokens" and "run past a library": eight meetings ask for one task and a small
thing in the world with it, and some quests pay a lesson or a piece of gear. A deed is a box the player ticks. No location: §14.3 forbids sensors.

**Less busy.** One card under the task at a time and a count of the rest, and one quest at a time, not two.

**Done stands at the foot of the screen.** The six stretches opened inside the chosen card and pushed Done off it. They are listed under
the cards now, and Done names what it logs, since the card may be out of sight.

**Two heroes on the Playtest Hub (§11).** The user wants to use the game daily while it is still being designed, without
installing it. A switch for the test controls on one save was turned down: one skipped day would put the real hero in the future for good. So each has a
database of its own, the old name staying with what was played there.

- **The save is in that browser,** so the app asks the browser to keep it, and "Export data" became **Back up or restore**. Restore refuses a
  backup dated ahead, which is how a test hero's would arrive.
- **An automatic copy to the hub is not built.** It would cross §14.2 (no network). It is asked next.

**Migration 7** rebuilds `items` once more for its new source. It was opened on a round 13 save in the web build.

**Not built, and asked next:** equipment (owned or at a gym), mixed workouts and saved ones. The user said "eventually"; each changes what a
day's task is, so they are in §16 with that question.

Verified: the libs' and the app's lint, typecheck and tests (T12, T14, T17, migration 7, lessons, deeds, restore), the whole repo's check, and
the production web build at phone size. There, a round 13 save with 15 items opened in the new build; a deed was ticked and its lesson spent; the Boar was beaten for
real, and the Bog Hag, the Knight-Captain and the Dragon in practice; sparring reached seven and taught a move; a backup was restored; a daily
hero was made beside the test one and both kept their saves; a run and a far boss were played without motion. Not seen in the browser: gear from a
quest, and a backup restored from a file rather than pasted (both use tested code), and nothing was tried on a phone.
