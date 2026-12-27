import { useLiveQuery } from 'dexie-react-hooks'
import { deleteWorkout } from './actions'
import { BackButton } from './BackButton'
import { db } from './db'
import { dayText, minutes, PLACE_LABEL, setsText, timeText } from './format'
import { href, replaceRoute, useRoute } from './route'

export function Progress() {
  const [, id] = useRoute()
  const workouts = useLiveQuery(() => db.workouts.orderBy('start').reverse().filter((w) => w.status === 'done').toArray())
  if (!workouts) return null
  const chosen = workouts.find((w) => w.id === id)
  if (chosen) return <WorkoutDetails key={chosen.id} id={chosen.id} />

  return (
    <>
      <h1>Прогресс</h1>
      {workouts.length ? (
        <ul className="card first">
          {workouts.map((w) => (
            <li key={w.id}>
              <a href={href('progress', w.id)}>
                {w.name}
                <small>
                  {dayText(w.start)}, {timeText(w.start)}, {minutes(w.end! - w.start)}
                </small>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <section className="empty">
          <h2>Тренировок ещё нет</h2>
          <p>После первой здесь появится история, а позже графики боли и весов.</p>
        </section>
      )}
    </>
  )
}

function WorkoutDetails({ id }: { id: string }) {
  const data = useLiveQuery(async () => ({
    workout: await db.workouts.get(id),
    sets: await db.sets.where('workoutId').equals(id).toArray(),
  }))
  if (!data?.workout) return null
  const { workout: w, sets } = data

  return (
    <>
      <BackButton />
      <h1 className="long">{w.name}</h1>
      <p className="hint">
        {dayText(w.start)}, {timeText(w.start)}–{timeText(w.end!)}, {minutes(w.end! - w.start)}, {PLACE_LABEL[w.place]}
      </p>
      {w.note && <p className="lead">{w.note}</p>}
      <ul className="card first">
        {w.steps.map((s, i) => {
          const mine = sets.filter((r) => r.step === i)
          return (
            <li key={i} className="row">
              {s.name}
              <small>{mine.length ? setsText(mine) : 'Пропущено'}</small>
            </li>
          )
        })}
      </ul>
      <div className="links">
        <button
          className="link danger"
          onClick={async () => {
            if (!window.confirm('Удалить эту тренировку и все её подходы?')) return
            await deleteWorkout(id)
            replaceRoute('progress')
          }}
        >
          Удалить тренировку
        </button>
      </div>
    </>
  )
}
