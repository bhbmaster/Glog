import type { ActivityDetails } from './model'

export type ActivityChoice = Pick<ActivityDetails, 'category' | 'mode'> & { name: string }

const cardio = (name: string, ...aliases: string[]) => ({ name, category: 'cardio' as const, aliases })
const sport = (name: string, ...aliases: string[]) => ({ name, category: 'sport' as const, aliases })

// Keep search vocabulary separate from the name recorded in the journal.
const library = [
  cardio('Running', 'run', 'outdoor run', 'road run', '5k', '10k', 'marathon'),
  cardio('Walking', 'walk', 'power walk', 'brisk walk'),
  cardio('Jogging', 'jog'),
  cardio(
    'Stair machine',
    'stare machine',
    'stair climber',
    'stairmaster',
    'stair master',
    'stepper',
    'stairs',
  ),
  cardio('Elliptical', 'eliptical', 'ellipticle', 'elipticle', 'cross trainer'),
  cardio('Cycling', 'bike', 'biking', 'bicycle', 'road bike', 'ride'),
  cardio('Obstacle course', 'ocr', 'mud run', 'obstacle race', 'spartan'),
  cardio('Sprinting', 'sprints', 'sprint intervals', 'track'),
  cardio('Treadmill', 'indoor running', 'indoor walk', 'incline walk', 'tread mill'),
  cardio('Stationary bike', 'exercise bike', 'indoor cycling', 'spin', 'peloton'),
  cardio('Air bike', 'assault bike', 'fan bike'),
  cardio('Mountain biking', 'mountain bike', 'mtb'),
  cardio('Rowing', 'rowing machine', 'rower', 'ergometer', 'indoor row'),
  cardio('Swimming', 'swim', 'pool', 'laps', 'open water'),
  cardio('Hiking', 'hike', 'trekking', 'backpacking'),
  cardio('Rucking', 'weighted walk'),
  cardio('Trail running', 'trail run'),
  cardio('Jump rope', 'skipping rope'),
  cardio('HIIT', 'high intensity intervals', 'tabata'),
  cardio('Dance', 'dancing', 'zumba', 'aerobics'),
  cardio('Cross-country skiing', 'nordic ski', 'xc ski'),
  cardio('Skating', 'roller skating', 'ice skating', 'inline skating'),
  sport('Basketball', 'hoops', 'bball', 'b-ball'),
  sport('Hockey', 'ice hockey'),
  sport('Baseball'),
  sport('Football', 'american football', 'flag football'),
  { ...sport('Sports', 'general sports', 'team'), mode: 'practice' as const },
  sport('Soccer', 'association football', 'futbol'),
  sport('Softball'),
  sport('Volleyball', 'beach volleyball'),
  sport('Tennis'),
  sport('Pickleball', 'pickle ball'),
  sport('Badminton'),
  sport('Table tennis', 'ping pong'),
  sport('Golf'),
  sport('Rugby'),
  sport('Lacrosse'),
  sport('Field hockey'),
  sport('Cricket'),
  sport('Ultimate frisbee', 'ultimate disc'),
  sport('Squash'),
  sport('Racquetball'),
  sport('Boxing', 'sparring', 'heavy bag'),
  sport('Kickboxing', 'muay thai'),
  sport('Martial arts', 'mma', 'karate', 'judo', 'taekwondo'),
  sport('Brazilian jiu-jitsu', 'bjj', 'grappling'),
  sport('Wrestling'),
  sport('Rock climbing', 'bouldering', 'indoor climbing'),
  sport('Skiing', 'downhill ski', 'alpine ski'),
  sport('Snowboarding'),
  sport('Kayaking', 'paddling'),
  sport('Surfing'),
  sport('Gymnastics'),
]

export const activities: ActivityChoice[] = library.map(({ aliases, ...choice }) => choice)
const modes = new Map<string, ActivityChoice['mode']>([
  ['practice', 'practice'],
  ['practise', 'practice'],
  ['drills', 'practice'],
  ['game', 'game'],
  ['match', 'game'],
  ['scrimmage', 'game'],
  ['race', 'race'],
  ['training', 'training'],
])
const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
const terms = library.map(({ name, category, aliases }) =>
  [name, category === 'sport' ? 'sports' : category, ...aliases].map(normalize),
)

export function searchActivities(query: string, category?: ActivityChoice['category']): ActivityChoice[] {
  const tokens = normalize(query).split(' ')
  const mode = modes.get(tokens.find((word) => modes.has(word)) || '')
  const parts = tokens.filter((word) => word && !modes.has(word))
  const focus = parts.join(' ')
  const sportOnly = !focus && (mode === 'practice' || mode === 'game')
  const rows: { item: ActivityChoice; score: number }[] = []
  activities.forEach((item, i) => {
    const keys = terms[i]
    if ((category && item.category !== category) || (sportOnly && item.category !== 'sport')) return
    if (item.mode && mode && item.mode !== mode) return
    const score = !focus
      ? item.mode && item.mode === mode
        ? 4
        : 1
      : keys[0] === focus
        ? 5
        : keys.includes(focus)
          ? 4
          : keys[0].startsWith(focus)
            ? 3
            : keys.some((key) => key.startsWith(focus))
              ? 2
              : parts.every((part) =>
                    keys.some((key) => key.split(' ').some((word) => word.startsWith(part))),
                  )
                ? 1
                : 0
    if (score) rows.push({ item, score })
  })
  return rows.sort((a, b) => b.score - a.score).map(({ item }) => (mode ? { ...item, mode } : item))
}
