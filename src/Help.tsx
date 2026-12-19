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
import quickGuide from '../docs/quick-start.md?raw'
import { quickStartTopics, type Topic } from './quickStart'
import Modal from './Modal'
import exampleUrl from '../tests/fixtures/glog-demo-year.yaml?url'
import { threeYearDemoUrl } from './threeYearDemo'
import { catalog } from './exercises'
import { activities } from './activities'
import './help.css'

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
        'Search by muscle, grip or equipment, or use **Custom**. Try **obliques** for bicycle crunches or **quads** for leg presses. Tap the sliders to choose lb or kg and load type. For a barbell, include the bar. The plate diagram shows each side. For paired dumbbells, enter one weight and reps per arm. Bodyweight uses reps only. Enter the extra load for added weight, or the machine setting for assistance.',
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
        'Choose **Supplement** and enter a name. The amount is optional. Add a unit if you enter an amount. Select **Taken**, **Skipped** or **Planned**. Repeat recent items with a tap. Under **Add entry → Cycle**, name a phase such as **PCT** and enter a start date and optional end date. Tap a phase to edit it. In **Progress → Training**, choose **Highlight → Cycles & phases**.',
        'supplements reminders protocol phases',
      ],
      [
        'Track weight, height and sleep',
        'Use **Daily → Weight** for one weigh-in. Open **Profile** in Daily or Settings for height and weight. A dated weight lets Training compare eligible lifts to your weight at the time. **Progress → Timeline → Body stats** averages the last weight on each recorded day in the seven days through your latest weigh-in. For **Sleep**, enter duration and choose the date you woke up.',
        'body stats lb kg cm feet inches measurements',
      ],
      [
        'Record blood work',
        'Choose **Lab**. Copy the marker, numeric value, unit and collection date. Add any qualifier, lab name, reference range, method or flag as printed. For several results, tap **Import labs**. Review trends under **Progress → Timeline → Labs**.',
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
        'Open **Year**. Tap the banner, choose a calendar year or imported recap, then swipe through the highlights. Below, select **1 year** or **3 years** through your latest completed workout. Tap a month, quarter, activity or exercise for its records. Compare the last two 28-day periods to see what changed.',
        'statistics trends reports graphs summary',
      ],
      [
        'Compare the same month across years',
        'When dated workouts cover comparable periods, open **Year → Year over year**. Pick a metric and tap a month. Tap **All months** to return. Open **All changes** for a quick comparison across metrics. Gaps mean no data. Expand **Strength at matching reps** when available to compare your best loads at the same rep count, repeated on at least two days in each year.',
        'yearly annual year over year training days protein food comparison',
      ],
      [
        'Explore your calendar, rhythm and personal records',
        'In **Year**, tap a day in **Training calendar** or use the arrows to jump between training days. Tap the selected workout to open it. **Training rhythm** groups starts by weekday and time. **Personal records** compares your best load for each rep count against earlier workouts.',
        'calendar rhythm PR records attendance',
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
        'See volume or sets by muscle',
        [
          'In **Recovery**, choose **Volume** or **Sets**, pick a range and tap a muscle. Check its trend and **Top exercises**. Open **Exercise guides** to find moves for your gym.',
          '**Volume** estimates the external weight lifted. Glog splits weight × reps equally across primary muscles. **Sets** counts the full working set for each primary muscle, so totals can overlap.',
          'Bodyweight, assisted and count-only sets add sets without adding volume. Warm-ups, timed activities and names without sets stay out of both views.',
          'Below the map, **Weekly sets per muscle** averages 4 or 12 weeks. **Balance** divides each set across primary muscles to avoid counting it twice.',
        ],
        'workload heatmap history muscles weight lifted balance',
      ],
      [
        'How recovery scores work',
        'Start at 100. A working set subtracts about 12 points for a main muscle and 6 for a supporting muscle. Reps left adjust the estimate. Each day 65% of the effect remains. Count-only sets count fully. A recognized exercise name alone contributes half a set. Recognized timed activities contribute one set per 15 minutes, up to four. These estimates never add sets to your log.',
        'RIR formula load fatigue',
      ],
      [
        'Compare lifts, records and blocks',
        'In **Training**, choose a lift, date range and metric. Tap a chart point and select **Compare with** to line up sets. Check rep records and compare training blocks below. Estimated one-rep max uses working sets of 1–10 reps with external load. **Projected trend** extends the recent pace eight weeks. It needs four measured workouts spanning at least three weeks. A dash means a measurement is missing.',
        'PR 1RM strength power watts effort reps left',
      ],
      [
        'What counts toward volume, pace and speed?',
        'Lifting volume uses external weight × reps for working sets. Both dumbbells count. Bodyweight, assisted sets and count-only sets add no volume. In **Year → Cardio & sports**, select an activity. Pace and speed require time and distance together.',
        'statistics distance',
      ],
      [
        'Read daily trends, meals and lab results',
        [
          'In **Timeline**, views appear as you log data. In **Trends**, pick two measures and tap a date to line them up. For longer ranges, choose **Daily**, **7d avg** or **28d avg**. Averages use logged days. Scroll to **Body stats** for your 7-day average weight.',
          'In **Food**, pick a nutrient and tap a bar to check the dates and number of meals counted. Averages use logged days. The combined macros chart needs protein, carbs and fat on the same meal.',
          '**Sleep vs training volume** appears after five days with both sleep and external volume in a year. Tap a dot for the date and values. Sleep entries on the same day add together.',
          'In **Labs**, choose a marker. Glog groups results by lab, unit and method. Results reported as limits appear in the list.',
        ],
        'blood work nutrition food calories macros protein average body weight sleep',
      ],
      [
        'Highlight cycles and supplement days',
        [
          'First log a **Cycle** such as **PCT** or mark a **Supplement** as **Taken** in **Daily**. Open **Progress → Training** and choose a lift. Under **Highlight**, select **Cycles & phases** or a supplement. Tap a date to see what you logged.',
          'You can also use **Highlight** in **Timeline → Trends** and **Timeline → Labs**. In **Timeline → Supplements**, each day counts once. Select an item with a **Taken** record to see **Compare with training**.',
          'Highlights show when records overlap. They can’t tell you what caused a change. **Settings → Privacy & storage → Hide private entries** hides these highlights.',
        ],
        'phase timing PCT cycle supplement overlay correlation private dates',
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
          'Use **Quick start** for iPhone, Mac and PC steps. Glog reopens the log saved in this browser. Log each event on one device and transfer it before editing on another.',
          'Finish your workout. Choose **Data → Export YAML → Full backup**. Use **Protect with a passphrase** for private entries. If connected to OpenRouter, check whether to include your key.',
          'Download or share the backup to a private Dropbox, Google Drive or iCloud Drive folder. Wait for the upload.',
          'On the other device, tap **Data → Choose a file**. Pick the latest backup, even if its name ends in .yaml.txt. Unlock it if asked.',
          'Keep **Merge with my log**. Select **Use file settings** to bring over your name, AI model, gyms, goals, visibility and pinned routine. Accepting a key is a separate choice. Review changes, then tap **Confirm import**.',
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
        'Save changes to a linked journal on Mac or PC',
        'Finish your workout. If available, tap **Open journal** for an existing .yaml or .yml full backup. Review the merge. For a new file, use **Export YAML → Full backup → Create journal file** and choose a new name. **Save to file** writes the entire log, including settings and deletions, and keeps the file’s original API key, if any. If the file changed elsewhere, reopen it and review the merge first.',
        'append overwrite update save changes link sync desktop browser',
      ],
      [
        'Remember and reopen a file',
        'After **Open journal**, choose **Remember this file** if offered. Next visit, tap **Data → Reconnect**, allow access and unlock the file if asked. The shortcut follows one file. If your phone saved a new file, use **Open journal** on that copy and remember it again. **Choose a file** alone leaves the old link in place. **Forget** or **Disconnect** removes the shortcut and leaves your file intact.',
        'PC Chrome permission reopen file restore password shortcut sync',
      ],
      [
        'Include or leave out an OpenRouter key',
        [
          'Full backups always save your AI model. When connected, choose **Data → Export YAML → Full backup**. **Include OpenRouter API key** starts on for encrypted backups and off for plain YAML.',
          'Plain exports with a key require extra confirmation, including **Copy YAML**. Anyone with the file or clipboard text could spend your credits. A remembered key is encrypted separately from the local YAML. Partial exports leave it out.',
          'Only for a backup you trust, check **Use this key in this tab** or **Replace this tab’s key**. Tap **Confirm import** or **Use key**. Accepting a key affects only this tab and sends nothing to OpenRouter. To keep that key, open **Settings → OpenRouter**, turn on **Remember on this device** and tap **Save key**.',
          'If photo support is unverified after import, open **Settings → OpenRouter → Find models**, choose a **Photos + text** model and tap **Done** or **Apply model**.',
        ],
        'AI settings privacy export import password encrypted plaintext clipboard',
      ],
      [
        'Import, export or copy YAML',
        'Choose a file, drop it onto **Import data**, or paste or type text and tap **Preview import**. Expand a record to check it before confirming. Keep record IDs when editing an export. **Export YAML** also lets you copy the text or export just completed workouts, routines or imported reports. Use a full backup for switching devices.',
        'download clipboard upload format partial schema',
      ],
      [
        'Handle overlaps and conflicting edits',
        'Glog skips identical records. Full backups match by ID, so a workout entered independently on two devices will count twice. **Keep existing** skips a possible match. **Merge details** fills gaps while preserving your values. **Replace existing** overwrites the whole workout. Any details missing from the file will be lost. **Keep both** counts two sessions. For other conflicts, review both versions before using the file’s edits or deletions.',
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
      'Tap **Settings** at the top right. Under **Default gym**, tap **New gym**. Name the location, start from a preset and check the equipment available. Tap **Save gym**. Pick that gym in **Suggest** or **Plan** to tailor exercises. Select it and tap **Edit gym** to update or delete it. Floor exercises are always available.',
      'home hotel gear profile checklist',
    ],
    [
      'Set weight units, bar weight and rest',
      'In **Settings → Workout defaults**, choose lb or kg, enter empty bar weights, set rest in seconds and pin a saved routine. Tap **Save settings**. Existing exercises keep their units. Use **Profile** for your name, weight and height.',
      'pounds kilograms plate timer default',
    ],
    [
      'Set goals and favorite exercises',
      'Open **Settings → Goals & suggestions**. Pick days per week for new plans. The weekly goal follows those days unless you set a separate target for Progress. Choose session length, focus, experience and preferred or excluded lifts. Tap **Save settings**. These choices guide suggestions and leave past workouts alone.',
      'default time minutes skip squats goals plan exclusions preferences',
    ],
    [
      'Enter and test your OpenRouter API key',
      [
        'Already use ChatGPT, Claude or Gemini? **Quick start** explains how to use those apps without a key. For direct imports, OpenRouter charges separately from your chat plan.',
        'Tap **Settings → OpenRouter** at the top right. Open **How to get a key** for sign-up and spending limits. Paste the key and tap **Find models**. Glog checks your account’s list and favors **Photos + text** and lower listed prices. You can also skip the lookup and choose a built-in option.',
        'Select a model and tap **Test connection** to ask for “OK”. The test can use credits. Neither step sends your log. Tap **Connect** or **Replace key**. By default, a new key lasts until you disconnect, leave or reload.',
        'For meals, labs or weight, remove names and identifiers first. Only tap **Send** if you agree to share the selected text or photo and prompt with OpenRouter and the provider serving your model.',
        'Check the draft against your source before saving. **Copy AI prompt** lets you use another service manually. Copying alone sends nothing.',
      ],
      'login account password connect disconnect upload scan AI photos imports privacy API credits provider',
      ['OpenRouter data policies', 'https://openrouter.ai/docs/guides/privacy/data-collection'],
    ],
    [
      'Remember or forget an OpenRouter key',
      [
        'Use a trusted browser. Page scripts can access the key while Glog is unlocked. Set this up separately on each device, outside the demo.',
        'Open **Settings → OpenRouter**. Tap **Encrypt local log** if needed. Save a unique passphrase of at least 12 characters somewhere safe. Glog cannot recover it.',
        'Paste your key or use the one already connected. Turn on **Remember on this device** and tap **Connect** or **Save key**.',
        'Next time, unlock your log in the same browser profile or Home Screen app. Glog restores your key without contacting OpenRouter. Importing a different model won’t automatically use the saved key with it.',
        'Tap **Settings → OpenRouter → Forget & disconnect** to delete this device’s saved copy. Removing local encryption also forgets it. Past backups and the key at OpenRouter stay unchanged.',
      ],
      'save API key device password passphrase encrypted storage remove import unlock reload',
    ],
    [
      'Use Glog offline or recover unsaved changes',
      'Open Glog online first so this browser can cache it. On iPhone in Chrome or Safari, tap **Share → Add to Home Screen**. Use the same icon or browser each time. If you see **Unsaved**, keep the tab open, tap **Retry** or export a copy before leaving. Clearing site data can erase your local log.',
      'install Android phone lost results browser local storage',
    ],
    [
      'Hide private entries or encrypt the log',
      'Under **Settings → Privacy & storage**, **Hide private entries** limits what appears in Daily and Progress. The records remain in your log and full backups. To protect this browser’s copy, choose **Encrypt local log** and save a passphrase of at least 12 characters. Tap **Lock now** or reload to lock. Protect exported files separately. Glog cannot recover lost passphrases.',
      'private mode privacy password security unlock encryption',
    ],
    [
      'Clear workout history and undo it',
      'Export a full backup first. In **Settings → Privacy & storage**, **Clear workout history** removes completed workouts, visits and logged activities. Your active workout, routines, health records, settings and imported recaps stay. **Restore history** adds back missing records once on this device and keeps newer edits. Clearing again or changing local encryption removes the undo copy.',
      'delete erase reset start over recover',
    ],
  ],
}

const quickStart: Guide = {
  name: 'Quick start',
  icon: Laptop,
  intro: 'Start a workout, switch devices with Dropbox or set up AI in Chrome.',
  topics: quickStartTopics(quickGuide),
}

const guides = [quickStart, ...tabs, settings]

function Words({ text }: { text: string }) {
  // Only support bold labels and HTTPS links from our bundled help text.
  return text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\(https:\/\/[^\s)]+\))/g).map((part, i) => {
    if (part.startsWith('**')) return <b key={i}>{part.slice(2, -2)}</b>
    const link = /^\[([^\]]+)\]\((https:\/\/[^\s)]+)\)$/.exec(part)
    if (link)
      return (
        <a key={i} className="help-inline" href={link[2]} target="_blank" rel="noreferrer">
          {link[1]}
        </a>
      )
    return part
  })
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
          <p>
            <Words text={answer[0]} />
          </p>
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
      <p>Opens in a new tab. Try a workout, explore the charts or log a meal. Reload to reset.</p>
      <a className="btn primary" href={threeYearDemoUrl} target="_blank" rel="noopener noreferrer">
        Open 3-year demo <ArrowUpRight size={16} />
      </a>
      <a className="btn" href="./?demo=mixed#progress" target="_blank" rel="noopener">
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
    home ||
    (filter &&
      matches('demo example fictional sample workouts year test data download YAML 3-year demo three years'))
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
          {guide === quickStart && !filter && (
            <p className="help-handoff">
              <b>Log on one device at a time.</b> Before switching, save a full backup to Dropbox. Import it
              on the other device before editing.
            </p>
          )}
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
