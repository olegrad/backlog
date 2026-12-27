import { useLiveQuery } from 'dexie-react-hooks'
import { useLayoutEffect, useState } from 'react'
import { ComplexScreen } from './ComplexScreen'
import { db } from './db'
import { ExerciseFilters } from './ExerciseFilters'
import { ExerciseScreen } from './ExerciseScreen'
import { planText, plural, variantsText } from './format'
import type { Complex, Exercise } from './model'
import { href, useRoute } from './route'
import { type Filter, findExercises } from './search'

export interface LibraryData {
  exercises: Map<string, Exercise>
  complexes: Map<string, Complex>
}

/** Где остановились в списке. Живёт вне компонента, чтобы пережить уход в правку и обратно. */
const memory = {
  section: 'complexes' as 'complexes' | 'exercises',
  filter: { text: '', group: '', equipment: '' } as Filter,
  scroll: 0,
}

export function Library() {
  const [, kind, id] = useRoute()
  const [section, setSection] = useState(memory.section)
  const [filter, setFilter] = useState(memory.filter)
  memory.section = section
  memory.filter = filter
  const data = useLiveQuery(async (): Promise<LibraryData> => {
    const [exercises, complexes] = await Promise.all([db.exercises.toArray(), db.complexes.toArray()])
    const collator = new Intl.Collator('ru', { numeric: true })
    exercises.sort((a, b) => collator.compare(a.id, b.id))
    return {
      exercises: new Map(exercises.map((e) => [e.id, e])),
      complexes: new Map(complexes.map((c) => [c.id, c])),
    }
  })

  // Карточка открывается сверху, а список возвращается туда, где его оставили.
  useLayoutEffect(() => {
    if (!data) return
    window.scrollTo(0, id ? 0 : memory.scroll)
    if (id) return
    const save = () => (memory.scroll = window.scrollY)
    window.addEventListener('scroll', save, { passive: true })
    return () => window.removeEventListener('scroll', save)
  }, [id, !data])

  if (!data) return null
  const exercise = kind === 'exercise' ? data.exercises.get(id) : undefined
  const complex = kind === 'complex' ? data.complexes.get(id) : undefined
  if (exercise) return <ExerciseScreen exercise={exercise} data={data} />
  if (complex) return <ComplexScreen key={complex.id} complex={complex} data={data} />

  if (!data.exercises.size)
    return (
      <>
        <h1>База</h1>
        <section className="empty">
          <h2>База не загружена</h2>
          <p>Открой «Настройки» и нажми «Импортировать файл».</p>
        </section>
      </>
    )

  return (
    <>
      <h1>База</h1>
      <div className="segmented" role="group" aria-label="Что показать">
        <button aria-pressed={section === 'complexes'} onClick={() => setSection('complexes')}>
          Комплексы
        </button>
        <button aria-pressed={section === 'exercises'} onClick={() => setSection('exercises')}>
          Упражнения
        </button>
      </div>
      <a className="link add" href={href('edit', section === 'complexes' ? 'complex' : 'exercise', 'new')}>
        {section === 'complexes' ? 'Новый комплекс' : 'Новое упражнение'}
      </a>
      {section === 'complexes' ? (
        <Complexes complexes={[...data.complexes.values()]} />
      ) : (
        <Exercises exercises={[...data.exercises.values()]} filter={filter} onFilter={setFilter} />
      )}
    </>
  )
}

function Complexes({ complexes }: { complexes: Complex[] }) {
  const rows = (status: Complex['status']) =>
    complexes
      .filter((c) => c.status === status)
      .map((c) => (
        <li key={c.id}>
          <a href={href('library', 'complex', c.id)}>
            {c.name}
            <small>
              {variantsText(c)}, {plural(c.items.length, 'пункт', 'пункта', 'пунктов')}
            </small>
            {c.clarify && <small className="clarify">Уточнить: {c.clarify}</small>}
          </a>
        </li>
      ))
  const archive = rows('archive')

  return (
    <>
      <ul className="card">{rows('active')}</ul>
      {archive.length > 0 && (
        <>
          <h2>Архив</h2>
          <ul className="card">{archive}</ul>
        </>
      )}
    </>
  )
}

interface ExercisesProps {
  exercises: Exercise[]
  filter: Filter
  onFilter: (f: Filter) => void
}

function Exercises({ exercises, filter, onFilter }: ExercisesProps) {
  const found = findExercises(exercises, filter)

  return (
    <>
      <ExerciseFilters exercises={exercises} filter={filter} onFilter={onFilter} count={found.length} />
      {found.length > 0 && (
        <ul className="card">
          {found.map((e) => (
            <li key={e.id}>
              <a href={href('library', 'exercise', e.id)}>
                {e.name}
                <small>
                  {e.plans.map((p) => planText(p, e.sides)).join(' или ')}
                  {e.status === 'archive' && ', в архиве'}
                </small>
              </a>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
