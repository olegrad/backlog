import type { Exercise } from './model'

export const NO_EQUIPMENT = 'none'

export interface Filter {
  text: string
  group: string
  /** Название инвентаря, NO_EQUIPMENT или пустая строка: любой. */
  equipment: string
}

const normalize = (s: string) => s.toLowerCase().replaceAll('ё', 'е')

export function findExercises(exercises: Exercise[], { text, group, equipment }: Filter): Exercise[] {
  const words = normalize(text).split(/\s+/).filter(Boolean)
  return exercises.filter((e) => {
    const haystack = normalize([e.name, e.hint, e.group, ...e.equipment].join(' '))
    return (
      (!group || e.group === group) &&
      (!equipment || (equipment === NO_EQUIPMENT ? e.equipment.length === 0 : e.equipment.includes(equipment))) &&
      words.every((w) => haystack.includes(w))
    )
  })
}
