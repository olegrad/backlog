import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { BackButton } from './BackButton'
import { db } from './db'
import { dayText, daysAgo, num, plural, setsText } from './format'
import { type HistoryPoint, type Metric, metrics, scaleTicks } from './history'
import type { SetRecord } from './model'
import { href } from './route'

/** Подходы законченных тренировок: идущая в графики не входит. */
async function doneSets(exerciseId?: string) {
  const [sets, active] = await Promise.all([
    exerciseId ? db.sets.where('exerciseId').equals(exerciseId).toArray() : db.sets.toArray(),
    db.workouts.where('status').equals('active').primaryKeys(),
  ])
  return sets.filter((s) => !active.includes(s.workoutId))
}

export function ExerciseList() {
  const rows = useLiveQuery(async () => {
    const [sets, exercises] = await Promise.all([doneSets(), db.exercises.toArray()])
    const names = new Map(exercises.map((e) => [e.id, e.name]))
    return [...Map.groupBy(sets, (s) => s.exerciseId)]
      .map(([id, list]) => ({
        id,
        name: names.get(id) ?? 'Удалённое упражнение',
        times: new Set(list.map((s) => s.workoutId)).size,
        last: Math.max(...list.map((s) => s.at)),
      }))
      .sort((a, b) => b.last - a.last || a.name.localeCompare(b.name, 'ru'))
  })
  if (!rows) return null
  return (
    <>
      <BackButton />
      <h1 className="long">Прогресс по упражнениям</h1>
      <ul className="card first">
        {rows.map((r) => (
          <li key={r.id}>
            <a href={href('progress', 'exercise', r.id)}>
              {r.name}
              <small>
                {plural(r.times, 'тренировка', 'тренировки', 'тренировок')}, последняя {daysAgo(r.last)}
              </small>
            </a>
          </li>
        ))}
      </ul>
    </>
  )
}

const RANGES = [
  { days: 31, label: 'Месяц' },
  { days: 92, label: '3 месяца' },
  { days: 366, label: 'Год' },
]

export function ExerciseProgress({ id }: { id: string }) {
  const [days, setDays] = useState(92)
  const data = useLiveQuery(async () => ({ exercise: await db.exercises.get(id), sets: await doneSets(id) }), [id])
  if (!data) return null
  const from = Date.now() - days * 86_400_000
  const recent = data.sets.filter((s) => s.at >= from)
  const charts = metrics(recent)
  const workouts = [...Map.groupBy(recent, (s) => s.workoutId).values()].sort((a, b) => b[0].at - a[0].at)

  return (
    <>
      <BackButton />
      <h1 className="long">{data.exercise?.name ?? 'Удалённое упражнение'}</h1>
      <div className="segmented first" role="group" aria-label="Период">
        {RANGES.map((r) => (
          <button key={r.days} aria-pressed={r.days === days} onClick={() => setDays(r.days)}>
            {r.label}
          </button>
        ))}
      </div>
      {charts.map((m) => (
        <MetricChart key={m.id} metric={m} />
      ))}
      {!workouts.length && (
        <section className="empty">
          <p>За это время упражнение не делал.</p>
        </section>
      )}
      {workouts.length > 0 && !charts.length && <p className="hint">Упражнение отмечается без чисел, поэтому графика нет.</p>}
      {recent.some((s) => s.quick) && <p className="hint">Где стояла галочка в списке, записан план, а не точный результат.</p>}
      {workouts.length > 0 && (
        <>
          <h2>По тренировкам</h2>
          <ul className="card">
            {workouts.map((list: SetRecord[]) => (
              <li key={list[0].workoutId}>
                <a href={href('progress', list[0].workoutId)}>
                  {dayText(list[0].at)}
                  <small>{setsText(list)}</small>
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}

const W = 360
const H = 160
const LEFT = 34
const RIGHT = 10
const TOP = 12
const BOTTOM = 22
type Line = 'single' | 'left' | 'right'
const LINES: { key: Line; label: string }[] = [
  { key: 'single', label: '' },
  { key: 'left', label: 'Левая' },
  { key: 'right', label: 'Правая' },
]

function MetricChart({ metric }: { metric: Metric }) {
  const { points, title, unit } = metric
  const [picked, setPicked] = useState<string>()
  const lines = LINES.filter((l) => points.some((p) => p[l.key] !== undefined))
  const ticks = scaleTicks(points.flatMap((p) => lines.map((l) => p[l.key]).filter((v) => v !== undefined)))
  const [low, high] = [ticks[0], ticks.at(-1)!]
  const [start, end] = [points[0].at, points.at(-1)!.at]
  const x = (at: number) => (end === start ? (LEFT + W - RIGHT) / 2 : LEFT + 6 + ((at - start) * (W - LEFT - RIGHT - 12)) / (end - start))
  const y = (v: number) => TOP + ((high - v) * (H - TOP - BOTTOM)) / (high - low)
  // Равные стороны чуть разводим, чтобы одна линия не закрывала другую.
  const shift = (l: Line) => (lines.length > 1 ? (l === 'left' ? -1.5 : 1.5) : 0)
  const chosen: HistoryPoint = points.find((p) => p.workoutId === picked) ?? points.at(-1)!
  const suffix = unit && ` ${unit}`

  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const at = ((e.clientX - box.left) / box.width) * W
    setPicked(points.reduce((a, b) => (Math.abs(x(b.at) - at) < Math.abs(x(a.at) - at) ? b : a)).workoutId)
  }

  return (
    <section className="chart">
      <h3>{unit ? `${title}, ${unit}` : title}</h3>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`График: ${title}. Числа в списке тренировок ниже.`}
        onPointerDown={pick}
        onPointerMove={pick}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line className="grid" x1={LEFT} x2={W - RIGHT} y1={y(t)} y2={y(t)} />
            <text x={LEFT - 7} y={y(t) + 4} textAnchor="end">
              {num(t)}
            </text>
          </g>
        ))}
        {end !== start && (
          <text x={LEFT} y={H - 4}>
            {dayText(start)}
          </text>
        )}
        <text x={end === start ? x(end) : W - RIGHT} y={H - 4} textAnchor={end === start ? 'middle' : 'end'}>
          {dayText(end)}
        </text>
        {points.length > 1 && <line className="crosshair" x1={x(chosen.at)} x2={x(chosen.at)} y1={TOP} y2={H - BOTTOM} />}
        {lines.map(({ key }) => {
          const own = points.filter((p) => p[key] !== undefined)
          return (
            <g key={key} className={key === 'right' ? 'evening' : 'morning'} transform={`translate(0 ${shift(key)})`}>
              <path d={own.map((p, i) => `${i ? 'L' : 'M'}${x(p.at).toFixed(1)} ${y(p[key]!).toFixed(1)}`).join('')} />
              {own.map((p) => (
                <circle key={p.workoutId} cx={x(p.at)} cy={y(p[key]!)} r={p === chosen ? 5.5 : own.length > 40 ? 2 : 4} />
              ))}
            </g>
          )
        })}
      </svg>
      <p className="legend">
        <span>{dayText(chosen.at)}</span>
        {lines.map(({ key, label }) => (
          <span key={key} className={key === 'right' ? 'evening' : 'morning'}>
            {label && <i />}
            {label}
            <b>{chosen[key] === undefined ? 'нет' : `${num(chosen[key]!)}${suffix}`}</b>
          </span>
        ))}
      </p>
    </section>
  )
}
