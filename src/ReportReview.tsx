import { ChevronDown } from 'lucide-react'
import { stringify } from 'yaml'
import { reportHighlights, type ReportMatch, type ReportAction } from './reports'

export default function ReportReview({
  matches,
  choices,
  change,
}: {
  matches: ReportMatch[]
  choices: Map<string, ReportAction>
  change: (value: Map<string, ReportAction>) => void
}) {
  return matches.map(({ incoming, local, merged }) => {
    const choice = choices.get(local.id) ?? 'keep'
    return (
      <section className="stack gd-report" key={local.id}>
        <h3>
          {local.source} · {local.year} already saved
        </h3>
        <div className="gd-list">
          {(
            [
              ['Saved', local],
              ['Incoming', incoming],
              ['After merge', choice === 'merge' ? merged : undefined],
            ] as const
          ).map(
            ([title, r]) =>
              r && (
                <details key={title}>
                  <summary>
                    <span>
                      <b>{title}</b>
                      <small>{reportHighlights(r)}</small>
                    </span>
                    <ChevronDown size={16} />
                  </summary>
                  <pre>{stringify(r)}</pre>
                </details>
              ),
          )}
        </div>
        <label className="field">
          Same year and source
          <select
            value={choice}
            onChange={(e) => change(new Map(choices).set(local.id, e.target.value as ReportAction))}
          >
            <option value="keep">Keep saved report</option>
            <option value="merge" disabled={!merged}>
              Merge missing details
            </option>
            <option value="replace">Replace this report</option>
          </select>
        </label>
        <p className={choice === 'replace' ? 'gd-note' : 'muted'}>
          {choice === 'replace'
            ? 'Use the new totals. Details absent from the incoming report will be lost.'
            : !merged
              ? 'Units differ. Keep or replace this report to use one consistent unit.'
              : 'Merge keeps saved values and fills gaps. For updated totals, choose Replace this report.'}
        </p>
      </section>
    )
  })
}
