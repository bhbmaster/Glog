# Glog

[Open Glog](https://bhbmaster.github.io/Glog/) · [Try a sample year](https://bhbmaster.github.io/Glog/?demo=year#progress) · [YAML import guide](docs/yaml.md) · [Example workout](public/example.yaml)

Glog is a phone and desktop training journal. There is no account or log server. The app saves a YAML document in this browser's IndexedDB. After the first online visit, a service worker caches the app for offline use. On iPhone open the site in Safari and choose **Share → Add to Home Screen**. Use the same browser or installed copy each time.

## Explore a year

The demo opens **Progress → Year** with a fictional 365-day journal ending yesterday. It includes six blocks, lighter weeks, a trip, gym visits, meals, weigh-ins and other daily records. Tap any month, legend count or exercise to inspect its workouts. Use **Training** to compare sets or **Timeline** to line up daily trends. The demo runs in memory without opening your personal log. Reload to reset it or tap **Exit demo**.

## Quick visits

Tap **Train → Log a visit → Save visit** to record attendance. Tap any exercise names before saving to record what you did. Date, name, duration and notes are optional to change. You can also use **Daily → Gym visit** on a previous day, or edit a saved visit to add sets later.

**Progress → Year** covers 365 days through your latest completed workout. Each visit counts once, including multiple visits on one day. A named exercise counts once per workout. Missing duration, reps, sets and weight stay unknown. Only recorded working sets feed lifting totals, comparisons and records.

## First workout

Check the movement, weight and reps before lifting. The starter routine is an editable example. Tap **Start workout** to time the whole session or **Log set** to start timing at the first recorded set. Adjust either number with the minus and plus controls or type a value. Each tap saves a completion time and starts the rest countdown. Use **Undo** or open a saved set to correct it. **Finish** closes the session.

For a single lift, tap **+** next to **Start workout**. Pick an exercise and tap **Log set**. During a workout, **+ Add** goes straight to the next movement. Recent choices remember your last working weight and reps. The next set keeps the previous working rep count, even if it differed from the target.

## Exercise library

Browse 163 movements by body area, or type a few words such as `db curls`, `wide pull ups`, `decline bicycle` or `machine lateral raise`. Tap a result to use it, or the sliders to change the unit or load type. **Custom** accepts your own names. Use **Plan → Skip squats** when generating a block to substitute alternatives like leg press. Saving the block remembers the choice.

Grip, angle and equipment are part of the exercise name. A wide-grip pull-up and a narrow-grip pull-up have independent histories. Search aliases help you find movements without renaming old records. Use the same name and load type consistently across imports. See the [load conventions](docs/yaml.md#loads-and-variations).

The catalog draws on [StrengthLog’s exercise directory](https://www.strengthlog.com/exercise-directory/) and ACE’s guides to [pull-ups](https://www.acefitness.org/resources/everyone/exercise-library/191/pull-ups/), [front raises](https://www.acefitness.org/resources/everyone/exercise-library/54/front-raise/), [lateral raises](https://www.acefitness.org/resources/everyone/exercise-library/26/lateral-raise/) and [seated overhead presses](https://www.acefitness.org/resources/everyone/exercise-library/45/seated-overhead-press/). Search `vertical raise` to see multiple shoulder movements and select the one you performed.

## Body profile

Open **Settings → Body profile**. Enter either weight or height, or both. Use lb or kg and feet/inches or cm. Glog stores dated readings alongside other daily entries. **Daily → Weight** is a shortcut for weigh-ins. Edit a measurement on its date in **Daily**. Apple Health file import can bring in weight and height independently.

**Progress → Timeline** shows the latest readings and weight change. **Progress → Training** compares your top external load with your latest recorded weight as of that workout. For a pair of dumbbells it uses both weights. A later weigh-in does not change a past ratio. Private mode hides body stats and ratios. Workout-only exports omit body entries.

## Other features

- **Train** includes plate loading, per-hand and assisted exercises, warm-ups, paired movements, rest, pause, editing and optional photo or video review. Actual work time needs a recorded duration. Watts need a device reading or a calibrated ascent estimate. Recorded media stays temporary.
- **Progress** compares matched sets, personal records, blocks, daily trends and history. Working volume excludes warm-ups. The live workout total includes them. The sample log in Settings runs separately from your own.
- **Daily** records meals, supplements, phases, lab results, weight, sleep and notes. Photos can be reviewed with an ingredient and portion calculator. Automatic recognition depends on browser support for on-device image input. The optional external AI workflow is manual. Check any estimate before saving.
- **Plan** generates editable four-week blocks from goals, time, equipment and recent training. Unknown starting loads are yours to choose. Use identical group names to alternate exercises.
- **Data** imports Apple Health ZIP/XML files, lab CSV/TSV files and Glog YAML. Importing and exporting files is manual. There is no background HealthKit or cloud sync, lab portal login, PDF reader or automatic drug advice.

## Move between devices

1. On the first device, use **Data → Export YAML**. Choose a full backup for transfer. Save it to Files or another private location.
2. On the other device, choose the file under **Data**. Review additions, conflicts and deletions. Merge preserves local settings. Replacement requires a full backup and explicit confirmation.
3. For another gym app, use **Data → Copy AI prompt**, provide the old log to a converter you trust, then paste its YAML and check the preview. Keep IDs when editing an export. Unchanged records import just once.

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
