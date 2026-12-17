# Move your log with YAML

Glog uses readable YAML by default. A full export includes your workouts, daily entries, routines, settings and deletion history. Keep it in a private folder. For transfers you can choose a passphrase-protected YAML backup.

## Bring in another gym log

1. Open **Data** and copy the conversion prompt or use the [example file](../public/example.yaml) as a template. The prompt describes the format for an AI converter. Check its output against the original log, especially dates, units, repeated sets and per-hand loads.
2. Choose a file or paste the YAML. Review the preview before saving. If a field fails validation, correct the file and preview again.
3. Use **Merge** to keep existing records and local settings. Glog identifies duplicates by ID. For conflicting versions of a record, choose whether local or imported records take priority. Review any deletions before applying changes.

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
- **Sets** need a positive whole number of reps. A weighted set also needs a nonnegative numeric weight. For explicit `load: bodyweight`, reps alone are enough. Repeat a row for every completed set. Optional fields include `type` (`warmup` or `work`), `time`, `seconds`, measured `watts`, `effort` from 0 to 10 and `note`.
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

## Height and weight

**Settings → Body profile** writes dated `body` entries. You can import measurements independently, including just one weigh-in. Use `cm` or `in` for height and `kg` or `lb` for weight. Include the measurement time when available to distinguish readings before and after a workout. Readings with only a date sort before timed readings that day.

```yaml
glog: 1
entries:
  - {date: "2026-03-10", kind: body, name: "Height", amount: 178, unit: cm}
  - {date: "2026-03-15", time: "07:15", kind: body, name: "Body weight", amount: 82, unit: kg}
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

## Cardio and sports

Give each completed activity its own workout with an `activity` section. Only `category` is required inside it. Choose `cardio` or `sport`. Put the activity name, date, optional duration in seconds and any notes on the workout. If you also lifted, put those exercises in a separate workout on the same date. Record each duration once. Pace and speed require a distance, its unit and a duration for the same activity.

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

## Backups and privacy

**Merge** keeps local settings, including the planner’s optional `skipSquats` preference. Height and weight travel with your entries. Choosing the incoming version of a conflict replaces the whole record, including any missing notes.

**Replace** is for full backups. Partial imports with inferred IDs, names or lists can only be merged. Save a snapshot of your current log first, then confirm replacement. This overwrites local data and settings.

**Workout-only** exports include completed sessions, names, dates, IDs, timing, set counts, confirmed batch markers, measurements and activity details such as heart rate. They exclude active sessions, all notes, camera power estimates, daily records, training block labels, routines, settings and deletion history. Pure bodyweight sets share zero external weight. Reimporting an unchanged projection preserves your private notes. Check the remaining names, IDs and readings for private details.

**Encrypted** backups contain a YAML envelope labeled `glog_backup` with version 1. The original YAML is protected with AES-256-GCM and a key derived with PBKDF2-HMAC-SHA256 using 600,000 iterations. Choose a unique passphrase of at least 12 characters. Save the exact passphrase separately. Glog cannot recover it. Leave the encrypted document unchanged and open it through **Data**. The passphrase protects that file only.
