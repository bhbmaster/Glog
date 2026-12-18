import { catalog } from './exercises'
import { match, newestSession, type Log, type Movement } from './model'
import { progress } from './planner'
import { recordedMovements, summarize, workingSets } from './stats'
import { completedWorkouts } from './training'

type Cue = { gear: string; text: string; link: string; label: string }
const ace = (gear: string, text: string, slug: string): Cue => ({
  gear,
  text,
  label: 'ACE guide',
  link: 'https://www.acefitness.org/resources/everyone/exercise-library/' + slug + '/',
})
const mayo = (gear: string, text: string, slug: string): Cue => ({
  gear,
  text,
  label: 'Mayo Clinic video',
  link: 'https://www.mayoclinic.org/healthy-lifestyle/fitness/multimedia/' + slug,
})
const strength = (gear: string, text: string, slug: string): Cue => ({
  gear,
  text,
  label: 'Muscle & Strength video',
  link: 'https://www.muscleandstrength.com/exercises/' + slug,
})
const backExtension: Cue = {
  gear: 'Back extension bench',
  text: 'Anchor your feet and hinge forward at the hips. Raise your torso until it lines up with your legs.',
  label: 'ACE guide',
  link: 'https://www.acefitness.org/resources/pros/expert-articles/8944/a-back-to-school-program-an-evidence-based-approach-to-training-the-back/',
}
const curl = mayo(
  'Dumbbells',
  'Keep your wrists straight and upper arms still. Curl toward your shoulders, then lower slowly.',
  'biceps-curl/vid-20084675',
)
const legPress = mayo(
  'Machine',
  'Plant both feet on the platform. Press smoothly, leaving a little bend in your knees, then ease back.',
  'leg-press/vid-20084684',
)
const pulldown = mayo(
  'Cable',
  'Lift your chest. Draw your elbows down and back as the bar travels in front of you. Return slowly.',
  'lat-pull-down/vid-20084683',
)
const pushdown = ace(
  'Cable',
  'Stand tall with elbows tucked close. Press down by straightening your arms, then control the return.',
  '3/triceps-pressdown',
)
const pull = ace(
  'Pull-up bar',
  'Set your shoulders down and back. Brace your trunk, pull up without swinging, then lower smoothly.',
  '191/pull-ups',
)
const press = ace(
  'Barbell',
  'Brace your middle and keep your elbows slightly forward. Press straight overhead, then lower in front of your face.',
  '43/seated-shoulder-press',
)
const dbPress: Cue = {
  gear: 'Dumbbells',
  text: 'Start at shoulder height with elbows angled a little forward. Press overhead and lower with control.',
  label: 'ACE guide',
  link: 'https://www.acefitness.org/resources/pros/expert-articles/5277/train-this-not-that-the-upper-body-edition/',
}
const side = ace(
  'Dumbbells',
  'Keep your torso steady and elbows slightly bent. Lift out to the sides to shoulder height, then lower slowly.',
  '26/lateral-raise',
)
const front = ace(
  'Dumbbells',
  'Raise the weights in front of you to shoulder level. Keep your wrists steady and ease them back down.',
  '54/front-raise',
)
const cues = new Map<string, Cue>(
  Object.entries({
    'Bench press': ace(
      'Barbell · bench',
      'Plant your feet and keep your hips on the bench. Lower the bar toward your chest with control and press up.',
      '5/chest-press',
    ),
    'Incline bench press': strength(
      'Barbell · incline bench',
      'Plant both feet and draw your shoulder blades together. Lower the bar toward your chest, then press up smoothly.',
      'incline-bench-press.html',
    ),
    'Close-grip bench press': ace(
      'Barbell · bench',
      'Grip at shoulder width. Keep your elbows near your ribs as you lower to your chest and press back up.',
      '311/close-grip-bench-press',
    ),
    'Dumbbell bench press': ace(
      'Dumbbells · bench',
      'Set your shoulder blades against the bench and plant your feet. Lower both weights evenly and press them back up.',
      '19/chest-press',
    ),
    'Chest press': mayo(
      'Machine',
      'Set the handles near shoulder height. Keep your back supported and press forward, stopping short of locking your elbows.',
      'chest-press/vid-20084687',
    ),
    'Push-up': ace(
      'Floor',
      'Brace in a straight line from head to heels. Lower your chest and press back up with your hips and shoulders moving together.',
      '41/push-up',
    ),
    'Decline push-up': strength(
      'Bench or box',
      'Rest your feet on a stable bench and brace your core. Lower your chest and push up in a straight line from shoulders to heels.',
      'decline-push-up',
    ),
    'Barbell row': ace(
      'Barbell',
      'Hinge at the hips and soften your knees. Keep your back steady as you row toward your navel and lower the bar.',
      '12/bent-over-row',
    ),
    'Dumbbell row': mayo(
      'Dumbbells',
      'Hinge at your hips with your back straight. Row your elbows up without turning your shoulders and lower slowly.',
      'bent-over-row/vid-20084680',
    ),
    'Seated cable row': strength(
      'Cable',
      'Sit tall with knees slightly bent. Row toward your belly, pause, then reach forward without rocking.',
      'seated-row.html',
    ),
    'Dumbbell shrug': strength(
      'Dumbbells',
      'Stand tall with weights at your sides. Lift your shoulders toward your ears, pause, then lower slowly.',
      'dumbbell-shrugs.html',
    ),
    'Back extension': backExtension,
    'Weighted back extension': {
      ...backExtension,
      gear: 'Back extension bench · plate or dumbbell',
      text: 'Anchor your feet and hold the weight close to your chest. Hinge forward, then return to a straight line. Log only the added weight.',
    },
    'Lat pulldown': pulldown,
    'Wide-grip lat pulldown': pulldown,
    'Underhand lat pulldown': pulldown,
    'Pull-up': pull,
    'Wide-grip pull-up': pull,
    'Narrow-grip pull-up': pull,
    'Neutral-grip pull-up': pull,
    'Chin-up': ace(
      'Pull-up bar',
      'Grip the bar with palms toward you. Keep your trunk steady as you pull up and lower yourself.',
      '190/chin-ups',
    ),
    Dip: strength(
      'Parallel bars',
      'Stay upright with your elbows close. Bend your arms to lower through a comfortable range and press back up.',
      'tricep-dip.html',
    ),
    'Dumbbell curl': curl,
    'Seated dumbbell curl': curl,
    'Barbell curl': ace(
      'Barbell',
      'Hold the bar with palms up and elbows near your sides. Curl it up, then lower without swinging.',
      '70/bicep-curl',
    ),
    'Hammer curl': ace(
      'Dumbbells',
      'Keep palms facing in throughout. Bend at the elbows to bring the weights up, then lower under control.',
      '10/hammer-curl',
    ),
    'Dumbbell wrist curl': ace(
      'Dumbbells · bench',
      'Rest your forearms on a bench with palms up and wrists just over the edge. Lower and curl the weights using just your wrists.',
      '30/wrist-curl-flexion',
    ),
    'Reverse dumbbell wrist curl': ace(
      'Dumbbells · bench',
      'Support your forearms on a bench with palms down. Let your wrists bend over the edge, then lift your knuckles slowly.',
      '29/wrist-curl-extension',
    ),
    'Triceps pushdown': pushdown,
    'Rope pushdown': pushdown,
    'V-bar pushdown': pushdown,
    'Single-arm pushdown': pushdown,
    'Reverse-grip pushdown': pushdown,
    'Skull crusher': ace(
      'Bar · bench',
      'Keep your wrists neutral and upper arms upright. Bend your elbows slowly and straighten them under control.',
      '36/lying-barbell-triceps-extensions',
    ),
    'Shoulder press': { ...press, gear: '' },
    'Seated barbell shoulder press': press,
    'Overhead press': press,
    'Machine shoulder press': ace(
      'Machine',
      'Set the handles near shoulder height. Keep your back supported and your elbows slightly forward while pressing up.',
      '186/seated-shoulder-press',
    ),
    'Dumbbell shoulder press': dbPress,
    'Seated dumbbell shoulder press': dbPress,
    'Lateral raise': side,
    'Seated lateral raise': side,
    'Front raise': front,
    'Seated front raise': front,
    Squat: ace(
      'Barbell · rack',
      'Keep your chest up as you bend at the hips and knees. Push through both feet to stand tall.',
      '11/back-squat',
    ),
    'Bodyweight squat': ace(
      'Floor',
      'Brace your trunk and sit back and down. Keep your feet planted as you stand up.',
      '135/bodyweight-squat',
    ),
    'Leg press': legPress,
    'Seated leg press': legPress,
    '45° leg press': legPress,
    'Leg extension': mayo(
      'Machine',
      'Start with bent knees and the pad just above your ankles. Straighten your legs without locking the knees, then lower.',
      'knee-extension/vid-20084686',
    ),
    'Seated leg curl': strength(
      'Machine',
      'Set the roller just above your heels. Keep your hips on the seat as you curl your heels down and back, then ease up.',
      'seated-leg-curl',
    ),
    'Hip adduction': strength(
      'Machine',
      'Sit upright with the pads against your inner thighs. Squeeze your legs together, then let them open slowly.',
      'hip-adduction-machine.html',
    ),
    'Side-lying hip adduction': ace(
      'Floor',
      'Lie on your side with your lower leg slightly forward. Lift that leg a few inches with hips stacked, then lower. Repeat on both sides.',
      '39/side-lying-hip-adduction',
    ),
    'Cable hip adduction': strength(
      'Cable · ankle strap',
      'Stand sideways to a low pulley with the strap on your near ankle. Hold a support and draw that leg across your body. Return slowly and switch sides.',
      'cable-hip-adduction.html',
    ),
    Deadlift: ace(
      'Barbell',
      'Start with the bar near your shins. Press into the floor to stand tall with a steady back, then send your hips back to lower.',
      '6/deadlift',
    ),
    'Romanian deadlift': ace(
      'Barbell',
      'Start standing with soft knees. Hinge at the hips, keeping the bar close, then stand as you feel the hamstrings stretch.',
      '317/romanian-deadlift',
    ),
    'Calf raise': strength(
      'Machine',
      'Set the shoulder pads to your height. Stand on the balls of your feet, raise your heels, then lower with control.',
      'standing-machine-calf-raise',
    ),
    'Dumbbell calf raise': mayo(
      'Dumbbells',
      'Stand tall with the weights at your sides. Rise onto the balls of your feet and lower your heels slowly.',
      'calf-raise/vid-20084681',
    ),
    'Glute bridge': ace(
      'Floor',
      'Lie face up with knees bent. Press your heels down and squeeze your glutes to lift your hips without arching your back.',
      '49/glute-bridge',
    ),
    Crunch: mayo(
      'Floor',
      'Bend your knees and plant your feet. Cross your arms over your chest and lift your shoulders, then lower smoothly.',
      'abdominal-crunch/vid-20084664',
    ),
    'Decline sit-up': strength(
      'Decline bench',
      'Secure your feet and fold your arms across your chest. Curl up toward your knees, then lower slowly to the bench.',
      'decline-situp.html',
    ),
    'Bicycle crunch': ace(
      'Floor',
      'Draw one knee in as you turn the opposite shoulder toward it. Alternate sides slowly with your low back steady.',
      '241/supine-bicycle-crunches',
    ),
    'Bird dog': ace(
      'Floor',
      'Start on hands and knees. Brace, reach one arm and the opposite leg away from you, then reset and switch sides.',
      '14/bird-dog',
    ),
    'Dead bug': ace(
      'Floor',
      'Lie on your back with your knees bent. Move opposite limbs slowly while keeping your lower back steady.',
      '147/supine-dead-bug',
    ),
  }),
)
const equipment = new Map([
  ['smith machine', 'Smith machine'],
  ['cable', 'Cable'],
  ['machine', 'Machine'],
  ['ez-bar', 'EZ-bar'],
  ['trap bar', 'Trap bar'],
  ['dumbbell', 'Dumbbell'],
  ['barbell', 'Barbell'],
  ['bench', 'Bench'],
  ['pull-up', 'Pull-up bar'],
  ['chin-up', 'Pull-up bar'],
  ['ab wheel', 'Ab wheel'],
  ['rings', 'Rings'],
  ['plate', 'Plate'],
  ['t-bar', 'T-bar'],
  ['hanging', 'Pull-up bar'],
  ['weighted dip', 'Parallel bars'],
  ['inverted row', 'Low bar'],
])

export function movementGuide(name: string) {
  const key = name.trim().toLowerCase()
  const def = catalog.find((e) => e.name.toLowerCase() === key)
  const cue = def && cues.get(def.name)
  const findGear = (title: string) =>
    Array.from(equipment).find(([k]) => (' ' + title + ' ').includes(' ' + k + ' '))?.[1]
  let gear = cue?.gear ?? (def && (findGear(key) ?? findGear(def.aliases.join(' '))))
  if (gear === 'Dumbbell' && def?.load === 'each') gear = 'Dumbbells'
  return { cue, area: def?.area, gear }
}

export function liftHistory(log: Log, m: Movement) {
  const body = m.load === 'bodyweight',
    assisted = m.load === 'assisted'
  const visits = completedWorkouts(log.workouts)
    .reverse()
    .sort(newestSession)
    .flatMap((w) => {
      const movements = recordedMovements(w).filter((e) => match(e, m))
      if (!movements.length) return []
      const rows = workingSets(w, m.unit, m)
      const counted = movements.reduce((n, e) => n + (e.unmeasured ?? 0), 0)
      const warmups = movements.reduce((n, e) => n + e.sets.length, 0) - rows.length
      const { volume, reps } = summarize(rows)
      return [{ date: w.date, id: w.id, name: w.name, rows, counted, volume, reps, warmups }]
    })
  // Peak of one work set per day. Keep multiple visits as independent history rows.
  const perDay = new Map<string, { date: string; val: number; reps: number }>()
  for (const visit of visits) {
    for (const row of visit.rows) {
      const value = body ? row.set.reps : row.weight
      const prior = perDay.get(visit.date)
      if (
        !prior ||
        (assisted ? value < prior.val : value > prior.val) ||
        (value === prior.val && row.set.reps > prior.reps)
      )
        perDay.set(visit.date, { date: visit.date, val: value, reps: row.set.reps })
    }
  }
  const points = [...perDay.values()].reverse()
  let best: (typeof points)[number] | undefined
  for (const p of points) {
    if (
      !best ||
      (assisted ? p.val < best.val : p.val > best.val) ||
      (p.val === best.val && p.reps >= best.reps)
    )
      best = p
  }
  const suggestion = best ? progress(log, m) : undefined
  return { visits, points, best, suggestion }
}
