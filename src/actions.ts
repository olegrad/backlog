import { db } from './db'
import type { Complex, Place, SetRecord, Step, Timer, Workout } from './model'
import { completedSlots, slotResult, type SlotResult, timeline } from './timer'
import { type Amount, quickRecords, setId } from './workout'
import type { Slot } from './model'

export const activeWorkout = () => db.workouts.where('status').equals('active').first()

/** Начинает тренировку. Если одна уже идёт, вторую не создаёт. */
export const startWorkout = (complex: Complex, place: Place, steps: Step[]) =>
  db.transaction('rw', db.workouts, async () => {
    if (await activeWorkout()) return
    await db.workouts.add({
      id: crypto.randomUUID(),
      name: complex.name,
      complexId: complex.id,
      place,
      start: Date.now(),
      status: 'active',
      steps,
      current: 0,
    })
  })

export const recordSet = (w: Workout, step: number, slot: Slot, amount: Amount, at = Date.now()) => {
  const s = w.steps[step]
  const record: SetRecord = {
    id: setId(w.id, step, slot),
    workoutId: w.id,
    exerciseId: s.exerciseId,
    step,
    set: slot.set,
    at,
    kind: s.plans[s.planIndex].kind,
  }
  if (slot.side) record.side = slot.side
  if (amount.reps) record.reps = amount.reps
  if (amount.seconds) record.seconds = amount.seconds
  if (amount.weight) record.weight = amount.weight
  return db.sets.put(record)
}

export const checkStep = (w: Workout, index: number) =>
  db.transaction('rw', db.sets, async () => {
    const step = w.steps[index]
    const history = await db.sets.where('exerciseId').equals(step.exerciseId).toArray()
    await db.sets.bulkPut(quickRecords(w.id, index, step, history, Date.now()))
  })

export const uncheckStep = (w: Workout, index: number) =>
  db.sets.where('workoutId').equals(w.id).filter((r) => r.step === index).delete()

export const updateStep = (w: Workout, index: number, change: Partial<Step>) =>
  db.workouts.update(w.id, { steps: w.steps.map((s, i) => (i === index ? { ...s, ...change } : s)) })

function timerRecord(w: Workout, timer: Timer, r: SlotResult): SetRecord {
  const record: SetRecord = {
    id: setId(w.id, timer.step, r.slot),
    workoutId: w.id,
    exerciseId: w.steps[timer.step].exerciseId,
    step: timer.step,
    set: r.slot.set,
    at: timer.startedAt + r.endedAt * 1000,
    kind: timer.plan.kind,
    seconds: r.seconds,
  }
  if (r.slot.side) record.side = r.slot.side
  if (r.holds) record.holds = r.holds
  if (timer.plan.weight) record.weight = timer.plan.weight
  return record
}

/**
 * Записывает то, что таймер уже отсчитал. Код подхода постоянный, поэтому повторный вызов не создаёт дублей.
 * Работает и после перезапуска: всё считается от времени старта.
 */
export const settleTimer = (id: string, stop: boolean, now = Date.now()) =>
  db.transaction('rw', db.workouts, db.sets, async () => {
    const w = await db.workouts.get(id)
    const timer = w?.timer
    if (!w || !timer) return
    const elapsed = (now - timer.startedAt) / 1000
    const results = stop
      ? timer.slots.map((_, i) => slotResult(timer, i, elapsed)).filter((r) => r !== undefined)
      : completedSlots(timer, elapsed)
    await db.sets.bulkPut(results.map((r) => timerRecord(w, timer, r)))
    if (stop || elapsed >= timeline(timer).at(-1)!.end) await db.workouts.update(id, { timer: undefined })
  })

export const deleteWorkout = (id: string) =>
  db.transaction('rw', db.workouts, db.sets, async () => {
    await db.sets.where('workoutId').equals(id).delete()
    await db.workouts.delete(id)
  })
