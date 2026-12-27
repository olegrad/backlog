import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { activeWorkout, startWorkout } from './actions'
import { BackButton } from './BackButton'
import { db } from './db'
import { planText, plural } from './format'
import type { Place, Ref } from './model'
import { replaceRoute } from './route'
import { buildSteps } from './workout'

export function StartScreen({ id }: { id: string }) {
  const data = useLiveQuery(async () => {
    const [exercises, complexes, active, last] = await Promise.all([
      db.exercises.toArray(),
      db.complexes.toArray(),
      activeWorkout(),
      db.workouts.orderBy('start').reverse().filter((w) => w.complexId === id).first(),
    ])
    return {
      exercises: new Map(exercises.map((e) => [e.id, e])),
      complexes: new Map(complexes.map((c) => [c.id, c])),
      active,
      last,
    }
  }, [id])
  const [chosenPlace, setPlace] = useState<Place>()
  const [useAlt, setUseAlt] = useState(false)

  if (!data) return null
  const complex = data.complexes.get(id)
  if (!complex) return <BackButton />
  const places = complex.variants.map((v) => v.place)
  const place = chosenPlace ?? (data.last && places.includes(data.last.place) ? data.last.place : places[0])
  const swap = complex.items.find((i) => i.alt)
  const nameOf = (ref: Ref) =>
    'exercise' in ref ? data.exercises.get(ref.exercise)?.name : data.complexes.get(ref.complex)?.name
  const steps = buildSteps(complex, place, useAlt, data)

  return (
    <>
      <BackButton />
      <h1 className="long">{complex.name}</h1>
      <p className="hint">{plural(steps.length, 'упражнение', 'упражнения', 'упражнений')}</p>
      {places.length > 1 && (
        <div className="segmented first" role="group" aria-label="Место">
          {places.map((p) => (
            <button key={p} aria-pressed={p === place} onClick={() => setPlace(p)}>
              {p === 'home' ? 'Дома' : 'В зале'}
            </button>
          ))}
        </div>
      )}
      {swap && (
        <div className="segmented stacked first" role="group" aria-label="Растяжка в конце">
          <button aria-pressed={!useAlt} onClick={() => setUseAlt(false)}>
            {nameOf(swap.ref)}
          </button>
          <button aria-pressed={useAlt} onClick={() => setUseAlt(true)}>
            {nameOf(swap.alt!)}
          </button>
        </div>
      )}
      <ul className="card first with-bar">
        {steps.map((s) => (
          <li key={s.exerciseId} className="row">
            {s.name}
            <small>{s.plans.map((p) => planText(p, s.sides)).join(' или ')}</small>
          </li>
        ))}
      </ul>
      <div className="bar above-nav">
        {data.active ? (
          <button className="primary" onClick={() => replaceRoute('workout')}>
            Уже идёт: {data.active.name}
          </button>
        ) : (
          <button
            className="primary"
            disabled={!steps.length}
            onClick={async () => {
              await startWorkout(complex, place, steps)
              replaceRoute('workout')
            }}
          >
            Начать
          </button>
        )}
      </div>
    </>
  )
}
