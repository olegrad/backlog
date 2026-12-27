import { useSyncExternalStore } from 'react'

const listeners = new Set<() => void>()
const read = (key: string) => localStorage.getItem(`backlog.${key}`) !== 'off'

/** Включено, пока не выключили. */
export type Pref = 'sound' | 'wakeLock' | 'listView'
export const getPref = (key: Pref) => read(key)

export function usePref(key: Pref): [boolean, (on: boolean) => void] {
  const value = useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => read(key),
  )
  return [
    value,
    (on) => {
      localStorage.setItem(`backlog.${key}`, on ? 'on' : 'off')
      listeners.forEach((cb) => cb())
    },
  ]
}

/** Текстовая настройка с запасным значением. */
export function useTextPref(key: 'wake' | 'place', fallback: string): [string, (value: string) => void] {
  const value = useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => localStorage.getItem(`backlog.${key}`) ?? fallback,
  )
  return [
    value,
    (next) => {
      localStorage.setItem(`backlog.${key}`, next)
      listeners.forEach((cb) => cb())
    },
  ]
}
