import type { AnnualReport, Unit } from './model'
import { parse } from './yaml'

// Read copied English report cards, never the URL or the participant's
// name. The site repeats cards and displays a rounded total on the last one.
const monthNames = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')
const amount = (value: string) => {
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?[km]?$/i.test(value))
    throw Error('Check number formatting. Use decimal points and comma thousands separators.')
  const text = value.replaceAll(',', '')
  return parseFloat(text) * (/k$/i.test(text) ? 1000 : /m$/i.test(text) ? 1000000 : 1)
}
const help =
  'Copy the Fitbod recap text including its year and metrics, or use the report prompt with screenshots and paste the resulting YAML.'
export const isFlex = (text: string) =>
  /\bfitbod\s+flex\b/i.test(text.slice(0, 2000)) ||
  (/\b\d{4}\s+recap\b/i.test(text.slice(0, 2000)) &&
    /time trained|most improved exercises|total volume lifted/i.test(text))
export function parseFlex(text: string) {
  if (text.length > 150_000) throw Error('Select a single year of Fitbod recap text.')
  const flat = text.replace(/\s+/g, ' ').trim()
  const years = new Set(
    Array.from(flat.matchAll(/\b((?:19|20)\d\d)\s+(?:FITBOD\s+FLEX|RECAP)\b/gi), (m) => +m[1]),
  )
  if (years.size !== 1) throw Error(help)
  const r: Omit<AnnualReport, 'id'> = { year: [...years][0], source: 'Fitbod' }
  function unit(raw: string) {
    const u = raw.toLowerCase().slice(0, 2) as Unit
    if (r.unit && r.unit !== u)
      throw Error('Multiple weight units found. Use the AI prompt to normalize the recap to a single unit.')
    r.unit = u
  }
  // Anchor on headings to avoid interpreting ranks, axis labels or dates as measures.
  const workouts = flat.match(/\bWORKOUTS\s+([\d,]+)\b/i)
  if (workouts) r.workouts = amount(workouts[1])
  const hours = flat.match(/\b(?:TIME TRAINED|HOURS)\s+(\d+(?:\.\d+)?)\s*(?:hr|hours?|\b)/i)
  if (hours) r.hours = amount(hours[1])
  const streak = flat.match(/\bSTREAK\s+(\d+)\s*(?:wk|week)/i)
  if (streak) r.streakWeeks = +streak[1]
  const cals = flat.match(/\bCALORIES\s+([\d,.]+[KM]?)\s*kcal/i)
  if (cals) r.calories = amount(cals[1])
  const volume =
    flat.match(/\bTOTAL VOLUME LIFTED\s*:?\s*([\d,.]+[KM]?)\s*(lb|kg)/i) ??
    flat.match(/\bLIFTED\s+([\d,.]+[KM]?)\s*(lb|kg)/i)
  if (volume) {
    unit(volume[2])
    r.volume = amount(volume[1])
  }
  const monthly = flat.match(
    /\bWORKOUTS\s+[\d,]+\s+((?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(?:\d+|[–—-])\s*){1,12})/i,
  )
  if (monthly)
    r.months = Array.from(monthly[1].matchAll(/([a-z]{3})\s+(\d+)/gi), (m) => ({
      month: monthNames.indexOf(m[1].toLowerCase()) + 1,
      workouts: +m[2],
    }))
  const best = flat.match(/Best month:?\s+([a-z]+),?\s+([\d,.]+[KM]?)\s*(lb|kg)/i)
  if (best) {
    const month = monthNames.indexOf(best[1].slice(0, 3).toLowerCase()) + 1
    if (month) {
      unit(best[3])
      const rows = (r.months ??= [])
      const old = rows.find((m) => m.month === month)
      if (old) old.volume = amount(best[2])
      else rows.push({ month, volume: amount(best[2]) })
    }
  }
  const rep = flat.match(
    /\bBEST REP\s+([\d,.]+)\s*(lb|kg)s?\s+(.{1,100}?)\s+(?=MOST LOGGED|[^ ]+\s+\d{4} RECAP)/i,
  )
  if (rep) {
    unit(rep[2])
    r.bestRep = { weight: amount(rep[1]), name: rep[3] }
  }
  const top = flat.match(/\bMOST LOGGED EXERCISE\s+(.{1,100}?)\s+([\d,]+)\s+sets?\b/i)
  if (top) r.topExercise = { name: top[1], sets: amount(top[2]) }
  const equipment = flat.match(/\bMOST LOGGED EQUIPMENT\s+(.{1,100}?)\s+([\d,]+)\s+times?\b/i)
  if (equipment) r.topEquipment = { name: equipment[1], uses: amount(equipment[2]) }
  const gains = flat.match(
    /Most improved exercises.{0,10}?1 Rep Max\s+(.{1,1800}?)\s+(?:BEST REP|MOST LOGGED)/i,
  )
  if (gains) {
    r.gains = Array.from(
      gains[1].matchAll(
        /(?:^| )\d+\s+(.{1,90}?)\s+([\d,.]+)\s*(lb|kg)s?\s+([\d,.]+)\s*(lb|kg)s?\s*\(([+\-]?\d+(?:\.\d+)?)%\)/gi,
      ),
      (m) => {
        unit(m[3])
        unit(m[5])
        return { name: m[1], from: amount(m[2]), to: amount(m[4]), percent: +m[6] }
      },
    )
  }
  const muscles = new Map<string, NonNullable<AnnualReport['muscles']>[number]>()
  function muscle(name: string) {
    const key = name.toLowerCase()
    const row = muscles.get(key) ?? { name }
    muscles.set(key, row)
    return row
  }
  const strength = flat.match(/muscle strength changed\.?\s+(.{1,500}?)\s+MUSCLE\s*STRENGTH/i)
  if (strength)
    for (const m of strength[1].matchAll(/([a-z]+)\s*(\d+(?:\.\d+)?)/gi)) muscle(m[1]).score = +m[2]
  const most = flat.match(/MOST IMPROVED\s+([a-z]+)\s+(\d+)\s*→\s*(\d+)/i)
  if (most) {
    const row = muscle(most[1])
    row.start = +most[2]
    row.score = +most[3]
  }
  const distribution = flat.split(/VOLUME BY MUSCLE GROUP/i)[1]?.slice(0, 500)
  if (distribution) {
    for (const m of distribution.matchAll(/\b([a-z]+)\s+([\d.]+)%\s+([\d,.]+[KM]?)\s*(lb|kg)/gi)) {
      unit(m[4])
      const row = muscle(m[1])
      row.percent = +m[2]
      row.volume = amount(m[3])
    }
  }
  if (muscles.size) r.muscles = [...muscles.values()]
  if (!Object.keys(r).some((k) => !['year', 'source', 'unit'].includes(k))) throw Error(help)
  const warnings = ['Check the extracted totals against the original. Copied text can omit cards.']
  const notes: string[] = []
  if (/\d(?:\.\d+)?[km]\b/i.test(flat)) notes.push('K and M figures are rounded in the source.')
  if (/so far|isn.t ready yet|full.year.*arrive/i.test(flat)) notes.push('Year to date.')
  if (notes.length) r.note = notes.join(' ')
  return { log: parse(JSON.stringify({ glog: 1, reports: [r] })), warnings }
}
