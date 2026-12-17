import { stringify as yaml } from 'yaml'
import { parse } from './yaml'
import { findOverlaps } from './overlap'
import { MAX_SEALED_BYTES } from './protect'
import type { Log } from './model'
import { publicWorkouts } from './sample'
import { isFitbodCsv, parseFitbod } from './fitbod'
import { isFlex, parseFlex } from './flex'

export async function transferFile(file: File) {
  if (file.size > MAX_SEALED_BYTES) throw new Error('Choose a file up to 12 MiB before encryption.')
  return file.text()
}

export type Review = { incoming: Log; name: string; full: boolean; warnings?: string[] }
export const cleanText = (raw: string) =>
  raw
    .trim()
    .replace(/^\x60{3}(?:ya?ml|csv)?\s*\n([\s\S]+?)\n\x60{3}$/i, '$1')
    .trim()

export function readTransfer(raw: string, filename?: string): Review {
  const content = cleanText(raw)
  if (/^https?:\/\//i.test(content))
    throw Error(
      'A link alone contains no workout data. Copy the report text here, or use the Year report prompt with screenshots and paste the YAML. Glog never sends your link to a server.',
    )
  if (isFitbodCsv(content) || /\.csv$/i.test(filename ?? '')) {
    const { log, warnings } = parseFitbod(content)
    return { incoming: log, name: filename || 'Fitbod workout CSV', full: false, warnings }
  }
  if (
    !/^\s*["']?glog["']?\s*:/im.test(content) &&
    !content.startsWith('{') &&
    !content.startsWith('[') &&
    isFlex(content)
  ) {
    const { log, warnings } = parseFlex(content)
    return { incoming: log, name: filename || 'Fitbod year report', full: false, warnings }
  }
  let full = false
  const incoming = parse(content, (v) => {
    full = v
  })
  return { incoming, name: filename || 'Pasted YAML', full }
}

// A full Glog file carries stable IDs. Two real workouts can share the same
// date, name and movements. Heuristic matches are for external data only.
export function reviewOverlaps(local: Log, review: Review) {
  const matches = findOverlaps(local, review.incoming)
  return review.full ? matches.filter((m) => m.local.id === m.incoming.id) : matches
}

export function importSettings(result: Log, from: Log) {
  result.settings = structuredClone(from.settings)
  if (!result.routines.some((r) => r.id === result.settings.pinnedRoutine))
    delete result.settings.pinnedRoutine
}

export function partialYaml(log: Log, scope: 'workouts' | 'reports' | 'routines') {
  return yaml(scope === 'workouts' ? publicWorkouts(log) : { glog: 1, [scope]: log[scope] }, {
    lineWidth: 0,
    aliasDuplicateObjects: false,
    defaultKeyType: 'PLAIN',
    defaultStringType: 'QUOTE_DOUBLE',
  })
}
