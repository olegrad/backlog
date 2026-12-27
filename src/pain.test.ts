import { expect, it } from 'vitest'
import type { PainMark } from './model'
import { addDays, average7, dayKey, LEVELS, markId, painSeries, periodAt } from './pain'

const mark = (day: string, period: PainMark['period'], back?: number): PainMark => ({ id: markId(day, period), day, period, at: 1, back })

it('дни считаются по местному времени', () => {
  expect(dayKey(new Date(2026, 0, 5, 0, 5))).toBe('2026-01-05')
  expect(dayKey(new Date(2026, 0, 5, 23, 55))).toBe('2026-01-05')
  expect(addDays('2026-02-28', 1)).toBe('2026-03-01')
  expect(addDays('2026-03-29', 1)).toBe('2026-03-30')
  expect([periodAt(+new Date(2026, 0, 5, 7)), periodAt(+new Date(2026, 0, 5, 20))]).toEqual(['morning', 'evening'])
})
it('пропуск остаётся пропуском, а не нулём; утро и вечер отдельно', () => {
  const marks = [mark('2026-01-01', 'morning', 4), mark('2026-01-03', 'morning', 0), mark('2026-01-03', 'evening', 6)]
  expect(painSeries(marks, 'back', '2026-01-01', '2026-01-03')).toEqual([
    { day: '2026-01-01', morning: 4, evening: undefined },
    { day: '2026-01-02', morning: undefined, evening: undefined },
    { day: '2026-01-03', morning: 0, evening: 6 },
  ])
  expect(average7(marks, 'back', 'morning', '2026-01-03')).toBe(2)
  expect(average7(marks, 'back', 'morning', '2026-01-08')).toBe(0)
  expect(average7(marks, 'leg', 'morning', '2026-01-03')).toBeUndefined()
})
it('расшифровка есть у каждого балла', () => expect(LEVELS).toHaveLength(11))
