import { useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Download,
  Dumbbell,
  Laptop,
  Search,
  Settings2,
  type LucideIcon,
} from 'lucide-react'
import { version } from '../package.json'
import Modal from './Modal'
import exampleUrl from '../tests/fixtures/glog-demo-year.yaml?url'
import { catalog } from './exercises'
import { activities } from './activities'
import './help.css'

type Topic = [title: string, answer: string | string[], keywords: string, link?: [string, string]]
type Guide = {
  name: string
  icon: LucideIcon
  intro: string
  topics: Topic[]
}

const tabs: Guide[] = [
  {
    name: 'Train',
    icon: Dumbbell,
    intro: 'Pick a lift, tap Log set after each set, then Finish. For a quick check-in, use Log a visit.',
    topics: [
      [
        'Log a workout one set at a time',
        'Use the routine shown or tap **Browse all ' +
          (catalog.length + activities.length) +
          '** to start with a lift. Tap a number to type or use + and −. Check the weight and reps, then tap **Log set**. Your first set starts the clock. After your last planned set, tap **Next** or **Log extra set**. Tap **Finish** to close the workout.',
        'begin start phone gym exercises',
      ],
      [
        'Log a visit with little or no detail',
        '**Log a visit → Save visit** records attendance. Add exercise names, set counts, duration or notes if you know them. During a workout, **Count only** adds a set without weight or reps. Visits count toward your weekly goal. Missing numbers stay blank.',
        'simple check in went gym unknown weights',
      ],
      [
        'Log an exercise or a whole day at once',
        '**Log exercise** fills the remaining sets or just counts them. The workout stays open. **Log day** finishes it. Check the numbers and uncheck anything you skipped. Choose **Count sets if weight is blank** for lifts without measurements. For a past day, set the date and total minutes before starting the clock. These shortcuts leave individual set times blank.',
        'batch yesterday backdate',
      ],
      [
        'Add, move or remove an exercise',
        'Under **In routine**, tap **Add** for more exercises. Tap **Edit**, then tap a row to change its targets, the arrows to reorder it or the trash icon to remove just that row. **Save routine** keeps your changes. During a workout, edits affect that session. Use **Edit workout & logged sets** to review a row that already has results.',
        'order delete duplicate swap',
      ],
      [
        'Choose a routine or repeat a workout',
        'Tap the workout title. Tap a routine to start, or its pencil to preview and edit first. You can also choose a recent session or **Start empty workout**. To always see your usual routine first, open it in **Plan → Pin to Train**.',
        'favorite default change',
      ],
      [
        'Get a suggested workout for today',
        'Tap **Suggest**. Pick your minutes, equipment and focus. **Fresh muscles** uses recent activity. In **Preferences**, choose a goal, experience, favorite exercises and exclusions. Use **Remember settings** to keep them. Tap a suggested lift for its target, or **Swap** to change it. Tap **Use workout** and adjust for how you feel.',
        'coach skip squats automatic plan recovery generate',
      ],
      [
        'Choose the right lift and weight',
        'Search by body area, grip or equipment, or use **Custom**. Tap the sliders to choose lb or kg and load type. For a barbell, include the bar. The plate diagram shows each side. For paired dumbbells, enter one weight and reps per arm. Bodyweight uses reps only. Enter the extra load for added weight, or the machine setting for assistance.',
        'units pounds kilograms assisted wide narrow pull ups',
      ],
      [
        'Check a lift’s history and next target',
        'Tap the book beside a lift for past sets, best results and available technique tips. **Use target** fills the next set for review. After logging, **Reps left?** records how many more reps you could have done. Zero means none. After two sessions at the same load with all targets met and effort to spare, Glog can suggest a small increase.',
        'personal records PR RIR reserve guide progression',
      ],
      [
        'Warm up, rest and pause the clock',
        'Tap **Start** to time the whole visit. Switch on **Warm-up** for a warm-up set. It counts toward live totals and stays out of working-set records. Tap **+30s** or **Skip** to change this rest, or tap the rest timer for defaults. Tap the workout clock to pause or resume.',
        'stopwatch timer warmup break',
      ],
      [
        'Correct a set or add measurements',
        'Tap **Undo** right after logging, or tap a saved row in **Set history** to edit or remove it. Use **Set details** to add duration, power in watts, effort, reps left or a note. **Apply to next set** prepares your values. Tap **Log set** after doing the work.',
        'fix mistake delete seconds',
      ],
      [
        'Log cardio, stairs or sports practice',
        'Tap **Cardio** or **Sports**, pick an activity and tap **Save activity**. Search “basketball practice” to include the mode. Time, distance and other readings are optional. For stairs within a lifting session, use **In routine → Add → Cardio → Stair machine**. Check the total minutes and seconds, then tap **Log time**.',
        'running walking jogging elliptical biking cycling hockey treadmill steps floors',
      ],
      [
        'Review a workout photo or video',
        'Tap the video icon by a lift. Choose a photo or clip, or allow camera access and select a camera if offered. Count reps with + during playback. For a motion estimate, use a fixed view of one lifter, mark both poses and play the clip. Check the result, tap **Apply to draft**, then **Log set**. Glog discards the media when you close the helper.',
        'external film stream image capture',
      ],
      [
        'Estimate barbell power',
        'In the video helper, mark the start and end of the set. With total weight selected, choose **Estimate barbell power**. Enter total load, measured vertical rise and time for one ascent. The result estimates average power on the bar alone. You can also enter a device reading in **Set details**.',
        'watts speed',
      ],
    ],
  },
  {
    name: 'Daily',
    icon: CalendarDays,
    intro: 'Log meals, supplements, weight and sleep. Import labs or weigh-ins by date.',
    topics: [
      [
        'Add or change a daily entry',
        'Tap the date or the arrows, then **Add entry**. Tap a timeline item to edit or delete it. **Quick log → Gym visit** and **Cardio / sports** use the selected date. For a rest day, use **Activity note → Mark as a rest day**. Use **Note** for anything else.',
        'yesterday calendar backdate',
      ],
      [
        'Log a meal and repeat it',
        'Tap **Meal**. A name alone is enough. Enter any totals you know for the whole portion or use **Photo or ingredients** to add foods by weight or label. Adjust ingredient grams to recalculate. Changing the portion field on the meal form alone leaves totals unchanged. Tap a recent meal to repeat it.',
        'food eating macros nutrition manual calories protein carbs fat fiber',
      ],
      [
        'Fill a meal from a photo or label',
        'In **Meal → Photo or ingredients**, tap **Camera** or **Choose photo**. Use **Analyze on this device** if offered or approve an AI request. With **Describe a meal**, you can type or dictate foods and portions instead. For another AI app, use **Copy meal prompt**, paste the reply and tap **Fill meal form**. Check portions and tap **Use values** or **Use estimate** after any ingredient edits. If you already entered details, tap **Use draft** to replace them. Correct the totals before **Save meal**.',
        'picture food calories protein scan screenshot',
      ],
      [
        'Where did a nutrient value come from?',
        'Each nutrient can come from a label, a USDA food match, an AI estimate or a manual entry. **Mixed** combines sources. Correcting an auto-filled number marks it **Edited**. A dash means unknown. Daily totals include only the values you recorded.',
        'food calories protein carbs fat fiber nutrition sources accuracy missing',
      ],
      [
        'Track supplements and cycles',
        'Choose **Supplement**, enter the item, amount and unit, then select **Taken**, **Skipped** or **Planned**. Repeat recent items with a tap. Use **Cycle** to name a phase with start and optional end dates. Tap a phase to edit it. In **Progress → Timeline**, turn on the phase overlay to compare dates.',
        'supplements reminders protocol phases',
      ],
      [
        'Track weight, height and sleep',
        'Use **Quick log → Weight** for one weigh-in. Open **Body profile** in Daily or Settings for height and weight. A dated weight lets Training compare eligible lifts to your weight at the time. For **Sleep**, enter duration and choose the date you woke up.',
        'body stats lb kg cm feet inches measurements',
      ],
      [
        'Record blood work',
        'Choose **Lab**. Copy the marker, numeric value, unit and collection date. Add any qualifier, lab name, reference range, method or flag as printed. For several results, tap **Import labs**. Review trends under **Progress → Timeline**.',
        'labs test biomarkers results Quest Labcorp Rythm',
      ],
      [
        'Import labs or weight from a photo or file',
        'Tap **Import labs** or **Import weight** in Daily or Data. Paste YAML, CSV or TSV, or select a photo for an AI draft. To use another AI app, choose **Copy AI prompt** and paste its YAML reply. Under **Review readings**, check dates, numbers, units and lab qualifiers against the original. Tap **Edit** to fix a reading, then **Add** to save checked rows.',
        'measurements scale weigh-in screenshots bloodwork spreadsheet paste',
      ],
    ],
  },
  {
    name: 'Progress',
    icon: ChartNoAxesCombined,
    intro: 'See your week, charts and muscle recovery. Open History to correct a workout.',
    topics: [
      [
        'Read your year and monthly stats',
        'Open **Year**. Tap the banner, choose a calendar year or imported recap, then swipe through the highlights. The charts below cover 365 days through your latest completed workout. Tap a month, activity or exercise for its records. Compare the last two 28-day periods to see what changed.',
        'statistics trends reports graphs summary',
      ],
      [
        'Set a weekly goal and track streaks',
        'Tap **Year → Goal** and choose 1–7 training days per week. A visit counts. Several workouts on one date count as one day. Each Monday–Sunday week that meets the goal adds to your streak. Changing your goal recalculates past weeks. Tap a day to open its log.',
        'attendance frequency',
      ],
      [
        'Read the muscle recovery map',
        'In **Recovery**, tap a muscle on the front or back view, or choose one of 14 areas in the list. Check the exercises behind its score. Higher scores mean less recent work. Gray means no matching activity in seven calendar days. Use the map to plan around recent training. It cannot measure soreness, injury or actual recovery.',
        'heatmap body diagram readiness colors',
      ],
      [
        'How recovery scores work',
        'Start at 100. A working set subtracts about 12 points for a main muscle and 6 for a supporting muscle. Reps left adjust the estimate. Each day 65% of the effect remains. Count-only sets count fully. A recognized exercise name alone contributes half a set. Recognized timed activities contribute one set per 15 minutes, up to four. These estimates never add sets to your log.',
        'RIR formula load fatigue',
      ],
      [
        'Compare lifts, records and blocks',
        'In **Training**, choose a lift, date range and metric. Tap a chart point and select **Compare with** to line up sets. Check rep records and compare training blocks below. Estimated one-rep max uses working sets of 1–10 reps with external load. A dash means a measurement is missing.',
        'PR 1RM strength power watts effort reps left',
      ],
      [
        'What counts toward volume, pace and speed?',
        'Lifting volume uses external weight × reps for working sets. Both dumbbells count. Bodyweight, assisted sets and count-only sets add no volume. In **Year → Cardio & sports**, select an activity. Pace and speed require time and distance together.',
        'statistics distance',
      ],
      [
        'Line up workouts, food, sleep and labs',
        'In **Timeline**, choose a date on any graph to move the other markers. Show more trends or overlay private phases to compare dates. Lab history groups matching markers by lab, unit and method. Results reported as limits appear in the list.',
        'blood work nutrition supplements cycles correlation',
      ],
      [
        'Edit, repeat or delete a past workout',
        'Open **History** and pick a month. Tap a calendar day to open Daily or a workout in the list to see its details. Choose **Edit workout** or **Edit activity**, then save changes. Changing the log date leaves recorded set timestamps intact. You can also repeat a workout, save it as a routine or confirm deletion.',
        'fix previous past session',
      ],
    ],
  },
  {
    name: 'Plan',
    icon: ClipboardList,
    intro: 'Build a routine, pin it to Train or get a four-week plan for your goals.',
    topics: [
      [
        'Build a routine once and reuse it',
        'Tap **New routine**, give it a name and tap **Add exercise**. Open each row for targets. Leave unfamiliar weights blank. Use **Save routine**, then **Pin to Train** to make it your default. To start from a past workout, tap **Save as routine** under **From recent workouts**.',
        'create template favorite',
      ],
      [
        'Apply sets and reps to several lifts',
        'Open a routine and tap **Edit**. Set one lift to your usual numbers, such as 3 × 8. Tap the copy button below its targets to apply those sets and reps to every lift. Adjust exceptions individually. Timed exercises keep their minutes. To alternate lifts as a superset, put the same letter in their **Group** fields.',
        'bulk 3x8 3 8 all group circuit pair',
      ],
      [
        'Edit, copy or delete a routine',
        'Tap **Duplicate** for a separate version. In **Edit**, expand a row to swap or move it. The trash icon removes that row. Use **Undo** to reverse the last list change. Tap **Save routine** to keep the edits. Deleting a routine leaves logged workouts in history.',
        'remove reorder rename',
      ],
      [
        'Shorten today’s workout or adjust targets',
        'Choose a routine. **Shorten** fits the list to your time estimate. **Suggest targets** previews adjustments based on recent work and effort. You can review each reason. Tap **Start workout** to use the changes for today only. **Repeat last** starts from your previous session instead.',
        'progression weight increase',
      ],
      [
        'Generate a four-week training block',
        'Open **Build block** if you already have routines. Choose a goal, gym, days per week and time per session. You can skip squats or remove a movement from the whole block. Preview each day, name the block and tap **Save block**. Follow **Next** in order. A missed day leaves the next workout in place.',
        'program strength muscle habit schedule equipment',
      ],
    ],
  },
  {
    name: 'Data',
    icon: ArrowLeftRight,
    intro: 'Export a backup, switch devices or import another app’s history.',
    topics: [
      [
        'Use the same log on phone and computer',
        [
          'Glog automatically saves and reopens your log in this browser. Each device has a separate copy. Work on one at a time.',
          'Finish your workout. Choose **Data → Export YAML → Full backup**. This includes private entries, so use **Protect with a passphrase**.',
          'Download or share the backup to a private Dropbox, Google Drive or iCloud Drive folder. Wait for the upload.',
          'On the other device, tap **Data → Choose a file**. Pick the latest backup, even if its name ends in .yaml.txt. Unlock it if asked.',
          'Keep **Merge with my log**. Select **Use file settings** if you want the file’s gyms, goals and pinned routine. Review changes, then tap **Confirm import**.',
          'After editing, save a fresh backup before switching back. Glog has no automatic cloud sync.',
        ],
        'sync share transfer move export import PC Android iPhone browser laptop desktop file journal save results devices',
      ],
      [
        'Save to Dropbox or Google Drive on iPhone',
        'Install the provider’s app and sign in. Enable it in **Files → Browse → … → Edit**. Export a full backup. Tap **Prepare to share** if shown, then **Share file → Save to Files**. Choose your private folder. If sharing is unavailable, download the backup. In Chrome choose **Save… → Files**. For Safari, move it from **Downloads** in Files.',
        'iOS iPad Safari cloud mobile',
        ['Apple’s Files guide', 'https://support.apple.com/en-us/102238'],
      ],
      [
        'Save changes to a linked journal on PC',
        'Finish your workout. If available, tap **Open journal** for an existing .yaml or .yml full backup. Review the merge. For a new file, use **Export YAML → Full backup → Create journal file** and choose a new name. **Save to file** writes the entire log, including settings and deletions. If the file changed elsewhere, reopen it and review the merge first.',
        'append overwrite update save changes link sync desktop browser',
      ],
      [
        'Remember and reopen a file',
        'After **Open journal**, choose **Remember this file** if offered. Next visit, tap **Data → Reconnect**, allow access and unlock the file if asked. Glog remembers the file link and name only. If another device made a newer backup, open that copy instead. **Forget** or **Disconnect** removes the shortcut and leaves your file intact.',
        'PC Chrome permission reopen file restore password shortcut sync',
      ],
      [
        'Import, export or copy YAML',
        'Choose a file, drop it onto **Import data**, or paste or type text and tap **Preview import**. Expand a record to check it before confirming. Keep record IDs when editing an export. **Export YAML** also lets you copy the text or export just completed workouts, routines or imported reports. Use a full backup for switching devices.',
        'download clipboard upload format partial schema',
      ],
      [
        'Handle overlaps and conflicting edits',
        'Glog skips identical records. Full backups match by ID. **Keep existing** skips a possible match. **Merge details** fills gaps while preserving your values. **Replace existing** overwrites the whole workout. Any details missing from the file will be lost. **Keep both** counts two sessions. For other conflicts, review both versions before using the file’s edits or deletions.',
        'duplicates changes merge repeated workout',
      ],
      [
        'Restore an exact backup',
        'Use **Replace my log and settings** only when the full backup should replace everything on this device. Any local-only records, settings and active workout will be lost. Download and keep the current backup first, review the warning and confirm replacement.',
        'overwrite restore recover reset results',
      ],
      [
        'Bring in another app or a workout screenshot',
        'Import a Fitbod workout CSV for individual sets. For other apps, choose **From another app → Workouts** or **Routine**, then **Copy AI prompt**. Give the prompt and source to an AI app you trust. Remove private details before sharing. Paste its YAML reply and check the preview before saving. A routine adds no history.',
        'AI import convert fitness csv program pictures',
      ],
      [
        'Import a year report',
        'Paste copied English Fitbod Flex text including the year. For screenshots use **Year report → Copy AI prompt**. A link alone has no records to import. Recaps stay separate in **Progress → Year** and never add workout counts. For a new version from the same source, **Replace this report** updates totals.',
        'annual recap import summary URL',
      ],
      [
        'Import Apple Health data',
        'In Health on iPhone, tap your profile and choose **Export All Health Data**. In **Data → Apple Health**, choose the ZIP or export.xml. Select dates and categories for workouts, weight, height or sleep. Tap **Review records**. Check possible overlaps, then **Preview merge**. Repeat the import for new data.',
        'Apple Watch iOS HealthKit sync',
      ],
      [
        'Import lab results or scale history',
        'Choose **Import labs** or **Import weight**. Paste or open YAML, CSV or TSV to read it on this device. For AI help, use report text or a **Photo** of the results. For a PDF, take a screenshot first. Remove personal details before sharing. Check **Review readings**, edit any errors, then tap **Add** to save the selected readings.',
        'Quest LabCorp Rythm blood work laboratory scale measurements spreadsheet file duplicates',
      ],
    ],
  },
]

const settings: Guide = {
  name: 'Settings',
  icon: Settings2,
  intro: 'Set up your gym, units, body profile, AI imports and privacy.',
  topics: [
    [
      'Save a gym and its equipment',
      'Open the sliders at the top of Glog. Under **Default gym**, tap **New gym**. Name the location, start from a preset and check the equipment available. Tap **Save gym**. Pick that gym in **Suggest** or **Plan** to tailor exercises. Select it and tap **Edit gym** to update or delete it. Floor exercises are always available.',
      'home hotel gear profile checklist',
    ],
    [
      'Set weight units, bar weight and rest',
      'Choose lb or kg, enter the empty bar weight for each unit and set rest in seconds. Tap **Save settings**. Existing exercises keep their units. Use **Body profile** for your weight and height.',
      'pounds kilograms plate timer default',
    ],
    [
      'Connect an AI tool for optional imports',
      [
        'You can enter values and import files without a key. AI requests can cost credits.',
        'Create a dedicated OpenRouter key with a low spending limit. In **Settings → AI imports**, choose a model, enter your key and tap **Connect**. The key stays in this tab’s memory until you disconnect, leave or reload.',
        'For meals, labs or weight, remove names and identifiers first. Only tap **Send** if you agree to share the selected text or photo and prompt with OpenRouter and the provider serving your model (GPT, Gemini or Claude).',
        'Check the draft against your source before saving. **Copy AI prompt** lets you use another service manually. Copying alone sends nothing.',
      ],
      'connect disconnect upload scan AI photos imports privacy API credits provider',
      ['OpenRouter data policies', 'https://openrouter.ai/docs/guides/privacy/data-collection'],
    ],
    [
      'Use Glog offline or recover unsaved changes',
      'Open Glog online first so this browser can cache it. On iPhone in Chrome or Safari, tap **Share → Add to Home Screen**. Use the same icon or browser each time. If you see **Unsaved**, keep the tab open, tap **Retry** or export a copy before leaving. Clearing site data can erase your local log.',
      'install Android phone lost results browser local storage',
    ],
    [
      'Hide private entries or encrypt the log',
      '**Hide private entries** limits what appears in Daily and Progress. The records remain in your log and full backups. To protect this browser’s copy, choose **Encrypt local log** and save a passphrase of at least 12 characters. Tap **Lock now** or reload to lock. Protect exported files separately. Glog cannot recover lost passphrases.',
      'private mode privacy password security unlock encryption',
    ],
    [
      'Clear workout history and undo it',
      'Export a full backup first. **Clear workout history** removes completed workouts, visits and logged activities. Your active workout, routines, health records, settings and imported recaps stay. **Restore history** adds back missing records once on this device and keeps newer edits. Clearing again or changing local encryption removes the undo copy.',
      'delete erase reset start over recover',
    ],
  ],
}

const quickStart: Guide = {
  name: 'Quick start',
  icon: Laptop,
  intro: 'Log a workout and switch between iPhone and PC with Dropbox.',
  topics: [
    [
      'Set up your iPhone and PC once',
      [
        'Glog saves and reopens your log in this browser. Use the same browser or Home Screen icon each time.',
        'On iPhone, open Glog in **Chrome** or **Safari**. To add an icon, tap **Share → Add to Home Screen**. In Chrome, Share is beside the address bar. Turn on **Open as Web App** if offered, then tap **Add**.',
        'To see your log on PC, make a private **Glog** folder in Dropbox. On your iPhone, install Dropbox and sign in to the same account.',
        'On iPhone, open **Files → Browse → … → Edit**, turn on **Dropbox** and tap **Done**.',
      ],
      'sync install iOS Windows computer setup start shortcut',
    ],
    [
      'Switch between phone and PC',
      [
        'Chrome and Safari reopen your local log on iPhone. Pick a Dropbox backup again when you need changes from the other device. Use one device at a time.',
        'Finish your workout. Tap **Data → Export YAML → Full backup**. This includes private entries, so use **Protect with a passphrase**.',
        'Save to **Dropbox → Glog**. On PC, move the download there in File Explorer. On iPhone, tap **Prepare to share** if shown, then **Share file → Save to Files** or move the download in Files.',
        'Wait for upload. On the other device, open **Data → Choose a file** and select the newest backup. Unlock it if asked.',
        'Keep **Merge with my log**. Check **Use file settings** to bring over gyms, goals and your pinned routine. Review changes, then tap **Confirm import**. Repeat after edits before switching back.',
      ],
      'sync iPhone desktop download import export restore Dropbox',
    ],
    [
      'Reopen a journal on PC',
      'In desktop Chrome, use **Data → Open journal** if offered. Select a full .yaml backup. Choose **Remember this file** for a **Reconnect** shortcut next time. Check for a newer backup first. Review the merge and tap **Save to file** after edits. Glog saves automatically only in this browser.',
      'sync desktop link remember save file',
    ],
    [
      'Log your workout fast',
      [
        'Open Train. Use your routine or pick a lift with Browse all.',
        'Check the weight and reps. Tap **Log set** after each set. The first set starts the clock. Tap **Next** to move on.',
        'For stairs in your routine, check the minutes and tap **Log time**. At the end, tap **Finish** and confirm.',
        'Followed the plan? **Log exercise** fills the remaining sets for one lift. **Log day** finishes the whole routine. Review before confirming.',
        'Missing numbers? **Count only** records one set. **Log a visit → Save visit** records attendance, with optional exercise names.',
      ],
      'train gym logging routine quick time workout reps steps cardio',
    ],
    [
      'Log daily details and see results',
      'Pick a date in **Daily**. Tap **Weight** for one weigh-in or **Meal** for food. Use **Import labs** or **Import weight** for several readings. **Add entry** includes supplements, sleep and notes. Open **Progress → Training** for lift charts, **Recovery** for the muscle map or **Timeline** for daily trends.',
      'food nutrition stats charts log',
    ],
  ],
}

const guides = [quickStart, ...tabs, settings]

function Words({ text }: { text: string }) {
  return text.split('**').map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part))
}

function Answer({ topic, open }: { topic: Topic; open: boolean }) {
  const [title, answer, , link] = topic
  return (
    <details className="help-answer" open={open}>
      <summary>
        {title}
        <ChevronDown size={16} />
      </summary>
      {Array.isArray(answer) ? (
        <>
          <p>{answer[0]}</p>
          <ol>
            {answer.slice(1).map((step) => (
              <li key={step}>
                <Words text={step} />
              </li>
            ))}
          </ol>
        </>
      ) : (
        <p>
          <Words text={answer} />
        </p>
      )}
      {link && (
        <a className="gl-link" href={link[1]} target="_blank" rel="noreferrer">
          {link[0]} <ArrowUpRight size={15} />
        </a>
      )}
    </details>
  )
}

function Samples() {
  return (
    <section className="help-demos">
      <h3>Try fictional data</h3>
      <p>Explore a separate demo. Reload to reset it.</p>
      <a className="btn primary" href="./?demo=mixed#progress" target="_blank" rel="noopener">
        Lifting, cardio &amp; sports <ArrowUpRight size={16} />
      </a>
      <a className="btn" href="./?demo=year#progress" target="_blank" rel="noopener">
        Original year · 181 workouts <ArrowUpRight size={16} />
      </a>
      <a className="gl-link" href={exampleUrl} download="glog-demo-year.yaml">
        <Download size={15} /> Download original YAML
      </a>
    </section>
  )
}

function normalize(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .trim()
}

export default function Help({ close, page }: { close: () => void; page?: string }) {
  const [query, search] = useState('')
  const [guide, select] = useState<Guide>()
  const back = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const last = useRef('Train')
  const filter = normalize(query)
  const terms = filter
    .split(/ +/)
    .filter((s) => s && !/^(the|a|an|my|to|of|i|how|do|can|on|in|for|is)$/.test(s))
  const home = !filter && !guide
  function matches(text: string) {
    const value = normalize(text)
    return terms.every((term) => value.includes(term))
  }
  const results = (filter ? guides : guide ? [guide] : [])
    .map((group) => ({
      ...group,
      topics: filter
        ? group.topics.filter((topic) => matches([group.name, ...topic].join(' ')))
        : group.topics,
    }))
    .filter((group) => group.topics.length)
  const count = results.reduce((n, group) => n + group.topics.length, 0)
  const demos =
    home || (filter && matches('demo example fictional sample workouts year test data download YAML'))
  function show(next: Guide) {
    last.current = next.name
    select(next)
    requestAnimationFrame(() => back.current?.focus())
  }
  function reset() {
    search('')
    select(undefined)
    requestAnimationFrame(() =>
      list.current?.querySelector<HTMLButtonElement>('[data-guide="' + last.current + '"]')?.focus(),
    )
  }
  function row(info: Guide) {
    const Icon = info.icon
    return (
      <button
        type="button"
        className={info === quickStart ? 'help-row help-transfer' : 'help-row'}
        key={info.name}
        aria-current={page === info.name ? 'page' : undefined}
        data-guide={info.name}
        onClick={() => show(info)}
      >
        <Icon size={19} />
        <span>
          <b>{info.name}</b>
          {info.intro}
        </span>
        <ChevronRight size={16} />
      </button>
    )
  }
  return (
    <Modal title="How to use Glog" onClose={close}>
      <div className="help-guide">
        <div className="help-tools">
          {!home && (
            <button type="button" ref={back} className="gl-link" onClick={reset}>
              <ArrowLeft size={16} /> All help
            </button>
          )}
          <label>
            <Search size={17} />
            <input
              type="search"
              value={query}
              placeholder="Search all help"
              aria-label="Search all help"
              onChange={(event) => search(event.target.value)}
            />
          </label>
        </div>
        <div className="help-scroll" ref={list} key={filter || guide?.name}>
          {home ? (
            <>
              {row(quickStart)}
              <div className="help-list" aria-label="Guides to the five tabs" role="group">
                {tabs.map(row)}
              </div>
              {row(settings)}
            </>
          ) : (
            <>
              {filter && (
                <p role="status">
                  {count
                    ? count + (count === 1 ? ' matching topic' : ' matching topics')
                    : demos
                      ? 'Sample data'
                      : 'No matches. Try “backup”, “reps” or “gym”.'}
                </p>
              )}
              {results.map(({ name, icon: Icon, topics }) => (
                <section className="help-topics" key={name}>
                  <h3>
                    <Icon size={18} />
                    {name}
                  </h3>
                  {topics.map((topic, i) => (
                    <Answer key={topic[0]} topic={topic} open={filter ? count === 1 : i === 0} />
                  ))}
                </section>
              ))}
            </>
          )}
          {guide === quickStart && !filter && (
            <a
              className="gl-link help-docs"
              href="https://github.com/bhbmaster/Glog/blob/main/docs/quick-start.md"
              target="_blank"
              rel="noreferrer"
            >
              <BookOpen size={16} /> Quick guide on GitHub
            </a>
          )}
          {demos && <Samples />}
          {(home || results.some(({ name }) => name === 'Data')) && (
            <a
              className="gl-link help-docs"
              target="_blank"
              rel="noreferrer"
              href="https://github.com/bhbmaster/Glog/blob/main/docs/yaml.md"
            >
              <BookOpen size={16} /> YAML guide
            </a>
          )}
          {!filter && (
            <footer className="help-credit">
              <strong>Glog v{version}</strong>
              <span>Made by Kostia (bhbmaster)</span>
              <a
                className="gl-link"
                target="_blank"
                rel="noopener noreferrer"
                href="https://github.com/bhbmaster/Glog"
              >
                View Glog on GitHub <ArrowUpRight size={16} />
              </a>
            </footer>
          )}
        </div>
      </div>
    </Modal>
  )
}
