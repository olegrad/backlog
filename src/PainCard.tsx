import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from './db'
import type { PainMark, PainScale, Period } from './model'
import { dayKey, LEVELS, markId, PERIOD_LABEL, periodAt } from './pain'
import { useNow } from './useNow'
import { usePainScales } from './usePainScales'

const PERIODS: Period[] = ['morning', 'evening']

export function PainCard() {
  const now = useNow(60_000)
  const day = dayKey(now)
  const marks = useLiveQuery(() => db.pain.where('day').equals(day).toArray(), [day])
  // key: в новый день карточка начинается заново.
  return marks ? <Day key={day} day={day} now={now} marks={marks} /> : null
}

function Day({ day, now, marks }: { day: string; now: number; marks: PainMark[] }) {
  const scales = usePainScales()
  const find = (period: Period) => marks.find((m) => m.period === period)
  const [open, setOpen] = useState<Period | undefined>(() =>
    periodAt(now) === 'morning' && !find('morning') ? 'morning' : undefined,
  )

  const rate = (period: Period, scale: PainScale, value: number) =>
    db.transaction('rw', db.pain, async () => {
      const id = markId(day, period)
      const old = await db.pain.get(id)
      await db.pain.put({ ...old, id, day, period, at: old?.at ?? Date.now(), [scale.id]: value })
    })

  return (
    <>
      <h2>Боль сегодня</h2>
      <div className="card">
        {PERIODS.map((period) => {
          const mark = find(period)
          const expanded = open === period
          return (
            <section key={period} className="pain-period">
              <button className="row-button" aria-expanded={expanded} onClick={() => setOpen(expanded ? undefined : period)}>
                {PERIOD_LABEL[period]}
                <small>
                  {mark
                    ? scales.map((s) => `${s.name}: ${mark[s.id] ?? 'нет отметки'}`).join(', ')
                    : period === 'evening'
                      ? 'Отметить, по желанию'
                      : 'Отметить'}
                </small>
              </button>
              {expanded && (
                <>
                  {scales.map((s) => (
                    <Scale key={s.id} name={s.name} value={mark?.[s.id]} onRate={(v) => rate(period, s, v)} />
                  ))}
                  <button className="secondary wide" onClick={() => setOpen(undefined)}>
                    Готово
                  </button>
                </>
              )}
            </section>
          )
        })}
      </div>
    </>
  )
}

function Scale({ name, value, onRate }: { name: string; value?: number; onRate: (value: number) => void }) {
  return (
    <div className="scale" role="radiogroup" aria-label={name}>
      <h3>{name}</h3>
      <div className="scores">
        {LEVELS.map(([level, meaning], score) => (
          <button
            key={score}
            role="radio"
            aria-checked={score === value}
            aria-label={`${score}, ${level}: ${meaning}`}
            style={{ '--score': `var(--pain-${score})` } as React.CSSProperties}
            onClick={() => onRate(score)}
          >
            {score}
          </button>
        ))}
      </div>
      <p className="meaning" aria-live="polite">
        {value === undefined ? (
          'Выбери балл от 0 до 10'
        ) : (
          <>
            <Face score={value} />
            <span>
              <b>{LEVELS[value][0]}.</b> {LEVELS[value][1]}
            </span>
          </>
        )}
      </p>
    </div>
  )
}

/** Лицо рисуется по баллу: чем больше боль, тем ниже уголки рта и сильнее сведены брови. */
function Face({ score }: { score: number }) {
  const bend = 8 - score * 1.5
  const brow = Math.max(0, score - 3) * 0.6
  return (
    <svg className="face" viewBox="0 0 48 48" aria-hidden="true" style={{ color: `var(--pain-${score})` }}>
      <circle cx="24" cy="24" r="22" fill="currentColor" />
      <g fill="none" stroke="#1b211e" strokeWidth="2.6" strokeLinecap="round">
        <path d={`M14 ${32 - bend / 2} Q24 ${32 + bend} 34 ${32 - bend / 2}`} />
        {score >= 9 ? (
          <path d="m13 17 5 3-5 3M35 17l-5 3 5 3" />
        ) : (
          <>
            <path d="M16.5 20.5v.2M31.5 20.5v.2" strokeWidth="5" />
            {brow > 0 && <path d={`M12.5 ${14 - brow / 2} 19 ${14 + brow}M35.5 ${14 - brow / 2} 29 ${14 + brow}`} />}
          </>
        )}
      </g>
    </svg>
  )
}
