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
```

Use one UTF-8 YAML document up to 12 MiB. Indent with spaces. Omit unknown optional values. Avoid extra keys, anchors, aliases, tags and duplicate keys.

- **Workouts** need a date, name and exercises. Keep one workout per session. Optional fields include `start`, `end`, `seconds`, `source`, `block` and `note`.
- **Exercises** need a name, a unit of `lb` or `kg`, and sets in completion order. Use `load` to specify `total`, `each` for a pair of dumbbells recorded per hand, `bodyweight` with zero weight, `added` or `assisted`.
- **Sets** need a nonnegative numeric weight and a positive whole number of reps. Repeat a row for every completed set. Optional fields include `type` (`warmup` or `work`), `time`, `seconds`, measured `watts`, `effort` from 0 to 10 and `note`.
- **Times** accept quoted local hours and minutes or a full ISO timestamp with a timezone offset. Use full timestamps for sessions crossing midnight.
- **IDs** can be omitted on initial import. Glog generates repeatable IDs for unchanged records. Preserve IDs in subsequent edits so changes are recognized.

## Daily entries

Use a top-level `entries` list alongside `workouts` or on its own. Each item needs a date, name and kind. Available kinds are `activity`, `body`, `sleep`, `meal`, `supplement`, `lab`, `cycle` and `note`.

```yaml
glog: 1
entries:
  - {date: "2026-03-15", kind: activity, name: "Walk", amount: 30, unit: min}
  - {date: "2026-03-15", kind: meal, name: "Oats", calories: 310, protein: 12, estimated: true}
```

## Backups and privacy

**Replace** is for full backups. Save a snapshot of your current log first, then confirm replacement. This overwrites local data and settings.

**Workout-only** exports include completed sessions, names, dates, IDs, timing and set measurements. They exclude active sessions, all notes, daily records, training block labels, routines, settings and deletion history. Check the remaining names and IDs for private details.

**Encrypted** backups contain a YAML envelope labeled `glog_backup` with version 1. The original YAML is protected with AES-256-GCM and a key derived with PBKDF2-HMAC-SHA256 using 600,000 iterations. Choose a unique passphrase of at least 12 characters. Save the exact passphrase separately. Glog cannot recover it. Leave the encrypted document unchanged and open it through **Data**. The passphrase protects that file only.
