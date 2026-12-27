import Dexie, { type EntityTable } from 'dexie'
import type { Complex, Exercise, SetRecord, Workout } from './model'

export const db = new Dexie('backlog') as Dexie & {
  exercises: EntityTable<Exercise, 'id'>
  complexes: EntityTable<Complex, 'id'>
  workouts: EntityTable<Workout, 'id'>
  sets: EntityTable<SetRecord, 'id'>
}

db.version(1).stores({
  exercises: 'id',
  complexes: 'id',
})

db.version(2).stores({
  workouts: 'id, status, start',
  sets: 'id, workoutId, exerciseId',
})
