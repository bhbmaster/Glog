# Glog product design

The phone should go back in a pocket within two seconds of a routine set. Treat that as a target to test with one hand, a locked screen between sets and unreliable service.

## Train

**Resume** wins over everything else while a workout is open. Otherwise, show the next planned session, repeat last workout, and a blank start with recent movements. Let someone log a set before creating a plan or account.

| Moment | Screen behavior |
| --- | --- |
| First set | Show the matching movement, equipment, prior sets and today's target. Prefill the target or last comparable working set. |
| Same set again | Tap a large **Log 185 lb × 8** button within thumb reach. Save locally, show the completed set and start the rest countdown. |
| A rep short | Tap **−1**, then **Log**. Keep the original target for the next planned set. |
| Different weight | Step by the increment available for this movement or tap the number to type. Carry a deliberate change forward unless a different load was planned. |
| Alternating exercises | Keep separate loads and reps for A1 and A2. On save, show what was logged and which exercise is next. Default to rest after the pair. Skip completed movements. |
| Mistake | Undo restores the draft, exercise, round and previous timer. Editing an old set preserves its completion time unless the user changes it. |
| Last planned set | Offer an extra set or the next exercise. Keep Finish in a separate, stable location. Allow reopening a finished session. |
| Desktop | Support Tab, Enter and Undo. Let someone paste a training log into a review table or correct several rows after the gym. |

Logging never waits for a photo, effort score, network response or note. A persistent previous-set row makes a duplicate obvious. Ignore accidental double taps, including during exercise switches.

### How much information does one tap buy?

- **Time.** Save the local date, time zone, session start, pauses, finish and set completion times. A countdown is a rest target. The gap between taps includes the next set. An optional Start set control or a sensor gives actual work and rest intervals.
- **Load.** Store the entered unit and meaning. A pair of 40 lb dumbbells lifted together for 10 reps gives 800 lb of external volume. For a barbell, enter the total including the bar. Distinguish assistance, added weight, unilateral reps, holds and bodyweight. Do not sum incompatible measurements.
- **Volume.** Sum external load times completed reps for comparable sets. Show working sets separately from warm-ups. Keep equipment and movement variations visible.
- **Power.** Show a device-reported reading with its source, or a clearly labeled estimate with known load, calibrated vertical travel and ascent time. Never convert time between taps or total pounds into watts. Separate bar power from whole-body power.

## Review

Start with **Did I beat last time?** For the same exercise, equipment and set type, compare the first N working sets completed in both sessions. Show extra sets as additional work. A mixed-load comparison shows both rows rather than claiming a rep record at one load.

| Bench press at 185 lb | Previous | Today | Difference |
| --- | ---: | ---: | ---: |
| First two sets | 8 + 7 | 8 + 8 | +1 rep |
| Volume through two | 2,775 lb | 2,960 lb | +185 lb |
| After set three | 8 + 7 + 6 | 8 + 8 + 7 | +2 reps |
| Volume through three | 3,885 lb | 4,255 lb | +370 lb |

**Explore a record.** Choose a rep count from 1 to 12. Compare the heaviest actual set at that count across this block, the last block and all time. Tap the point for the session, set, date and notes. Show estimated maxes separately, including the formula and inputs if enabled.

**Compare blocks.** Line up week 1 with week 1. Show working sets per movement, best lifts, session length, planned versus completed sessions and total weeks observed. Mark a partial week. Never reward extra logging by making a shorter block look worse.

**Open a day.** A month or year grid leads to a day with the workout, weight, food, sleep ending that morning, notes and lab draws. Move one date cursor across aligned charts. Optional colored bands mark training blocks and separately enabled private phases. Keep gaps visible and distinguish explicitly logged rest days from days with no records.

**See the evidence.** Each value opens the original entry, source, unit and any corrections. Support arrow keys and touch. Show coverage alongside averages, such as “154 g protein per day across five complete days, two partial.” Keep lab methods and reference intervals visible. Time overlap alone cannot establish a cause.

## Today

- **Meals.** Save a usual breakfast or shake once. One tap repeats it. A meal photo proposes ingredients and portions with estimated calories, protein, carbs, fat and fiber. Ask the most useful follow-up first, such as portion size or added oil. Let the user correct and save the meal as a favorite.
- **Private routines.** User-defined items, categories, quantities, units, schedules and phase names. Timestamp Taken or Skipped, leave unknowns blank, flag possible duplicates and retain historical quantities after template changes. A linked nutrition entry counts once. Keep names out of notifications and shared workout summaries by default.
- **Observations and labs.** Record private notes and dated events. Import drafts show collection date, source, marker, original value, qualifier, unit, reference interval, method and flag. Keep incomparable methods separate. The user reviews ambiguous fields before a result appears on a chart.
- **Capture now, review later.** Photos of paper logs, workout screenshots, meal photos and short clips enter a review queue. Save the capture time even if reviewed tomorrow. Confirmed entries alone affect totals. The user chooses whether to retain original media.

## Plan

Ask for a goal, days per week, minutes per session, equipment and movements to exclude. Use recent comparable sets and actual session lengths. With no history, start with an easy-to-edit calibration session. A first block might have four weeks with A, B and C sessions in order.

Suppose a lifter has 40 minutes and wants to bench 185 lb for three sets of eight.

1. The last session was 8 / 8 / 7. Offer the same load and one more rep on the last set. Show the evidence and offer **Accept**, **Repeat** or **Edit**.
2. If the user has 25 minutes today, keep the priority movement and offer to drop an accessory. Estimate duration from past setup, work and rest times. Preserve the full plan for next time.
3. If a session is missed, move it to the next available day. Do not silently double the next workout.
4. After meeting the target, offer to maintain it or set a new one using available load increments. Avoid promising a deadline.

Training plans use workout history and user goals. Keep private substance logs and lab results out of progression decisions. The tracker records what a person chooses to log without prescribing products or doses.
