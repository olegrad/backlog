import { useState } from 'react'
import { startWorkout } from './actions'
import { BackButton } from './BackButton'
import { planText, plural } from './format'
import type { Place, Ref } from './model'
import { useTextPref } from './prefs'
import { replaceRoute } from './route'
import { conditions, fullMinutes, minutesFor, planFor } from './suggest'
import { useDay } from './useDay'
import { useNow } from './useNow'

interface Props {
  id: string
  /** Место и минуты приходят из подбора на экране «Сегодня». */
  place?: string
  limit?: string
}

export function StartScreen({ id, place: wantedPlace, limit }: Props) {
  const now = useNow(60_000)
  const data = useDay(now)
  const [wake] = useTextPref('wake', '07:00')
  const [chosenPlace, setPlace] = useState(wantedPlace)
  const [useAlt, setUseAlt] = useState(false)
  /** Что пользователь включил или снял сам: важнее подсказок. */
  const [manual, setManual] = useState<Record<string, boolean>>({})

  if (!data) return null
  const complex = data.complexes.get(id)
  if (!complex) return <BackButton />
  const places = complex.variants.map((v) => v.place)
  const lastPlace = data.workouts.filter((w) => w.complexId === id).sort((a, b) => b.start - a.start)[0]?.place
  const place: Place = [chosenPlace as Place, lastPlace].find((p) => p && places.includes(p)) ?? places[0]
  const swap = complex.items.find((i) => i.alt)
  const nameOf = (ref: Ref) =>
    'exercise' in ref ? data.exercises.get(ref.exercise)?.name : data.complexes.get(ref.complex)?.name

  const all = planFor(complex, place, useAlt, data, conditions(data, now, wake), Number(limit) || undefined).steps
  const isOn = (s: (typeof all)[number]) => manual[s.step.exerciseId] ?? !s.skip
  const chosen = all.filter(isOn)
  const full = fullMinutes(complex, place, all.map((s) => s.step), data)

  return (
    <>
      <BackButton />
      <h1 className="long">{complex.name}</h1>
      <p className="hint">
        {plural(chosen.length, 'упражнение', 'упражнения', 'упражнений')}
        {chosen.length > 0 && `, около ${plural(minutesFor(chosen, all, full), 'минуты', 'минут', 'минут')}`}
      </p>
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
        {all.map((s) => {
          const on = isOn(s)
          return (
            <li key={s.step.exerciseId}>
              <button
                className="pick"
                role="checkbox"
                aria-checked={on}
                onClick={() => setManual({ ...manual, [s.step.exerciseId]: !on })}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="m5 12.5 4.5 4.5L19 7.5" />
                </svg>
                <span>
                  {s.step.name}
                  <small>
                    {s.step.plans.map((p) => planText(p, s.step.sides)).join(' или ')}
                    {s.step.optional && ', по желанию'}
                  </small>
                  {s.skip && <small className="clarify">{s.skip}</small>}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      <div className="bar above-nav">
        {data.active ? (
          <button className="primary" onClick={() => replaceRoute('workout')}>
            Уже идёт: {data.active.name}
          </button>
        ) : (
          <button
            className="primary"
            disabled={!chosen.length}
            onClick={async () => {
              await startWorkout(complex, place, chosen.map((s) => s.step))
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
