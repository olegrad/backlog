import { describe, expect, it } from 'vitest'
import { addItems, canNest, cleanPlan, fromRows, moveRow, toRows, usedIn } from './edit'
import type { Complex, ComplexItem } from './model'

const item = (exercise: string, part: ComplexItem['part'] = 'main'): ComplexItem => ({ ref: { exercise }, part })
const names = (items: ComplexItem[]) => items.map((i) => `${i.part[0]}:${'exercise' in i.ref ? i.ref.exercise : ''}`).join()

describe('план', () => {
  it('убирает лишнее от другого вида и чинит диапазон', () => {
    expect(cleanPlan({ kind: 'reps', sets: 2, reps: 12, repsMax: 8, seconds: 30, holds: 3 })).toEqual({ kind: 'reps', sets: 2, reps: 8, repsMax: 12 })
    expect(cleanPlan({ kind: 'reps', reps: 10, repsMax: 10, weight: 0 })).toEqual({ kind: 'reps', sets: 1, reps: 10 })
    expect(cleanPlan({ kind: 'time', seconds: 20, secondsMax: 30, holds: 6 })).toEqual({ kind: 'time', sets: 1, seconds: 20, holds: 6 })
    expect(cleanPlan({ kind: 'done', sets: 3, weight: 5 })).toEqual({ kind: 'done' })
  })
  it('фазы без секунд не принимаются', () => {
    expect(cleanPlan({ kind: 'phases', phases: [{ name: 'x', seconds: 0 }] })).toBeUndefined()
    expect(cleanPlan({ kind: 'phases', sets: 2, phases: [{ name: ' ', seconds: 15 }] })).toEqual({ kind: 'phases', sets: 2, phases: [{ name: 'Держать', seconds: 15 }] })
  })
})

describe('порядок в комплексе', () => {
  const items = [item('a', 'start'), item('b'), item('c'), item('d', 'end')]
  it('туда и обратно без изменений', () => expect(fromRows(toRows(items))).toEqual(items))
  it('перенос через заголовок меняет часть', () => {
    const rows = toRows(items) // [Начало, a, Основа, b, c, Конец, d]
    expect(names(fromRows(moveRow(rows, 3, 2)))).toBe('s:a,s:b,m:c,e:d')
    expect(names(fromRows(moveRow(rows, 6, 0)))).toBe('s:d,s:a,m:b,m:c')
    expect(moveRow(rows, 2, 4)).toBe(rows)
  })
  it('новое попадает в конец основы', () => expect(names(fromRows(addItems(toRows(items), [item('x')])))).toBe('s:a,m:b,m:c,m:x,e:d'))
})

it('комплекс нельзя вложить в самого себя, даже через другой', () => {
  const cx = (id: string, ...inner: string[]): Complex => ({
    id, name: id, status: 'active', variants: [], items: inner.map((complex) => ({ ref: { complex }, part: 'main' })),
  })
  const all = new Map([cx('a', 'b'), cx('b'), cx('c')].map((c) => [c.id, c]))
  expect([canNest('a', 'a', all), canNest('a', 'b', all), canNest('b', 'a', all), canNest('c', 'a', all)]).toEqual([false, false, true, true])
  expect(usedIn('complex', 'b', all.values()).map((c) => c.id)).toEqual(['a'])
})
