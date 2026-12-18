# Move your log with YAML

Glog uses readable YAML by default. A full export includes your workouts, imported year reports, daily entries, routines, settings and deletion history. Keep it in a private folder. For transfers you can choose a passphrase-protected YAML backup.

[Quick start for iPhone, Mac and PC](quick-start.md) · [Import labs and weight](#import-labs-and-weight) · [Meals](#meal-nutrition) · [Move a backup](#sharing-a-backup-between-devices) · [Remember a journal file](#linked-journal-files)

## Bring in another gym log

1. Open **Data** and choose **Workouts** and copy the conversion prompt or use the [example file](../public/example.yaml) as a template. The prompt describes the format for an AI converter. Check its output against the original log, especially dates, units, repeated sets and per-hand loads.
2. Choose a file, paste or type YAML. Review the preview before saving. If a field fails validation, correct the file and preview again.
3. Review the proposed changes. Glog matches full backups by record ID only. For partial imports it also flags possible workout overlaps across IDs. Choose which records to keep and review any deletions before confirming.

Here is one complete workout file.

```yaml
glog: 1
workouts:
  - date: "2026-03-15"
    name: "Upper A"
    exercises:
      - name: "Bench press"
        unit: lb
        sets:
          - {weight: 185, reps: 8}
          - {weight: 185, reps: 7}
      - name: "Wide-grip pull-up"
        load: bodyweight
        sets: [{reps: 9}, {reps: 7}]
```

Use one UTF-8 YAML document up to 12 MiB. Indent with spaces. The format remains `glog: 1`. Omit unknown optional values or leave them blank. Unknown keys, anchors, aliases, tags and duplicate keys are rejected to catch conversion mistakes.

- **Workouts** require a real calendar date. A missing name defaults to “Workout”. You can import a dated summary without exercises. Optional fields include `start`, `end`, `seconds`, `source`, `block`, `note` and [activity details](#cardio-and-sports).
- **Exercises** can be a list of names, detailed records or both. List `sets` in completion order. Include `unit` (`lb` or `kg`) for weighted sets, starting weights and load increments. See [visits and exercise lists](#visits-and-exercise-lists) for minimal examples.
- **Sets** need a positive whole number of reps. A weighted set also needs a nonnegative numeric weight. For explicit `load: bodyweight`, reps alone are enough. Repeat a row for every completed set. Optional fields include `type` (`warmup` or `work`), `time`, `seconds`, measured `watts`, `effort` from 0 to 10, `rir` (whole reps in reserve, 0 to 100) and `note`.
- **Times** accept quoted local hours and minutes or a full ISO timestamp with a timezone offset. Use full timestamps for sessions crossing midnight.
- **IDs** can be omitted on initial import. Glog generates repeatable IDs for unchanged records. Preserve IDs in subsequent edits so changes are recognized.

## Loads and variations

Use a consistent name for each variation. Glog matches the name and load type together, ignoring capitalization and surrounding spaces. `Narrow-grip pull-up` and `Wide-grip pull-up` keep separate records. You can use either with `bodyweight`, `added` or `assisted`. The AI conversion prompt includes the catalog names. Custom names also work.

| Load | What to enter | Volume for 8 reps |
| --- | --- | --- |
| `total` (default) | Entire resistance, such as 180 lb on a leg press | 1,440 lb |
| `each` | One of two 30 lb dumbbells, reps per arm | 480 lb |
| `bodyweight` | Reps only | Reps tracked separately |
| `added` | Just the 20 lb added to a dip | 160 lb |
| `assisted` | The 40 lb assistance setting | Reps and assistance tracked separately |

For a one-arm movement with a single implement, choose `total` and record each side separately. For alternating curls with two dumbbells, `each` means reps **per arm**. Body mass never contributes to external lifting volume.

**Incomplete logs** can retain partial details in a `note` on the workout or exercise. When you know how many sets you finished, you can also [record the count](#completed-set-counts) without filling in missing values. Missing times and watts stay absent. A full export includes normalized lists, generated IDs and zero external weight for reps-only sets.

## Daily entries

Use a top-level `entries` list alongside `workouts` or on its own. Each item needs a date, name and kind. Available kinds are `activity`, `body`, `sleep`, `meal`, `supplement`, `lab`, `cycle` and `note`.

```yaml
glog: 1
entries:
  - {date: "2026-03-15", kind: activity, name: "Walk", amount: 30, unit: min}
  - {date: "2026-03-15", kind: meal, name: "Oats", calories: 310, protein: 12, estimated: true}
```

## Meal nutrition

Use **Daily → Meal** to enter totals for the portion eaten. Leave any unknown numbers blank. For **Photo or ingredients**, select an ingredient and grams to use the built-in USDA food list, or choose **Add food from a label** and enter a serving size with any printed values. Changing an ingredient's grams rescales amounts when its original weight is known. Adjust portions in the ingredient list, tap **Use values** or **Use estimate**, then **Save meal**. Editing the portion field on the final form leaves the nutrient totals unchanged.

The calculator works nutrient by nutrient. A supplied manual or label value takes priority for an ingredient. A matching food and known weight can supply USDA values. An estimate can cover a food missing from the list. If an ingredient lacks a nutrient, Glog can use a whole-meal value when available. Otherwise that total stays blank. A known zero is different from a missing value.

In exported YAML, each nutrient and its source are optional. Enter `calories` in kcal and `protein`, `carbs`, `fat` and `fiber` in grams. In `nutritionSources`, use `manual`, `label`, `USDA`, `estimate` or `mixed`. A total that combines several kinds of source uses `mixed`. Set `estimated: true` when portions or values are approximate.

```yaml
glog: 1
entries:
  - date: "2026-03-15"
    kind: meal
    name: "Yogurt and berries"
    calories: 230
    protein: 18
    fiber: 3
    estimated: true
    nutritionSources: {calories: mixed, protein: manual, fiber: USDA}
```

For a food photo, use **Analyze on this device** if offered or an [optional AI draft](../README.md#optional-ai-imports). With a separate tool, use **Copy meal prompt** and paste its reply into **Photo or ingredients → Paste an AI reply or copy a prompt → Fill meal form**. That reply describes a meal and its ingredients. The regular **Data** importer expects the dated `glog: 1` format above. The journal stores the saved values and notes and leaves out the photo.

## Height and weight

**Settings → Profile** writes dated `body` entries. You can import measurements independently, including just one weigh-in. Use `cm` or `in` for height and `kg` or `lb` for weight. Include the measurement time when available to distinguish readings before and after a workout. Readings with only a date sort before timed readings that day.

```yaml
glog: 1
entries:
  - {date: "2026-03-10", kind: body, name: "Height", amount: 178, unit: cm}
  - {date: "2026-03-15", time: "07:15", kind: body, name: "Body weight", amount: 82, unit: kg}
```

## Import labs and weight

For one reading, use **Daily → Weight** or **Daily → Lab**. For a list, open **Daily** or **Data** and select **Import labs** or **Import weight**. Paste or load YAML, CSV or TSV. Include column headers in CSV and TSV. For a photo, use an [optional AI draft](../README.md#optional-ai-imports), or **Copy AI prompt** and paste the response from a trusted tool. Crop out names, birth dates and identifiers before sending anything.

Under **Review readings**, check dates, units, decimal places, comparison signs, skipped rows and possible duplicates against your source. Select the records you want and tap **Add** with the selected count. Existing entries stay unchanged.

For these two importers, send only `glog` and `entries`, with one kind of reading per document. Omit IDs, notes and unrelated fields. Glog adds IDs. Use dates that have already occurred. Add a time when you have more than one reading on the same day. Import a full backup through **Data → Choose a file**.

### Lab results

Use the specimen collection date and the test name as printed. Keep any comparison symbol in a separate quoted `qualifier` field. Enter only the numeric result in `amount`. Copy the original units, preserving case. Optional lab fields include `range`, `flag`, `lab` and `method`. The example is fictional.

```yaml
glog: 1
entries:
  - date: "2025-03-10"
    kind: lab
    name: "Example marker"
    amount: 0.4
    qualifier: "<"
    unit: "mg/dL"
    range: "0.0–1.0"
    lab: "Example Lab"
```

For CSV, put one numeric result per row. Include its comparison symbol with the value or in a separate `Qualifier` column.

```csv
Collection Date,Biomarker,Result,Unit,Reference Range,Lab
2025-03-10,Example marker,<0.4,mg/dL,0.0–1.0,Example Lab
```

### Scale readings

Enter the measured weight as a positive number. Use `kg`, `lb`, `g` or `st` and exclude goal weight or weight change. Use `kind: body` with `name: "Body weight"`.

```yaml
glog: 1
entries:
  - {date: "2025-03-10", time: "07:15", kind: body, name: "Body weight", amount: 72.4, unit: kg}
  - {date: "2025-03-11", time: "07:20", kind: body, name: "Body weight", amount: 72.2, unit: kg}
```

For a scale CSV, use a date or timestamp and one weight column. Give the unit in the column header, with each weight or in a separate `Unit` column. Conflicting values at one timestamp can be skipped. Keep each reading's original time.

```csv
Date,Time,Weight (kg)
2025-03-10,07:15,72.4
2025-03-11,07:20,72.2
```

## Visits and exercise lists

For a gym visit, a date is enough to record attendance. Add just the exercises you remember, and include measured sets only where available.

```yaml
glog: 1
workouts:
  - date: "2026-03-16"
  - date: "2026-03-18"
    exercises: ["Bench press", "Dumbbell curl"]
  - date: "2026-03-20"
    exercises:
      - "Leg press"
      - {name: "Dumbbell curl", note: "3 sets of 10, weight unknown"}
      - {name: "Dip", load: bodyweight, sets: [{reps: 8}]}
```

`"Dumbbell curl"` and `{name: "Dumbbell curl"}` mean the same thing. Each saves an exercise with no sets, reps or lifting volume. Glog uses the catalog’s load type for recognized names and `total` for custom names. The display unit comes from the file’s `settings.unit` or defaults to `lb`. These defaults only apply to exercise names without measurements. For a reps-only set, specify `load: bodyweight` explicitly.

## Completed set counts

Glog leaves notes as text. To count the three curl sets described in the note above, use `unmeasured` for the number of additional completed sets without enough detail to list individually. Give a positive whole number. Leave the field out when the number is unknown or zero. Never include sets already listed under `sets` in this count.

```yaml
glog: 1
workouts:
  - date: "2026-03-22"
    name: "Upper body"
    exercises:
      - {name: "Dumbbell curl", unmeasured: 3}
      - name: "Bench press"
        unit: lb
        sets:
          - {weight: 185, reps: 8, planned: true}
          - {weight: 185, reps: 8, planned: true}
        unmeasured: 1
```

This workout has six completed sets. Only the two bench sets with recorded weights and reps contribute to lifting volume. Use `planned: true` only for sets you confirmed as completed together at the prescribed values. Leave out individual set times unless recorded. Store future workouts under `routines`.

## Routines and timed exercises

A routine describes what you plan to do. Importing it adds no history. In **Data**, preview a single routine to pin it to Train. An existing pin stays selected unless you choose to switch. **Saved routines only** includes IDs, targets and notes, so later edits can be reviewed by ID.

```yaml
glog: 1
routines:
  - name: "Upper A"
    exercises:
      - {name: "Barbell row", unit: kg, load: total, target: 4, reps: 6}
      - {name: "Dip", load: bodyweight, target: 3, reps: 10}
      - {name: "Cycling", targetSeconds: 480}
```

Use `target` for working sets and `reps` for reps per set. Omit starting `weight` when unknown. Entries with no weights, increments or measured sets may omit the unit. Keep repeated names in their original positions. Add the same `group` to paired lifts.

For timed cardio in a mixed workout use `targetSeconds` for the planned total and `completedSeconds` for actual time. Each accepts whole seconds from 1 to 86,400. Routines take targets only. Timed rows have no reps, sets, weights or load type. An exercise with a time target alone contributes nothing to statistics.

```yaml
glog: 1
workouts:
  - date: "2026-04-18"
    name: "Quick circuit"
    seconds: 1200
    exercises:
      - {name: "Barbell row", unit: kg, sets: [{weight: 30, reps: 6}]}
      - {name: "Cycling", targetSeconds: 480, completedSeconds: 430}
```

The workout above contributes 20 minutes, including 430 seconds of cycling. If the recorded cardio outlasts a missing or shorter workout time, statistics use the recorded cardio as a minimum. A separate cardio record with a matching name and date can trigger overlap review.

## Cardio and sports

For a standalone activity or separate device readings, use a workout with an `activity` section. Only `category` is required inside it. Choose `cardio` or `sport`. Put the activity name, date, optional duration in seconds and any notes on the workout. If you also lifted, put those exercises in a separate workout on the same date. Record each duration once. Pace and speed require a distance, its unit and a duration for the same activity.

```yaml
glog: 1
workouts:
  - date: "2026-03-23"
    name: "Basketball"
    activity: {category: sport, mode: game}
  - date: "2026-03-25"
    name: "Running"
    seconds: 1680
    exercises: []
    activity:
      category: cardio
      mode: training
      distance: 5
      distanceUnit: km
      elevation: 35
      elevationUnit: m
      effort: 6
```

Optional `mode` values are `practice`, `game`, `race` and `training`. Use `distanceUnit` of `mi`, `km`, `m` or `yd` and `elevationUnit` of `ft` or `m` when known. Other optional readings include `calories`, `avgHeartRate` in beats per minute, `effort` from 0 to 10, `level` and `watts`. Use whole numbers for `steps`, `floors` and `intervals`. Omit any unknown values. Existing daily entries with `kind: activity` still work. Record each session once to avoid counting its duration twice.

## Annual reports

For a Fitbod Flex recap, copy the visible English text, including the year and the metric labels, into **Data**. Current layouts may repeat the same cards. Check the extracted fields in **Preview import**. Missing cards, unsupported labels, graph-only values and translated text may need manual conversion. Glog does not fetch share URLs. For screenshots or other apps, use **Year report → Copy AI prompt** with a service you trust. Check the result before pasting.

This fictional report shows all the supported fields. Include the source, year and at least one metric. Omit missing measurements and months. Use numbers without thousands separators. The unit must be lb or kg if any weights are present. Enter minutes as fractional hours and use percentages on a 0 to 100 scale for muscle volume. A gain can exceed 100%. Keep rounded and year-to-date figures labeled in the note.

```yaml
glog: 1
reports:
  - source: "Fitbod"
    year: 2025
    workouts: 72
    hours: 65.5
    streakWeeks: 6
    calories: 18100
    unit: lb
    volume: 231400
    months:
      - {month: 1, workouts: 7}
      - {month: 2, workouts: 9, volume: 32600}
    gains:
      - {name: "Bench press", from: 120, to: 150, percent: 25}
    muscles:
      - {name: "Chest", score: 62, start: 53, volume: 46280, percent: 20}
    bestRep: {name: "Deadlift", weight: 205}
    topExercise: {name: "Bench press", sets: 62}
    topEquipment: {name: "Barbell", uses: 128}
    note: "Year to date. Some figures are rounded."
```

One snapshot per source and calendar year is stored under `reports`. Glog assigns the ID. Omit it when creating a report. A report import for the same source and year offers **Keep saved report**, **Merge missing details** and **Replace this report**. Merge preserves existing values, fills gaps by month or name and requires compatible units. Use Replace when totals changed. Reports inside a full backup follow the [record ID rules](#overlap-review). An imported snapshot never creates workouts or contributes to attendance, personal records, activity data or lifting volume in the journal.

Find saved reports in **Progress → Year**. Choose a source and tap the year banner. Swipe or tap **Next**. Select a month to see its value. The trash icon in a saved report removes only that report after confirmation. Local Glog stories compare loads for matching rep counts. Fitbod reports show the one-rep max changes printed by Fitbod. These measures can differ.

## Fitbod workouts

Choose a Fitbod workout CSV in **Data**, or paste the CSV as text. The importer expects a comma-delimited UTF-8 file with Date, Exercise, Reps and one weight column labeled Weight(kg) or Weight(lb). Optional columns include Duration(s), Distance(m), Incline, Resistance, isWarmup, Note and multiplier. Known header variants such as exercise_name and weight_kg also work. A recap alone cannot reconstruct this history.

Rows with the same timestamp form a workout. Timestamps with a zone use the device's local date. Date-only rows are grouped by day. A mixed session may produce multiple workout records on one training day, with activities stored separately. Review measurement warnings and set details, especially for assisted lifts, timed holds and dumbbells. The importer preserves unrecognized exercise names and flags partial data.

## Overlap review

1. Review the counts of new, unchanged, updated, kept and removed records. Expand any entry to check its fields. Identical records are skipped.
2. **Full backups match by record ID only.** Separate IDs survive even if the workouts have the same dates, names and exercises. Keep IDs stable across devices. Logging the same workout independently on two devices can create duplicates. For partial imports, Glog also checks compatible same-date records for overlapping times, shared exercises or names and visits without exercise details.
3. **Keep existing** skips the incoming match. **Merge details** fills gaps while keeping saved values. Matching sets are compared in order and counted only once. A count-only set can become a measured set. Review the merged preview. **Replace existing** substitutes the incoming record, losing fields it omits. **Keep both** is for separate sessions with different IDs. Ambiguous matches and ongoing workouts have fewer choices.
4. Check other conflicts such as routines, reports in full backups and deletion markers under **Resolve conflicts**. **Keep this device’s version** preserves local records. **Use the file’s version** applies the incoming versions in full, including removals. Confirm any replacement or removal.

## Personal settings

A full backup carries your preferences. Optional `settings.displayName` stores a single line of up to 60 characters. Height and weight stay in dated entries.

Use **Settings → Workout defaults** to choose the unit, bar weights, rest timer and pinned routine. **Goals & suggestions** controls plan days, weekly goal, session length, focus, experience and exercise preferences. Leave `weeklyGoal` unset to follow the plan’s training days.

## OpenRouter in full backups

**Data → Export YAML → Full backup** always writes `settings.aiModel`, even for the default model. Older backups can omit it. To choose a model, open **Settings → OpenRouter**, paste a key and tap **Find models** or pick a built-in option. Check it with **Test connection** and tap **Connect**.

Only a full backup can include `settings.openRouterApiKey`. Glog keeps this field out of the local YAML and partial exports. **Remember on this device** saves a separate encrypted copy for the selected model. Unlocking the local log makes it available in that browser profile without contacting OpenRouter. The remember choice stays on that device.

- **Export** while connected to see **Include OpenRouter API key**. It starts checked for passphrase-protected backups and unchecked for plain YAML. Review it after choosing protection.
- **Plain YAML** with a key requires extra confirmation before downloading, sharing, creating a journal or using **Copy YAML**. Anyone with access to the file or clipboard can use your credits. Leave the key out of anything you send to a converter or chat app.
- **Import** from a trusted file. **Use this key in this tab** or **Replace this tab’s key** starts unchecked, even when you select **Use file settings**. Check it only if you want the key, then choose **Confirm import** or **Use key**. Accepting the key affects only this tab and sends nothing to OpenRouter. To [remember an imported key](quick-start.md#remember-my-openrouter-key), use **Settings → OpenRouter**.
- **Changing models** through import won’t automatically connect a saved key to the new model. Check **Settings → OpenRouter**. If photo support is unverified, tap **Find models**, choose a **Photos + text** model and tap **Done** or **Apply model**.
- **Forget & disconnect** deletes the saved browser copy. Removing local encryption does the same. Neither action revokes the key or changes existing files. To make a copy without the key, export a fresh backup with **Include OpenRouter API key** unchecked.

## Saved gyms

Use **Settings → Default gym → New gym** to create a profile. Changes to the default gym save immediately. You can also choose a profile in **Train → Suggest** or **Plan**. Select **Remember settings** before **Use workout** to keep today's selection for next time. Saving a new plan also remembers the gym.

This example is a complete backup with two gyms and an empty journal. To try it safely, open [Data in the demo](https://bhbmaster.github.io/Glog/?demo=mixed#data), paste the YAML, select **Preview import**, leave **Merge with my log** selected and check **Use file settings**. **Replace my log and settings** would clear the existing journal.

```yaml
glog: 1
workouts: []
entries: []
routines: []
reports: []
deleted: {}
settings:
  unit: lb
  rest: 120
  barLb: 45
  barKg: 20
  displayName: "Taylor"
  aiModel: "openai/gpt-5-mini"
  equipment: Bodyweight
  gymId: "home"
  gyms:
    - id: "home"
      name: "Home"
      gear: ["Dumbbells", "Flat bench", "Incline bench", "Pull-up bar"]
    - id: "downtown"
      name: "Downtown"
      gear: ["Barbell", "Rack", "Flat bench", "Cable machine", "45° leg press"]
```

Each item in `settings.gyms` needs a unique string `id`, a unique `name` of 1–60 characters and a `gear` list. You can save up to 50 gyms. Names ignore case and extra spaces when checking for duplicates. Set `gymId` to the selected profile's ID. If that ID is missing from the list, Glog resets the selection to Bodyweight. Omit `gymId` to use an `equipment` preset of `Full gym`, `Dumbbells` or `Bodyweight`.

Use the exact labels below for `gear`. Duplicate labels count once. An empty list allows floor exercises. Include every item a lift requires. For example, bench press needs `Barbell`, `Rack` and `Flat bench`. Check each angle an adjustable bench supports.

| Group | Supported gear |
| --- | --- |
| Free weights | `Dumbbells`, `Barbell`, `Rack`, `Kettlebell`, `Weight plates`, `EZ bar`, `Trap bar` |
| Benches & supports | `Flat bench`, `Incline bench`, `Decline bench`, `Preacher bench`, `Box`, `Back extension` |
| Bodyweight gear | `Pull-up bar`, `Dip bars`, `Rings`, `Ab wheel`, `Weighted vest` |
| Cables & stations | `Cable machine`, `Smith machine`, `Lat pulldown`, `T-bar station`, `Assisted dip & pull-up` |
| Upper body machines | `Chest press`, `Incline chest press`, `Shoulder press`, `Machine row`, `Pec deck`, `Reverse pec deck`, `Biceps curl`, `Triceps extension`, `Machine dip`, `Lateral raise`, `Front raise`, `Ab crunch` |
| Lower body machines | `Leg press`, `45° leg press`, `Vertical leg press`, `Hack squat`, `Leg curl`, `Lying leg curl`, `Leg extension`, `Hip abduction`, `Hip adduction`, `Calf raise`, `Seated calf raise` |

## Sharing a backup between devices

Glog reads, merges and writes files in your browser. It automatically saves changes to this browser's IndexedDB and opens that local log again on your next visit. Your chosen file provider handles uploads and downloads. Browser profiles and installed copies may have separate storage. Use the same one every day and keep a backup before changing browsers or clearing site data.

On iPhone, install and sign in to Dropbox or Google Drive. In **Files → Browse → … → Edit**, enable your provider and tap **Done**. See [Apple’s guide to cloud apps in Files](https://support.apple.com/en-us/102238) and the [Safari and Chrome quick start](quick-start.md). If your Dropbox app has a passcode, [Dropbox may be unavailable in Files](https://help.dropbox.com/integrations/ios-files-app). You can [save a local copy from Dropbox](https://help.dropbox.com/installs/export-files-mobile) for import.

1. Finish the workout. Choose **Data → Export YAML → Full backup**. Select **Protect with a passphrase** if needed. File protection is independent of local encryption.
2. On a phone, tap **Share file**. For encrypted files, first tap **Prepare to share**. On iPhone choose **Save to Files** and pick a private folder. You can also choose Dropbox or Google Drive directly when offered. If sharing is unavailable, download the file and move it from Downloads. Glog may add a `.txt` extension for sharing. Open `.yaml.txt` files through **Choose a file**.
3. Wait for the upload to finish. On the next device, use **Data → Choose a file** or **Choose backup** to open the latest copy. Enter the file passphrase if prompted. Check the [overlap review](#overlap-review) and **Use file settings** before confirming. Pasting or typing YAML uses the same review.
4. Downloaded and shared full backup names include local date and time. Match the file you just exported and keep the earlier copy until you've verified the transfer. Use one device at a time. Simultaneous edits or a delayed upload can leave two conflicting files.

## Linked journal files

If **Open journal** appears in **Data**, your browser can update a full YAML backup in place. On Mac, use Chrome and choose your Dropbox folder in Finder. On Windows, use File Explorer. Finish any active workout on both devices first.

- To start a new file, use **Export YAML → Full backup → Create journal file**. Choose a fresh name in a private folder. Cancel any prompt to replace an existing file. A system save dialog may clear that file before Glog can check it.
- For an existing `.yaml` or `.yml` file, use **Open journal** and review the merge. Opening reads the file. Confirming applies the selected records and settings to this browser.
- Tap **Save to file** after finishing your changes. This writes the entire combined log and settings. **Any record versions you skipped during review will be overwritten in the file.** An encrypted file stays encrypted with its file passphrase.
- **Save to file** preserves the file’s original OpenRouter key, even if you declined to use it. If the file had no key, it stays key-free. To change this, [export a new full backup](#openrouter-in-full-backups) and link the new file.
- On supported browsers, select **Remember this file** to save the name and link in this browser. Next time, open **Data → Reconnect**, allow access if the browser asks, unlock an encrypted file again and review changes. If you saved a newer backup under another name, use **Open journal** on the new copy and select **Remember this file** again. **Choose a file** imports a backup without changing the file targeted by **Save to file**.
- **Disconnect** ends the current link and forgets its shortcut. To remove the shortcut without reconnecting, tap **Forget**. Both leave the file in place. The shortcut and file passphrase stay out of YAML exports. Glog keeps the passphrase in memory only while the file is open.

Glog checks the file for changes during a save. If it changed, reopen it and review the merge before saving again. Glog cannot see a pending upload or a change on another device until your provider delivers it. There is no live sync. Keep a separate backup and verify the upload before switching devices.

## Clearing and restoring history

Export a full backup before using **Settings → Privacy & storage → Workout history → Clear workout history**. This clears completed workouts, visits, sports, cardio and completed Daily activity records. It keeps the active workout, routines, settings, gyms, imported year reports, rest days, planned and skipped Daily activities, and all other daily entries.

The browser keeps one local undo copy. **Restore history** brings back missing records from that copy and retains current records with matching IDs. Restoring consumes the copy. Clearing again replaces it. Changing local encryption or clearing site data removes it.

Full backups include deletion markers for cleared records. The undo copy stays in this browser. If you save to a linked journal after clearing, you overwrite its previous history. When you merge on another device, review deletion conflicts before choosing which version to keep.

## Backups and privacy

**Merge with my log** keeps local settings unless **Use file settings** is selected. This checkbox appears when a full backup has different settings. It starts checked on a fresh log with default settings. Checking it replaces your preferences, including your display name, model, saved gyms, units, goals, private display preferences and pinned routine. [Using a file’s OpenRouter key](#openrouter-in-full-backups) is a separate choice. Glog drops a pin if the routine is missing after merging. A routine-only import can also change your pin when you choose that option.

Optional settings include `skipSquats`, `experience` and `focus`. Both `exclude` and `prefer` are lists of exercise names. The optional `weeklyGoal` is 1–7 training days per week. The optional `pinnedRoutine` is a saved routine ID. Height and weight travel with your daily entries.

**Replace my log and settings** is available for full backups through **Choose a file** or pasted YAML. Partial imports with inferred IDs, names or lists can only be merged. Download a snapshot of your current log first, then confirm replacement. This overwrites local data and settings, including any workout in progress.

**Export YAML** lets you download, copy or share a full backup, completed workouts, saved routines or imported reports. Routine and report exports include their notes. Keep the clipboard private.

**Workout-only** exports include completed sessions, names, dates, IDs, timing, set counts, confirmed batch markers, measurements and activity details such as heart rate. They exclude year reports, active sessions, all notes, camera power estimates, daily records, training block labels, routines, settings and deletion history. Pure bodyweight sets share zero external weight. Reimporting an unchanged projection preserves your private notes. Check the remaining names, IDs and readings for private details.

**Encrypted** backups contain a YAML envelope labeled `glog_backup` with version 1. The original YAML is protected with AES-256-GCM and a key derived with PBKDF2-HMAC-SHA256 using 600,000 iterations. Choose a unique passphrase of at least 12 characters. Save the exact passphrase separately. Glog cannot recover it. Leave the encrypted document unchanged and open it through **Data**. The passphrase protects that file only.
