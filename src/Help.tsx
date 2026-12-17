import {
  ArrowUpRight,
  ClipboardList,
  BookOpen,
  ChevronDown,
  Download,
  Dumbbell,
  Footprints,
  CalendarCheck2,
} from 'lucide-react'
import { version } from '../package.json'
import Modal from './Modal'
import exampleUrl from '../tests/fixtures/glog-demo-year.yaml?url'
import { catalog } from './exercises'
import { activities } from './activities'
import './help.css'

export default function Help({ close }: { close: () => void }) {
  return (
    <Modal title="How to use Glog" onClose={close}>
      <div className="help-guide stack">
        <section>
          <Dumbbell size={20} />
          <div>
            <h3>Lift weights</h3>
            <p>
              On <b>Train</b>, tap <b>Browse all {catalog.length + activities.length}</b> to pick a lift, or
              use the routine shown. Check the weight and reps. Tap <b>Log set</b> after each set, or{' '}
              <b>Count only</b> to save one without numbers. Tap <b>Finish</b> when you’re done.
            </p>
          </div>
        </section>
        <section>
          <ClipboardList size={20} />
          <div>
            <h3>Set up your routine</h3>
            <p>
              On <b>Train</b>, tap <b>Edit</b> beside <b>In routine</b>. Tap a row to change its targets, the
              arrows to reorder it or the trash icon to remove it. Use <b>Add</b> for lifts or timed cardio.
              Tap <b>Save routine</b> to keep changes. <b>Pin to Train</b> opens your favorite first.
            </p>
          </div>
        </section>
        <section>
          <CalendarCheck2 size={20} />
          <div>
            <h3>Already finished?</h3>
            <p>
              Use <b>Log exercise</b> or <b>Log day</b> if you followed the plan. Check the remaining sets and
              confirm. For missing weights, choose <b>Count sets if weight is blank</b>. Log day finishes the
              workout. For a quick check-in, <b>Log a visit → Save visit</b> is enough. Add names or set
              counts if you know them.
            </p>
          </div>
        </section>
        <section>
          <Footprints size={20} />
          <div>
            <h3>Cardio &amp; sports</h3>
            <p>
              Pick an activity or search “basketball practice”. Tap <b>Save activity</b>. Time, distance and
              other readings are optional. To include cardio in a lifting session, use{' '}
              <b>In routine → Add → Cardio</b>. Check the minutes and tap <b>Log time</b>.
            </p>
          </div>
        </section>
        <div className="help-demos">
          <h3>Try fictional data</h3>
          <p>Open a separate demo. Reload to undo your experiments.</p>
          <a className="btn primary" href="./?demo=mixed#progress" target="_blank" rel="noopener">
            Lifting, cardio &amp; sports <ArrowUpRight size={16} />
          </a>
          <a className="btn" href="./?demo=year#progress" target="_blank" rel="noopener">
            Original year · 181 workouts <ArrowUpRight size={16} />
          </a>
          <a className="gl-link" href={exampleUrl} download="glog-demo-year.yaml">
            <Download size={15} /> Download original YAML
          </a>
        </div>
        {[
          [
            'Get a workout for today',
            'Tap Suggest on Train. Set your time, equipment and focus. Preferences lets you skip squats, prefer or exclude exercises or choose a goal. Turn on Remember settings to reuse these choices. Tap a lift for its target, or Swap to change it. Tap Use workout to load the list. The first set starts the clock. Fresh muscles uses recent training history, so adjust for how you feel.',
          ],
          [
            'Look up a lift and rate a set',
            'Tap the book beside a lift to see its guide, history and next target. After a set, optionally tap how many more reps you think you could have done. Zero means no more. These ratings guide future suggestions. Tap +30s to extend a rest or Skip to end it.',
          ],
          [
            'Find or change a routine',
            'Tap the workout title on Train to start a saved routine or repeat a session. Use the pencil to preview a routine first. Plan lets you create, duplicate, edit and pin routines. An edit during a workout affects only that workout. Use Edit workout to change logged sets.',
          ],
          [
            'Bring in Fitbod or another app',
            'In Data, choose a Fitbod workout CSV or paste its contents. For Fitbod Flex, copy the report text including the year. If you only have images or a link, choose Year report → Copy AI prompt and give it to an AI with the screenshots. Choose Workouts for dated logs or Routine for a plan you want to repeat. Check the output, then paste or type YAML and tap Preview import.',
          ],
          [
            'Decide what overlaps',
            'Glog skips identical records. Keep existing skips a possible match. Merge details fills gaps and preserves your values. Replace existing uses the incoming record, including any omissions. Keep both is for separate sessions. For a revised annual report, replace that report to update the totals.',
          ],
          [
            'See your year in review',
            'Open Progress → Year and tap the year banner. Swipe or tap Next. Choose a year and source to compare your Glog calendar year with an imported report. Reports stay separate so their totals never double your workouts. The charts below cover a rolling year.',
          ],
          [
            'Set a weekly goal',
            'Open Progress → Year and tap Goal to choose 1–7 training days per week. Each Monday–Sunday week that meets your current goal adds to your streak. A visit counts. Two activities on the same day count once. Tap a day to see what you did.',
          ],
          [
            'Read the charts',
            'In Progress → Year, tap a month, activity or exercise to see the records behind the totals. Every visit counts. Multiple workouts on one date count as one training day. Set counts alone add no reps, weight or records. Pace needs both time and distance. Training compares measured lifts, estimated one-rep max and reps left when recorded. Timeline lines up your workouts with daily data.',
          ],
          [
            'Correct an entry or log a past day',
            'Open Progress → History, tap a workout and edit it. For a previous visit or activity, select its date in Daily. Use Daily for meals, supplements, measurements, sleep and labs. Height and weight also live in Settings → Body profile.',
          ],
          [
            'Save or move your log',
            'Your regular log saves in this browser. Before switching devices or clearing site data, go to Data → Export YAML and choose Full backup. Download or copy the YAML. Transfer the file privately and import it on the other device. Data includes a prompt for converting another gym’s export.',
          ],
        ].map(([title, body]) => (
          <details key={title}>
            <summary>
              {title}
              <ChevronDown size={16} />
            </summary>
            <p>{body}</p>
          </details>
        ))}
        <a
          className="gl-link"
          target="_blank"
          rel="noopener"
          href="https://github.com/bhbmaster/Glog/blob/main/docs/yaml.md"
        >
          <BookOpen size={16} /> YAML guide
        </a>
        <footer className="help-credit">
          <strong>Glog v{version.replace(/\.0$/, '')}</strong>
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
      </div>
    </Modal>
  )
}
