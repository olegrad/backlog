import { describe, expect, it } from 'vitest'
import type { Complex, ComplexType, Exercise, PainMark, Place, SetRecord, Workout } from './model'
import { conditions, type DayData, fullMinutes, isMorning, planFor, suggest } from './suggest'
import { buildSteps } from './workout'

const ex = (id: string, more: Partial<Exercise> = {}): Exercise => ({
  id, name: id, group: 'g', equipment: [], sides: 'none', status: 'active', plans: [{ kind: 'reps', reps: 10 }], ...more,
})
const cx = (id: string, variants: [Place, ComplexType][], ids: string[], more: Partial<Complex> = {}): Complex => ({
  id, name: id, status: 'active', variants: variants.map(([place, type]) => ({ place, type })),
  items: ids.map((exercise) => ({ ref: { exercise }, part: 'main', ...(exercise.startsWith('w') && { gymPlan: { kind: 'reps', reps: 10, weight: 20 } }) })), ...more,
})
const exercises = ['a', 'b', 'c', 'w1', 'w2'].map((id) => ex(id)).concat(ex('late', { skipMorning: true }), ex('kg', { plans: [{ kind: 'reps', reps: 5, weight: 6 }] }))
const main = cx('main', [['home', 'strengthening'], ['gym', 'power']], ['a', 'w1', 'w2'])
const stretch = cx('stretch', [['home', 'soft']], ['a', 'b', 'late'])
const leg = cx('leg', [['home', 'soft']], ['a', 'b', 'c'], { painTag: 'нога' })
const old = cx('old', [['home', 'soft']], ['a'], { status: 'archive' })

const at = (h: number, m = 0, day = 10) => +new Date(2026, 5, day, h, m)
const mark = (period: PainMark['period'], back?: number, legScore?: number): PainMark => ({ id: period, day: 'x', period, at: 1, back, leg: legScore })
const done = (complexId: string, place: Place, start: number, minutes = 20): Workout => ({
  id: `${complexId}${start}`, name: complexId, complexId, place, start, end: start + minutes * 60_000, status: 'done', current: 0,
  steps: [{ exerciseId: 'a', name: 'a', sides: 'none', plans: [{ kind: 'done' }], planIndex: 0, extra: 0 }],
})
const set = (w: Workout, weight?: number): SetRecord => ({ id: w.id, workoutId: w.id, exerciseId: 'a', step: 0, set: 0, at: w.start, kind: 'reps', weight })
const day = (more: Partial<DayData> = {}, complexes = [main, stretch, leg, old]): DayData => ({
  exercises: new Map(exercises.map((e) => [e.id, e])), complexes: new Map(complexes.map((c) => [c.id, c])), workouts: [], sets: [], marks: [], ...more,
})
const run = (data: DayData, now: number, place: Place = 'home', limit?: number) => suggest(data, conditions(data, now, '07:00'), place, limit)
const ids = (r: ReturnType<typeof suggest>) => (r.kind === 'ok' ? r.options.map((o) => o.complex.id).join() : r.kind)

describe('подбор тренировки', () => {
  it('утро считается от подъёма', () => {
    expect([at(6), at(8, 59), at(9), at(20), at(1)].map((t) => isMorning(t, '07:00'))).toEqual([true, true, false, false, false])
  })
  it('утром только мягкие, днём все; архив не предлагается', () => {
    expect(ids(run(day(), at(8)))).toBe('leg,stretch')
    expect(ids(run(day(), at(12)))).toBe('leg,main,stretch')
  })
  it('боль 5: силового нет; боль 8: отдых', () => {
    expect(ids(run(day(), at(18), 'gym'))).toBe('main')
    expect(ids(run(day({ marks: [mark('morning', 5)] }), at(18), 'gym'))).not.toContain('main')
    expect(ids(run(day({ marks: [mark('morning', 8)] }), at(18)))).toBe('rest')
    expect(ids(run(day({ marks: [mark('morning', 2, 7)] }), at(18)))).toBe('rest')
  })
  it('три ступени: 0–3 всё, 4–6 сначала мягкие, 7–10 отдых', () => {
    // «main» не делали дольше всех, поэтому без боли он первый.
    const workouts = [done('leg', 'home', at(12, 0, 9)), done('stretch', 'home', at(12, 0, 8))]
    const first = (pain: number) => ids(run(day({ workouts, marks: [mark('morning', pain, 0)] }), at(18))).split(',')[0]
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(first)).toEqual([
      'main', 'main', 'main', 'main', 'stretch', 'stretch', 'stretch', 'rest', 'rest', 'rest', 'rest',
    ])
    expect(ids(run(day({ workouts, marks: [mark('morning', 5, 0)] }), at(18)))).toBe('stretch,leg,main')
  })
  it('вечерняя отметка важнее утренней', () => {
    expect(ids(run(day({ marks: [mark('morning', 2), mark('evening', 8)] }), at(18)))).toBe('rest')
    expect(ids(run(day({ marks: [mark('morning', 8), mark('evening', 2)] }), at(18)))).toBe('leg,main,stretch')
  })
  it('48 часов после весов: силового нет, домашняя тренировка без веса не считается', () => {
    const gym = done('main', 'gym', at(18, 0, 9))
    expect(ids(run(day({ workouts: [gym], sets: [set(gym, 20)] }), at(18), 'gym'))).not.toContain('main')
    expect(ids(run(day({ workouts: [gym], sets: [set(gym, 20)] }), at(19, 0, 11), 'gym'))).toBe('main')
    const home = done('main', 'home', at(18, 0, 9))
    expect(ids(run(day({ workouts: [home], sets: [set(home)] }), at(18), 'gym'))).toBe('main')
  })
  it('первым то, что дольше не делали; сделанное сегодня не повторяется, но зал и дом отдельно', () => {
    const workouts = [done('leg', 'home', at(12, 0, 9)), done('stretch', 'home', at(12, 0, 5)), done('main', 'home', at(10))]
    expect(ids(run(day({ workouts }), at(18)))).toBe('stretch,leg')
    expect(ids(run(day({ workouts }), at(18), 'gym'))).toBe('main')
  })
  it('заметна нога: первым комплекс для ноги', () => {
    const workouts = [done('leg', 'home', at(12, 0, 9))]
    expect(ids(run(day({ workouts }), at(18)))).toBe('main,stretch,leg')
    expect(ids(run(day({ workouts, marks: [mark('morning', 1, 3)] }), at(18)))).toBe('leg,main,stretch')
    expect(ids(run(day({ workouts, marks: [mark('morning', 3, 1)] }), at(18)))).toBe('main,stretch,leg')
  })
  it('утренний комплекс утром первый, вечером последний', () => {
    const list = [main, stretch, leg, cx('z', [['home', 'soft']], ['a'], { morning: true })]
    expect(ids(run(day({}, list), at(8)))).toBe('z,leg,stretch')
    expect(ids(run(day({}, list), at(18)))).toBe('leg,main,stretch')
  })
  it('не помещается по времени: самый короткий с пометкой', () => {
    const list = [cx('long', [['home', 'soft']], ['a'], { minutes: 40 }), cx('mid', [['home', 'soft']], ['a', 'b', 'c'], { minutes: 25 })]
    expect(ids(run(day({}, list), at(18), 'home', 30))).toBe('mid')
    const r = run(day({}, list), at(18), 'home', 10)
    expect(r.kind === 'ok' && r.options[0]).toMatchObject({ complex: { id: 'mid' }, trimmed: true })
  })
})

describe('план на сегодня', () => {
  const skips = (complex: Complex, place: Place, data: DayData, now: number, limit?: number) =>
    planFor(complex, place, false, data, conditions(data, now, '07:00'), limit).steps.filter((s) => s.skip).map((s) => s.step.exerciseId).join()
  it('снимает веса при боли и утром, вечернее упражнение утром', () => {
    expect(skips(main, 'gym', day(), at(18))).toBe('')
    expect(skips(main, 'gym', day({ marks: [mark('morning', 4)] }), at(18))).toBe('w1,w2')
    expect(skips(main, 'gym', day(), at(8))).toBe('w1,w2')
    expect(skips(stretch, 'home', day(), at(8))).toBe('late')
    expect(skips(stretch, 'home', day(), at(18))).toBe('')
  })
  it('по времени снимает с конца', () => {
    const c = cx('mid', [['home', 'soft']], ['a', 'b', 'c'], { minutes: 30 })
    expect(skips(c, 'home', day({}, [c]), at(18), 20)).toBe('c')
    expect(skips(c, 'home', day({}, [c]), at(18), 1)).toBe('b,c')
  })
  it('обычное время: медиана трёх и более полных тренировок, пробные не считаются', () => {
    const workouts = [done('leg', 'home', at(9, 0, 1), 30), done('leg', 'home', at(9, 0, 2), 20), done('leg', 'home', at(9, 0, 3), 26), done('leg', 'home', at(9, 0, 4), 1)]
    const data = day({ workouts, sets: workouts.map((w) => set(w)) })
    expect(fullMinutes(leg, 'home', buildSteps(leg, 'home', false, data), data)).toBe(26)
  })
})
