import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import { DEFAULT_SCALES } from './pain'

export function usePainScales() {
  const saved = useLiveQuery(() => db.scales.toArray())
  return DEFAULT_SCALES.map((s) => saved?.find((x) => x.id === s.id) ?? s)
}
