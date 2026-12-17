import { cleanText } from './transfer'
import { parseLabCsv } from './labcsv'
import { readMeasurements, type MeasurementKind } from './measurementImport'
import { parseScaleCsv } from './scaleCsv'
import type { Entry } from './model'

export const singleWeight = /^(\d+(?:[.,]\d+)?)\s*(lb|lbs|kg|g|st)$/i

export type ReadingDraft = { records: Entry[]; warnings?: string[]; fromAi?: boolean }

export function localReadings(input: string, kind: MeasurementKind, date: string): ReadingDraft {
  const raw = cleanText(input.replace(/^\uFEFF/, ''))
  const text = raw.trim()
  if (/^(?:\x60\x60\x60|---|\{|["']?(?:glog|entries)["']?\s*:|#)/i.test(text))
    return { records: readMeasurements(text, kind) }
  if (kind === 'weight') {
    const single = singleWeight.exec(text)
    if (single) {
      const amount = Number(single[1].replace(',', '.'))
      const unit = single[2].toLowerCase().replace('lbs', 'lb')
      return {
        records: readMeasurements(
          JSON.stringify({ glog: 1, entries: [{ date, kind: 'body', name: 'Body weight', amount, unit }] }),
          kind,
        ),
      }
    }
  }
  const { entries, issues, skipped } = kind === 'lab' ? parseLabCsv(raw) : parseScaleCsv(raw)
  if (!entries.length) throw Error(issues[0] || 'No readings found. Check the column names and dates.')
  return {
    records: entries,
    warnings: skipped ? [skipped + (skipped === 1 ? ' row skipped.' : ' rows skipped.'), ...issues] : issues,
  }
}
