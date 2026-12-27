import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { diff, makeBackup, parseBackup } from './backup'
import { planText, plural } from './format'
import type { Complex, Exercise } from './model'

const none = { exercises: [], complexes: [] }
const ex = (id: string): Exercise => ({
  id, name: `Упражнение ${id}`, group: 'Тест', sides: 'none', equipment: [], status: 'active',
  plans: [{ kind: 'reps', sets: 2, reps: 10 }],
})
const cx = (id: string, ...items: Complex['items'][number]['ref'][]): Complex => ({
  id, name: `Комплекс ${id}`, status: 'active', variants: [{ place: 'home', type: 'soft' }],
  items: items.map((ref) => ({ ref, part: 'main' })),
})
const text = (e: Exercise[], c: Complex[]) => JSON.stringify(makeBackup({ exercises: e, complexes: c }))

describe('импорт', () => {
  it('экспорт и импорт возвращают те же данные', () => {
    const e = [ex('a')], c = [cx('x', { exercise: 'a' }), cx('y', { complex: 'x' })]
    const back = parseBackup(text(e, c), none)
    expect(back.exercises).toEqual(e)
    expect(back.complexes).toEqual(c)
  })
  it('история входит в копию, незаконченная тренировка нет', () => {
    const w = (id: string, status: 'done' | 'active') =>
      ({ id, name: 'т', place: 'home', start: 1000, end: 2000, status, steps: [], current: 0 }) as const
    const set = (workoutId: string) => ({ id: workoutId + 's', workoutId, exerciseId: 'a', step: 0, set: 0, at: 1500, kind: 'reps', reps: 8 }) as const
    const file = makeBackup({
      exercises: [ex('a')], complexes: [], workouts: [w('1', 'done'), w('2', 'active')].map((x) => ({ ...x, steps: [] })), sets: [set('1'), set('2')],
    })
    const back = parseBackup(JSON.stringify(file), none)
    expect(back.workouts.map((x) => x.id)).toEqual(['1'])
    expect(back.sets).toEqual([set('1')])
  })
  it('отметки боли входят в копию, неверный балл отклоняется', () => {
    const mark = { id: '2026-01-02:morning', day: '2026-01-02', period: 'morning', at: 1000, back: 0, leg: 10 } as const
    const file = (back: number) =>
      JSON.stringify(makeBackup({ exercises: [], complexes: [], pain: [{ ...mark, back }], scales: [{ id: 'leg', name: 'Моя' }] }))
    expect(parseBackup(file(0), none)).toMatchObject({ pain: [mark], scales: [{ id: 'leg', name: 'Моя' }] })
    expect(() => parseBackup(file(11), none)).toThrow(/заполнена неверно/)
  })
  it('читает файл первого формата без истории', () => {
    const { workouts, sets, pain, scales, ...old } = makeBackup({ exercises: [ex('a')], complexes: [] })
    expect([workouts, sets, pain, scales]).toEqual([[], [], [], []])
    expect(parseBackup(JSON.stringify({ ...old, format: 1 }), none).workouts).toEqual([])
  })
  it('повторный импорт ничего не меняет, даже при другом порядке полей', () => {
    const a = ex('a')
    const shuffled = Object.fromEntries(Object.entries(a).reverse()) as unknown as Exercise
    expect(diff([a], [shuffled])).toEqual({ added: [], changed: [], same: 1 })
  })
  it('видит новое и изменённое', () => {
    const d = diff([ex('a')], [{ ...ex('a'), name: 'Другое' }, ex('b')])
    expect([d.added.length, d.changed.length, d.same]).toEqual([1, 1, 0])
  })
  it('ссылка на запись, которая уже есть на телефоне, допустима', () => {
    expect(() => parseBackup(text([], [cx('x', { exercise: 'a' })]), { exercises: [ex('a')], complexes: [] })).not.toThrow()
  })
  it.each([
    ['не JSON', '{', /не читается/],
    ['чужой файл', '{"a":1}', /не из Backlog/],
    ['новый формат', JSON.stringify({ ...makeBackup({ exercises: [], complexes: [] }), format: 99 }), /более новой/],
    ['повтор кода', text([ex('a'), ex('a')], []), /повторяется/],
    ['битая ссылка', text([], [cx('x', { exercise: 'нет' })]), /такой записи нет/],
    ['вложен сам в себя', text([], [cx('x', { complex: 'y' }), cx('y', { complex: 'x' })]), /сам в себя/],
    ['неверный план', text([{ ...ex('a'), plans: [{ kind: 'reps', reps: -1 }] }], []), /заполнена неверно/],
  ])('отклоняет: %s', (_, file, message) => {
    expect(() => parseBackup(file, none)).toThrow(message)
  })
})

it('текст плана', () => {
  expect(planText({ kind: 'reps', sets: 2, reps: 8, repsMax: 10, weight: 8 }, 'each')).toBe('2 × 8–10 на сторону, 8 кг')
  expect(planText({ kind: 'time', holds: 6, seconds: 20 }, 'each')).toBe('6 раз по 20 с на сторону')
  expect(planText({ kind: 'reps' })).toBe('план не задан')
  expect([1, 3, 11, 89].map((n) => plural(n, 'упражнение', 'упражнения', 'упражнений'))).toEqual([
    '1 упражнение', '3 упражнения', '11 упражнений', '89 упражнений',
  ])
})

/** Личный файл базы в репозитории не хранится. Проверка: BASE_FILE=путь npm test */
const file = process.env.BASE_FILE
it.skipIf(!file)('файл базы проходит проверку', () => {
  const b = parseBackup(readFileSync(file!, 'utf8'), none)
  expect(b.exercises.length).toBe(89)
  expect(b.complexes.length).toBeGreaterThanOrEqual(8)
})
