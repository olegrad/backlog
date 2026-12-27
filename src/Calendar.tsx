import { useState } from 'react'
import { dayText, minutes, plural, timeText } from './format'
import { monthGrid } from './history'
import type { Workout } from './model'
import { dayKey } from './pain'
import { href } from './route'

const WEEK = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс']

export function Calendar({ workouts }: { workouts: Workout[] }) {
  const today = new Date()
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1))
  const [picked, setPicked] = useState<string>()

  const keyOf = (day: number) => dayKey(new Date(month.getFullYear(), month.getMonth(), day))
  const byDay = Map.groupBy(workouts, (w) => dayKey(w.start))
  const days = monthGrid(month.getFullYear(), month.getMonth())
  const active = days.filter((d) => d && byDay.has(keyOf(d))).length
  const isNow = month.getFullYear() === today.getFullYear() && month.getMonth() === today.getMonth()
  const list = workouts.filter((w) => {
    const key = dayKey(w.start)
    return picked ? key === picked : key.startsWith(keyOf(1).slice(0, 7))
  })
  const go = (by: number) => {
    setMonth(new Date(month.getFullYear(), month.getMonth() + by, 1))
    setPicked(undefined)
  }

  return (
    <>
      <section className="chart calendar">
        <header>
          <button className="arrow" aria-label="Предыдущий месяц" onClick={() => go(-1)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m15 5-7 7 7 7" />
            </svg>
          </button>
          <h3>{month.toLocaleDateString('ru', { month: 'long', year: 'numeric' })}</h3>
          <button className="arrow" aria-label="Следующий месяц" disabled={isNow} onClick={() => go(1)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m9 5 7 7-7 7" />
            </svg>
          </button>
        </header>
        <div className="month">
          {WEEK.map((d) => (
            <small key={d}>{d}</small>
          ))}
          {days.map((d, i) => {
            if (!d) return <span key={`e${i}`} />
            const key = keyOf(d)
            const count = byDay.get(key)?.length ?? 0
            const label = `${d}: ${count ? plural(count, 'тренировка', 'тренировки', 'тренировок') : 'нет тренировок'}`
            return (
              <button
                key={key}
                className={count ? 'trained' : ''}
                aria-label={label}
                aria-current={key === dayKey(today) ? 'date' : undefined}
                aria-pressed={key === picked}
                disabled={!count}
                onClick={() => setPicked(key === picked ? undefined : key)}
              >
                {d}
                {count > 1 && <sup>{count}</sup>}
              </button>
            )
          })}
        </div>
        <p className="average">
          {active ? `${plural(active, 'день', 'дня', 'дней')} с тренировкой` : 'В этом месяце тренировок нет'}
        </p>
      </section>
      {list.length > 0 && (
        <ul className="card others">
          {list.map((w) => (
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
      )}
    </>
  )
}
