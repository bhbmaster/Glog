import { stringify as yaml } from 'yaml'
import { normalizedSettings, parseBackup } from './yaml'
import { models } from './aiRequest'
import { findOverlaps } from './overlap'
import { MAX_SEALED_BYTES } from './protect'
import { blank, day, type Log, type Settings } from './model'
import { publicWorkouts } from './sample'
import { isFitbodCsv, parseFitbod } from './fitbod'
import { isFlex, parseFlex } from './flex'
import { isScaleCsv, parseScaleCsv } from './scaleCsv'
import { isLabCsv, parseLabCsv } from './labcsv'
import { validateMeasurement } from './measurementImport'
import { readingIndex } from './measurementSelection'
import { weightIn } from './body'

// Identify same-day backups in Files and Finder without relying on modified
// dates, which can change when the file moves between devices.
export function backupStamp(at = new Date()) {
  const clock = [at.getHours(), at.getMinutes(), at.getSeconds()].map((n) => String(n).padStart(2, '0'))
  return day(at) + '_' + clock.join('-')
}

export async function transferFile(file: File) {
  if (file.size > MAX_SEALED_BYTES) throw new Error('Choose a file up to 12 MiB before encryption.')
  if (/\.[ct]sv$/i.test(file.name)) {
    // Some spreadsheet exports mark UTF-16 with a byte-order prefix.
    const data = new Uint8Array(await file.arrayBuffer())
    const encoding =
      data[0] === 255 && data[1] === 254
        ? 'utf-16le'
        : data[0] === 254 && data[1] === 255
          ? 'utf-16be'
          : 'utf-8'
    return new TextDecoder(encoding, { fatal: true }).decode(data)
  }
  return file.text()
}

export type Review = { incoming: Log; name: string; full: boolean; warnings?: string[]; apiKey?: string }
export function cleanText(raw: string) {
  const fence = /^\x60{3}(?:ya?ml|csv|tsv)?[ \t]*\r?\n([\s\S]*?)\r?\n\x60{3}$/i.exec(raw.trim())
  const body = fence?.[1] ?? raw
  // Leading or trailing tabs can be empty cells. The same path handles a
  // pasted spreadsheet, a fenced response and text read from a device file.
  const header = body.trimStart().split(/[\r\n]/, 1)[0]
  return header.includes('\t') ? body : body.trim()
}

// A local weigh-in, photo or Apple import can describe the same reading as
// a device export. Leave stable-ID corrections for the normal conflict review.
function checkReadings(review: Review, local?: Log): Review {
  if (!local) return review
  const index = readingIndex()
  const ids = new Set(local.entries.map((e) => e.id))
  for (const row of local.entries) {
    if (row.kind === 'lab' || weightIn(row, 'kg') != null) index.add(row)
  }
  const entries = review.incoming.entries.filter((row) => {
    if (row.kind !== 'lab' && weightIn(row, 'kg') == null) return true
    if (!ids.has(row.id) && index.has(row)) return false
    index.add(row)
    return true
  })
  const skipped = review.incoming.entries.length - entries.length
  if (!skipped) return review
  const warning = skipped + (skipped === 1 ? ' duplicate reading skipped.' : ' duplicate readings skipped.')
  return {
    ...review,
    incoming: { ...review.incoming, entries },
    warnings: [...(review.warnings || []), warning],
  }
}
export function readTransfer(raw: string, filename?: string, local?: Log): Review {
  const content = cleanText(raw)
  if (/^https?:\/\//i.test(content))
    throw Error(
      'A link alone contains no workout data. Copy the report text here, or use the Year report prompt with screenshots and paste the YAML. Glog never sends your link to a server.',
    )
  const scale = isScaleCsv(content)
  const lab = isLabCsv(content)
  if (scale && lab) throw Error('Separate the scale and lab columns into two files before importing.')
  if (scale || lab) {
    const label = scale ? 'Scale CSV' : 'Lab CSV'
    const parsed = scale ? parseScaleCsv(content) : parseLabCsv(content)
    const { issues } = parsed
    const entries = parsed.entries.filter((entry, i) => {
      try {
        validateMeasurement(entry, scale ? 'weight' : 'lab')
        return true
      } catch (e) {
        if (issues.length < 10)
          issues.push('Reading ' + (i + 1) + ' — ' + (e instanceof Error ? e.message : 'Check this reading.'))
        return false
      }
    })
    const skipped = parsed.skipped + parsed.entries.length - entries.length
    const warnings = skipped
      ? [skipped + (skipped === 1 ? ' row skipped.' : ' rows skipped.'), ...issues]
      : []
    if (!entries.length) throw Error(label + ' has no valid readings. ' + warnings.join(' '))
    return checkReadings(
      { incoming: { ...blank(), entries }, name: filename || label, full: false, warnings },
      local,
    )
  }
  if (isFitbodCsv(content)) {
    const { log, warnings } = parseFitbod(content)
    return { incoming: log, name: filename || 'Fitbod workout CSV', full: false, warnings }
  }
  if (/\.[ct]sv$/i.test(filename ?? ''))
    throw Error(
      'Check the column names. Use a Fitbod workout CSV, a scale table with Date and Weight, or a lab table with Date, Biomarker and Result.',
    )
  if (
    !/^\s*["']?glog["']?\s*:/im.test(content) &&
    !content.startsWith('{') &&
    !content.startsWith('[') &&
    isFlex(content)
  ) {
    const { log, warnings } = parseFlex(content)
    return { incoming: log, name: filename || 'Fitbod year report', full: false, warnings }
  }
  let readingsOnly = false
  const parsed = parseBackup(content, (doc) => {
    readingsOnly =
      Object.keys(doc).every((key) => key === 'entries' || key === 'glog') &&
      Array.isArray(doc.entries) &&
      doc.entries.every((row) => row && typeof row === 'object' && !('id' in row))
  })
  const review = { ...parsed, name: filename || 'Pasted YAML' }
  return readingsOnly ? checkReadings(review, local) : review
}

// A full Glog file carries stable IDs. Two real workouts can share the same
// date, name and movements. Heuristic matches are for external data only.
export function reviewOverlaps(local: Log, review: Review) {
  const matches = findOverlaps(local, review.incoming)
  return review.full ? matches.filter((m) => m.local.id === m.incoming.id) : matches
}

// The YAML reader normalizes field order, including nested gym profiles.
// Editing preferences in a different order must not cause an import conflict.
export function settingsEqual(a: Settings, b: Settings) {
  const comparable = (settings: Settings) =>
    JSON.stringify(normalizedSettings({ ...settings, aiModel: settings.aiModel ?? models[0].id }))
  return comparable(a) === comparable(b)
}

export function importSettings(result: Log, from: Log) {
  result.settings = normalizedSettings(from.settings)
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
