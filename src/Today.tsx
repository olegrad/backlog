import { useLiveQuery } from 'dexie-react-hooks'
import { activeWorkout } from './actions'
import { db } from './db'
import { daysAgo } from './format'
import { PainCard } from './PainCard'
import { href, replaceRoute } from './route'

export function Today() {
  const data = useLiveQuery(async () => {
    const [complexes, workouts, active] = await Promise.all([
      db.complexes.filter((c) => c.status === 'active').toArray(),
      db.workouts.where('status').equals('done').sortBy('start'),
      activeWorkout(),
    ])
    const last = new Map(workouts.map((w) => [w.complexId, w.start]))
    // Первым идёт то, что дольше не делали.
    complexes.sort((a, b) => (last.get(a.id) ?? 0) - (last.get(b.id) ?? 0))
    return { complexes, last, active }
  })
  if (!data) return null
  if (!data.complexes.length)
    return (
      <section className="empty">
        <h2>База не загружена</h2>
        <p>Открой «Настройки» и нажми «Импортировать файл».</p>
      </section>
    )

  return (
    <>
      {data.active && (
        <section className="empty">
          <h2>{data.active.name}</h2>
          <p>Тренировка идёт</p>
          <div className="actions">
            <button className="primary" onClick={() => replaceRoute('workout')}>
              Продолжить
            </button>
          </div>
        </section>
      )}
      <PainCard />
      <h2>Выбери тренировку</h2>
      <ul className="card">
        {data.complexes.map((c) => {
          const at = data.last.get(c.id)
          return (
            <li key={c.id}>
              <a href={href('today', 'start', c.id)}>
                {c.name}
                <small>{at ? `Последний раз ${daysAgo(at)}` : 'Ещё не делал'}</small>
              </a>
            </li>
          )
        })}
      </ul>
    </>
  )
}
