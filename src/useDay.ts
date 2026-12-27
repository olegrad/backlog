import { useLiveQuery } from 'dexie-react-hooks'
import { activeWorkout } from './actions'
import { db } from './db'
import { dayKey } from './pain'
import type { DayData } from './suggest'

export function useDay(now: number) {
  const day = dayKey(now)
  return useLiveQuery(async (): Promise<DayData & { active: Awaited<ReturnType<typeof activeWorkout>> }> => {
    const [exercises, complexes, workouts, sets, marks, active] = await Promise.all([
      db.exercises.toArray(),
      db.complexes.toArray(),
      db.workouts.where('status').equals('done').toArray(),
      db.sets.toArray(),
      db.pain.where('day').equals(day).toArray(),
      activeWorkout(),
    ])
    return {
      exercises: new Map(exercises.map((e) => [e.id, e])),
      complexes: new Map(complexes.map((c) => [c.id, c])),
      workouts,
      sets,
      marks,
      active,
    }
  }, [day])
}
