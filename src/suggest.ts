import type { Complex, ComplexType, Exercise, PainMark, Place, SetRecord, Step, Workout } from './model'
import { dayKey } from './pain'
import { plural } from './format'
import { buildSteps, stepPlan } from './workout'

/** Стартовые пороги из ТЗ. */
export const NO_WEIGHT_FROM = 4
export const REST_FROM = 7
export const MORNING_HOURS = 2
export const POWER_REST_HOURS = 48

const HOUR = 3_600_000

export interface DayData {
  exercises: Map<string, Exercise>
  complexes: Map<string, Complex>
  /** Только законченные тренировки. */
  workouts: Workout[]
  sets: SetRecord[]
  /** Отметки боли за сегодня. */
  marks: PainMark[]
}

export interface Conditions {
  now: number
  morning: boolean
  /** Последняя отметка за сегодня, по самой сильной из шкал. */
  pain?: number
  leg?: number
  back?: number
  recentPower: boolean
}

/** Утро: с 3 часов ночи и ещё 2 часа после обычного подъёма. wake: «07:00». */
export function isMorning(now: number, wake: string) {
  const [h, m] = wake.split(':').map(Number)
  const d = new Date(now)
  const minutes = d.getHours() * 60 + d.getMinutes()
  return minutes >= 180 && minutes < h * 60 + m + MORNING_HOURS * 60
}

export function conditions(data: DayData, now: number, wake: string): Conditions {
  const has = (m?: PainMark) => m && (m.back !== undefined || m.leg !== undefined)
  const find = (period: PainMark['period']) => data.marks.find((m) => m.period === period)
  const mark = has(find('evening')) ? find('evening') : find('morning')
  const scores = [mark?.back, mark?.leg].filter((v) => v !== undefined)
  const lastWeight = Math.max(0, ...data.sets.filter((s) => s.weight).map((s) => s.at))
  return {
    now,
    morning: isMorning(now, wake),
    pain: scores.length ? Math.max(...scores) : undefined,
    back: mark?.back,
    leg: mark?.leg,
    recentPower: now - lastWeight < POWER_REST_HOURS * HOUR,
  }
}

/** Почему упражнение сегодня лучше пропустить. */
export function skipReason(step: Step, exercise: Exercise | undefined, c: Conditions): string | undefined {
  if (c.morning && exercise?.skipMorning) return 'Утром лучше пропустить'
  if (!stepPlan(step).weight) return
  if ((c.pain ?? 0) >= NO_WEIGHT_FROM) return `С весом не сегодня: боль ${c.pain}`
  if (c.morning) return 'С весом лучше позже, не с утра'
  if (c.recentPower) return 'Вес был меньше 48 часов назад'
}

const middle = (from?: number, to?: number) => (from === undefined ? undefined : (from + (to ?? from)) / 2)

/** Примерное время упражнения с отдыхом и переходом, пока нет своей истории. */
export function stepSeconds(step: Step): number {
  const plan = stepPlan(step)
  const slots = (plan.sets || 1) * (step.sides === 'each' ? 2 : 1)
  const one =
    plan.kind === 'reps'
      ? (middle(plan.reps, plan.repsMax) ?? 10) * 4 + 20
      : plan.kind === 'time'
        ? (middle(plan.seconds, plan.secondsMax) ?? 30) * (plan.holds || 1) + 15
        : plan.kind === 'phases'
          ? plan.phases!.reduce((sum, p) => sum + p.seconds, 0) + 8
          : 100
  return slots * one + 20
}

/** Обычное время полного комплекса: медиана 5 последних полных выполнений, если их хотя бы 3. */
export function fullMinutes(complex: Complex, place: Place, steps: Step[], data: DayData): number {
  const real = data.workouts
    .filter((w) => w.complexId === complex.id && w.place === place && w.end! - w.start >= 3 * 60_000)
    .filter((w) => new Set(data.sets.filter((s) => s.workoutId === w.id).map((s) => s.step)).size >= w.steps.length * 0.8)
    .sort((a, b) => b.start - a.start)
    .slice(0, 5)
    .map((w) => (w.end! - w.start) / 60_000)
    .sort((a, b) => a - b)
  if (real.length >= 3) return Math.round(real[Math.floor(real.length / 2)])
  return complex.minutes ?? Math.max(1, Math.round(steps.reduce((sum, s) => sum + stepSeconds(s), 0) / 60))
}

export interface PlannedStep {
  step: Step
  skip?: string
}

export interface Plan4Day {
  steps: PlannedStep[]
  /** Время без пропущенных упражнений. */
  minutes: number
}

const kept = (steps: PlannedStep[]) => steps.filter((s) => !s.skip)
const seconds = (steps: PlannedStep[]) => steps.reduce((sum, s) => sum + stepSeconds(s.step), 0)

export const minutesFor = (steps: PlannedStep[], all: PlannedStep[], full: number) =>
  Math.max(1, Math.round((full * seconds(steps)) / (seconds(all) || 1)))

/** План комплекса на сегодня. Если задан предел по времени, лишнее снимается с конца. */
export function planFor(complex: Complex, place: Place, useAlt: boolean, data: DayData, c: Conditions, limit?: number): Plan4Day {
  const steps: PlannedStep[] = buildSteps(complex, place, useAlt, data).map((step) => ({
    step,
    skip: skipReason(step, data.exercises.get(step.exerciseId), c),
  }))
  const full = fullMinutes(complex, place, steps.map((s) => s.step), data)
  const minutes = () => minutesFor(kept(steps), steps, full)
  if (limit) {
    // Сначала то, что и так по желанию, потом с конца.
    const order = steps.toReversed().sort((a, b) => Number(b.step.optional ?? false) - Number(a.step.optional ?? false))
    for (const s of order) {
      if (minutes() <= limit || kept(steps).length <= 1) break
      s.skip ??= 'Не хватит времени'
    }
  }
  return { steps, minutes: minutes() }
}

export interface Suggestion {
  complex: Complex
  place: Place
  minutes: number
  reason: string
  /** Не помещается во время целиком. */
  trimmed: boolean
}

export type Advice = { kind: 'rest' } | { kind: 'none' } | { kind: 'ok'; options: Suggestion[] }

/** Одинаковые ответы и история дают одинаковый результат. */
export function suggest(data: DayData, c: Conditions, place: Place, limit?: number): Advice {
  if ((c.pain ?? 0) >= REST_FROM) return { kind: 'rest' }

  const allowed = (type: ComplexType) => {
    if (c.morning) return type === 'soft'
    return type !== 'power' || ((c.pain ?? 0) < NO_WEIGHT_FROM && !c.recentPower)
  }
  const last = (complex: Complex, at: Place) =>
    Math.max(0, ...data.workouts.filter((w) => w.complexId === complex.id && w.place === at).map((w) => w.start))
  const today = dayKey(c.now)

  const collect = (at: Place, types: (t: ComplexType) => boolean) =>
    [...data.complexes.values()].flatMap((complex) => {
      const variant = complex.variants.find((v) => v.place === at)
      if (complex.status !== 'active' || !variant || !types(variant.type)) return []
      const lastAt = last(complex, at)
      if (lastAt && dayKey(lastAt) === today) return []
      const plan = planFor(complex, at, false, data, c)
      if (!plan.steps.length || kept(plan.steps).length * 2 < plan.steps.length) return []
      return [{ complex, type: variant.type, place: at, lastAt, minutes: plan.minutes, lighter: plan.steps.some((s) => s.skip && stepPlan(s.step).weight) }]
    })

  let found = collect(place, allowed)
  // Для зала сегодня ничего нет: мягкое можно сделать и там.
  const softInstead = !found.length && place === 'gym'
  if (softInstead) found = collect('home', (t) => t === 'soft')
  if (!found.length) return { kind: 'none' }

  const fits = limit ? found.filter((f) => f.minutes <= limit) : found
  const trimmed = !fits.length
  if (trimmed) found = [found.toSorted((a, b) => a.minutes - b.minutes)[0]]
  else found = fits

  const legFirst = c.leg !== undefined && (c.leg >= NO_WEIGHT_FROM || c.leg > (c.back ?? 0))
  const forLeg = (x: Complex) => legFirst && x.painTag === 'нога'
  const sore = (c.pain ?? 0) >= NO_WEIGHT_FROM
  const rank = ({ complex: x, type }: (typeof found)[number]) => {
    if (forLeg(x)) return 0
    // Днём при боли 4–6 сначала всё мягкое, укрепляющее только на замену.
    if (sore && !c.morning) return type === 'soft' ? 1 : 2
    // Утренние комплексы утром идут первыми, а в остальное время последними.
    return Boolean(x.morning) === c.morning ? 1 : 2
  }
  found.sort(
    (a, b) => rank(a) - rank(b) || a.lastAt - b.lastAt || a.complex.name.localeCompare(b.complex.name, 'ru'),
  )

  return {
    kind: 'ok',
    options: found.slice(0, 3).map((f) => {
      const days = Math.round((new Date(c.now).setHours(12) - new Date(f.lastAt).setHours(12)) / (24 * HOUR))
      const why = forLeg(f.complex)
        ? 'Сегодня заметна нога'
        : f.lastAt
          ? `Не делал ${plural(days, 'день', 'дня', 'дней')}`
          : 'Ещё не делал'
      const limitText = c.morning
        ? 'утром только лёгкое'
        : sore && f.type === 'soft'
          ? `боль ${c.pain}, поэтому мягкая`
          : !f.lighter
            ? ''
            : sore
              ? `без весов, боль ${c.pain}`
              : 'без весов, они были меньше 48 часов назад'
      return {
        complex: f.complex,
        place: f.place,
        minutes: f.minutes,
        trimmed,
        reason: [why, softInstead ? 'можно сделать и в зале' : '', limitText].filter(Boolean).join(', '),
      }
    }),
  }
}
