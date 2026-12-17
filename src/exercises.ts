import type { Load } from './model'

const byLoad: Record<Load, string[]> = {
  total: [
    'Bench press',
    'Squat',
    'Deadlift',
    'Barbell row',
    'Shoulder press',
    'Lat pulldown',
    'Incline bench press',
    'Close-grip bench press',
    'Chest press',
    'Cable fly',
    'Pec deck',
    'Overhead press',
    'Face pull',
    'Seated cable row',
    'T-bar row',
    'Barbell curl',
    'Cable curl',
    'Triceps pushdown',
    'Skull crusher',
    'Front squat',
    'Goblet squat',
    'Leg press',
    'Hack squat',
    'Leg extension',
    'Leg curl',
    'Romanian deadlift',
    'Trap bar deadlift',
    'Hip thrust',
    'Calf raise',
    'Cable crunch',
  ],
  each: [
    'Dumbbell bench press',
    'Dumbbell floor press',
    'Incline dumbbell press',
    'Dumbbell fly',
    'Dumbbell shoulder press',
    'Lateral raise',
    'Dumbbell row',
    'Dumbbell curl',
    'Hammer curl',
    'Dumbbell squat',
    'Dumbbell Romanian deadlift',
    'Dumbbell calf raise',
    'Dumbbell lunge',
    'Dumbbell reverse fly',
    'Dumbbell shrug',
  ],
  bodyweight: [
    'Push-up',
    'Pull-up',
    'Chin-up',
    'Dip',
    'Bodyweight squat',
    'Reverse lunge',
    'Split squat',
    'Pike push-up',
    'Glute bridge',
    'Dead bug',
    'Bird dog',
    'Crunch',
    'Prone Y raise',
    'Bodyweight calf raise',
    'Incline push-up',
  ],
  added: ['Weighted pull-up', 'Weighted dip'],
  assisted: ['Assisted pull-up', 'Assisted dip'],
}

export const names: string[] = Object.values(byLoad).flat()

export function loadFor(name: string): Load {
  const key = name.toLowerCase().trim()
  return (
    (Object.keys(byLoad) as Load[]).find((load) => byLoad[load].some((n) => n.toLowerCase() === key)) ??
    'total'
  )
}
