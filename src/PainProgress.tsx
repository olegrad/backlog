import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from './db'
import { num } from './format'
import type { PainMark, PainScale, Period } from './model'
import { addDays, average7, dayDate, dayKey, painSeries, PERIOD_LABEL, type Point } from './pain'
import { usePainScales } from './usePainScales'

const RANGES = [
  { days: 30, label: 'Месяц' },
  { days: 91, label: '3 месяца' },
  { days: 365, label: 'Год' },
]
const PERIODS: Period[] = ['morning', 'evening']
const short = (day: string) => dayDate(day).toLocaleDateString('ru', { day: 'numeric', month: 'short' })

export function PainProgress() {
  const marks = useLiveQuery(() => db.pain.toArray())
  const scales = usePainScales()
  const [days, setDays] = useState(30)
  if (!marks) return null

  return (
    <>
      <h2>Боль</h2>
      {marks.length === 0 ? (
        <section className="empty flush">
          <p>График появится после первой отметки на экране «Сегодня».</p>
        </section>
      ) : (
        <>
          <div className="segmented" role="group" aria-label="Период">
            {RANGES.map((r) => (
              <button key={r.days} aria-pressed={r.days === days} onClick={() => setDays(r.days)}>
                {r.label}
              </button>
            ))}
          </div>
          {scales.map((s) => (
            <ScaleChart key={s.id} scale={s} marks={marks} days={days} />
          ))}
        </>
      )}
    </>
  )
}

const W = 360
const H = 170
const LEFT = 22
const RIGHT = 8
const TOP = 10
const BOTTOM = 22

function ScaleChart({ scale, marks, days }: { scale: PainScale; marks: PainMark[]; days: number }) {
  const today = dayKey(Date.now())
  const points = painSeries(marks, scale.id, addDays(today, 1 - days), today)
  const [picked, setPicked] = useState<string>()
  const pickedIndex = points.findIndex((p) => p.day === picked)
  const hasEvening = points.some((p) => p.evening !== undefined)
  const shown = PERIODS.filter((p) => p === 'morning' || hasEvening)

  const x = (i: number) => LEFT + (i * (W - LEFT - RIGHT)) / (points.length - 1)
  const y = (v: number) => TOP + ((10 - v) * (H - TOP - BOTTOM)) / 10

  const now = average7(marks, scale.id, 'morning', today)
  const before = average7(marks, scale.id, 'morning', addDays(today, -7))
  const round = (v: number) => num(Math.round(v * 10) / 10)

  /** Ближайший к пальцу день, в котором есть отметка. */
  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const at = ((e.clientX - box.left) / box.width) * W
    let best: number | undefined
    points.forEach((p, i) => {
      if (p.morning === undefined && p.evening === undefined) return
      if (best === undefined || Math.abs(x(i) - at) < Math.abs(x(best) - at)) best = i
    })
    if (best !== undefined) setPicked(points[best].day)
  }

  const chosen: Point | undefined = points[pickedIndex]
  const filled = points.filter((p) => p.morning !== undefined || p.evening !== undefined).reverse()

  return (
    <section className="chart">
      <h3>{scale.name}</h3>
      <p className="average">
        {now === undefined ? (
          'За последние 7 дней утренних отметок нет'
        ) : (
          <>
            <b>{round(now)}</b> в среднем утром за 7 дней
            {before !== undefined && `, неделей раньше ${round(before)}`}
          </>
        )}
      </p>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`График боли по дням: ${scale.name}. Числа в таблице ниже.`}
        onPointerDown={pick}
        onPointerMove={pick}
      >
        {[0, 5, 10].map((v) => (
          <g key={v}>
            <line className="grid" x1={LEFT} x2={W - RIGHT} y1={y(v)} y2={y(v)} />
            <text x={LEFT - 7} y={y(v) + 4} textAnchor="end">
              {v}
            </text>
          </g>
        ))}
        <text x={LEFT} y={H - 4}>
          {short(points[0].day)}
        </text>
        <text x={W - RIGHT} y={H - 4} textAnchor="end">
          сегодня
        </text>
        {chosen && <line className="crosshair" x1={x(pickedIndex)} x2={x(pickedIndex)} y1={TOP} y2={H - BOTTOM} />}
        {shown.toReversed().map((period) => (
          <g key={period} className={period}>
            <path d={linePath(points, period, x, y)} />
            {points.map((p, i) => {
              const v = p[period]
              if (v === undefined) return null
              const alone = points[i - 1]?.[period] === undefined && points[i + 1]?.[period] === undefined
              if (days > 31 && !alone && i !== pickedIndex) return null
              return <circle key={p.day} cx={x(i)} cy={y(v)} r={i === pickedIndex ? 5.5 : days > 31 ? 2 : 3.5} />
            })}
          </g>
        ))}
      </svg>
      <p className="legend">
        {chosen && <span>{short(chosen.day)}</span>}
        {shown.map((period) => (
          <span key={period} className={period}>
            <i />
            {PERIOD_LABEL[period]}
            {chosen && <b>{chosen[period] ?? 'нет'}</b>}
          </span>
        ))}
      </p>
      <details>
        <summary>Таблица</summary>
        <table>
          <thead>
            <tr>
              <th>День</th>
              <th>Утро</th>
              <th>Вечер</th>
            </tr>
          </thead>
          <tbody>
            {filled.map((p) => (
              <tr key={p.day}>
                <td>{short(p.day)}</td>
                <td>{p.morning ?? ''}</td>
                <td>{p.evening ?? ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  )
}

/** Линия рвётся на пропущенных днях. */
function linePath(points: Point[], period: Period, x: (i: number) => number, y: (v: number) => number) {
  return points
    .map((p, i) => {
      const v = p[period]
      if (v === undefined) return ''
      return `${points[i - 1]?.[period] === undefined ? 'M' : 'L'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`
    })
    .join('')
}
