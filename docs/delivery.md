# Delivery plan and release tests

This is the original roadmap and an ongoing test plan. See the [README](../README.md) for current features and limits.

## 1. An entire workout offline

Serve an installable, responsive web app from a dedicated HTTPS hostname. Cache the application shell and core exercise list after first load. Keep the public source checkout separate from user data. A personal account should be optional.

Use a local transactional store such as IndexedDB. Give every session, set and correction a stable ID. Store the set, updated session and timer anchor in one transaction. Show Saved only after commit. On failure, keep the draft and offer Retry. Request persistent storage where available. [Browser storage has quotas and can be evicted.](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)

**Acceptance tests**

- After first load, start a saved workout in airplane mode. Log four working sets with one single-rep change in five taps after opening the movement. Measure the median time for an unchanged set on a real phone. Target under two seconds.
- Lock the phone during rest, force-close, reopen offline and resume. Verify every completed set, elapsed time and timer. A rapid double tap during a superset saves one set. Undo restores the correct movement.
- Simulate a failed write and replay. One successful record survives. Opening two tabs cannot silently overwrite the same in-progress edit.
- Confirm that 185 lb × 8 / 8 / 7 totals 4,255 lb. Check decimals, kilograms, per-hand loads, warm-ups, bodyweight, assistance and holds independently. Display no watts when motion or device data is absent.

## 2. History and a portable backup

Build the day view, matched-set comparison, rep records and block comparison on the same saved records. Each chart point links back to its inputs. Compare a previous session from the phone or use keyboard navigation on desktop.

Offer an encrypted, versioned **.yaml** backup. Display the date of the last successful export. Use a reviewed encryption format with authenticated encryption and passphrase-based key derivation. Explain passphrase recovery limits before the first export. Keep encryption keys separate from the backup. Save to Files or a folder the user chooses outside the repository. Make media optional. A workout-only export uses an allowlist and excludes private notes, labs and routines.

Import into a staging area, validate the file, preview additions and edits, then merge atomically. Use stable IDs, edit ancestry and deletion markers. Keep independent edits. Ask which version to keep if the same field changed on both devices. Save a recovery point before merging. File transfer is manual. Optional encrypted synchronization can build on these rules later.

**Acceptance tests**

- Import the same backup twice on a PC. The second import adds nothing. Transfer back after independent edits on both devices. Resolve a same-field conflict without losing either version silently.
- A wrong passphrase, corrupt file, unknown version or insufficient space leaves the original log unchanged.
- A workout crossing midnight keeps its session and original timestamps. A correction updates records and totals. Missing days stay distinct from rest days.
- Test a clean install and full recovery before relying on browser storage for a real log.

## 3. Daily records and realistic plans

Add reusable meals, routines, dates, manual lab entry, training blocks and a time-limited version of each planned session. Use an encrypted local store for sensitive records, with an explicit lock and no background analytics. Keep data out of URLs, public files, error logs and notifications. Review the threat model before inviting real health data. Encryption at rest does not protect an unlocked session from malicious site code.

Use [USDA FoodData Central downloads](https://fdc.nal.usda.gov/download-datasets/) for a small searchable offline catalog. Preserve the nutrient source, serving amount and confidence. Test a saved shake linked to a routine, a skipped item, an incomplete food day and a historical serving change. Verify each entry is counted once and its past values stay intact.

For planning, test a new user with no history, a missed day, an equipment substitution and a session cut from 40 minutes to 25. Make suggested changes explainable and reversible. See [Plan](product.md#plan).

## 4. Reviewed imports and integrations

| Source | First practical route | Follow-up and boundaries |
| --- | --- | --- |
| Apple Health | Select categories and dates from a local [XML export](https://support.apple.com/guide/iphone/share-your-health-data-iph5ede58c3d/ios). Process incrementally. | Test a user-configured [Shortcut](https://support.apple.com/guide/shortcuts/share-actions-apdaf74d75a5/ios) for a workout summary. Direct reads, writes and background updates call for a native [HealthKit companion](https://developer.apple.com/documentation/xcode/configuring-healthkit-access) with explicit permissions. Keep individual sets in Glog. |
| Android | Start with file transfer. | Evaluate a native [Health Connect integration](https://developer.android.com/reference/androidx/health/connect/client/records/ExerciseSegment) for compatible devices and fields. |
| Labs | Start with [Rythm CSV or PDF](https://support.rythmhealth.com/en/articles/17182897-downloading-and-sharing-your-results), [Quest PDF](https://myquest.questdiagnostics.com/myquest-faq1/overview.htm) and [Labcorp downloads](https://www.labcorp.com/patients/tests/results). | Add support one format at a time. Review extracted values against each report. Separate methods, units and [lab-specific ranges](https://medlineplus.gov/lab-tests/how-to-understand-your-lab-results/). Clinical HealthKit records need additional authorization. |
| Photos | Prioritize labels, screenshots and paper workout logs. Preview uncertain digits and units. | A plate photo creates an estimate. Confirm serving size and ingredients before updating totals. |
| Clips and cameras | Pilot short side-view clips of one movement with suggested rep counts and durations. Require load confirmation. | Offer a [permission-based camera selector](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia) for browser-visible devices. Evaluate network streams separately. Keep manual entry available. |

Run media processing locally when possible. Ask before any external processing and spell out what would leave the device. Drop raw footage after confirmation unless deliberately retained. Never embed a service secret in the client.

For imports, preserve source IDs and flag likely overlaps. A watch workout that matches an existing strength session can contribute heart rate and duration without adding another workout. Reimporting a corrected lab report should show the change. A declined camera permission or unsupported file should leave the user free to log manually.
