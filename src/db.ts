import Dexie, { type EntityTable } from 'dexie'
import type { Complex, Exercise } from './model'

export const db = new Dexie('backlog') as Dexie & {
  exercises: EntityTable<Exercise, 'id'>
  complexes: EntityTable<Complex, 'id'>
}

db.version(1).stores({
  exercises: 'id',
  complexes: 'id',
})
