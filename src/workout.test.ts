import { describe, expect, it } from 'vitest'
import type { Complex, Exercise, Plan, SetRecord, Step, Timer } from './model'
import { completedSlots, cues, slotResult, timeline } from './timer'
import { buildSteps, changeWeight, defaultAmount, openSlots, quickRecords, stepSlots } from './workout'

const ex = (id: string, plan: Plan = { kind: 'reps', reps: 10 }, sides: Exercise['sides'] = 'none'): Exercise => ({
  id, name: id, group: 'g', equipment: [], sides, status: 'active', plans: [plan],
})
const step = (plan: Plan, sides: Exercise['sides'] = 'none', extra = 0): Step => ({
  exerciseId: 'a', name: 'a', sides, plans: [plan], planIndex: 0, extra,
})
const rec = (r: Partial<SetRecord>): SetRecord => ({
  id: '1', workoutId: 'w', exerciseId: 'a', step: 0, set: 0, at: 1, kind: 'reps', ...r,
})
const P1: Plan = { kind: 'phases', sets: 2, phases: [15, 8, 15, 8, 15].map((seconds) => ({ name: 'x', seconds })) }
const run = (s: Step, slots = stepSlots(s), mode: Timer['mode'] = 'timer'): Timer => ({
  startedAt: 0, mode, step: 0, slots, plan: s.plans[0],
})

describe('план тренировки', () => {
  const stretch: Complex = {
    id: 's', name: 's', status: 'active', variants: [{ place: 'home', type: 'soft' }],
    items: [{ ref: { exercise: 'squat' }, part: 'main' }, { ref: { exercise: 'p1' }, part: 'main' }, { ref: { exercise: 'side' }, part: 'main' }],
  }
  const main: Complex = {
    id: 'm', name: 'm', status: 'active', variants: [{ place: 'home', type: 'strengthening' }, { place: 'gym', type: 'power' }],
    items: [
      { ref: { exercise: 'squat' }, part: 'main', gymPlan: { kind: 'reps', reps: 8, weight: 10 } },
      { ref: { exercise: 'p1' }, alt: { complex: 's' }, part: 'end' },
      { ref: { exercise: 'row' }, part: 'end', onlyIn: 'gym' },
    ],
  }
  const lib = {
    exercises: new Map(['squat', 'p1', 'row', 'side'].map((id) => [id, ex(id)])),
    complexes: new Map([['s', stretch], ['m', main]]),
  }
  const ids = (place: 'home' | 'gym', alt: boolean) => buildSteps(main, place, alt, lib).map((s) => s.exerciseId).join()

  it('дома без весов, в зале с весами', () => {
    expect(ids('home', false)).toBe('squat,p1')
    expect(ids('gym', false)).toBe('squat,p1,row')
    expect(buildSteps(main, 'home', false, lib)[0].plans[0].weight).toBeUndefined()
    expect(buildSteps(main, 'gym', false, lib)[0].plans[0].weight).toBe(10)
  })
  it('замена на вложенный комплекс не повторяет упражнение', () => {
    expect(ids('home', true)).toBe('squat,p1,side')
  })
  it('стороны чередуются по подходам, в фазах идут блоками', () => {
    const order = (s: Step) => stepSlots(s).map((x) => `${x.set}${x.side?.[0] ?? ''}`).join()
    expect(order(step({ kind: 'reps', sets: 2, reps: 8 }, 'each'))).toBe('0l,0r,1l,1r')
    expect(order(step(P1, 'each'))).toBe('0l,1l,0r,1r')
    expect(order(step({ kind: 'reps', reps: 8 }, 'none', 1))).toBe('0,1')
  })
  it('записанные подходы закрываются', () => {
    const s = step({ kind: 'reps', sets: 2, reps: 8 }, 'each')
    expect(openSlots(s, [rec({ set: 0, side: 'left' })])[0]).toEqual({ set: 0, side: 'right' })
    expect(openSlots(step({ kind: 'reps' }, 'choose'), [rec({ side: 'right' })])).toEqual([])
  })
})

describe('что подставить в подход', () => {
  const plan: Plan = { kind: 'reps', reps: 12, repsMax: 15, weight: 20 }
  it('без истории берёт план, с историей прошлый результат в границах плана', () => {
    expect(defaultAmount(plan, undefined, [])).toMatchObject({ reps: 12, weight: 20 })
    expect(defaultAmount(plan, undefined, [rec({ reps: 14, weight: 22.5 })])).toMatchObject({ reps: 14, weight: 22.5 })
    expect(defaultAmount(plan, undefined, [rec({ reps: 5, weight: 20 })]).reps).toBe(12)
  })
  it('домашние подходы без веса не сбивают вес для зала', () => {
    const history = [rec({ reps: 12, weight: 25, at: 1 }), rec({ reps: 12, at: 2 })]
    expect(defaultAmount(plan, undefined, history).weight).toBe(25)
    expect(defaultAmount({ kind: 'reps', reps: 12 }, undefined, history).weight).toBeUndefined()
  })
  it('шаг веса', () => {
    expect([changeWeight(8, 1), changeWeight(10, 1), changeWeight(12.5, -1), changeWeight(10, -1), changeWeight(0, -1)]).toEqual([
      9, 12.5, 10, 9, 0,
    ])
  })
})

describe('галочка в списке', () => {
  it('закрывает все подходы обычными значениями и помнит прошлый вес', () => {
    const s = step({ kind: 'reps', sets: 2, reps: 8, repsMax: 10, weight: 8 }, 'each')
    const old = rec({ workoutId: 'old', reps: 9, weight: 10, side: 'left' })
    const made = quickRecords('w', 0, s, [old], 5)
    expect(made).toHaveLength(4)
    expect(made[0]).toMatchObject({ side: 'left', reps: 9, weight: 10, quick: true })
    expect(openSlots(s, made)).toEqual([])
  })
  it('не трогает уже записанное и не выдумывает числа', () => {
    const s = step({ kind: 'reps', sets: 2, reps: 8 })
    expect(quickRecords('w', 0, s, [rec({ set: 0, reps: 5 })], 5).map((r) => r.set)).toEqual([1])
    expect(quickRecords('w', 0, step({ kind: 'reps' }), [], 5)[0].reps).toBeUndefined()
    expect(quickRecords('w', 0, step(P1, 'each'), [], 5).map((r) => r.seconds)).toEqual([61, 61, 61, 61])
  })
})

describe('таймер', () => {
  it('план 40 секунд, остановка на 32-й: записано 32, подготовка не вошла', () => {
    const t = run(step({ kind: 'time', seconds: 40 }))
    expect(slotResult(t, 0, 4)).toBeUndefined()
    expect(slotResult(t, 0, 5 + 32.4)).toMatchObject({ seconds: 32, complete: false })
    expect(slotResult(t, 0, 500)).toMatchObject({ seconds: 40, complete: true, endedAt: 45 })
  })
  it('10 раз по 10 секунд проходит сам', () => {
    const t = run(step({ kind: 'time', seconds: 10, holds: 10 }))
    expect(timeline(t).at(-1)!.end).toBe(5 + 10 * 10 + 9 * 5)
    expect(completedSlots(t, 150)[0]).toMatchObject({ seconds: 10, holds: 10 })
    expect(slotResult(t, 0, 5 + 10 + 5 + 4)).toMatchObject({ holds: 1, seconds: 10, complete: false })
  })
  it('растяжка: 2 круга 15–8–15–8–15 на каждую ногу без касаний', () => {
    const t = run(step(P1, 'each'))
    const work = timeline(t).filter((s) => s.type === 'work').map((s) => s.end - s.start)
    expect(work).toEqual(Array.from({ length: 4 }, () => [15, 8, 15, 8, 15]).flat())
    expect(timeline(t).filter((s) => s.type === 'switch').length).toBe(1)
    expect(timeline(t).at(-1)!.end).toBe(5 + 61 * 4 + 5 + 10 + 5)
    expect(completedSlots(t, 5 + 61)).toHaveLength(1)
    expect(completedSlots(t, 9999).map((r) => r.seconds)).toEqual([61, 61, 61, 61])
  })
  it('секундомер считает дальше плана', () => {
    const t = run(step({ kind: 'time', seconds: 30 }), [{ set: 0 }], 'stopwatch')
    expect(slotResult(t, 0, 5 + 47)).toMatchObject({ seconds: 47, complete: false })
    expect(cues(t).at(-1)).toEqual({ at: 35, sound: 'end' })
  })
  it('сигналы за 3 секунды до конца', () => {
    const at = cues(run(step({ kind: 'time', seconds: 20 }))).filter((c) => c.sound === 'tick').map((c) => c.at)
    expect(at).toEqual([2, 3, 4, 22, 23, 24])
  })
})
