# Glog

[Open Glog](https://bhbmaster.github.io/Glog/) · [Quick start for iPhone, PC and Dropbox](docs/quick-start.md) · [Try lifting, cardio and sports](https://bhbmaster.github.io/Glog/?demo=mixed#progress) · [Try Recovery](https://bhbmaster.github.io/Glog/?demo=mixed#recovery) · [Original sample year](https://bhbmaster.github.io/Glog/?demo=year#progress) · [YAML import guide](docs/yaml.md) · [Example workout](public/example.yaml)

Glog is a phone and desktop training journal. It saves your log as YAML in this browser's IndexedDB and reopens it on your next visit. There is no Glog account or log server. After the first online visit, a service worker caches the app for offline use. On iPhone, [Safari](https://support.apple.com/guide/iphone/iphea86e5236/ios) and [Chrome](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DiOS&hl=en) both offer **Share → Add to Home Screen**. Stick with the same browser or installed copy so you reopen the same log.

Made by **Kostia (bhbmaster)** · [GitHub](https://github.com/bhbmaster/Glog)

## Get started

**[Quick guide to Dropbox and logging](docs/quick-start.md)** · In the app, tap **? Help → Quick start**.

**Glog saves automatically in this browser. Dropbox syncs the file.** Before switching devices, use **Data → Export YAML → Full backup** and save it in a private Dropbox folder. Wait for the upload. On the other device, open **Data → Choose a file**, select the newest backup, then **Merge with my log → Confirm import**. Repeat after editing before you switch back.

On **Train**, the four exercises belong to a starter routine. Tap **Browse all 216** to search the entire library or tap **Cardio** or **Sports**. Tap the workout title to change routines. After the last set, the main button takes you to the next unfinished exercise or lets you finish. You can still choose **Log extra set**. The **? Help** button opens a short guide and the demos.

| What you did | How to save it |
| --- | --- |
| One set | Check weight and reps, then **Log set**. Tap **Count only** if you only know you did a set. |
| One exercise as planned | **Log exercise**. Check the remaining sets, adjust the numbers and confirm. You can also count the sets without numbers. The workout stays open. |
| A whole routine | **Log day**. Check the remaining sets, uncheck skipped lifts and confirm to finish. When logging a past workout from Train, you can change the date and enter minutes. |
| A simple gym visit | **Log a visit → Save visit**. Exercise names, set counts, duration and notes are optional. |
| Cardio or sports | Pick an activity or search for “basketball practice”. Tap **Save activity**. Add any readings you have. |

**Start workout** starts the timer. Logging your first individual set also starts it. **Finish** ends the session. **Undo** reverses the last shortcut. You can also edit saved records in **Progress → History**. Each confirmed batch adds only the remaining working sets. Batch sets use the confirmed measurements and have no individual timestamps.

## Your usual routine

On **Train → In routine**, use **Edit** to remove a row, undo a removal, change targets or reorder exercises. Each occurrence is independent. **Add → Cardio** inserts a timed exercise in the list. Tap **Log time** to record the displayed duration or change it first. The separate **Cardio** shortcut records an independent activity with optional measurements.

Tap **Save routine** to keep a draft before leaving Train. Select **Pin to Train** to make it the default, even after a partial workout. While you train, list edits affect the active session. Use **Edit workout** to review any rows that already contain work. In **Plan**, you can edit or duplicate a routine, apply common set and rep targets to all lifts and change your pin.

Use **Log day** to check off a whole routine. Enter your weights or choose **Count sets if weight is blank**. Unknown weights contribute set counts only. Bodyweight reps and timed cardio still count as entered. Supply total minutes if known. Without a total, recorded cardio gives a minimum duration.

**Data → Routine** includes a [routine YAML example](docs/yaml.md#routines-and-timed-exercises) and an AI prompt to convert a description or screenshot. You can download or copy **Saved routines only** in **Export YAML**. Check notes before sharing.

## Explore a year

- [Lifting, cardio and sports](https://bhbmaster.github.io/Glog/?demo=mixed#progress) shows a rolling year of 181 gym visits and 64 activities. Try filtering the cardio panel to Running or Basketball.
- [Open the original training year](https://bhbmaster.github.io/Glog/?demo=year#progress) loads the exact [fictional YAML snapshot](tests/fixtures/glog-demo-year.yaml) with 181 workouts from December 2025 through December 2026. Download the YAML from Help or [open the raw file](https://raw.githubusercontent.com/bhbmaster/Glog/main/tests/fixtures/glog-demo-year.yaml).

Both demos run in memory, separately from your personal log. Reload to reset or tap **Exit demo**. You can explore both without importing anything.

**Progress → Year → Goal** tracks training days per Monday–Sunday week. A simple visit counts. Two sessions on the same date count once. The streak uses your current goal for all weeks and keeps the previous streak while the week is still open.

**Progress → Year** covers 365 days through your latest completed workout. Tap a month, legend count or exercise to see its workouts. Compare two consecutive 28-day periods and tap either period for its records. Multiple workouts on one day count as one training day. Only recorded measurements contribute to lifting volume and rep records. The cardio panel computes pace and speed from workouts with both distance and time. **Training** compares lifts. **Timeline** lines up activity and daily trends.

## Recovery and a workout for today

Open **Progress → Recovery** or [try the sample map](https://bhbmaster.github.io/Glog/?demo=mixed#recovery). Tap a muscle on the front or back view, or choose one of 14 groups in the list. You'll see when you trained it, the exercises involved and the working sets recorded over seven calendar days.

Higher scores mean less recent work. Gray means no matching activity. A working set affects each main muscle and gives half that load to each supporting muscle. The effect fades by 35% each day. Count-only sets count in full. A recognized exercise name or timed activity can affect the estimate without adding sets. A visit alone still counts toward attendance. The map is a planning aid. It cannot measure soreness, injury or physical recovery.

Choose **Train → Suggest**. Pick a time, equipment and focus. The preview includes your recent working sets by area and lets you swap or exclude lifts. Choose preferred lifts in **Preferences** to prioritize available variations for the selected focus. Set a goal and experience level under Preferences. Use **Remember settings** to keep those choices. Tap **Use workout** to load the list. You can change any target before recording a set.

You can also tap **Suggest workout** on the map when no workout is active. **Fresh muscles** uses recent training to favor muscles with a light workload. New exercises start without an assumed load. Tap the book icon to see your exercise history and next target. After logging, you can rate how many reps you had left. A weight increase requires two completed targets at the same load with manageable effort recorded on each target set. Rest time adjustments apply to the current break.

## Save a gym

1. Go to **Settings → Default gym → New gym**. Give it a name like Home or Downtown.
2. Choose a starting preset, then check the equipment you have. For an adjustable bench, check each supported angle. Floor exercises are always available.
3. Tap **Save gym**. Changes under **Default gym** save immediately. Select a gym and tap **Edit gym** to update or remove it. You can switch gyms in **Train → Suggest** and **Plan**. Suggestions, swaps and new plans use the selected equipment. Saved routines and workout history stay intact.

To transfer your [gym profiles](docs/yaml.md#saved-gyms), export a full backup and select **Use file settings** when merging it on your other device.

## Year in review

Open **Progress → Year**. Tap the year banner to flip through your training rhythm, lifting volume, favorite movements and comparable strength changes. The selector switches between calendar years and imported recaps. The dashboard below uses the latest 365 days of workout history.

[Open Data](https://bhbmaster.github.io/Glog/#data) to drop a file, paste or type. Use your Fitbod workout CSV for dated sets, or copy the text of an English Fitbod Flex report with its year. For screenshots use **Year report → Copy AI prompt**. Check the extracted YAML before importing. The [report format and overlap options](docs/yaml.md#annual-reports) explain what is saved.

Glog keeps recap totals separate from dated workouts. Review possible workout overlaps individually or in bulk. **Keep existing** is the default. **Merge details** fills gaps, **Replace existing** overwrites one workout and **Keep both** preserves separate sessions.

## Exercise library

Browse 163 strength exercises by body area and 53 cardio and sports activities, or type a few words such as `db curls`, `wide pull ups`, `decline bicycle` or `machine lateral raise`. Tap a result to use it, or the sliders to change the unit or load type. **Custom** accepts your own names. Use **Plan → Skip squats** when generating a block to substitute alternatives like leg press. Saving the block remembers the choice.

Grip, angle and equipment are part of the exercise name. A wide-grip pull-up and a narrow-grip pull-up have independent histories. Search aliases help you find movements without renaming old records. Use the same name and load type consistently across imports. See the [load conventions](docs/yaml.md#loads-and-variations).

The catalog draws on [StrengthLog’s exercise directory](https://www.strengthlog.com/exercise-directory/) and ACE’s guides to [pull-ups](https://www.acefitness.org/resources/everyone/exercise-library/191/pull-ups/), [front raises](https://www.acefitness.org/resources/everyone/exercise-library/54/front-raise/), [lateral raises](https://www.acefitness.org/resources/everyone/exercise-library/26/lateral-raise/) and [seated overhead presses](https://www.acefitness.org/resources/everyone/exercise-library/45/seated-overhead-press/). Search `vertical raise` to see multiple shoulder movements and select the one you performed.

## Body profile

Open **Settings → Body profile**. Enter either weight or height, or both. Use lb or kg and feet/inches or cm. Glog stores dated readings alongside other daily entries. **Daily → Weight** is a shortcut for weigh-ins. Edit a measurement on its date in **Daily**. Apple Health file import can bring in weight and height independently.

**Progress → Timeline** shows the latest readings and weight change. **Progress → Training** compares your top external load with your latest recorded weight as of that workout. For a pair of dumbbells it uses both weights. A later weigh-in does not change a past ratio. Private mode hides body stats and ratios. Workout-only exports omit body entries.

## Daily records

Choose a date in **Daily**. Tap **Weight** for one weigh-in, **Meal** for food, or **Add entry** for supplements, sleep, labs, cycles and notes. Reuse a recent supplement with **Log** or **Skip**.

- For **food**, enter the totals you know, or tap **Meal → Photo or ingredients**. Add ingredients and grams, enter a label, or review a photo. For an AI draft without a picture, choose **Describe a meal** and type or dictate the foods and portions. Each nutrient can use its own [source](docs/yaml.md#meal-nutrition), including a label, the built-in USDA list, a manual value or an estimate. Check portions, tap **Use values** or **Use estimate** if shown, then **Save meal**. Unknown values can stay blank.
- For **lab panels and scale history**, open **Import labs** or **Import weight** under **Daily** or **Data**. Paste or load [CSV, TSV or YAML](docs/yaml.md#import-labs-and-weight), or turn a photo into a draft with an optional AI tool. Under **Review readings**, check dates, numbers, units and duplicates, then tap **Add** with the selected count.

### Optional AI imports

Ordinary logging and file imports work without a key. For an AI draft, [create a dedicated OpenRouter key](https://openrouter.ai/settings/keys) with a [low credit limit](https://openrouter.ai/docs/api/reference/authentication). Under **Settings → AI imports**, choose a model, enter the key and tap **Connect**. Use a browser you trust. Scripts on this page can access the key. Glog keeps it in tab memory until you disconnect, leave or reload. It stays out of YAML backups.

Review the text or photo before sending. Remove names, account details and identifiers. The request goes to OpenRouter and the provider serving the selected model, such as GPT, Gemini or Claude. [Provider data policies](https://openrouter.ai/docs/guides/privacy/data-collection) apply and requests can cost credits. Check the returned draft against the original before saving. You can also **Copy AI prompt** to use a trusted tool separately, or enter values directly to keep the source on your device.

## The five tabs

- **Train** includes plate loading, per-hand and assisted exercises, warm-ups, paired movements, rest, pause, editing and optional photo or video review. Actual work time needs a recorded duration. Watts need a device reading or a calibrated ascent estimate. Recorded media stays temporary.
- **Daily** puts workouts, meals, supplements, phases, labs, weight, sleep and notes on one date. Tap an entry to correct it.
- **Progress** compares matched sets, personal records, blocks, daily trends and history. Working volume excludes warm-ups. The live workout total includes them. The sample log in Settings runs separately from your own.
- **Plan** generates editable four-week blocks from goals, time, equipment and recent training. Unknown starting loads are yours to choose. Use identical group names to alternate exercises.
- **Data** imports Glog YAML, Fitbod workout CSV, copied English Fitbod Flex text, Apple Health ZIP/XML files and lab or scale CSV/TSV files. Importing and exporting files is manual. There is no background HealthKit or cloud sync, lab portal login, PDF reader or automatic drug advice.

## Move between devices

Glog saves automatically in this browser. **File transfers are manual.** Use one device at a time and wait for Dropbox or Google Drive to finish uploading before switching.

1. Finish your workout. Open **Data → Export YAML → Full backup**. On a phone, tap **Share file** and choose a private folder in [Files, Dropbox or Google Drive](docs/yaml.md#sharing-a-backup-between-devices). For encrypted files, tap **Prepare to share** first. If sharing is unavailable, download the file and move it from Downloads.
2. On the next device, open **Data → Choose a file** and select the latest backup. Review the merge before logging. Full backups match records by ID only. When offered, check **Use file settings** to replace all local settings with those in the backup, including saved gyms, units, goals, preferences and your pinned routine.
3. After training, export another full backup. Keep earlier copies until you've checked the latest one.

If **Open journal** appears in Data, you can [link a full backup](docs/yaml.md#linked-journal-files). On supported browsers, select **Remember this file** to get a **Reconnect** shortcut next time. **Save to file** writes the entire combined log, including your settings choices. If your phone created a newer file, open that copy instead. Glog has no live sync or cloud sign-in.

For another gym app, use **Data → Workouts → Copy AI prompt**, provide the old log to a converter you trust, then paste its YAML and check the preview. Keep IDs when editing an export.

## Clear or restore workout history

Export a full backup first. **Settings → Workout history → Clear workout history** removes finished workouts, visits and completed activities from this browser. It keeps your current workout, routines, gyms, settings, rest days, plans, imported year reports and other daily entries.

**Restore history** adds back missing records from the last clear while preserving current edits. You can restore once in this browser. Clearing again, changing local encryption or clearing site data removes the previous undo copy. [Deletion markers travel with full backups](docs/yaml.md#clearing-and-restoring-history).

## Privacy

Browser storage can be cleared. Keep regular backups and verify that you can open them. By default, local records and readable YAML exports are plain text. Enable **Settings → Encrypt local log** to require a passphrase on reload. **Lock now** closes an unlocked log. Export encryption is a separate choice. There is no password recovery. Unlocking exposes the data to the running application. Hiding entries only changes their visibility.

This public repository contains code and invented examples. Keep personal records, backups, reports and screenshots outside it. GitHub Pages projects on the same hostname share a browser storage boundary. Use a dedicated trusted hostname for stronger isolation. See [browser storage and origins](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria). Only share files or images with external AI services if you intend to disclose their contents.

## Develop

Use Node.js 22.12+ or 24. Run the following from this checkout.

```sh
npm ci
npm test
npm run dev
npm run build
npm run preview
```

The production build and offline cache manifest are in `dist/`. Serve the directory over HTTPS or localhost. GitHub Pages serves a compiled snapshot from the root of `gh-pages`. Rebuild and redeploy that branch for each release. The app uses relative asset paths.

Nutrient values use a subset of [USDA FoodData Central](https://fdc.nal.usda.gov/download-datasets/). See [third-party notices](public/notices.txt). [Design notes](docs/product.md) and the [test plan](docs/delivery.md) describe the longer-term direction.
