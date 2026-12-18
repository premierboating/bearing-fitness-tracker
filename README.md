# Bearing

A phone-first strength and cardio log with a built-in coach. One web page, no framework, no build step beyond concatenation. The same page ships three ways:

- the website (Netlify): https://bearing-beta.netlify.app
- the iOS app (App Store, unlisted) built by Codemagic from this repo
- an Android APK from the same Codemagic pipeline, handed out directly

## Layout

```
web/                 the app itself
  part1.html         styles and the page shell
  part2.js           data: exercise catalog, standards, coach engine, state and migrations
  part3.js           rendering, handlers, accounts and sync, native bridge
  config.json        web address, Supabase URL and publishable key (public values)
  site_static/       icons, manifest, Netlify headers, privacy.html, support.html
  build_site.py      builds everything (see below)
  mk_test.py         writes test.html with a hook for the Playwright tests
  sounds/            the rest-alert tones (.wav), rendered by tools/render_tones.js from the synth patches in part3.js
  tests/             Playwright scripts and a mock account service
  tools/             render_tones.js
www/                 built copy for the native apps (generated, committed so Codemagic needs no Python)
plugins/bearing-native/  Bearing's own Capacitor plugin (iOS): the alert sound, keep-awake, and the Live Activity bridge
ios/App/BearingWidgets/  the widget extension: the Live Activity (lock screen and Dynamic Island) in SwiftUI
ios/, android/       Capacitor projects (generated once, hand-edited settings kept)
assets/              icon and splash sources
capacitor.config.json
codemagic.yaml       the cloud build pipeline
```

## Building

```
python3 web/build_site.py
```

That writes `web/setlist.html` (the single-file app), `dist/site/` (the Netlify site) and `www/` (the native copy). Netlify runs the same command itself on every push to `main` (`netlify.toml`: build `python3 web/build_site.py`, publish `dist/site`), so the website deploys from the repository; dragging `dist/site` onto the project still works as a fallback.

## Shipping a new app version

1. Bump `APP_VERSION` in `web/part2.js`.
2. For a store release also bump `MARKETING_VERSION` in `ios/App/App.xcodeproj/project.pbxproj` and `versionName` in `android/app/build.gradle`. Build numbers come from Codemagic automatically.
3. Run `python3 web/build_site.py` and commit `www/` with the source.
4. Push to `main`. Netlify builds and publishes the website; Codemagic builds the iOS archive, signs it with the App Store Connect key kept in Codemagic, and uploads it to TestFlight. The Android workflow produces a debug APK as a build artifact.

If a build sits at "Waiting for an available Mac mini M2" for more than about fifteen minutes, the Xcode image it is pinned to in `codemagic.yaml` has a full pool. Each Xcode version has its own pool of Mac minis, and `latest` is the busiest because every default build lands there. Pin a version that has capacity (26.6 as of December 2026) and push; `cancel_previous_builds` drops the waiting build and the new one starts within minutes.

## The rest alert

Settings under You: sound, vibration, both or nothing, and a choice of four tones. The tones are small synth patches in `part3.js`; the website plays them live through Web Audio, and `web/tools/render_tones.js` renders the same patches to `web/sounds/*.wav`, which `build_site.py` copies to the root of the site and of `www/`. The App Store app plays the file natively through `plugins/bearing-native` (AVAudioSession playback, mixed with other audio and ducking it), so it is heard with the ring switch on silent and through headphones. The lock-screen notification plays the same file; for vibration only it plays `silent.wav`, which carries the vibration without a sound. iOS plays no notification sound while the ring switch is on silent, whatever the app; that is a platform rule, not a setting. After changing a tone patch, run `python3 mk_test.py && node tools/render_tones.js` and rebuild.

## The Live Activity (iOS)

While a workout runs, the lock screen and the Dynamic Island show the exercise being worked on, what to do next ("Set 3 of 4 · 185 lb × 8", "Next: Incline press") and the rest countdown, with "Go" when the rest is over and "Paused" while paused. The web code builds that line (`liveLine`/`syncLive` in `part3.js`, sent through the plugin whenever it changes) and the SwiftUI views live in `ios/App/BearingWidgets`. `RestActivityAttributes.swift` exists in both the plugin and the extension and the two copies must stay identical; ActivityKit matches them by type name. The extension is its own target with bundle id `com.bengruver.bearing.BearingWidgets`, so it needs its own App Store provisioning profile in Codemagic (reference `bearing-widgets-app-store`); the `ios_signing` block picks it up by the bundle id prefix. iOS 16.2 or newer; older phones simply do not show it. The target was added with `ios/tools/add_widget_target.js`, since there is no Xcode in the loop.

## The 1000 lb club and achievements

Both are computed from the log, never stored as facts, so they agree on every phone. `clubStanding()` (part2) takes the best estimated single from the last 90 days for the squat, bench and deadlift families (sets of twelve or fewer, Epley/Brzycki blend); when a strict lift is missing, the closest barbell variant stands in and the card says so; tiers are 500, 750, 1000, 1200 and 1500 lb; the "lever" is the lift furthest below its usual share of the next tier (35/25/40). `achvList()` defines about thirty achievements across consistency, strength, volume, cardio and hydration, each with done/progress and, where the log can tell, the day it was earned; `achievements()` records first-earned dates in `state.ach.earned` (merged by earliest date in sync) and reports what is new, which the finish sheet celebrates. The first evaluation after the update records dates without celebrating.

## Goals and the drinks log

Goals live on Progress (`state.goals`, merged by id with the newest edit winning): a weight on a lift, a club tier, a body weight, workouts a week for a stretch, one run of a distance, total cardio distance, or drinks a week under a number. `goalProgress()` reads the value from the log and writes a pace line from the recent trend (`slopePerWeek` over the last 8 weeks of best singles or weigh-ins, or the average rate since the goal was set); goals reached during a workout show on the finish sheet, body-weight goals toast when a weigh-in lands them. The drinks log (`state.drinks`, same shape as water) is off until turned on under You; from that day a day with nothing logged counts as dry, which feeds the Dry week and Dry month badges, the two tiles, and the drinks goal. In the phone app an optional evening reminder (one repeating local notification, id 8) asks whether there is anything to log; tapping it lands on the drinks card.

## Running: distance targets and the race plan

Cardio items in a routine can carry a distance (`mi`, stored in miles) and a pace (`pace`, seconds per mile) alongside or instead of minutes; the editor shows them for runs and walks off the treadmill, Today's plan card shows "6.2 mi · 9:30 /mi", and the workout screen opens with the distance and the time it implies already filled in (`PLAN_DIST`). The race plan (`state.program`, built by `buildProgram()` in part2) is a dated list of runs: pick the race (5K, 10K, half, marathon), its date, the miles you run a week now, run days a week, the long-run day and a recent race or time trial. Paces come from that result by the Riegel curve (`paceZones`: easy and long hang off the predicted 10K pace, intervals off the 5K pace). Weekly miles rise at most 10% a week with every fourth week 20% down, the long run ramps from a third of the starting week to what the race needs (7, 9, 13 or 20 miles) and never past 40, 50 or 60% of the week, tempo sessions are an hour-race effort inside an easy run, intervals are 800s for 5K and 10K and mile repeats for the longer races, and the taper drops volume while the race week keeps two short shakeouts. Each run carries its own one-line reason. Today shows the day's run above the routines with Start run (the workout remembers its `pr` id, so the plan can tick it; a run of 70% of the distance that day also counts), the Plan tab shows the week and the whole plan, and saving a plan adds a race goal (`type: 'race'`: countdown, projected finish from the fastest recent run of 2+ miles, on-pace line against a target time). The `runWeek` tile shows Monday-to-today miles with a flag when the last 7 days beat the 7 before by more than 10%. Plans merge by newest `updated`; removing one leaves a tombstone.

## Hyrox

A Hyrox is eight 1 km runs each followed by a station in a fixed order (SkiErg 1,000 m, sled push 50 m, sled pull 50 m, burpee broad jumps 80 m, row 1,000 m, farmers carry 200 m, sandbag lunges 100 m, 100 wall balls), with loads by division (`HYROX_LOADS`, kilograms, men's open 152 kg push, 103 kg pull, 2 × 24 kg, 20 kg bag, 6 kg ball; pro and women's divisions scale). The Plan card holds the division and starts a session: the full race, either half, or the stations alone. A session is the active workout with `a.hx` (the sequence, the splits, and where the current segment started on the workout clock); Next records a split, Undo takes one back, and finish() turns it into one `hyrox` cardio entry with `w.hyrox` holding type, division, splits and total, so history, streaks and the cardio score see it. A race run elsewhere goes in by hand with a date, division and finish time. Progress shows the best full race, a best case (the best split of every station plus eight of the best average run split; only once every station has a time), the run split between stations against the fresh pace of logged runs, and a best/last table per station. Badges: Hyrox rookie, Sub-90, Sub-75, Sub-60. The Hyrox goal is a finish time; a full race under it, timed or logged, closes it. Burpee Broad Jump and Sandbag Lunge joined the library.

## Apple Health (phone app)

Under You, Apple Health is a switch. Turning it on asks Health for read access to workouts, heart rate, distance and energy (`health({action})` on the plugin: `status`, `request`, `workouts`), then pulls the last 30 days and again on every app open, newest sessions last. Each Health workout becomes one cardio session matched to the library by type (`HEALTH_MAP`; indoor runs and rides become the treadmill and spin bike entries), with distance, time, average heart rate (`hr` on the set, shown as bpm) and calories, remembered by its Health id in `settings.health.seen` so it never lands twice; a session logged by hand within 20 minutes of it is left alone, and strength workouts are skipped so lifting never doubles. Health never says whether reading was allowed, so a denied permission simply imports nothing. The entitlement lives in `ios/App/App/App.entitlements` (`CODE_SIGN_ENTITLEMENTS` on both App configurations) with the usage strings in `Info.plist`, and the App ID in the Apple developer portal needs the HealthKit capability ticked once, or the build fails at signing with a profile that lacks `com.apple.developer.healthkit`; Codemagic fetches a fresh profile on the next build.

What the watch recorded stays with the session (6.5). Health workouts that are not imported as sessions of their own, a strength workout from the watch while you logged sets in Bearing, or a run you had already logged by hand, attach their numbers to the session they overlap in time (`watchTarget`: at least half of the shorter of the two): `w.watch` holds the source ("Connect" is shown as Garmin Connect), average and max heart rate, calories, and time in five heart rate zones (`zonesFrom`: 50, 60, 70, 80 and 90 percent of max heart rate, each sample standing for the time until the next one, capped at five minutes) computed from the heart rate samples the plugin thins to 240 points per workout. Max heart rate is `settings.health.maxHr`, else 220 minus the profile age, else 190, with a select under You; zones are computed when the workout arrives and keep the max they were computed with. Fewer than one sample every two minutes is labelled rough. A Health workout with no matching session that ended in the last six hours is left unmarked and looked at again on the next import, since its session may not be finished yet. Imported cardio sets carry `hrMax` beside `hr`. The plugin's `daily` action returns resting heart rate per day and hours asleep per night (asleep stages only, the night taking the date it ends on, the source with the most sleep per night winning so two devices never add up); `state.health.rhr` and `state.health.sleep` keep 60 days and merge across devices by filling gaps. `readiness(tk)` compares this morning with the median of the previous 14 days (five values at least) and flags resting heart rate 7 or more above normal, or sleep under 6 hours or 1.5 hours under normal; `readinessCard` shows the numbers on Today and, when flagged and nothing is logged yet today, puts a light-day nudge above the plan. On upgrade the app asks Health once more for the new types and looks again at the workouts it skipped before (`settings.health.v`).

## Importing a program

Plan > Routines > Import takes a PDF, a photo or screenshot, or pasted text and turns it into routines and a plan. The reading happens in `supabase/functions/import-program/index.ts`, an Edge Function on the account project: it checks the caller's login against the auth service, counts that account's imports in the last 24 hours (`public.import_log`, from `supabase/import_log.sql`; ten a day), then sends the document to the Claude API (`claude-sonnet-5-5`, structured JSON output against a fixed schema) and returns days and exercises as written, with sets, rep ranges, timed holds, cardio minutes or distance and pace, supersets, rest, tempo and notes. The function needs the `ANTHROPIC_API_KEY` secret and "Verify JWT" turned off (the platform's check only understands legacy keys; the code does its own). `web/tests/fn91.mjs` runs it under Node with a Deno shim and a fake network. To redeploy from the dashboard, paste the file into the function's editor; when it has to be typed instead, `supabase/flatten_for_editor.py` makes a version the editor's auto-closing brackets cannot mangle (its header says what to watch for).

In the app, `matchEx()` (part2) maps each name to the library: both sides reduce to word stems with the search box's aliases plus a few program-specific phrases ("side raises", "military press", "assault bike"), scored so the same words in any order win, every word present with extras is next, keywords and group fill in after that, and a tie goes to the lift people log most. The review sheet (`impReviewSheet`, part3) shows every row as a dropdown of candidates with "Search the library", "Create as new" and "Skip", editable sets and reps (seconds for timed holds, minutes for cardio), the superset pairing, and a schedule choice: weekdays (replaces `state.plan`), a repeating order (`state.cycle`, rest days included), or routines only. Nothing is written until the button at the bottom. Photos are shrunk to 1600 px JPEG on the phone before upload; PDFs go as they are up to about 6 MB. Imports need the account service, so the website build without sync config shows why the button is off.

Circuits come through too (6.4). The reader numbers the exercises of a group ("3 rounds of", "AMRAP 12", "for time", "21-15-9", "EMOM 10") with `circuit` and describes each group once in the day's `circuits` (mode, rounds, minutes, rest, scheme); `impPrepare` keeps a group as one contiguous run of rows, drops a number that comes back later, and turns the description into block rules with `impBlock`, clamped to what the app runs: a ladder makes a for-time circuit, an EMOM's total minutes become cycles through its exercises, a group the reader numbered but never described gets rounds from the exercises' sets, and rest between rounds defaults to a minute. On the review each circuit is a box with the routine editor's own rule selects (`blockControls`, `blockSet`, shared with the editor) and per-round rows (reps, seconds, meters or minutes) and a Split up link; saving writes `routine.blocks` and `grp` on the items, exactly as the editor would, and the selects grow to hold a value the fixed lists lack (seven rounds, a nine-minute cap). A reply from an older function without the circuit fields still imports as plain rows.

## The food log

Off until turned on under You. The catalog (`FOOD_ROWS` in part2, about 200 everyday foods with a serving, grams and calories plus protein, carbs and fat per serving) is searched by name and keyword; what the user creates lands in `state.foods` (merged by id, newest `updated` wins) and what they log in `state.meals[date]` as items with a slot (breakfast, lunch, dinner, snacks), a serving count and the totals for that count, deleted through `deleted.m` tombstones so a removal survives sync. Targets come from the macro card (`macros()`, so they follow the goal and the body weight) unless the user types their own under You (`settings.food.targets`). The Today card shows calories against the target, the three macro bars and the day's meals; the add sheet has recent, frequent, own and full-catalog tabs, a copy of yesterday's same meal, "Just the numbers" for a one-off, and "Create a food" which saves under Mine. The week sheet averages logged days only. Two badges (`food7`, `protein7`) and three tiles (calories today, protein today, 7-day average) hang off it. There is no barcode or photo step on purpose: the catalog plus the user's own foods covers the meals people eat repeatedly, which is where the value is.

## Circuits: rounds, AMRAP, for time, EMOM

Consecutive items in a routine can share a group id (`grp`), and `routine.blocks[grp]` holds the rules: `rounds` (N rounds with a rest between), `amrap` (as many rounds as possible before a time cap, partial reps count), `fortime` (finish the rounds, the clock is the score, optionally with a rep scheme such as 21-15-9 that replaces each item's reps per round) or `emom` (one exercise per minute, cycling through the list). The editor offers "Circuit with X" between two items and "Make this a circuit" after the last one, then the block shows mode, rounds, rest, cap or scheme, a reps-per-round select per item (distance in meters or minutes for cardio items), "Add an exercise" and "Split up". `fixBlocks()` keeps a group contiguous and never also a superset. In a workout the block is one card (`blockCard`) running on the workout clock: a round counter or minute counter, the current exercise highlighted with weight and reps inputs and a Log button, Start for the timed modes (the first log starts it too), the block's own rest between rounds, Time! with a beep when an AMRAP cap runs out, minute beeps and auto-advance in EMOM, and Done or Finish circuit. Every logged set still belongs to its exercise (`blk` and `rnd` on the set) so history, volume and PRs are unchanged, and `w.blocks[id].result` (seconds, full rounds, extra reps) shows in the summary and in history. A routine rebuilt from a workout keeps its circuits. Single-exercise AMRAP sets were already there as the To failure chip on a set and Until failure in the editor.

## Sets and reps mid-workout

The Target row on an exercise opens a sheet to change sets, reps and the top of the range (or "until failure"). `retarget()` re-runs the coach for the new range right away: the weight and rep goals update, the draft follows unless sets are already logged, and a checkbox copies the change into the routine for next time.

## Accounts and sync

When `config.json` has a `syncKey`, an account is required: the app opens on a sign-in screen, and the whole log syncs as one row per user in the Supabase table `bearing_state` (row-level security: each user reads and writes only their own row). The key is Supabase's publishable key, which is meant to be public; the user's own session token is what grants access. Without a key the account features are hidden and the app is local-only.

Supabase setup lives in the project dashboard: the table and the `delete_user` function (SQL), email sign-in with "Confirm email" off, and the Site URL set to the web address so password-reset links land on the site.

## Secrets

None are in this repo. The App Store Connect API key (.p8) lives only in Codemagic. The Claude API key for program imports lives only in the Supabase project's Edge Function secrets. Netlify form submissions (the in-app feedback) go to the Netlify dashboard.

## Tests

```
cd web && python3 build_site.py && python3 mk_test.py
cd tests && node shot81.js                 # smoke test
(node mock_sync.js &) && node shot84.js    # required accounts against the mock service
node shot83.js                             # native bridge with a fake Capacitor (needs the mock too)
node shot85.js                             # the rest alert: settings, tones, notification sound, native player
node shot86.js                             # the Live Activity bridge and the pause fix
node shot87.js                             # What you track: confirm before turning a half off, notice in the exercise list, tiles restored
node shot88.js                             # sets and reps mid-workout, achievements at finish, the club card
node shot89.js                             # goals of every type with pace lines, the drinks log, merge rules
node shot90.js                             # the evening drinks reminder (phone app)
node shot91.js                             # the food log: targets, search and servings, edit and delete, quick numbers, own foods, copy yesterday, badges, merge
node shot92.js                             # import a program: pasted text, PDF and photo uploads, the review sheet, weekday and repeating-order schedules, errors
node shot93.js                             # running: the race plan (build, preview, today's run, done marks, edit, remove), distance and pace targets, the race goal, the weekly tile, distance imports
node shot94.js                             # Hyrox: division loads, a timed session (next, undo, finish, saved splits), a past race, the Progress card, badges, the goal
node shot95.js                             # Apple Health: the switch, mapping to the library, duplicates skipped, plan runs ticked, the website explains
node shot96.js                             # circuits: the editor (modes, rounds, rest, scheme, add, split), rounds with rest, AMRAP time-up, for time 21-15-9, EMOM minutes, results, routine kept
node shot97.js                             # importing circuits: block rules from the reader's description, the review boxes and per-round rows, rule changes, split, routines with blocks, a circuit workout starts
node shot98.js                             # watch metrics: heart rate, calories and zones attach to the lifting session and the hand-logged run they overlap, max HR on imported cardio, rough-sample label, deferred orphan, morning card and nudge, max HR setting
node --experimental-strip-types fn91.mjs  # the import-program Edge Function under a Deno shim: login, cap, validation, model call, response mapping
```
