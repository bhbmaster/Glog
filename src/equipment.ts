// These labels are also the values saved in gym profiles.
const groups = [
  {
    name: 'Free weights',
    items: ['Dumbbells', 'Barbell', 'Rack', 'Kettlebell', 'Weight plates', 'EZ bar', 'Trap bar'],
  },
  {
    name: 'Benches & supports',
    items: ['Flat bench', 'Incline bench', 'Decline bench', 'Preacher bench', 'Box', 'Back extension'],
  },
  {
    name: 'Bodyweight gear',
    items: ['Pull-up bar', 'Dip bars', 'Rings', 'Ab wheel', 'Weighted vest'],
  },
  {
    name: 'Cables & stations',
    items: ['Cable machine', 'Smith machine', 'Lat pulldown', 'T-bar station', 'Assisted dip & pull-up'],
  },
  {
    name: 'Upper body machines',
    items: [
      'Chest press',
      'Incline chest press',
      'Shoulder press',
      'Machine row',
      'Pec deck',
      'Reverse pec deck',
      'Biceps curl',
      'Triceps extension',
      'Machine dip',
      'Lateral raise',
      'Front raise',
      'Ab crunch',
    ],
  },
  {
    name: 'Lower body machines',
    items: [
      'Leg press',
      '45° leg press',
      'Vertical leg press',
      'Hack squat',
      'Leg curl',
      'Lying leg curl',
      'Leg extension',
      'Hip abduction',
      'Hip adduction',
      'Calf raise',
      'Seated calf raise',
    ],
  },
] as const

type Gear = (typeof groups)[number]['items'][number]
export const equipmentGroups = groups.map(({ name, items }) => ({ name, items: [...items] as string[] }))

export function presetGear(preset: string): string[] {
  switch (preset) {
    case 'Full gym':
      return equipmentGroups.flatMap((group) => group.items)
    case 'Home gym':
      return ['Dumbbells', 'Flat bench', 'Incline bench', 'Pull-up bar', 'Barbell', 'Rack']
    case 'Dumbbells':
      return ['Dumbbells']
    default:
      return []
  }
}

// Each row lists a complete setup. A second row for a lift is an alternative.
// Only explicitly listed floor movements are available with an empty checklist.
const key = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, ' ')
const setups = new Map<string, Gear[][]>()
function requires(gear: Gear[], ...names: string[]) {
  for (const name of names) {
    const id = key(name)
    setups.set(id, [...(setups.get(id) ?? []), gear])
  }
}

requires(
  [],
  'Push-up',
  'Diamond push-up',
  'Pike push-up',
  'Bodyweight squat',
  'Reverse lunge',
  'Split squat',
  'Glute bridge',
  'Side-lying hip adduction',
  'Bodyweight calf raise',
  'Prone Y raise',
  'Dead bug',
  'Crunch',
  'Sit-up',
  'Bicycle crunch',
  'Oblique crunch',
  'Reverse crunch',
  'Russian twist',
  'Lying leg raise',
  'Bird dog',
)
requires(
  ['Dumbbells'],
  'Dumbbell floor press',
  'Dumbbell row',
  'Goblet squat',
  'Dumbbell squat',
  'Dumbbell Romanian deadlift',
  'Dumbbell shoulder press',
  'Dumbbell curl',
  'Hammer curl',
  'Overhead dumbbell triceps extension',
  'Single-arm dumbbell triceps extension',
  'Dumbbell reverse fly',
  'Dumbbell upright row',
  'Lateral raise',
  'Front raise',
  'Dumbbell shrug',
  'Dumbbell lunge',
  'Dumbbell reverse lunge',
  'Dumbbell calf raise',
)
requires(['Kettlebell'], 'Goblet squat')
requires(['Weight plates'], 'Plate front raise', 'Weighted crunch', 'Weighted sit-up')
requires(
  ['Barbell'],
  'Barbell row',
  'Barbell shrug',
  'Barbell curl',
  'Reverse curl',
  'Barbell front raise',
  'Upright row',
  'Deadlift',
  'Sumo deadlift',
  'Romanian deadlift',
)
requires(['Barbell', 'Rack'], 'Squat', 'Front squat', 'Shoulder press', 'Overhead press', 'Inverted row')
requires(['Barbell', 'Rack', 'Box'], 'Box squat')
requires(
  ['Barbell', 'Rack', 'Flat bench'],
  'Bench press',
  'Close-grip bench press',
  'Seated barbell shoulder press',
)
requires(['Barbell', 'Rack', 'Incline bench'], 'Incline bench press')
requires(['Barbell', 'Rack', 'Decline bench'], 'Decline bench press')
requires(['Barbell', 'Flat bench'], 'Hip thrust', 'Skull crusher')
requires(['Barbell', 'Incline bench'], 'Spider curl')
requires(['Barbell', 'Preacher bench'], 'Preacher curl')
requires(['EZ bar'], 'EZ-bar curl')
requires(['EZ bar', 'Flat bench'], 'Skull crusher')
requires(['EZ bar', 'Preacher bench'], 'Preacher curl')
requires(['Trap bar'], 'Trap bar deadlift')

for (const support of ['Flat bench', 'Box'] as const) {
  requires([support], 'Bench dip', 'Incline push-up', 'Decline push-up', 'Bulgarian split squat')
  requires([support, 'Dumbbells'], 'Dumbbell Bulgarian split squat')
}
requires(
  ['Dumbbells', 'Flat bench'],
  'Dumbbell bench press',
  'Seated dumbbell curl',
  'Dumbbell wrist curl',
  'Reverse dumbbell wrist curl',
  'Concentration curl',
  'Dumbbell skull crusher',
  'Dumbbell kickback',
  'Single-arm dumbbell row',
  'Dumbbell fly',
  'Seated dumbbell shoulder press',
  'Arnold press',
  'Seated lateral raise',
  'Seated front raise',
)
requires(
  ['Dumbbells', 'Incline bench'],
  'Incline dumbbell curl',
  'Incline dumbbell press',
  'Incline dumbbell fly',
  'Chest-supported dumbbell row',
  'Incline lateral raise',
  'Incline front raise',
)
requires(['Dumbbells', 'Preacher bench'], 'Dumbbell preacher curl')
requires(['Dumbbells', 'Decline bench'], 'Decline dumbbell press')
requires(['Decline bench'], 'Decline crunch', 'Decline sit-up', 'Decline bicycle crunch')
requires(['Back extension'], 'Back extension')
requires(['Back extension', 'Weight plates'], 'Weighted back extension')
requires(['Back extension', 'Dumbbells'], 'Weighted back extension')
requires(['Ab wheel'], 'Ab wheel rollout')
requires(
  ['Pull-up bar'],
  'Pull-up',
  'Wide-grip pull-up',
  'Narrow-grip pull-up',
  'Neutral-grip pull-up',
  'Chin-up',
  'Hanging leg raise',
  'Hanging knee raise',
)
requires(['Pull-up bar', 'Weighted vest'], 'Weighted pull-up', 'Weighted chin-up')
requires(['Dip bars'], 'Dip')
requires(['Dip bars', 'Weighted vest'], 'Weighted dip')
requires(['Rings'], 'Ring dip', 'Inverted row')

requires(
  ['Cable machine'],
  'Cable curl',
  'Rope hammer curl',
  'Single-arm cable curl',
  'Triceps pushdown',
  'Rope pushdown',
  'V-bar pushdown',
  'Reverse-grip pushdown',
  'Single-arm pushdown',
  'Overhead cable triceps extension',
  'Cable kickback',
  'Straight-arm pulldown',
  'Seated cable row',
  'Cable fly',
  'Cable lateral raise',
  'Cable front raise',
  'Cable upright row',
  'Face pull',
  'Cable crunch',
  'Cable hip adduction',
)
requires(['Smith machine'], 'Smith machine squat', 'Inverted row')
requires(['Smith machine', 'Flat bench'], 'Smith machine bench press', 'Smith machine shoulder press')
requires(
  ['Lat pulldown'],
  'Lat pulldown',
  'Wide-grip lat pulldown',
  'Close-grip lat pulldown',
  'Neutral-grip lat pulldown',
  'Underhand lat pulldown',
)
requires(['T-bar station'], 'T-bar row')
requires(['Assisted dip & pull-up'], 'Assisted dip', 'Assisted pull-up', 'Assisted chin-up')
requires(['Chest press'], 'Chest press')
requires(['Incline chest press'], 'Incline chest press')
requires(['Shoulder press'], 'Machine shoulder press')
requires(['Machine row'], 'Machine row')
requires(['Pec deck'], 'Pec deck')
requires(['Reverse pec deck'], 'Reverse pec deck')
requires(['Biceps curl'], 'Machine biceps curl', 'Machine preacher curl')
requires(['Triceps extension'], 'Machine triceps extension')
requires(['Machine dip'], 'Machine dip')
requires(['Lateral raise'], 'Machine lateral raise')
requires(['Front raise'], 'Machine front raise')
requires(['Ab crunch'], 'Machine crunch')
requires(['Leg press'], 'Leg press', 'Seated leg press', 'Single-leg press')
requires(['45° leg press'], '45° leg press', 'Single-leg press')
requires(['Vertical leg press'], 'Vertical leg press')
requires(['Hack squat'], 'Hack squat')
requires(['Leg curl'], 'Leg curl', 'Seated leg curl')
requires(['Lying leg curl'], 'Lying leg curl')
requires(['Leg extension'], 'Leg extension')
requires(['Hip abduction'], 'Hip abduction')
requires(['Hip adduction'], 'Hip adduction')
requires(['Calf raise'], 'Calf raise')
requires(['Seated calf raise'], 'Seated calf raise')

export function availableAt(name: string, gear: string[]): boolean {
  return setups.get(key(name))?.some((setup) => setup.every((item) => gear.includes(item))) ?? false
}
