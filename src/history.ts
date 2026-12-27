import type { SetRecord, Side } from './model'

export interface HistoryPoint {
  workoutId: string
  at: number
  /** Лучший подход тренировки. single: без деления на стороны. */
  single?: number
  left?: number
  right?: number
}

export interface Metric {
  id: string
  title: string
  unit: string
  points: HistoryPoint[]
}

type Value = (r: SetRecord) => number | undefined

function points(records: SetRecord[], value: Value): HistoryPoint[] {
  const byWorkout = new Map<string, HistoryPoint>()
  for (const r of records) {
    const v = value(r)
    if (!v) continue
    const p = byWorkout.get(r.workoutId) ?? { workoutId: r.workoutId, at: r.at }
    const key: Side | 'single' = r.side ?? 'single'
    p[key] = Math.max(p[key] ?? 0, v)
    p.at = Math.min(p.at, r.at)
    byWorkout.set(r.workoutId, p)
  }
  return [...byWorkout.values()].sort((a, b) => a.at - b.at)
}

/** Графики упражнения. Подходы с весом и без веса не смешиваются: домашние не выглядят падением веса до нуля. */
export function metrics(records: SetRecord[]): Metric[] {
  const weighted = records.filter((r) => r.weight)
  const free = records.filter((r) => !r.weight)
  const reps: Value = (r) => r.reps
  const time: Value = (r) => r.seconds && r.seconds * (r.holds ?? 1)
  const both = weighted.length > 0 && free.some((r) => r.reps || r.seconds)
  const all: Metric[] = [
    { id: 'weight', title: 'Вес', unit: 'кг', points: points(weighted, (r) => r.weight) },
    { id: 'reps-w', title: both ? 'Повторения с весом' : 'Повторения', unit: '', points: points(weighted, reps) },
    { id: 'reps', title: both ? 'Повторения без веса' : 'Повторения', unit: '', points: points(free, reps) },
    { id: 'time-w', title: both ? 'Время с весом' : 'Время', unit: 'с', points: points(weighted, time) },
    { id: 'time', title: both ? 'Время без веса' : 'Время', unit: 'с', points: points(free, time) },
  ]
  return all.filter((m) => m.points.length)
}

/** Ровные деления шкалы, между которыми помещаются все значения. */
export function scaleTicks(values: number[]): number[] {
  const min = Math.min(...values)
  const max = Math.max(...values)
  const step = [1, 2, 2.5, 5, 10, 20, 25, 50, 100, 200, 500].find((s) => Math.ceil(max / s) - Math.floor(min / s) <= 3) ?? 1000
  let from = Math.floor(min / step)
  let to = Math.ceil(max / step)
  if (from === to) {
    to++
    if (from > 0) from--
  }
  return Array.from({ length: to - from + 1 }, (_, i) => (from + i) * step)
}

/** Недели месяца с понедельника, пустые клетки: undefined. month с нуля. */
export function monthGrid(year: number, month: number): (number | undefined)[] {
  const lead = (new Date(year, month, 1).getDay() + 6) % 7
  const days = new Date(year, month + 1, 0).getDate()
  return [...Array<undefined>(lead).fill(undefined), ...Array.from({ length: days }, (_, i) => i + 1)]
}
