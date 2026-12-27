import { useState } from 'react'
import { db } from './db'
import { ExerciseFilters } from './ExerciseFilters'
import { planText, plural } from './format'
import type { LibraryData } from './Library'
import type { Complex, Ref } from './model'
import { type Filter, findExercises } from './search'

interface Props {
  data: LibraryData
  nestable: Complex[]
  onAdd: (refs: Ref[]) => void
  onCancel: () => void
}

/** Выбор галочками. Порядок добавления совпадает с порядком касаний. */
export function Picker({ data, nestable, onAdd, onCancel }: Props) {
  const [filter, setFilter] = useState<Filter>({ text: '', group: '', equipment: '' })
  const [chosen, setChosen] = useState<string[]>([])
  const exercises = [...data.exercises.values()].filter((e) => e.status === 'active')
  const found = findExercises(exercises, filter)
  const text = filter.text.trim()
  const plain = !filter.group && !filter.equipment
  const complexes = plain ? nestable.filter((c) => c.name.toLowerCase().includes(text.toLowerCase())) : []

  const toggle = (key: string) => setChosen((c) => (c.includes(key) ? c.filter((x) => x !== key) : [...c, key]))
  const row = (key: string, name: string, details: string) => (
    <li key={key}>
      <button className="pick" role="checkbox" aria-checked={chosen.includes(key)} onClick={() => toggle(key)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="m5 12.5 4.5 4.5L19 7.5" />
        </svg>
        <span>
          {name}
          <small>{details}</small>
        </span>
      </button>
    </li>
  )

  const create = async () => {
    const id = crypto.randomUUID()
    await db.exercises.add({
      id,
      name: text,
      group: 'Мои упражнения',
      sides: 'none',
      plans: [{ kind: 'reps', sets: 1 }],
      equipment: [],
      status: 'active',
      clarify: 'сколько подходов и повторений',
    })
    toggle(`e:${id}`)
  }

  return (
    <main className="workout">
      <h1 className="long">Что добавить</h1>
      <ExerciseFilters exercises={exercises} filter={filter} onFilter={setFilter} count={found.length} />
      {text && !exercises.some((e) => e.name.toLowerCase() === text.toLowerCase()) && (
        <button className="link" onClick={create}>
          Создать упражнение «{text}»
        </button>
      )}
      {found.length > 0 && (
        <ul className="card">{found.map((e) => row(`e:${e.id}`, e.name, e.plans.map((p) => planText(p, e.sides)).join(' или ')))}</ul>
      )}
      {complexes.length > 0 && (
        <>
          <h2>Комплексы целиком</h2>
          <ul className="card">{complexes.map((c) => row(`c:${c.id}`, c.name, plural(c.items.length, 'пункт', 'пункта', 'пунктов')))}</ul>
        </>
      )}
      <div className="bar">
        <button className="secondary" onClick={onCancel}>
          Отмена
        </button>
        <button
          className="primary"
          disabled={!chosen.length}
          onClick={() => onAdd(chosen.map((k) => (k.startsWith('c:') ? { complex: k.slice(2) } : { exercise: k.slice(2) })))}
        >
          {chosen.length ? `Добавить ${chosen.length}` : 'Добавить'}
        </button>
      </div>
    </main>
  )
}
