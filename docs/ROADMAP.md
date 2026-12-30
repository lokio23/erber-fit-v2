# Erber Fit — Roadmap

## Why this exists

Between 2026-03-21 and 2026-06-05 there are 25 logged sessions, then a seven-week gap.
The training continued; the logging didn't. The data shows why:

- 5 of 25 sessions have **zero** sets logged (START tapped, nothing recorded).
- Sessions trail off partway through — 5 of 7 exercises, 6 of 8, 2 of 8.
- RPE entries decay to zero (11, 15, 13, 8, 5, 1, … 0).
- The notes field has been used **zero** times in 25 sessions.
- Only 8 of 25 sessions have `completedAt`, because COMPLETE WORKOUT rarely gets tapped.

Two causes, and both have to be fixed for either to matter:

1. **Logging costs too much.** ~5 touches per set × ~21 sets, on a phone, mid-workout, with a
   keyboard covering the card. Weight is re-typed on every set because `SetLogger` initializes
   its inputs once and never updates them.
2. **The payoff is broken or false.** Streak and weekly workout counts key off the rarely-set
   `completedAt`, so they read ~zero even during the densest training. The PR badge is
   structurally unreachable. Volume is inflated because every core exercise credits all ten
   muscle groups. Weekly-sets labels are dated to the wrong week.

Training style that drives the design: **straight sets — the same weight for every set of an
exercise.**

### Did it work? Yes — as of mid-November

The `backups/` snapshot taken 2026-11-13 holds **56 sessions and 1,008 logged working sets**,
last logged 2026-11-12 (LEGS A). The eight sessions before that all ran 18–24 sets with
`completedAt` set. Compare the five-of-25 empty sessions and eight-of-25 `completedAt` above.

The adherence problem this whole roadmap is organised around looks solved. Two caveats worth
keeping in view: effort is still unrecorded (65 RPE entries across 1,008 sets, and the newer
`effort` field was unused at snapshot time), and that snapshot predates the progression
rewrite, so nothing here yet shows how the reps-first engine behaves in a real gym.

---

## Stage 1 — The in-gym loop

One work session, two commits. Goal: a full session logged in ~28 touches instead of ~105,
with no keyboard, and metrics that tell the truth.

### Commit A — logging redesign

- [x] `ExerciseCard`: weight moves to a **header control** for the whole exercise, with −5/+5
      steppers, prefilled from last session's weight or the progression suggestion.
- [x] `SetLogger` becomes a **rep row**: reps prefilled from the previous set *in this session*
      (falling back to last session, then to target max), ±1 stepper, one large confirm tap.
- [x] Fixes the stale-prefill bug structurally — weight is entered once per exercise, not per set.
- [x] Warm-ups: a single **"done"** tick per exercise. No weight, no reps. They feed no metric.
- [x] Remove the notes UI. Leave stored notes on historical sessions intact.
- [x] Rest timer restarts between sets with equal rest (`App.jsx` needs a run id alongside the
      duration; `RestTimer`'s reset effect currently keys only on `seconds`, so logging a second
      set at the same rest interval never resets it).
- [x] Edit pencil targets the workout on screen. `TodayWorkout.jsx` passes `dayKey={selectedDay}`
      while displaying `program[selectedWorkoutKey]`, so editing PUSH A on a Saturday opens PULL A.

### Commit B — honest metrics

Visibly changes every number on the Progress tab. Separate commit so it can be reviewed alone.

- [x] Streak and workouts-this-week count sessions with **logged sets**, not `completedAt`.
- [x] Auto-set `completedAt` once the target sets are logged, so the flag stops being a lie.
- [x] PR badge works: exclude the live session from the PR baseline in `ExerciseCard`
      (today `findPR` includes the set being tested, so the comparison can never be true).
- [x] PRs rank by **estimated 1RM**, not raw weight — 185×6 (e1RM 222) should outrank 190×1 (196).
- [x] Fix volume inflation: add a `Core` muscle group and stop tagging core exercises with all
      ten groups in `src/data/workouts.js`. (Primary/secondary weighting deferred to Stage 2,
      where the library gains those fields.)
- [x] `WeeklySetsTrend` week labels use `getWeekStart` instead of the leftover Friday-based
      `(getDay() + 2) % 7` at `ProgressCharts.jsx:333`.
- [x] Minimal sync guard: on sign-in, union sessions by id and prefer the copy with more logged
      sets, rather than letting remote overwrite local wholesale.

### Nice to have if the session has room

- [x] Post-workout summary: volume vs last time, PRs hit, sets completed. Built as Stage 1.12.
- [x] Demote RPE to opt-in — now one tap behind an RPE button instead of always on screen.

---

## Stage 1.5 — Evidence alignment (from `PROGRAM-AUDIT.md`)

- [x] Program revised: leg extension on both leg days, core 24 → 6 sets/week, leg press
      dropped, lying → seated leg curl, seated → standing calf raise at 10 sets/week,
      all 60s rests → 90s. 141 → 125 sets/week, max 9 → 7 exercises per session.
- [x] `migrateProgram` rewritten — immutable, per-day `removedIds` tombstones so deletions
      stick, declarative revision specs so a migration can change rests and remove
      exercises (not just add them), and new defaults inserted in order.
- [x] `useLocalStorage` takes a `transform`, so migration runs once on load rather than
      on every render.
- [x] Volume zones reframed as efficiency, not safety; per-muscle bands (Core 4–12).
- [x] Deload autoregulated via `isProgressStalled` instead of a 6-week timer.
- [ ] **Stretch-position cues in the form guides.** Range of motion at long muscle lengths
      was the largest measured effect in the whole review — calves +15.2% vs +6.7%, biceps
      +8.9% vs +3.4%, hamstrings +14% vs +9% — and it's a cueing change, not a programming
      one. Highest-value content work in the app.

      Coverage as it stands: **36 guides against 103 working exercises in the library.** The
      gap is narrower than that ratio suggests — every exercise in `DEFAULT_PROGRAM` already
      has a guide *except* the four core movements (`ab_wheel`, `cable_crunch`,
      `hanging_leg_raise`, `russian_twist`). So this splits into two jobs of very different
      size:

      - [ ] Add the four missing core guides, and audit the 36 existing ones for an explicit
            stretch cue. 31 of them already mention a stretch somewhere; the point is to make
            it a named cue rather than a passing remark.
      - [ ] The remaining ~67 unprogrammed library exercises only matter once the library
            screen or the swap sheet surfaces them. Do it after Stage 2's library screen,
            not before.

---

## Stage 1.6 — The session doesn't fit the hour (from the November reports)

Revision 7 of `PROGRAM-AUDIT.md` took the exercise-selection and progression findings out of
[`reports/Hypertrophy pump session evidence.md`](../reports/Hypertrophy%20pump%20session%20evidence.md)
and [`reports/Muscle growth versus injury risk.md`](../reports/Muscle%20growth%20versus%20injury%20risk.md).
It left the **session-structure** findings on the table. They are the answer to the oldest
pattern in the log — the last 2–5 sets getting cut — so they belong here and not in the backlog.

- [ ] **Cut the general warm-up to exercise-specific ramp-up sets.** Eight general warm-up sets
      precede every session and equal more than a third of the working sets actually completed.
      No warm-up, a specific warm-up, an aerobic one and a combined one all produced the same
      reps to failure in trained men (Ribeiro 2014), and the time-efficiency review recommends
      only exercise-specific ramp-ups (Iversen 2021). Worth ~8–10 minutes a session. Caveat
      the reports state plainly: **no study measured injury or hypertrophy**, so this is an
      argument from the absence of a performance benefit, not proof that dropping it is free.
      The app already supports one ramp-up set — `progression.js` allows a lighter set when
      judging whether the working weight is owned.
- [ ] **Antagonist supersets as the time lever.** 24 failure sets ran 44.4 min paired vs
      69.1 min straight, same volume load, no detectable hypertrophy difference (Burke 2024).
      PPL puts the tested pairs (chest/back, biceps/triceps) on different days, so inside these
      sessions the available pair is leg curl with leg extension. Needs the superset grouping
      already in the backlog. Expect RPE roughly +1.
- [ ] **Drop sets on isolation work.** Three meta-analyses put drop sets equal to straight sets
      for growth at one-half to one-third of the time. The DB lateral raise already does this as
      a name string; `technique` as a field (backlog) is what would let it spread to curls,
      pushdowns and leg extensions.
- [ ] **Per-session stacking.** Per-session returns flatten near ~11 fractional sets for one
      muscle. Push B carried 13 direct chest sets and Pull A 10 direct biceps sets at audit
      time. Revision 7 removed the dip and the DB fly, which helps; worth recomputing from the
      current program rather than trusting the old figure.

Honest status on all four: the time savings and the equivalences are tested findings, but that
they would close *this* gap is an inference, and none of them has been tested in combination.

---

## Stage 1.7 — What the progression engine does with real history

On 2026-12-04 the engine got its first tests (it passed all of them: it does what Revision 7
says) and its first replay — the 56 sessions in the 2026-11-13 snapshot, run through
`recommend` as of the next day. Of 42 lifts, 13 came out ready for more weight and 28 building
reps. Nothing was wrong. Three things were worth knowing, and all three need sessions logged
*on* the new engine to judge, which that snapshot predates.

**Those sessions exist now.** The same day, the live data was read: 15 sessions logged on the
engine between 14 November and 4 December, 99 lifts with advice to compare against.

- The advised weight was used 64% of the time; 19 lifts went heavier, 17 lighter.
- At the advised weight the rep goal was **beaten 36 times, met exactly 14, missed 12.** So the
  worry below — that one-tap logging would make the goal the log — is mostly not what happened.
  It is what happened on two lifts: Seated DB Shoulder Press rose exactly one rep a session for
  four sessions, and Cable Lateral Raise is still 15, 15, 15.
- Identical reps on every set fell from 89% of exercises to 63%.
- The reps-left tap was used 69 times: "0" forty times, "1-2" twenty-eight, "3+" once.
- 13 of 15 sessions were logged in full, and the week of 16 November was a complete six-day
  rotation — 131 sets, chest 21.5 against the 7.8 the November report measured.

- [x] **The hold rule had no exit, and it was pinning the bench.** 165 x 8, 8, 8, 8 with "0 left"
      on 14 November and again on 1 December, answered with "hold" both times, and due the same
      answer indefinitely. Fixed: a hold happens once; reaching the target a second time at that
      weight opens the next one. The rule was also catching the EZ Bar Curl, because the library
      tags an EZ bar as a barbell — curls and shrugs are now exempt.
- [ ] **One step a session is too slow when the weight is far off.** Confirmed by behaviour:
      Leg Extension went 100 to 130 at 20 reps throughout, Standing Calf Raise 190 to 335, Hip
      Thrust 100 to 150 — all by overriding the advice. See the second item below.
- [x] **Dumbbells that max out.** Settings now takes the heaviest dumbbell; at that weight a
      lift builds reps instead of being told to add load.
- [ ] **A lift that cannot practically take the next step never moves.** Weighted Pull-Up has
      been advised "+5" four sessions running and done at bodyweight 8, 8, 8, 8 each time;
      Hanging Leg Raise likewise at 20s. The engine has no way to hear "I can't load this".
- [ ] **A change in how a lift is logged makes one session of advice meaningless.** Walking
      Lunges went from 90 (the pair) to 45 (one dumbbell, as the card asks); Hack Squat from 525
      to 385. It corrects itself the session after.

- [ ] **The pace it sets is one rep, on one set, per session.** `8,8,7,7` becomes `8,8,8,7`.
      Against a high unlock number that is slow: Cable Lateral Raise at 15 lb sits at 15, 15, 15
      and unlocks 20 lb at 25 on every set — thirty reps away, so thirty sessions if each goal is
      only just met. Incline DB Curl is fifteen; Rear Delt Fly thirty-nine. The goal is a floor
      and can be beaten, and the "3+ reps left" tap adds two to every set, so this is the pace
      of the rule and not a forecast. But the rep rows prefill with the goal and log on one tap,
      so the easiest thing to log is the goal exactly — and reps were already identical across
      every set in **71 of 80** straight-weight exercises since October (89%), the pattern the
      November report read as sets stopping early. Check, once there is data: are goals being
      met exactly, or beaten? Is the reps-left tap being used at all?
- [ ] **A weight that has clearly been outgrown still moves one step.** Back Squat was logged at
      205 x 10, 10, 10 in a 6-8 range. That is an estimated max of 273, good for 8 reps at about
      215. The engine says 210, aim for 8. Correct by the rule, two or three sessions slow.
      Possible refinement: jump more than one step when every set clears the unlock number by
      two or more. No evidence either way; judgement.
- [ ] **A pure pyramid is read as its top set.** The working weight is the one most sets were
      done at, heaviest on a tie — and when every set is at a different weight, every weight
      ties. Cable Crossover on 2026-11-10 was 100 x 14, 140 x 10, 120 x 15; the engine took
      140 x 10, below the bottom of the 12-15 range, and asked for three sets there. The comment
      in `workingSets` says a single heavy top set is not yet a weight owned, which is the
      opposite. Rare — one exercise in 121 since October — but wrong when it happens.

---

## Stage 1.8 — The body, not just the bar (December 2026)

The goal changed from gaining to leaning out: 210 lb toward about 190, aiming for 10–12% body
fat. The training log cannot see any of that, so the Progress tab gained a Body card.

- [x] **Weigh-in, one tap.** Prefilled with the last reading. Current weight is the average of
      the last seven days, because the scale moves a couple of pounds a day on water alone.
- [x] **Rate per week**, from a line fitted through the last four weeks, so it reads the same
      for daily and weekly weigh-ins. Judged against 0.5–1% of bodyweight a week.
- [x] **No verdict until there is a trend: four weigh-ins across two weeks.** The first version
      spoke after two weigh-ins a week apart. In its first ten days of real use it said "down
      3.2 lb a week — too fast, eat a little more" on four weigh-ins over nine days, and "on
      track, 1.5 lb a week" two weigh-ins later. Until the threshold is met the card says how
      much has been logged and nothing about pace, and gives no arrival date. The threshold is
      a judgement, not a sourced figure.
- [x] **A goal**, with progress and the date the current rate gets there.
- [x] **Tape measures**, monthly. Waist and neck plus height give a rough body-fat estimate,
      and from it the weight a 10–12% goal works out to — which is how to tell whether the
      goal weight is the right one.
- [x] **Which lifts held.** Best session in the last two weeks against the four before. When
      leaning out, a lift that holds is doing its job, which is the opposite of what the
      progression engine asks. Scored by average reps at the working weight, so letting reps
      fall across sets is not read as a lift going down.
- [x] **One verdict line** combining the two: on pace and lifts holding, or what is off.
- [x] The body log syncs by merging, entry by entry. Settings as a whole are still replaced by
      the cloud copy on sign-in; a weigh-in made with no signal must not be lost to that.
- [ ] **None of this has been reviewed the way the training evidence was.** `PROGRAM-AUDIT.md`
      and `reports/` cover training for gain. The 0.5–1% band and the tape formula (US Navy
      circumference method) are widely cited figures taken on trust, and the code says so where
      they are used. A proper review of leaning out — rate of loss, protein in a deficit,
      whether to change volume — is the obvious next piece of evidence work.
- [ ] **The first tape reading moves the goal.** 2026-12-16: waist 40, neck 16, at 6'0" gives
      about 25% body fat, good to within three or four points. On that, 190 lb is about 17%,
      and 10–12% is about 175–179 lb with all lean mass kept. Either the goal weight comes
      down or 190 is a first stop. Height is saved as 6'0"; 6'1" was the figure given.
- [ ] Not built, by choice: a protein tracker. And not possible from a web app: reading Apple
      Health directly. An iPhone Shortcut could post weight and sleep to Supabase each morning.

---

## Stage 1.9 — A Progress tab that shows progress (December 2026)

The tab had grown to eleven screens of cards in the order they were built: the strength chart
sat five screens down behind a picker that listed 53 lifts in first-logged order, several by
raw id.

- [x] One answer first: the average change across every lift in the program, each compared
      only with itself, with the weekly line behind it. Split by push, pull and legs.
- [x] Three periods: 30 days, the current run (since the last break of three weeks or more),
      all time.
- [x] Every lift in one list — ranked by gain or A–Z, filtered by group, searchable, with
      lifts no longer in the program behind a toggle. A lift's page holds its last session,
      next target, history chart (weight / reps / estimated max), recent sessions and best.
- [x] Training-day grid, one column per week.
- [x] Weigh-ins, next weights and the four-week muscle table are still on the tab, folded.
      Removed: this-week muscle bars (the table has that column), weekly total sets, the
      Personal Records list (best-ever is on each lift's page).

The arithmetic is in `src/utils/progress.js`. Two rules there exist because of what the real
log looks like, and both are tested against it: a single session far off both its neighbours
is ignored (a 40 lb bench entry between 165s), and a lift whose numbers jump or fall by more
than a threshold between sessions restarts its comparison there (hack squat logged with and
without the sled, dips going from weighted to bodyweight).

Known limit: a change of equipment that arrives in steps smaller than the threshold is not
caught. Romanian deadlift went from 75 lb dumbbells (logged per hand) to a 155 lb barbell
over two sessions and reads as a far bigger gain than it was. Fixing that needs a way to
mark where a lift's logging changed.

## Stage 1.10 — Changing a workout while doing it (December 2026)

A simulated Pull A — start, swap, edit, add, remove, log — turned up six ways the screen and
the stored session disagreed. All six are fixed and covered by tests or a re-run of the same
simulation.

- [x] **One set appearing on two cards.** The swap sheet offered lifts already in the workout
      (hammer curl in place of incline curl, with hammer curl two cards down). Sets are logged
      by exercise id, so both cards got every set, and removing one removed both. The sheet
      now leaves those lifts out, and a session or program day refuses a second slot for a
      lift it already holds.
- [x] **A new set count not reaching the workout in progress.** The screen shows the session's
      snapshot, so an edit that only reached the program looked unsaved. The editor's changes
      to main exercises — sets, reps, rest, order, added and removed lifts — now reach today's
      open workout too (`utils/sessionPlan.js`). Logged sets are never dropped: a lift removed
      from the program stays on screen if anything is logged against it. A finished workout is
      a record and is left alone.
- [x] **A lift added mid-workout closing after one set.** It was recorded as "one set, done".
- [x] **No way to do more sets than planned.** "Add a set" appears once the plan is done.
- [x] **A double-tap on Log saving the set and deleting it.** The remove button lands under
      the left edge of Log; it now ignores a tap in the first 0.7 s of a set's life.

## Stage 1.11 — Putting a workout off (December 2026)

The cycle goes by the last workout done, so doing tomorrow's workout today — sore legs on a
leg day — meant picking the right tab by hand for the next two sessions, and the workout that
was put off was passed over if he forgot.

- [x] **"Not today — do this one next time."** Under START, on the workout that is next up,
      before anything is logged. The cycle offers the workout after it, then comes back to the
      one put off, then carries on from where it would have been (`utils/rotation.js`).
- [x] **One at a time, and it can be taken back.** While a workout is waiting its screen says
      so, with Undo until the stand-in is done and Skip it after. Its tab carries a hollow dot.
- [x] **Stored as `settings.postponed`** (`{ key, since, date }`), so it syncs with the rest of
      the settings. Only training after `since` counts, by the time of the sets logged. No
      session and no part of the program is changed; any workout can still be picked by hand.

## Stage 1.12 — The workout on one screen (December 2026)

Finishing a workout showed a banner and nothing else. The owner screenshots his sessions and
talks them through with Claude, so the finish screen is built for that: one screen, readable
with nothing else beside it.

- [x] **Summary card** (`WorkoutSummary.jsx`, maths in `utils/summary.js`). Total volume as the
      headline, one bar for how many lifts went up, stayed the same or went down, then every
      lift with its sets and what changed. Opens on COMPLETE WORKOUT, from the Summary button
      on the finish banner, and from any session in History — which matters because Complete
      is rarely tapped on the way out of the gym.
- [x] **Each lift is compared with the last time it was done in the same workout**, falling
      back to the last time anywhere. The card says what changed and no more: more or less
      weight, or at the same weight more or fewer reps over the sets both sessions have. It
      does not rule on whether 5 lb more for two reps fewer was a better day. A lift that has
      not moved says for how many sessions running.
- [x] **Volume is compared over lifts done both times only**, so a swapped or skipped lift
      does not move it, and timed lifts are left out (a carry's seconds are not reps).
- [x] **Copy for Claude.** Plain text with the session, the four sessions before it for each
      lift, the app's advice for next time, bodyweight and the week's sets per muscle.
- [ ] History's own volume figure still counts timed lifts, so it reads higher than the card
      on a day with a carry.
- [ ] Nothing here was tested on a real phone: the one-screen fit and the copy button were
      checked at 390 x 844 in the browser.

## Stage 1.13 — The same work for both sides (December 2026)

The left front delt has outgrown the right. The evidence is in
[`reports/Shoulder asymmetry causes and correction.md`](../reports/Shoulder%20asymmetry%20causes%20and%20correction.md)
and the program change is Revision 14 in [`PROGRAM-AUDIT.md`](PROGRAM-AUDIT.md).

- [x] **Every press but the bench uses a weight in each hand.** On PUSH B the incline barbell
      press and the machine shoulder press become dumbbell presses, in the same slots.
- [x] **Two reminders on the cards** (`src/data/cues.js`): match both sides and stop when
      either one fails, and keep incline benches at about 30 degrees.
- [ ] **No baseline was taken.** Without tape or rested photos from before the change there
      is no way to say later whether the gap moved.
- [ ] **This holds the gap, by the report's reasoning, and does not close it.** Extra work for
      the right side and per-side fields were offered and declined. If the left still leads
      after a few months, the next step is an in-person look at how that shoulder presses.
- [ ] Not checked on a real phone: the reminders add one or two lines under the weight.

## Stage 1.14 — Shorter sessions (December 2026)

A count of the whole cycle, muscle by muscle, found nothing missing and three muscles with
more sets than they could use. Revision 15 in [`PROGRAM-AUDIT.md`](PROGRAM-AUDIT.md).

- [x] **Leg press off both leg days, cable pullover off PULL B.** Nine working sets fewer a
      cycle; every muscle still inside its band.
- [ ] The EZ Bar Curl on PULL A stays at four sets, by choice.
- [ ] Side and rear delts are just above their floor at 4.5 sessions a week. Extra shoulder
      work, if wanted, belongs there.

## Stage 1.15 — A clock for the workout (December 2026)

- [x] **Time since START, in the header.** While a workout is open the header stays at the top
      of the screen with the elapsed time in it, on every tab. It is worked out from the
      session's `startedAt`, so locking the phone or closing the app does not stop it
      (`utils/workoutClock.js`).
- [ ] It runs until the workout is finished, so one left open keeps counting until midnight.
      The duration in the summary and History is measured to the last logged set instead, and
      is the one to trust afterwards.

## Stage 1.16 — Friendly Coach, on trial (December 2026)

A friendlier version of the app, live to be tried on a phone. Branch `feature/friendly-coach`;
the app as it was before is the tag `before-friendly-coach`.

- [x] **A coach's line on Today**, from the log (`utils/coach.js`), and friendlier banners
      and dialogs.
- [x] **The summary opens with the best of the workout**, above the figures.
- [x] **Records and unlocked weights get a moment** on the card.
- [x] **The round so far and the week streak on Today** (`roundSoFar` in `utils/rotation.js`).
      It counts what was done and never what was missed.
- [x] **Warmer look**: larger text, brighter greys, softer corners, and a color each for push,
      pull and legs (`data/workoutTone.js`).
- [ ] Keep it or drop it.

**To drop all of it:** revert the merge commit (`git revert -m 1 <merge>`) and push to main.
Nothing here changes what is stored, so workouts logged in the meantime are kept and nothing
needs migrating back. Do not reset main to the tag: that would lose any later work.

---

## Stage 1.17 — Progress tab in four parts (December 2026)

The tab now runs training days, muscles this week, progress, body, with buttons at the top to
jump to each. The training-day grid and the folded sections of the earlier version are gone.

- [x] **Training days** (`progress/TrainingDays.jsx`): this week large, past weeks as rows, each
      day in the color of its workout. A full week is six days, wherever the rest day falls.
- [x] **Muscles this week** (`progress/MusclesThisWeek.jsx`): all twelve, by push, pull, legs and
      core, against their weekly range, with the sets left to reach it or how far over. The usual
      range is now 12–20, the one the research supports for trained lifters, up from 10–20.
      Front delts (6–16) and core (4–12) keep their own, which are judgements. The four-week table is one tap away, and no longer
      marks the week in progress as low.
- [x] **Progress**: strength, then the lifts, ranked by gain or by what goes up next.
- [x] **Body**: every measurement and weigh-in listed without opening anything.

---

## Stage 1.18 — Perfect weeks and the gym calendar (December 2026)

- [x] **Perfect week**: every muscle at or past the low end of its range, Monday to Sunday.
      Going past the top still counts. Scored from the log, so past weeks count too
      (`perfectWeeks` in `utils/week.js`).
- [x] **The award** opens the summary of the workout that completes one, with the streak.
- [x] **Streak and best streak** on the Progress tab, beside the best week so far. A week in
      progress never ends a streak.
- [x] **Gym calendar** by month in Training days, in place of the past-week rows.

---

## Stage 1.19 — Graphs you can tap (December 2026)

- [x] A tap on a lift's history graph, or the strength graph, shows that point's date and what
      was done (`progress/TapChart.jsx`). A finger drawn along it reads each point in turn.
- [x] The history graph names the peak and its date; tapping that goes to it.

---

## Stage 1.20 — Dumbbells for the upper-body bars (December 2026)

- [x] **Bench, both EZ bar curls and the skullcrusher become dumbbell lifts**, for the same
      shoulder imbalance as Stage 1.13. The barbell row and the leg lifts stay. Revision 16 in
      [`PROGRAM-AUDIT.md`](PROGRAM-AUDIT.md).
- [ ] Still no baseline photos to judge the gap against.

---

## Stage 1.21 — Travel workouts (December 2026)

- [x] **"Can't get to the gym?"** on every push, pull and legs day swaps in a travel version: a
      door strap, a loop band and a backpack (`src/data/travelWorkouts.js`). A and B share one.
- [x] **It counts as that day of the cycle.** The session keeps its `workoutKey` and carries
      `travel: true`, so the rotation, the week and the muscle counts need no special case.
- [x] **Its lifts have their own records** and never touch a gym lift's progression. They are
      kept out of the gym's swap lists and the program editor (`isTravel` in the library).
- [x] On the round bar a travel workout is a deeper version of its color.
- [ ] The sets and reps are judgement. The evidence is that light loads grow muscle when taken
      near failure; almost none of it is on trained lifters using only bodyweight.

---

## Stage 2 — Exercise variety

**Designed in detail in [VARIATION-DESIGN.md](VARIATION-DESIGN.md) — read that first.**
Phases A and B have landed. The old gate on this stage ("log real sessions on the Stage 1 flow
first") is met — see *Did it work?* above.

Note from the audit: exercise variation produced **no hypertrophy benefit** in two RCTs
(Baz-Valle 2019; Kassiano 2025) but did improve intrinsic motivation. So this stage is
justified by **adherence**, which is the actual problem — not by extra growth. Don't rotate
so much that load progression is lost.

The hard constraint: a swap feature that can offer a *worse* exercise is worse than none. If
"leg press" were offered as a substitute for "leg extension," it would silently undo the
rectus femoris work added in Stage 1.5.


Separate session. Depends on the library schema change, which touches every exercise definition.

- [x] Retag `EXERCISE_LIBRARY` with `pattern`, `equipment`, `primary[]`, `secondary[]`,
      plus `lengthPosition`, `technicalDemand`, and `locked` — volume math now weights
      primary 1.0 / secondary 0.5.
- [x] **Swap button** on each exercise card (`SwapSheet` + `src/utils/substitution.js`):
      equivalent vs shifts-emphasis sections, last-used weight per option, known downgrades
      excluded outright, locked compounds explain themselves. Today-only swaps live on the
      session (which the active workout now renders from); permanent swaps rewrite the
      program day with tombstones.
- [x] **Main lifts can be swapped for the day** — with a reason, a same-plan or lighter-day
      choice, a starting weight shown before committing, and the last pick remembered. Built
      2026-12-05; see the top of [VARIATION-DESIGN.md](VARIATION-DESIGN.md).
- [ ] **Exercise library screen** — searchable and filterable, with form guide, your history,
      and your PR per exercise. Today those 103 working exercises are only reachable inside the
      program editor's add panel, filtered to the day's muscle groups (which is also why the ABS
      picker used to come up empty, before `isCore` was added to that filter).
- [ ] Staleness nudges: "11 sessions of Cable Pushdown — Overhead Extension is 9 weeks stale."

---

## Backlog

Ordered by value, not urgency.

- [ ] Per-exercise history sheet, one tap from the card.
- [ ] Plate calculator.
- [ ] Techniques as data (drop set, myo-reps, rest-pause, cluster, tempo) instead of encoded in
      exercise names like "DB Lateral Raise drop set".
- [ ] Warm-up weights computed from working weight (40/60/80%).
- [ ] Bodyweight-aware loading for dips and pull-ups. `settings.bodyweight` is collected and
      currently consumed nowhere.
- [ ] Superset grouping (A1/A2).
- [ ] Consistency heatmap.
- [ ] Mesocycle blocks that rotate accessories every 4–6 weeks.

### Known bugs not scheduled above

- [ ] Kilograms are broken end to end: every stored weight is lbs, `displayWeight` converts only
      for display, and `logSet` stores whatever is typed without converting back. With KG
      selected, the weight header, the progression engine and `settings.bodyweight` all read and
      write raw numbers under a `kg` label. Either convert on the way in and out, or drop the
      toggle — the half-done version is worse than either.
- [ ] Deload sessions always read "partial" in History (logged sets compared against pre-deload
      `targetSets`), and the History dot ignores `completedAt` entirely.
- [ ] Fonts have no offline fallback — they come from Google Fonts and the service worker
      deliberately leaves cross-origin requests to the network.
- [ ] PIN auth derives the password deterministically from the PIN, so 4-digit PINs are enumerable.
      PINs made in the Friends card are eight digits; the original account's is not.
- [ ] **Sign-ups are still open at the server.** The app no longer creates an account from the
      sign-in box (December 2026), but the project accepts sign-ups from anyone holding the
      public key, which every copy of the app carries. Closing it means turning sign-ups off in
      Supabase and creating accounts server-side. Chosen not to, for a handful of friends.
- [ ] **Two accounts on one phone mix their data.** Local data is not tied to an account: sign
      out, sign in with another PIN, and what is on the phone is merged into that account and
      uploaded. Before friends existed this needed a mistyped PIN; now the natural way to hit
      it is trying a friend's new PIN on your own phone first. Until there is a clean start on
      account change: never sign in to a friend's PIN on a phone that holds your own data.
- [ ] **Sync can overwrite a local correction.** `mergeSessions` keeps the copy with more logged
      sets; on a tie the incoming one wins. So fixing a rep count, tapping reps-left or swapping
      an exercise — none of which change the set count — loses to an older remote copy on the
      next sign-in. Sessions carry no modified time, so there is no right answer without adding
      one. Held as an `it.fails` test in `substitution.test.js`.
- [ ] **Program and settings are not merged at all — the remote copy replaces the local one on
      every launch while signed in** (`useSupabaseSync` runs `setProgram` / `setSettings` straight
      from the row). Fine when the last upload succeeded. But a program edit, a permanent swap or
      a weight-step choice made with no signal, followed by closing the app before it reconnects,
      is replaced by the stale remote copy on the next launch. Found by reading, not reproduced.
- [ ] No tests for the React side: the hooks (`useWorkoutSession`, `useSupabaseSync`) and
      components are untested. The pure logic now is — `npm test`, run before every
      deploy.

### Fixed since this list was written

Kept short deliberately; the point is that the list above is the live one.

- [x] `migrateProgram` is immutable and keeps per-day `removedIds` tombstones.
- [x] `getInitialProgram()` no longer runs per render — `useLocalStorage` takes a `transform`.
- [x] Service worker uses scope-relative paths, bumped `CACHE_NAME` to `erberfit-v2`, and is
      network-first for the app shell so a deploy is picked up on next launch.
- [x] Dead `needsOverload` / `isWeightStagnant` call removed from `ExerciseCard`, and the unused
      `isWeightStagnant`, `getLastSessionWeight`, `getLastSessionNotes` and `calcExerciseVolume`
      helpers removed from `calculations.js`.
- [x] The week streak no longer reads 0 every Monday until the third workout.
- [x] A fresh program (first launch, Reset Program Schedule) is stamped with its version, so the
      next launch no longer replays revisions 6 and 7 over what was changed since.
- [x] A deload lasts seven days at any hour; the end date was a UTC date and ran eight days when
      started in the evening.
- [x] **The workouts are a cycle, not a week.** The row at the top of the Today tab was the
      seven weekdays, and each workout belonged to one of them. It is now the six workouts in
      order plus ABS: any of them can be opened or started on any day, the next in the cycle is
      marked and shown on opening the app, and "next" is simply whatever follows the last
      workout actually trained — however many days were missed. The program is still stored
      under weekday names, which are now only names; see `src/utils/rotation.js`.
- [x] Two workouts can be done on the same day. The session id came from the calendar day, so a
      second one could not be started.
- [x] **"Shoulders" is no longer one muscle on the Progress tab.** It read about 16 sets a week
      and "good" while the side delts were getting 5.7 — most of the number was front delt,
      half-credited from chest pressing. Lifts are now tagged Front Delts or Side Delts, the tab
      shows all three delts, and the front delt is held to a lower range (6 to 16) because every
      chest press already trains it. Found by auditing the real program on 2026-12-05; rear
      delts and calves were the other two muscles under 10.

---

## Operations

- **Supabase free tier pauses after ~1 week idle.** Resuming takes a few minutes. Sync shows an
  error state until then, and local data is never overwritten. The three-step check — does the
  host resolve, is auth up, does `user_data` still exist — is written out at the top of
  [`supabase/schema.sql`](../supabase/schema.sql). Note `auth/v1/health` needs the anon key;
  without it you get 401 regardless of state, which tells you nothing.
- **Schema lives in [`supabase/schema.sql`](../supabase/schema.sql).** It is idempotent —
  run it in the Supabase SQL editor to recreate `user_data` and its RLS policies.
  On 2026-09-26 the table was found missing after a long pause and there was no
  schema in version control to restore from; that gap is now closed.
- **The app is local-first.** localStorage is the working copy; Supabase is backup.
  Export Data in Settings is the fastest way to take a snapshot off the device.
- **The keepalive workflow has its own expiry.** GitHub disables scheduled workflows after
  60 days with no repo commits, and emails the owner first. So a quiet stretch in the repo is
  itself a risk to the Supabase project: the workflow stops, the project pauses, sign-in breaks.
  If sign-in breaks, check [`keepalive.yml`](../.github/workflows/keepalive.yml) is still
  enabled before suspecting Supabase.
- **Three quiet days is enough to put the project to sleep.** On 2026-12-14 a scheduled
  keepalive got an HTTP 526 page from a Supabase "hibernation pool" host. The previous run was
  three days earlier and the app had not been opened in between. The project answered normally
  afterwards, and the dashboard status never left ACTIVE_HEALTHY. The reading — the first
  request wakes it and fails — is an inference from that one run. The workflow now runs daily
  and retries for three minutes before failing, and warns when it needed more than one try.
  The app itself does not retry: a sign-in or sync that lands on a sleeping project will fail
  once and work on the next attempt.
- **A green keepalive does not mean sign-in works.** On 2026-12-04 the project needed restoring
  after three weeks of passing runs. The workflow now checks auth and the PIN-login
  preconditions as well as PostgREST, because sign-in is what actually breaks.
- **The organization is at its free-tier cap of two active projects, and four exist.** Checked
  2026-12-04: `Erber Fit v2` (this one) and `Erber Fit` active; `Makes Sense Supply` and
  `Sugar Imports` paused. Waking anything therefore competes with this project for a slot,
  which is the likeliest reason it went down with keepalive still green.

  To see which are awake without opening the dashboard — a paused project's hostname stops
  resolving:

  ```bash
  for ref in srfnbnrhybxomwmpwkvb rrcmwguxlbmhnxilvpfl feufuaipchbnsznjrxoi bugtuxjhprrteyfbsuze; do
    host "$ref.supabase.co" >/dev/null 2>&1 && echo "ACTIVE $ref" || echo "PAUSED $ref"
  done
  ```
- **The `Erber Fit` project (ref `rrcmwguxlbmhnxilvpfl`, created 2026-03-22) is dead weight.**
  It was the v1 backend, superseded on 2026-11-11 by `dadc30a`. Nothing uses it: this repo
  never references the ref, and the deployed v1 bundle at `lokio23.github.io/erber-fit/` has
  zero Supabase references — v1 was localStorage-only, and the project was in fact created six
  days *after* v1's last push. Pausing it frees the second slot. Pause is dashboard-only
  (Project Settings → General); the CLI offers only `delete`, which is irreversible, so do not
  reach for the CLI here.

- **Accounts are made in one place.** Signing in only signs in; a PIN with no account is told
  "Account doesn't exist". New accounts come from Settings → Friends → New PIN, which only the
  owner sees. The owner is named by Supabase user id in the `VITE_OWNER_ID` repository secret,
  read at build time; if it is missing the card is hidden from everyone and nobody can be
  added, which is the safe way for it to fail. The card needs sign-ups enabled and email
  confirmation off in Supabase — the same two settings the keepalive already checks. The
  reasoning is at the top of [`src/utils/accounts.js`](../src/utils/accounts.js).
- **The owner's settings hold every friend's PIN.** That list is the only way back in for a
  friend who forgets theirs — there is no email behind an account, so no reset. It also means
  an exported backup file contains those PINs. Treat the file accordingly.

- **Test in the offline build, never the ordinary one.** `npm run dev:offline` runs with no
  Supabase client on its own port, so it has no sync and its own storage. Sign-in there is an
  in-memory stand-in ([`src/lib/offlineAuth.js`](../src/lib/offlineAuth.js)): one made-up owner
  account, PIN 1111, forgotten on reload, so the Friends card can be tried by hand. On
  2026-12-05 made-up workouts were seeded into the ordinary dev build, which turned out to be
  signed in to the real account; they were merged with the real sessions and synced. Nothing
  was lost, because the merge keeps whichever copy of a session has more sets — which was luck
  in how the test data was shaped. The reasons are written out in [`.env.offline`](../.env.offline).

## Where the evidence lives

- [`docs/PROGRAM-AUDIT.md`](PROGRAM-AUDIT.md) — the audit, and the consolidated change list.
  Revision 16 at the end is the current state.
- `reports/` — two synthesised evidence reviews written November 2026. Revision 7 and the
  header comment in `src/utils/progression.js` both cite these by path.
- `research_notes/` — the per-question notes behind those reports, each with Takeaway,
  Cited Findings, Inferences and Gaps. Read the Gaps sections before trusting a number.
