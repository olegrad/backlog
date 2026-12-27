import { expect, it } from 'vitest'
import { metrics, monthGrid, scaleTicks } from './history'
import type { SetRecord } from './model'

let n = 0
const r = (workoutId: string, at: number, more: Partial<SetRecord>): SetRecord => ({
  id: String(n++), workoutId, exerciseId: 'a', step: 0, set: 0, at, kind: 'reps', ...more,
})

it('домашние подходы без веса не выглядят падением веса до нуля', () => {
  const m = metrics([r('1', 1, { reps: 12, weight: 20 }), r('1', 2, { reps: 10, weight: 22.5 }), r('2', 5, { reps: 15 })])
  expect(m.map((x) => [x.title, x.points.map((p) => p.single)])).toEqual([
    ['Вес', [22.5]],
    ['Повторения с весом', [12]],
    ['Повторения без веса', [15]],
  ])
})
it('стороны идут отдельно, серия удержаний складывается', () => {
  const m = metrics([r('1', 1, { kind: 'time', seconds: 40, side: 'left' }), r('1', 2, { kind: 'time', seconds: 10, holds: 6, side: 'right' })])
  expect(m).toMatchObject([{ title: 'Время', points: [{ left: 40, right: 60 }] }])
})
it('порядок по времени, пустые отметки не рисуются', () => {
  expect(metrics([r('2', 9, { reps: 8 }), r('1', 1, { reps: 7 })])[0].points.map((p) => p.single)).toEqual([7, 8])
  expect(metrics([r('1', 1, { kind: 'done' })])).toEqual([])
})
it('шкала охватывает все значения', () => {
  for (const v of [[20], [20, 22.5], [8, 15], [61, 61], [1, 300], [0.5]]) {
    const t = scaleTicks(v)
    expect(t[0]).toBeLessThanOrEqual(Math.min(...v))
    expect(t.at(-1)).toBeGreaterThanOrEqual(Math.max(...v))
    expect(t.length).toBeGreaterThan(1)
    expect(t.length).toBeLessThan(6)
  }
})
it('календарь начинается с понедельника', () => {
  expect(monthGrid(2026, 11).indexOf(1)).toBe(1) // 1 декабря 2026, вторник
  expect(monthGrid(2026, 1).filter(Boolean)).toHaveLength(28)
  expect(monthGrid(2026, 10).indexOf(1)).toBe(6) // 1 ноября 2026, воскресенье
})
