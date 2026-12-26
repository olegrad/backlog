import { useLiveQuery } from 'dexie-react-hooks'
import { useLayoutEffect, useRef, useState } from 'react'
import { ComplexScreen } from './ComplexScreen'
import { db } from './db'
import { ExerciseScreen } from './ExerciseScreen'
import { planText, plural, variantsText } from './format'
import type { Complex, Exercise } from './model'
import { href, useRoute } from './route'
import { type Filter, findExercises, NO_EQUIPMENT } from './search'

export interface LibraryData {
  exercises: Map<string, Exercise>
  complexes: Map<string, Complex>
}

export function Library() {
  const [, kind, id] = useRoute()
  const [section, setSection] = useState<'complexes' | 'exercises'>('complexes')
  const [filter, setFilter] = useState<Filter>({ text: '', group: '', equipment: '' })
  const listScroll = useRef(0)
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
    window.scrollTo(0, id ? 0 : listScroll.current)
    if (id) return
    const save = () => (listScroll.current = window.scrollY)
    window.addEventListener('scroll', save, { passive: true })
    return () => window.removeEventListener('scroll', save)
  }, [id])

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
      <ul className="card first">{rows('active')}</ul>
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
  const groups = [...new Set(exercises.map((e) => e.group))]
  const equipment = [...new Set(exercises.flatMap((e) => e.equipment))].sort((a, b) => a.localeCompare(b, 'ru'))
  const found = findExercises(exercises, filter)
  const active = Boolean(filter.text || filter.group || filter.equipment)

  return (
    <>
      <div className="filters">
        <input
          type="search"
          placeholder="Найти упражнение"
          aria-label="Найти упражнение"
          autoComplete="off"
          autoCorrect="off"
          enterKeyHint="search"
          value={filter.text}
          onChange={(e) => onFilter({ ...filter, text: e.target.value })}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
        <select
          aria-label="Группа"
          value={filter.group}
          onChange={(e) => onFilter({ ...filter, group: e.target.value })}
        >
          <option value="">Все группы</option>
          {groups.map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
        <select
          aria-label="Инвентарь"
          value={filter.equipment}
          onChange={(e) => onFilter({ ...filter, equipment: e.target.value })}
        >
          <option value="">Любой инвентарь</option>
          <option value={NO_EQUIPMENT}>Без инвентаря</option>
          {equipment.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      <div className="found">
        <p role="status">{plural(found.length, 'упражнение', 'упражнения', 'упражнений')}</p>
        {active && <button onClick={() => onFilter({ text: '', group: '', equipment: '' })}>Сбросить</button>}
      </div>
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
