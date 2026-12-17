import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isFitbodCsv, parseFitbod } from '../src/fitbod'
import { day } from '../src/model'
import { sessionSummary, yearStats } from '../src/stats'
import { merge, parse, stringify } from '../src/yaml'

const fields =
  'Date,Exercise,Reps,Weight(kg),Duration(s),Distance(m),Incline,Resistance,isWarmup,Note,multiplier'
const stamp = '2026-02-18 17:20:00 +0000'
const csv = (...rows: string[]) => [fields, ...rows.map((row) => stamp + ',' + row)].join('\n')

test('Fitbod app rows survive CSV quoting, repeated sets, warm-ups and YAML transfer', () => {
  const raw =
    '\uFEFF' +
    csv(
      'Bench Press, 6,20.125,0.0,0,0,0,true,, 1.0',
      'Bench Press, 8,65,42,0,0,0,false,"Nice, ""smooth""\nset", 1',
      'Bench Press, 8,65,0,0,0,0,false,, 1',
      'Dumbbell Bench Press,10,15.5,0,0,0,0,false,, 2',
      'Assisted Pull-Up, 7,20,0,0,0,0,false,, 0',
      'Push-Up,10,0,0,0,0,0,false,,0',
    ).replaceAll('\n', '\r\n') +
    '\r\n\r\n'
  assert.ok(isFitbodCsv(raw))
  const { log } = parseFitbod(raw)
  assert.equal(log.workouts.length, 1)
  const [w] = log.workouts
  assert.equal(w.start, '2026-02-18T17:20:00.000Z')
  assert.equal(w.date, day(new Date(w.start)))
  assert.equal(w.source, 'Fitbod')
  assert.equal(w.seconds, undefined)
  assert.equal(w.end, undefined)
  const [bench, pair, assisted, push] = w.exercises
  assert.equal(bench.unit, 'kg')
  assert.equal(bench.sets.length, 3)
  assert.equal(bench.sets[0].type, 'warmup')
  assert.equal(bench.sets[0].weight, 20.125)
  assert.equal(bench.sets[1].note, 'Nice, "smooth"\nset')
  assert.equal(bench.sets[1].seconds, 42)
  assert.equal(bench.sets[1].time, undefined)
  assert.equal(bench.sets[2].seconds, undefined)
  assert.notEqual(bench.sets[1].id, bench.sets[2].id)
  assert.equal(pair.load, 'each')
  assert.equal(pair.sets[0].weight, 15.5)
  assert.equal(assisted.load, 'assisted')
  assert.equal(push.load, 'bodyweight')
  assert.deepEqual(sessionSummary(w, 'kg'), { sets: 5, reps: 43, volume: 1350 })
  assert.deepEqual(parse(stringify(log)), log)
})

test('Fitbod support aliases, reordered columns, local dates and explicit pounds', () => {
  const raw =
    'exercise_name,weight_lb,date,Reps,duration_seconds,distance_meters,Incline,Resistance,isWarmup\n' +
    'Bench Press,145,2026-02-19,6,0,0,0,0,0'
  assert.ok(isFitbodCsv(raw))
  const { log, warnings } = parseFitbod(raw)
  const [w] = log.workouts
  assert.equal(w.date, '2026-02-19')
  assert.equal(w.start, undefined)
  assert.equal(w.exercises[0].unit, 'lb')
  assert.equal(sessionSummary(w, 'lb').volume, 870)
  assert.match(warnings.join(' '), /grouped by date/)
  const kg = parseFitbod(raw.replace('weight_lb', 'weight_kg').replace('2026-02-19', '2026-02-19 13:43:11'))
  assert.equal(kg.log.workouts[0].exercises[0].unit, 'kg')
  assert.equal(kg.log.workouts[0].date, '2026-02-19')
  assert.match(kg.warnings.join(' '), /local time/)
})

test('only exact lift equivalents share a Glog name, with original labels in notes', () => {
  const { log, warnings } = parseFitbod(
    csv(
      'Barbell Bench Press,8,70,0,0,0,0,false,,1',
      'Dumbbell Bicep Curl,10,12,0,0,0,0,false,,2',
      'Wide Grip Pull-Up,8,0,0,0,0,0,false,,0',
      'Custom Barbell Bench Press,5,60,0,0,0,0,false,,1',
    ),
  )
  const [bench, curl, wide, custom] = log.workouts[0].exercises
  assert.equal(bench.name, 'Bench press')
  assert.match(bench.note!, /Barbell Bench Press/)
  assert.equal(curl.name, 'Dumbbell curl')
  assert.equal(curl.load, 'each')
  assert.equal(wide.name, 'Wide-grip pull-up')
  assert.equal(wide.load, 'bodyweight')
  assert.equal(custom.name, 'Custom Barbell Bench Press')
  assert.match(warnings.join(' '), /equivalent Glog names/)
})

test('Fitbod timestamp identities stay stable across re-exports and corrections', () => {
  const early = '2026-02-18 10:20:00 -0700,Bench Press,5,60,0,0,0,0,false,,1'
  const late = '2026-02-18T19:20:00Z,Squat,8,90,0,0,0,0,false,,1'
  const again = '2026-02-18 17:20:00 +0000,Bench Press,5,60,0,0,0,0,false,,1'
  const raw = [fields, early, late, again].join('\n')
  const { log } = parseFitbod(raw)
  assert.equal(log.workouts.length, 2)
  assert.equal(log.workouts[0].exercises[0].sets.length, 2)
  const changed = parseFitbod(raw.replace(',60,', ',65,')).log
  const reexport = parseFitbod([fields, late, again, early].join('\n')).log
  assert.equal(merge(log, reexport).duplicates, 2)
  assert.equal(merge(log, changed).conflicts, 1)
  assert.equal(merge(log, changed).added, 0)
  assert.equal(merge(log, changed, 'incoming').changed, 1)
  const shifted = parseFitbod(raw.replaceAll('10:20:00 -0700', '00:20:00 +1400'))
  assert.equal(shifted.log.workouts[0].date, day(new Date('2026-02-17T10:20:00Z')))
})

test('Fitbod partial lifts keep notes and counts without inventing weight, duration or reps', () => {
  const { log, warnings } = parseFitbod(
    csv(
      'Bench Press,8,,0,0,0,0,false,,1',
      'Bench Press,3,,0,0,0,0,true,,1',
      'Plank,0,0,45,0,0,0,false,,0',
      'Stretch,,,,,,,false,,',
      'Other,8,-5,0,0,0,0,false,,0',
      'Lunge,10,16,0,0,0,0,false,,4',
    ),
  )
  const [w] = log.workouts
  const [bench, hold, stretch, other, lunge] = w.exercises
  assert.equal(bench.unmeasured, 1)
  assert.match(bench.note!, /8 reps\nWarm-up · 3 reps/)
  assert.equal(hold.unmeasured, 1)
  assert.match(hold.note!, /45 s/)
  assert.equal(stretch.unmeasured, undefined)
  assert.equal(other.sets.length, 0)
  assert.match(other.note!, /-5 kg/)
  assert.equal(lunge.sets[0].weight, 16)
  assert.match(lunge.sets[0].note!, /multiplier 4/)
  assert.match(warnings.join(' '), /multipliers/)
  assert.equal(w.seconds, undefined)
  assert.deepEqual(sessionSummary(w, 'kg'), { sets: 1, reps: 10, volume: 160 })
  assert.deepEqual(parse(stringify(log)), log)
})

test('Fitbod mixed rows split cardio and lifting, preserve attendance and avoid made-up pace', () => {
  const { log, warnings } = parseFitbod(
    csv(
      'Running,0,0,300,800,2,0,false,,0',
      'Running,0,0,600,1200,0,0,false,,0',
      'Bench Press,10,45,30,0,0,0,false,,1',
      'Stationary Bike,0,0,180,0,0,4,false,,0',
      'Stationary Bike,0,0,0,550,0,0,false,,0',
    ),
  )
  const [w, run, bike] = log.workouts
  assert.equal(w.seconds, undefined)
  assert.equal(w.exercises.length, 1)
  assert.equal(run.name, 'Running')
  assert.equal(run.start, undefined)
  assert.equal(run.seconds, 900)
  assert.deepEqual(run.activity, { category: 'cardio', distance: 2000, distanceUnit: 'm' })
  assert.match(run.note!, /Incline 2/)
  assert.equal(bike.seconds, 180)
  assert.equal(bike.activity?.distance, undefined)
  assert.match(bike.note!, /Resistance 4/)
  assert.match(bike.note!, /550 m/)
  assert.match(warnings.join(' '), /Mixed sessions/)
  assert.match(warnings.join(' '), /pace/)
  const stats = yearStats(log.workouts, 'kg')!
  assert.equal(stats.seconds, 1080)
  assert.equal(stats.volume, 450)
  assert.deepEqual(parse(stringify(log)), log)
})

test('Fitbod CSV rejects ambiguous units, malformed input, bad dates and invalid numbers', () => {
  for (const raw of [
    'glog: 1\nworkouts: []',
    'https://example.com/year/2026',
    'Date,Weight(kg),Reps',
    'Date,Exercise,Reps,Weight',
    'Date,Exercise,Reps,Weight(kg),Weight(lb)',
    'Date,Workout Name,Duration,Exercise Name,Set Order,Weight(kg),Reps,Distance,Seconds',
  ]) {
    assert.equal(isFitbodCsv(raw), false)
    assert.throws(() => parseFitbod(raw), /Fitbod/)
  }
  assert.throws(() => parseFitbod(fields), /No workouts/)
  assert.throws(() => parseFitbod(fields + ',Reps'), /Duplicate/)
  const ok = csv('Bench,5,100,0,0,0,0,false,,1')
  for (const bad of ['2026-02-30', '2026-03-09 25:60:00Z', '03/09/26', '2026-02-18 01:30:00 +2700'])
    assert.throws(() => parseFitbod(ok.replace(stamp, bad)), /row 2/)
  for (const bad of ['5.5,8', '5,NaN', '5,0x10', '0,100001', '5,1e700'])
    assert.throws(() => parseFitbod(ok.replace('5,100', bad)), /row 2/)
  assert.throws(() => parseFitbod(ok.replace('false', 'unknown')), /warm-up/)
  assert.throws(() => parseFitbod(ok.replace('Bench', '')), /exercise name/)
  assert.throws(() => parseFitbod(ok.replace('Bench', '"Bench')), /quote/)
  assert.throws(() => parseFitbod(ok + ',more'), /columns/)
})
