import { useLiveQuery } from 'dexie-react-hooks'
import { deleteWorkout } from './actions'
import { BackButton } from './BackButton'
import { Calendar } from './Calendar'
import { db } from './db'
import { ExerciseList, ExerciseProgress } from './ExerciseProgress'
import { dayText, minutes, PLACE_LABEL, setsText, timeText } from './format'
import { PainProgress } from './PainProgress'
import { href, replaceRoute, useRoute } from './route'

export function Progress() {
  const [, id, exerciseId] = useRoute()
  const workouts = useLiveQuery(() => db.workouts.orderBy('start').reverse().filter((w) => w.status === 'done').toArray())
  if (!workouts) return null
  if (id === 'exercises') return <ExerciseList />
  if (id === 'exercise' && exerciseId) return <ExerciseProgress id={exerciseId} />
  const chosen = workouts.find((w) => w.id === id)
  if (chosen) return <WorkoutDetails key={chosen.id} id={chosen.id} />

  return (
    <>
      <h1>Прогресс</h1>
      <PainProgress />
      <h2>Тренировки</h2>
      {workouts.length ? (
        <>
          <ul className="card">
            <li>
              <a href={href('progress', 'exercises')}>
                Прогресс по упражнениям
                <small>Вес, повторения и секунды</small>
              </a>
            </li>
          </ul>
          <Calendar workouts={workouts} />
        </>
      ) : (
        <section className="empty flush">
          <p>Календарь и графики появятся после первой тренировки.</p>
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
            <li key={i}>
              <a href={href('progress', 'exercise', s.exerciseId)}>
                {s.name}
                <small>{mine.length ? setsText(mine) : 'Пропущено'}</small>
              </a>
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
