import {
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  Download,
  Dumbbell,
  Footprints,
  CalendarCheck2,
} from 'lucide-react'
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
          <CalendarCheck2 size={20} />
          <div>
            <h3>Already finished?</h3>
            <p>
              Use <b>Log exercise</b> or <b>Log day</b> if you followed the plan. Check the remaining sets
              and confirm. Log day finishes the workout. For a quick check-in,{' '}
              <b>Log a visit → Save visit</b> is enough. Add names or set counts if you know them.
            </p>
          </div>
        </section>
        <section>
          <Footprints size={20} />
          <div>
            <h3>Cardio &amp; sports</h3>
            <p>
              Pick an activity or search “basketball practice”. Tap <b>Save activity</b>. Time, distance and
              other readings are optional.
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
            'Find or change a routine',
            'Tap the workout title on Train to pick a routine or repeat a session. Build a new routine in Plan. The list on Train is today’s queue. Use Add to include another lift.',
          ],
          [
            'Read the charts',
            'In Progress → Year, tap a month, activity or exercise to see the records behind the totals. Every visit counts. Multiple workouts on one date count as one training day. Set counts alone add no reps, weight or records. Pace needs both time and distance. Training compares measured lifts. Timeline lines up your workouts with daily data.',
          ],
          [
            'Correct an entry or log a past day',
            'Open Progress → History, tap a workout and edit it. For a previous visit or activity, select its date in Daily. Use Daily for meals, supplements, measurements, sleep and labs. Height and weight also live in Settings → Body profile.',
          ],
          [
            'Save or move your log',
            'Your regular log saves in this browser. Before switching devices or clearing site data, go to Data → Export YAML and choose Full backup. Transfer the file privately and import it on the other device. Data includes a prompt for converting another gym’s export.',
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
      </div>
    </Modal>
  )
}
