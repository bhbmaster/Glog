# Glog

[Open Glog](https://bhbmaster.github.io/Glog/) · [Quick start for iPhone, Mac, PC and Dropbox](docs/quick-start.md) · [Open 3-year demo](https://bhbmaster.github.io/Glog/?demo=mixed&years=3#progress) · [Try lifting, cardio and sports](https://bhbmaster.github.io/Glog/?demo=mixed#progress) · [Try Recovery](https://bhbmaster.github.io/Glog/?demo=mixed#recovery) · [Original sample year](https://bhbmaster.github.io/Glog/?demo=year#progress) · [YAML import guide](docs/yaml.md) · [Example workout](public/example.yaml)

Glog is a phone and desktop training journal. It saves your log as YAML in this browser's IndexedDB and reopens it on your next visit. There is no Glog account or log server. After the first online visit, a service worker caches the app for offline use. On iPhone, [Safari](https://support.apple.com/guide/iphone/iphea86e5236/ios) and [Chrome](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DiOS&hl=en) both offer **Share → Add to Home Screen**. Stick with the same browser or installed copy so you reopen the same log.

Made by **Kostia (bhbmaster)** · [GitHub](https://github.com/bhbmaster/Glog)

## Get started

**[Quick start](docs/quick-start.md)** is also in **? Help → Quick start**. Open [Glog](https://bhbmaster.github.io/Glog/) in Chrome on iPhone or Mac. No sign-in or API key is needed to log.

**Settings** is at the top right on every tab. Choose **Profile** for your name, weight and height. Open **Workout defaults** for lb or kg, rest, empty bar weights and the pinned routine. **Goals & suggestions** sets training days, weekly goal, time, focus, experience, favorites and exclusions. **Default gym** sets your equipment. [OpenRouter](https://bhbmaster.github.io/Glog/#openrouter) is optional.

**Log each workout once.** Use your phone at the gym and your computer for charts. Before editing on a second device, transfer a full backup through Dropbox. If you only view charts, you can skip the return transfer.

[iPhone → Mac or PC](docs/quick-start.md#iphone-to-mac-or-pc) · [Mac or PC → iPhone](docs/quick-start.md#mac-or-pc-to-iphone) · [Avoid duplicates](docs/quick-start.md#merge-without-double-entries) · [Optional AI setup](#optional-ai-imports)

On **Train**, tap **Browse all 221** to search by exercise or muscle. Try **obliques** or **hamstrings**, or tap **Cardio** or **Sports**. Tap the workout title to change routines. After the last set, the main button takes you to the next unfinished exercise or lets you finish. You can still choose **Log extra set**. The **? Help** button opens a short guide and the demos.

| What you did | How to save it |
| --- | --- |
| One set | Check weight and reps, then **Log set**. Tap **Count only** if you only know you did a set. |
| One exercise as planned | **Log exercise**. Check the remaining sets, adjust the numbers and confirm. You can also count the sets without numbers. The workout stays open. |
| A whole routine | **Log day**. Check the remaining sets, uncheck skipped lifts and confirm to finish. When logging a past workout from Train, you can change the date and enter minutes. |
| A simple gym visit | **Log a visit → Save visit**. Exercise names, set counts, duration and notes are optional. |
| Cardio or sports | Pick an activity or search for “basketball practice”. Tap **Save activity**. Add any readings you have. |

**Start** starts the workout timer. Logging your first individual set also starts it. **Finish** ends the session. **Undo** reverses the last shortcut. You can also edit saved records in **Progress → History**. Each confirmed batch adds only the remaining working sets. Batch sets use the confirmed measurements and have no individual timestamps.

## Your usual routine

On **Train → In routine**, use **Edit** to remove a row, undo a removal, change targets or reorder exercises. Each occurrence is independent. **Add → Cardio** inserts a timed exercise in the list. Tap **Log time** to record the displayed duration or change it first. The separate **Cardio** shortcut records an independent activity with optional measurements.

Tap **Save routine** to keep a draft before leaving Train. Select **Pin to Train** to make it the default, even after a partial workout. While you train, list edits affect the active session. Use **Edit workout** to review any rows that already contain work. In **Plan**, you can edit or duplicate a routine, apply common set and rep targets to all lifts and change your pin.

Use **Log day** to check off a whole routine. Enter your weights or choose **Count sets if weight is blank**. Unknown weights contribute set counts only. Bodyweight reps and timed cardio still count as entered. Supply total minutes if known. Without a total, recorded cardio gives a minimum duration.

**Data → Routine** includes a [routine YAML example](docs/yaml.md#routines-and-timed-exercises) and an AI prompt to convert a description or screenshot. You can download or copy **Saved routines only** in **Export YAML**. Check notes before sharing.

## Try three years of sample data

**[Open the 3-year demo](https://bhbmaster.github.io/Glog/?demo=mixed&years=3#progress)** or choose **Settings → Open 3-year demo** in Glog. The app opens a separate tab, even from the lock screen. No sign-in or YAML import needed.

1. In **Progress → Year**, switch between **1 year** and **3 years**. Tap a quarter to see its workouts. Under **Year over year**, tap a month to compare the same month across years.
2. In **Training**, pick a lift and choose **Highlight → Cycles & phases** to see when a training phase overlapped your workouts. Try logging a set or a meal and check the charts again.
3. **Reset demo** or reload to start over. Close the tab when you’re done. The demo never opens your personal log, linked file or saved key. Edits stay in memory. File transfers and OpenRouter are off.

The live demo ends yesterday. The [fixed three-year YAML example](tests/fixtures/glog-demo-three-years.yaml) runs from December 15, 2023 through December 14, 2026. Its 608 sessions include 345 with sets or counts, 38 with exercise names only, 23 gym visits and 202 cardio or sports sessions. The 6,950 daily records include meals, sleep, body weight, supplements and fictional labs. Keep the test file out of your personal log.

### Earlier one-year demos

- [Lifting, cardio and sports](https://bhbmaster.github.io/Glog/?demo=mixed#progress) shows a rolling year of 181 gym visits and 64 activities. Try filtering the cardio panel to Running or Basketball.
- [Open the original training year](https://bhbmaster.github.io/Glog/?demo=year#progress) loads the exact [fictional YAML snapshot](tests/fixtures/glog-demo-year.yaml) with 181 workouts from December 2025 through December 2026. Download the YAML from Help or [open the raw file](https://raw.githubusercontent.com/bhbmaster/Glog/main/tests/fixtures/glog-demo-year.yaml).

Both demos run in memory, separately from your personal log. Reload to reset or tap **Exit demo**. You can explore both without importing anything.

## Read your Progress charts

**Progress → Year → Goal** tracks training days per Monday–Sunday week. A simple visit counts. Two sessions on the same date count once. The streak uses your current goal for all weeks and keeps the previous streak while the week is still open.

**Year** shows the last 365 days or three years through your latest completed workout. Tap a month, quarter, legend count or exercise to see its workouts. Compare two consecutive 28-day periods and tap either period for its records. Only recorded measurements contribute to lifting volume and rep records. Pace and speed use workouts with both distance and time.

**Training calendar** shows every day of the period, one column per week. Color shows the most detailed log that day: sets, cardio and sports, exercise names only or a simple visit. Brighter cells mean more minutes, or more sets when no time was recorded, compared with your other active days. Tap a day or use the arrows to jump between training days. Tap the selected workout to open it. Above the grid you'll see the share of active days, your longest streak and longest break, and active days per week. Rates count from your first workout in the period.

**Training rhythm** plots when your workouts start by weekday and time of day, and names your busiest day and most common slot. It uses each workout's recorded start time in this device's time zone.

**Personal records** shows when you beat a previous workout’s best load for the same rep count. Your first workout at each rep count sets a baseline. If you try the same weight or rep count several times in one workout, only the best set at each rep count competes for that lift’s biggest improvement. For assisted lifts, less help wins.

**Training** compares lifts. Choose **Est. 1RM** to see a **Projected trend**: a straight line through up to 12 weeks of estimates in view, extended eight weeks. The band shows how much past estimates varied around that line. It's an extension of your recent pace, not a target. When the top load holds steady, the comparison shows extra reps at that load, such as **Same load · +2 reps**. Under **Timeline**, views appear as you log the relevant data.

- **Trends** lets you choose two measures, such as training volume and sleep. Tap a date to move both markers. For longer ranges, switch between **Daily**, **7d avg** and **28d avg**. Averages use logged days.
- **Sleep vs training volume** pairs lifting volume with total sleep logged on the same date, including naps. It skips planned or skipped entries and daily totals over 24 hours. It compares average volume on days with at least seven hours of sleep against days with less. A correlation alone cannot establish cause.
- **Food** shows averages per logged day. Tap a bar for the dates and number of meals counted. The combined macros chart uses meals with protein, carbs and fat recorded.
- **Supplements** counts each day once. Choose an item with a **Taken** record and tap **Compare with training**.
- **Labs** groups readings by marker, lab, unit and method.

Use **Daily → Add entry → Cycle** to name a phase such as **PCT** and set its dates, or mark a supplement **Taken**. In **Training**, **Timeline → Trends** or **Timeline → Labs**, open **Highlight** and select **Cycles & phases** or a supplement. The chart shows when records overlap. It can’t establish what caused a change. **Settings → Privacy & storage → Hide private entries** hides these highlights.

## Recovery and a workout for today

Open **Progress → Recovery** or [try the sample map](https://bhbmaster.github.io/Glog/?demo=mixed#recovery). Tap a muscle on the front or back view, or choose one of 14 groups in the list. You'll see when you trained it, the exercises involved and the working sets recorded over seven calendar days.

Higher scores mean less recent work. Gray means no matching activity. A working set affects each main muscle and gives half that load to each supporting muscle. The effect fades by 35% each day. Count-only sets count in full. A recognized exercise name or timed activity can affect the estimate without adding sets. A visit alone still counts toward attendance. The map is a planning aid. It cannot measure soreness, injury or physical recovery.

Below the map, **Weekly sets per muscle** averages the last 4 or 12 weeks against a shaded 10–20 set band. **Balance** compares push with pull and upper with lower body. Each set is split across its primary muscles so a compound lift counts once.

Switch to **Volume** or **Sets**, choose a range and tap a muscle for its trend and top exercises. **Volume** splits external load × reps equally across a lift’s primary muscles. **Sets** counts each working set once for each primary muscle, so muscle totals can overlap. These are estimates. Bodyweight, assisted and count-only sets contribute sets without adding volume.

Choose **Train → Suggest**. Pick a time, equipment and focus. The preview includes your recent working sets by area and lets you swap or exclude lifts. Choose preferred lifts in **Preferences** to prioritize available variations for the selected focus. Set a goal and experience level under Preferences. Use **Remember settings** to keep those choices. Tap **Use workout** to load the list. You can change any target before recording a set.

You can also tap **Suggest workout** on the map when no workout is active. **Fresh muscles** uses recent training to favor muscles with a light workload. New exercises start without an assumed load. Tap the book icon to see your exercise history and next target. After logging, you can rate how many reps you had left. A weight increase requires two completed targets at the same load with manageable effort recorded on each target set. Rest time adjustments apply to the current break.

## Save a gym

1. Go to **Settings → Default gym → New gym**. Give it a name like Home or Downtown.
2. Choose a starting preset, then check the equipment you have. For an adjustable bench, check each supported angle. Floor exercises are always available.
3. Tap **Save gym**. Changes under **Default gym** save immediately. Select a gym and tap **Edit gym** to update or remove it. You can switch gyms in **Train → Suggest** and **Plan**. Suggestions, swaps and new plans use the selected equipment. Saved routines and workout history stay intact.

To transfer your [gym profiles](docs/yaml.md#saved-gyms), export a full backup and select **Use file settings** when merging it on your other device.

## Year in review

Open **Progress → Year**. Tap the year banner to flip through your training rhythm, lifting volume, favorite movements and comparable strength changes. The selector switches between calendar years and imported recaps.

When dated workouts span comparable periods, **Year over year** lines up the same dates across up to three years. Pick a metric such as training days, volume or average daily protein. Tap a month to compare it, then **All months** to return. Expand **All changes** for a quick comparison across metrics. Tap any row to update the chart. Expand **Strength at matching reps** when available to compare your best loads at a rep count repeated on at least two days in each year.

[Open Data](https://bhbmaster.github.io/Glog/#data) to drop a file, paste or type. Use your Fitbod workout CSV for dated sets, or copy the text of an English Fitbod Flex report with its year. For screenshots use **Year report → Copy AI prompt**. Check the extracted YAML before importing. The [report format and overlap options](docs/yaml.md#annual-reports) explain what is saved.

Glog keeps recap totals separate from dated workouts. Review possible workout overlaps individually or in bulk. **Keep existing** is the default. **Merge details** fills gaps, **Replace existing** overwrites one workout and **Keep both** preserves separate sessions.

## Exercise library

Browse 168 strength exercises and 53 cardio and sports activities. Search by muscle, grip or equipment. Try `quads`, `db curls`, `wide pull ups`, `decline bicycle` or `machine lateral raise`. Tap a result to use it, or the sliders to change the unit or load type. **Custom** accepts your own names. Use **Plan → Skip squats** when generating a block to substitute alternatives like leg press. Saving the block remembers the choice.

Grip, angle and equipment are part of the exercise name. A wide-grip pull-up and a narrow-grip pull-up have independent histories. Search aliases help you find movements without renaming old records. Use the same name and load type consistently across imports. See the [load conventions](docs/yaml.md#loads-and-variations).

The catalog draws on [StrengthLog’s exercise directory](https://www.strengthlog.com/exercise-directory/) and ACE’s guides to [pull-ups](https://www.acefitness.org/resources/everyone/exercise-library/191/pull-ups/), [front raises](https://www.acefitness.org/resources/everyone/exercise-library/54/front-raise/), [lateral raises](https://www.acefitness.org/resources/everyone/exercise-library/26/lateral-raise/) and [seated overhead presses](https://www.acefitness.org/resources/everyone/exercise-library/45/seated-overhead-press/). Search `vertical raise` to see multiple shoulder movements and select the one you performed.

## Body profile

Open **Settings → Profile**. Add a display name if you want. You can enter weight or height independently. Use lb or kg and feet/inches or cm. Glog stores dated readings alongside other daily entries. **Daily → Weight** is a shortcut for weigh-ins. Edit a measurement on its date in **Daily**. Apple Health file import can bring in weight and height independently.

Under **Progress → Timeline → Body stats**, the 7-day weight average ends on your latest weigh-in. It uses the last weight on each recorded day and compares it with the prior week’s average when available. **Progress → Training** compares your top external load with your latest recorded weight as of that workout. For a pair of dumbbells it uses both weights. A later weigh-in does not change a past ratio. Private mode hides body stats and ratios. Workout-only exports omit body entries.

## Daily records

Choose a date in **Daily**. Use **Meal**, **Supplement** or **Weight** at the top. A name is enough for a meal or supplement. If you add a supplement amount, include the unit. Tap a recent meal to repeat it or use **Log** or **Skip** on a supplement. For sleep, labs, cycles and notes, tap **Add entry**.

- For **food**, enter the totals you know, or tap **Meal → Photo or ingredients**. Add ingredients and grams, enter a label, or review a photo. For an AI draft without a picture, choose **Describe a meal** and type or dictate the foods and portions. Each nutrient can use its own [source](docs/yaml.md#meal-nutrition), including a label, the built-in USDA list, a manual value or an estimate. Check portions, tap **Use values** or **Use estimate** if shown, then **Save meal**. Unknown values can stay blank.
- For **lab panels and scale history**, open **Import labs** or **Import weight** under **Daily** or **Data**. Paste or load [CSV, TSV or YAML](docs/yaml.md#import-labs-and-weight), or turn a photo into a draft with an optional AI tool. Under **Review readings**, check dates, numbers, units and duplicates, then tap **Add** with the selected count.

### Optional AI imports

**[Already use ChatGPT, Claude or Gemini?](docs/quick-start.md#use-chatgpt-claude-or-gemini-without-a-key)** Sign in to that app, copy the matching prompt from Glog and include your photo or text. Paste the full YAML reply into the same Glog form. Check it and save once. No API key needed.

**[Prefer to stay in Glog?](docs/quick-start.md#use-ai-inside-glog-with-openrouter)** Open **Settings → OpenRouter → How to get a key**. OpenRouter connects Glog to a model for meals, labs and weight. Its [credits](https://openrouter.ai/settings/credits) are separate from chat subscriptions. Use a [dedicated key with a small limit](https://learn.openrouter.ai/courses/first-request/create-an-api-key) and a trusted browser. Page scripts can access the key while Glog is unlocked.

1. Paste the key in [Settings → OpenRouter](https://bhbmaster.github.io/Glog/#openrouter). Tap **Find models** to fetch [your account’s filtered list](https://openrouter.ai/docs/api/api-reference/models/list-models-filtered-by-user-provider-preferences-privacy-settings-and-guardrails). Glog favors **Photos + text** and lower listed text prices. You can also skip the lookup and choose a built-in option.
2. Tap **Use suggestion** if shown or choose another model. **Test connection** asks the model for “OK” and may use credits. Neither step sends your log.
3. Tap **Connect** or **Replace key**. By default, a new key lasts until you disconnect, leave or reload.

**[Want Glog to remember your key?](docs/quick-start.md#remember-my-openrouter-key)** In **Settings → OpenRouter**, tap **Encrypt local log** if needed. Turn on **Remember on this device** and tap **Connect** or **Save key**. Next time you unlock Glog in the same browser profile or Home Screen app, the key is ready for that model without another paste, import or OpenRouter request. **Forget & disconnect** removes the saved copy. Set this up separately on each device.

**Taking your key to another device?** A full backup always saves the model ID, including the default. **Include OpenRouter API key** starts on for encrypted full backups and off for plain YAML when connected. Plain exports require extra confirmation because anyone with the file or clipboard text could spend your credits. [Importing the key](docs/yaml.md#openrouter-in-full-backups) requires a separate choice and sends nothing to OpenRouter.

Remove identifying details before sharing. Each **Send** shares the selected input and prompt with OpenRouter and the provider serving the model. [Data policies](https://openrouter.ai/docs/guides/privacy/data-collection) apply. Check values, dates, units and portions before saving.

## The five tabs

- **Train** includes plate loading, per-hand and assisted exercises, warm-ups, paired movements, rest, pause, editing and optional photo or video review. Actual work time needs a recorded duration. Watts need a device reading or a calibrated ascent estimate. Recorded media stays temporary.
- **Daily** puts workouts, meals, supplements, phases, labs, weight, sleep and notes on one date. Tap an entry to correct it.
- **Progress** compares matched sets, personal records, blocks, daily trends and history. Working volume excludes warm-ups. The live workout total includes them. The 3-year demo in Settings runs separately from your own.
- **Plan** generates editable four-week blocks from goals, time, equipment and recent training. Unknown starting loads are yours to choose. Use identical group names to alternate exercises.
- **Data** imports Glog YAML, Fitbod workout CSV, copied English Fitbod Flex text, Apple Health ZIP/XML files and lab or scale CSV/TSV files. Importing and exporting files is manual. There is no background HealthKit or cloud sync, lab portal login, PDF reader or automatic drug advice.

## Move between devices

Dropbox syncs files. Glog saves in this browser. The [step-by-step guide](docs/quick-start.md#set-up-dropbox-once) covers Chrome on iPhone, Mac and Windows, plus Safari on iPhone.

1. Finish the workout on the device you used. In **Data → Export YAML → Full backup**, protect private records with a passphrase, check whether to include your OpenRouter key and save a fresh copy to Dropbox. Wait for the upload.
2. On the receiving device, open **Data → Choose a file** and pick that exact backup. Keep **Merge with my log**. Choose **Use file settings** when offered to bring over your name, model, gyms, units, goals, visibility and pinned routine.
3. [Review differences](docs/quick-start.md#if-copies-disagree) and **Confirm import**. Verify the latest record under **Progress → History** or **Daily**. Identical records keep the same ID. Re-entering a workout on the other device creates a second ID.

Desktop Chrome can [remember one journal file](docs/yaml.md#linked-journal-files). **Reconnect** follows that particular file. **Save to file** preserves the key already in the file, if any. **Choose a file** imports without changing the linked save destination. Use **Open journal** to switch the link to a newer backup.

For another gym app, use **Data → Workouts → Copy AI prompt**, provide the old log to a converter you trust, then paste its YAML and check the preview. Keep IDs when editing an export.

## Clear or restore workout history

Export a full backup first. **Settings → Privacy & storage → Workout history → Clear workout history** removes finished workouts, visits and completed activities from this browser. It keeps your current workout, routines, gyms, settings, rest days, plans, imported year reports and other daily entries.

**Restore history** adds back missing records from the last clear while preserving current edits. You can restore once in this browser. Clearing again, changing local encryption or clearing site data removes the previous undo copy. [Deletion markers travel with full backups](docs/yaml.md#clearing-and-restoring-history).

## Privacy

Browser storage can be cleared. Keep regular backups and verify that you can open them. By default, local records and readable YAML exports are plain text. Enable **Settings → Privacy & storage → Encrypt local log** to require a passphrase on reload. **Lock now** closes an unlocked log. Export encryption is a separate choice. There is no password recovery. Unlocking exposes the data to the running application. Hiding entries only changes their visibility.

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
