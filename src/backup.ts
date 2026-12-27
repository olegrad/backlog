import type { Complex, Exercise, PainMark, PainScale, Plan, Ref, SetRecord, Workout } from './model'

export const FORMAT = 3

export interface Backup {
  app: 'backlog'
  format: number
  exportedAt: string
  exercises: Exercise[]
  complexes: Complex[]
  workouts: Workout[]
  sets: SetRecord[]
  pain: PainMark[]
  scales: PainScale[]
}

export interface Diff<T> {
  added: T[]
  changed: T[]
  same: number
}

type Json = Record<string, unknown>
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''
const oneOf = (v: unknown, options: string[]) => typeof v === 'string' && options.includes(v)

const PLAN_NUMBERS = ['sets', 'setsMax', 'reps', 'repsMax', 'seconds', 'secondsMax', 'holds', 'weight']

function isPlan(v: unknown): v is Plan {
  return (
    isObject(v) &&
    oneOf(v.kind, ['reps', 'time', 'phases', 'done']) &&
    PLAN_NUMBERS.every((k) => v[k] === undefined || (Number.isFinite(v[k]) && (v[k] as number) >= 0)) &&
    (v.kind !== 'phases' ||
      (Array.isArray(v.phases) &&
        v.phases.length > 0 &&
        v.phases.every((p) => isObject(p) && isText(p.name) && Number.isFinite(p.seconds) && (p.seconds as number) > 0)))
  )
}

const isRef = (v: unknown): v is Ref => isObject(v) && isText(v.exercise) !== isText(v.complex)

function isExercise(v: Json) {
  return (
    isText(v.name) &&
    isText(v.group) &&
    oneOf(v.sides, ['none', 'each', 'choose']) &&
    oneOf(v.status, ['active', 'archive']) &&
    Array.isArray(v.equipment) &&
    v.equipment.every(isText) &&
    Array.isArray(v.plans) &&
    v.plans.length > 0 &&
    v.plans.every(isPlan)
  )
}

function isComplex(v: Json) {
  return (
    isText(v.name) &&
    oneOf(v.status, ['active', 'archive']) &&
    Array.isArray(v.variants) &&
    v.variants.length > 0 &&
    v.variants.every(
      (x) => isObject(x) && oneOf(x.place, ['home', 'gym']) && oneOf(x.type, ['soft', 'strengthening', 'power']),
    ) &&
    Array.isArray(v.items) &&
    v.items.every(
      (i) =>
        isObject(i) &&
        isRef(i.ref) &&
        (i.alt === undefined || isRef(i.alt)) &&
        oneOf(i.part, ['start', 'main', 'end']) &&
        (i.plan === undefined || isPlan(i.plan)) &&
        (i.gymPlan === undefined || isPlan(i.gymPlan)) &&
        (i.onlyIn === undefined || oneOf(i.onlyIn, ['home', 'gym'])),
    )
  )
}

const isTime = (v: unknown): v is number => Number.isFinite(v) && (v as number) > 0

const isWorkout = (v: Json) =>
  isText(v.name) &&
  v.status === 'done' &&
  isTime(v.start) &&
  isTime(v.end) &&
  v.end >= v.start &&
  oneOf(v.place, ['home', 'gym']) &&
  Array.isArray(v.steps) &&
  v.steps.every((s) => isObject(s) && isText(s.exerciseId) && isText(s.name) && Array.isArray(s.plans) && s.plans.every(isPlan))

const isSet = (v: Json) =>
  isText(v.workoutId) &&
  isText(v.exerciseId) &&
  isTime(v.at) &&
  Number.isInteger(v.step) &&
  Number.isInteger(v.set) &&
  oneOf(v.kind, ['reps', 'time', 'phases', 'done']) &&
  ['reps', 'seconds', 'holds', 'weight'].every((k) => v[k] === undefined || isTime(v[k]))

const isScore = (v: unknown) => v === undefined || (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 10)

const isPain = (v: Json) =>
  isText(v.day) &&
  /^\d{4}-\d{2}-\d{2}$/.test(v.day) &&
  oneOf(v.period, ['morning', 'evening']) &&
  v.id === `${v.day}:${v.period as string}` &&
  isTime(v.at) &&
  isScore(v.back) &&
  isScore(v.leg)

const isScale = (v: Json) => oneOf(v.id, ['back', 'leg']) && isText(v.name)

function checkRows(rows: unknown, label: string, isValid: (v: Json) => boolean) {
  if (!Array.isArray(rows)) throw new Error(`В файле нет списка «${label}».`)
  const ids = new Set<string>()
  rows.forEach((row, i) => {
    if (!isObject(row) || !isText(row.id)) throw new Error(`${label}, запись ${i + 1}: нет кода.`)
    if (ids.has(row.id)) throw new Error(`${label}: код «${row.id}» повторяется.`)
    if (!isValid(row)) throw new Error(`${label}: запись «${String(row.name ?? row.id)}» заполнена неверно.`)
    ids.add(row.id)
  })
}

/** Разбирает файл и проверяет его вместе с тем, что уже есть на телефоне. Бросает Error с понятным текстом. */
export function parseBackup(text: string, existing: { exercises: Exercise[]; complexes: Complex[] }): Backup {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('Файл не читается. Нужен файл .json, который сохранило это приложение.')
  }
  if (!isObject(data) || data.app !== 'backlog') throw new Error('Это файл не из Backlog.')
  if (typeof data.format !== 'number' || data.format > FORMAT)
    throw new Error('Файл из более новой версии. Сначала обнови приложение.')

  checkRows(data.exercises, 'Упражнения', isExercise)
  checkRows(data.complexes, 'Комплексы', isComplex)
  // В старых файлах части разделов ещё нет.
  data.workouts ??= []
  data.sets ??= []
  data.pain ??= []
  data.scales ??= []
  checkRows(data.workouts, 'Тренировки', isWorkout)
  checkRows(data.sets, 'Подходы', isSet)
  checkRows(data.pain, 'Отметки боли', isPain)
  checkRows(data.scales, 'Шкалы боли', isScale)
  const backup = data as unknown as Backup
  const workoutIds = new Set(backup.workouts.map((w) => w.id))
  if (backup.sets.some((s) => !workoutIds.has(s.workoutId))) throw new Error('В файле есть подходы без тренировки.')

  const exercises = new Set([...existing.exercises, ...backup.exercises].map((e) => e.id))
  const complexes = new Map([...existing.complexes, ...backup.complexes].map((c) => [c.id, c]))
  const refs = (c: Complex) => c.items.flatMap((i) => (i.alt ? [i.ref, i.alt] : [i.ref]))

  for (const c of backup.complexes) {
    for (const ref of refs(c)) {
      const found = 'exercise' in ref ? exercises.has(ref.exercise) : complexes.has(ref.complex)
      if (!found)
        throw new Error(`Комплекс «${c.name}» ссылается на «${'exercise' in ref ? ref.exercise : ref.complex}», а такой записи нет.`)
    }
  }

  const visit = (id: string, path: string[]) => {
    if (path.includes(id)) throw new Error(`Комплекс «${complexes.get(id)!.name}» вложен сам в себя.`)
    for (const ref of refs(complexes.get(id)!)) if ('complex' in ref) visit(ref.complex, [...path, id])
  }
  backup.complexes.forEach((c) => visit(c.id, []))

  return backup
}

/** JSON с ключами по алфавиту: порядок полей не должен считаться изменением. */
function stable(value: unknown): string {
  return JSON.stringify(value, (_, v) =>
    isObject(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v,
  )
}

export function diff<T extends { id: string }>(current: T[], incoming: T[]): Diff<T> {
  const byId = new Map(current.map((x) => [x.id, stable(x)]))
  const result: Diff<T> = { added: [], changed: [], same: 0 }
  for (const row of incoming) {
    const old = byId.get(row.id)
    if (old === undefined) result.added.push(row)
    else if (old !== stable(row)) result.changed.push(row)
    else result.same++
  }
  return result
}

/** Незаконченная тренировка в копию не входит. */
export function makeBackup(
  data: Pick<Backup, 'exercises' | 'complexes'> & Partial<Pick<Backup, 'workouts' | 'sets' | 'pain' | 'scales'>>,
  now = new Date(),
): Backup {
  const workouts = (data.workouts ?? []).filter((w) => w.status === 'done')
  const ids = new Set(workouts.map((w) => w.id))
  return {
    app: 'backlog',
    format: FORMAT,
    exportedAt: now.toISOString(),
    exercises: data.exercises,
    complexes: data.complexes,
    workouts,
    sets: (data.sets ?? []).filter((s) => ids.has(s.workoutId)),
    pain: data.pain ?? [],
    scales: data.scales ?? [],
  }
}
