import { SaxesParser } from 'saxes'
import { Unzip, UnzipInflate } from 'fflate'
import { activities } from './activities'
import { blank } from './model'
import type { ActivityDetails, Entry, Log, Session } from './model'

export type HealthOptions = {
  from: string
  to: string
  workouts: boolean
  weight: boolean
  height?: boolean
  sleep: boolean
}
export type HealthPreview = {
  log: Log
  skipped: number
  issues: string[]
}
export type HealthFile = { file: File; options: HealthOptions; lab: string; kind: 'apple' | 'lab' }
export type HealthResponse = { error: string } | { percent: number } | { preview: HealthPreview }

const LIMIT = 10_000
const XML_LIMIT = 2 * 1024 * 1024 * 1024
const hour = 3_600_000
const source = 'Apple Health'
type Segment = { start: number; end: number; wake: string }

// Avoid keyword searches here. An unknown Health type must never inherit a
// matched sport, and a workout type alone does not indicate a race or game.
const activityKey = (name: string) => name.toLowerCase().replace(/[ _-]/g, '')
const byName = new Map(activities.map((choice) => [activityKey(choice.name), choice]))
const appleNames = new Map([
  ['AmericanFootball', 'Football'],
  ['DownhillSkiing', 'Skiing'],
  ['HighIntensityIntervalTraining', 'HIIT'],
  ['SkatingSports', 'Skating'],
  ['StairClimbing', 'Stair machine'],
  ['Stairs', 'Stair machine'],
  ['SurfingSports', 'Surfing'],
])

function measured(value?: string) {
  if (!value || !/^\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(value.trim())) return
  const amount = Number(value)
  if (amount > 0 && amount <= Number.MAX_SAFE_INTEGER) return amount
}

function workoutFields(type: string, attrs: Record<string, string>) {
  const choice = byName.get(activityKey(appleNames.get(type) || type))
  if (!choice) return { name: type.replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/_/g, ' ') }
  const activity: ActivityDetails = { category: choice.category }
  const distance = measured(attrs.totalDistance)
  const unit = attrs.totalDistanceUnit?.trim()
  if (distance && (unit === 'mi' || unit === 'km' || unit === 'm' || unit === 'yd')) {
    activity.distance = distance
    activity.distanceUnit = unit
  }
  const calories = measured(attrs.totalEnergyBurned)
  if (calories && attrs.totalEnergyBurnedUnit?.trim() === 'kcal') activity.calories = calories
  return { name: choice.name, activity }
}

// Keep the calendar day at the source. Converting to the reading device's time
// zone before choosing a day can move an evening workout into the next day.
function stamp(s: string | undefined) {
  const parts = s?.match(
    /^(\d{4}-\d\d-\d\d)[ T]([01]\d|2[0-3]):([0-5]\d):([0-5]\d(?:\.\d{1,3})?) ?(Z|[+-]\d\d:?\d\d)$/,
  )
  if (!parts) return
  const [, date, hh, mm, ss, z] = parts
  const zone = z.length === 5 ? z.slice(0, 3) + ':' + z.slice(3) : z
  const time = date + 'T' + hh + ':' + mm + ':' + ss + zone
  const ms = Date.parse(time)
  if (!Number.isFinite(ms) || new Date(date).toISOString().slice(0, 10) !== date) return
  return { time, date, ms }
}

// Union overlapping watch and phone samples. Nearby sleep stages belong to the
// same sleep, including when an awake interval separates them across midnight.
// Count only time actually marked asleep. Aggregate naps on the same wake date.
function aggregateSleep(segments: Segment[]) {
  const days = new Map<string, number>()
  segments.sort((a, b) => a.start - b.start)
  let wake = '',
    end = 0,
    total = 0
  const commit = () => {
    if (wake) days.set(wake, (days.get(wake) || 0) + total)
  }
  for (const s of segments) {
    if (wake && s.start - end > 3 * hour) {
      commit()
      total = 0
    }
    if (!wake || s.end > end) {
      total += !wake ? s.end - s.start : s.end - Math.max(end, s.start)
      wake = s.wake
      end = s.end
    }
  }
  commit()
  return days
}

function healthReader(options: HealthOptions) {
  const log = blank()
  const ids = new Set<string>()
  const issues: string[] = []
  let skipped = 0,
    depth = 0
  const sleep: Segment[] = []
  const inDates = (date: string) =>
    (!options.from || date >= options.from) && (!options.to || date <= options.to)
  function skip(reason: string) {
    skipped++
    if (issues.length < 5 && !issues.includes(reason)) issues.push(reason)
  }
  function add(data: Session | Entry) {
    if (!inDates(data.date)) return
    if (ids.has(data.id)) return skip('Repeated timestamps for the same record were skipped.')
    if (ids.size >= LIMIT) throw new Error('Over 10,000 records selected. Choose a shorter date range.')
    ids.add(data.id)
    if ('exercises' in data) log.workouts.push(data)
    else log.entries.push(data)
  }
  const xml = new SaxesParser()
  xml.on('error', () => {
    throw new Error(
      'Invalid Apple Health XML near line ' + xml.line + '. Choose the complete export.xml or export.zip.',
    )
  })
  xml.on('opentag', (tag) => {
    depth++
    if (depth === 1 && tag.name !== 'HealthData')
      throw new Error('Expected an Apple Health export.xml with a HealthData root.')
    if (depth > 128) throw new Error('Too many nested XML elements.')
    if (depth !== 2) return
    const a = tag.attributes
    if (options.workouts && tag.name === 'Workout') {
      const start = stamp(a.startDate),
        end = stamp(a.endDate)
      if (!start || !end || end.ms < start.ms) return skip('A workout has missing or invalid dates.')
      if (!inDates(start.date)) return
      const type = a.workoutActivityType?.replace(/^HKWorkoutActivityType/, '').trim() || 'Workout'
      if (!/^[A-Za-z0-9_ ]{1,96}$/.test(type)) return skip('Unrecognized workout name.')
      const unit = a.durationUnit?.toLowerCase()
      const factor =
        unit === 'min' ? 60 : unit === 's' || unit === 'sec' ? 1 : unit === 'h' || unit === 'hr' ? 3600 : 0
      const elapsed = (end.ms - start.ms) / 1000
      const duration = Number(a.duration) * factor
      const seconds = Math.round(duration > 0 && duration <= elapsed + 2 ? duration : elapsed)
      if (seconds <= 0) return skip('A workout has no duration.')
      add({
        id: 'apple-workout-' + start.ms + '-' + type,
        ...workoutFields(type, a),
        date: start.date,
        start: start.time,
        end: end.time,
        seconds,
        source,
        exercises: [],
      })
    } else if (tag.name === 'Record' && options.weight && a.type === 'HKQuantityTypeIdentifierBodyMass') {
      const start = stamp(a.startDate),
        unit = a.unit === 'lbs' ? 'lb' : a.unit
      const amount = Number(a.value)
      if (
        !start ||
        !Number.isFinite(amount) ||
        amount <= 0 ||
        amount > Number.MAX_SAFE_INTEGER ||
        !['kg', 'lb', 'g'].includes(unit)
      )
        return skip('A weight has invalid units, value or date.')
      add({
        id: 'apple-weight-' + start.ms,
        kind: 'body',
        source,
        name: 'Body weight',
        date: start.date,
        amount: unit === 'g' ? amount / 1000 : amount,
        unit: unit === 'g' ? 'kg' : unit,
        time: start.time,
      })
    } else if (tag.name === 'Record' && options.height && a.type === 'HKQuantityTypeIdentifierHeight') {
      const start = stamp(a.startDate)
      const amount = Number(a.value)
      if (
        !start ||
        !Number.isFinite(amount) ||
        amount <= 0 ||
        amount > Number.MAX_SAFE_INTEGER ||
        !['cm', 'in', 'm', 'mm', 'ft'].includes(a.unit)
      )
        return skip('A height has invalid units, value or date.')
      add({
        id: 'apple-height-' + start.ms,
        kind: 'body',
        source,
        name: 'Height',
        date: start.date,
        amount,
        unit: a.unit,
        time: start.time,
      })
    } else if (
      tag.name === 'Record' &&
      options.sleep &&
      a.type === 'HKCategoryTypeIdentifierSleepAnalysis'
    ) {
      if (!/^HKCategoryValueSleepAnalysisAsleep(?:REM|Core|Deep|Unspecified)?$/.test(a.value)) return
      const start = stamp(a.startDate),
        end = stamp(a.endDate)
      if (!start || !end || end.ms <= start.ms || end.ms - start.ms > 24 * hour)
        return skip('A sleep stage has invalid duration or dates.')
      if (sleep.length >= 500_000) throw new Error('Too many sleep records. Deselect sleep and try again.')
      sleep.push({ start: start.ms, end: end.ms, wake: end.date })
    }
  })
  xml.on('closetag', () => {
    depth--
  })
  return {
    append(chunk: string) {
      xml.write(chunk)
    },
    finish(): HealthPreview {
      xml.close()
      for (const [date, ms] of aggregateSleep(sleep)) {
        add({
          id: 'apple-sleep-' + date,
          date,
          kind: 'sleep',
          source,
          name: 'Sleep',
          amount: Math.round((ms / hour) * 100) / 100,
          unit: 'h',
        })
      }
      return { log, skipped, issues }
    },
  }
}

// Stream through a dedicated worker. Only export.xml is inflated. Workout
// routes, ECGs, images, clinical records and metadata never enter the log.
export async function readApple(
  file: Blob,
  zipped: boolean,
  options: HealthOptions,
  onProgress?: (percent: number) => void,
) {
  const reader = healthReader(options)
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let bytes = 0,
    found = false,
    done = false
  const feed = (chunk: Uint8Array, final: boolean) => {
    bytes += chunk.byteLength
    if (bytes > XML_LIMIT) throw new Error('The uncompressed Health XML exceeds 2 GiB.')
    reader.append(decoder.decode(chunk, { stream: !final }))
    done = final
  }
  const zip = new Unzip((entry) => {
    if (!/(^|\/)export\.xml$/i.test(entry.name) || found) return
    found = true
    if ((entry.originalSize || 0) > XML_LIMIT) throw new Error('The uncompressed Health XML exceeds 2 GiB.')
    entry.ondata = (err, data, final) => {
      if (err) throw new Error('Cannot decompress export.xml. Try extracting it before import.')
      feed(data, final)
    }
    entry.start()
  })
  zip.register(UnzipInflate)
  const size = file.size
  let last = -1
  // Limit compressed input chunks as a highly compressible chunk may expand
  // considerably when inflated. File slices avoid loading the whole archive.
  for (let pos = 0; pos < size && !done; pos += 262144) {
    const buf = new Uint8Array(await file.slice(pos, pos + 262144).arrayBuffer())
    if (zipped) {
      for (let i = 0; i < buf.length && !done; i += 16384) {
        const slice = buf.subarray(i, i + 16384)
        zip.push(slice, pos + i + slice.length === size)
      }
    } else feed(buf, pos + buf.length === size)
    const percent = Math.floor(((pos + buf.length) / size) * 100)
    if (last !== percent) {
      last = percent
      onProgress?.(percent)
    }
  }
  if (zipped && !found)
    throw new Error('No export.xml found. Choose the Apple Health ZIP or its extracted XML.')
  if (!done) throw new Error('The export appears incomplete. Try the original XML file.')
  return reader.finish()
}
