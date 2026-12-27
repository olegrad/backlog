import { useState } from 'react'
import { daysAgo, plural, timeText } from './format'
import type { Place } from './model'
import { PainCard } from './PainCard'
import { useTextPref } from './prefs'
import { href, replaceRoute } from './route'
import { conditions, type DayData, suggest, type Suggestion } from './suggest'
import { useDay } from './useDay'
import { useNow } from './useNow'

const TIMES = [10, 20, 40]

export function Today() {
  const now = useNow(60_000)
  const data = useDay(now)
  if (!data) return null
  if (!data.complexes.size)
    return (
      <section className="empty">
        <h2>База не загружена</h2>
        <p>Открой «Настройки» и нажми «Импортировать файл».</p>
      </section>
    )

  const last = (id: string) => Math.max(0, ...data.workouts.filter((w) => w.complexId === id).map((w) => w.start))
  const list = [...data.complexes.values()]
    .filter((c) => c.status === 'active')
    .map((complex) => ({ complex, at: last(complex.id) }))
    .sort((a, b) => a.at - b.at)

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
      {!data.active && <Advice data={data} now={now} />}
      <h2>Выбрать самому</h2>
      <ul className="card">
        {list.map(({ complex: c, at }) => (
          <li key={c.id}>
            <a href={href('today', 'start', c.id)}>
              {c.name}
              <small>{at ? `Последний раз ${daysAgo(at)}` : 'Ещё не делал'}</small>
            </a>
          </li>
        ))}
      </ul>
    </>
  )
}

function Advice({ data, now }: { data: DayData; now: number }) {
  const [savedPlace, setPlace] = useTextPref('place', 'home')
  const place: Place = savedPlace === 'gym' ? 'gym' : 'home'
  const [wake] = useTextPref('wake', '07:00')
  const [limit, setLimit] = useState<number>()
  const state = conditions(data, now, wake)
  const advice = suggest(data, state, place, limit)

  return (
    <>
      <h2>Тренировка на сегодня</h2>
      {advice.kind === 'rest' ? (
        <section className="empty flush">
          <h2>Сегодня лучше отдохнуть</h2>
          <p>Боль {state.pain} из 10. Если она непривычная или не проходит, свяжись с врачом.</p>
        </section>
      ) : (
        <>
          <div className="choices">
            <div className="segmented" role="group" aria-label="Где">
              <button aria-pressed={place === 'home'} onClick={() => setPlace('home')}>
                Дома
              </button>
              <button aria-pressed={place === 'gym'} onClick={() => setPlace('gym')}>
                В зале
              </button>
            </div>
            <div className="segmented" role="group" aria-label="Сколько минут есть">
              {TIMES.map((t) => (
                <button key={t} aria-pressed={t === limit} onClick={() => setLimit(t)}>
                  {t} мин
                </button>
              ))}
              <button aria-pressed={!limit} onClick={() => setLimit(undefined)}>
                Любое
              </button>
            </div>
          </div>
          {advice.kind === 'none' ? (
            <section className="empty flush">
              <p>На сегодня подходящего не осталось. Можно выбрать самому из списка ниже.</p>
            </section>
          ) : (
            <Options options={advice.options} now={now} limit={limit} />
          )}
          {state.pain === undefined && <p className="hint">Боль сегодня не отмечена, поэтому в подборе не учтена.</p>}
        </>
      )}
    </>
  )
}

function Options({ options, now, limit }: { options: Suggestion[]; now: number; limit?: number }) {
  const [best, ...others] = options
  const link = (s: Suggestion) => href('today', 'start', s.complex.id, s.place, ...(limit ? [String(limit)] : []))
  const shown = best.trimmed ? limit! : best.minutes
  return (
    <>
      <section className="empty flush best">
        <h3>{best.complex.name}</h3>
        <p>{best.reason}.</p>
        <p>
          {best.trimmed
            ? `Целиком около ${plural(best.minutes, 'минуты', 'минут', 'минут')}, сокращу до ${shown}`
            : `Около ${plural(best.minutes, 'минуты', 'минут', 'минут')}`}
          , закончишь к {timeText(now + shown * 60_000)}
        </p>
        <div className="actions">
          <a className="primary" href={link(best)}>
            Выбрать
          </a>
        </div>
      </section>
      {others.length > 0 && (
        <ul className="card others">
          {others.map((s) => (
            <li key={s.complex.id}>
              <a href={link(s)}>
                Или {s.complex.name}
                <small>
                  {s.reason}, около {plural(s.minutes, 'минуты', 'минут', 'минут')}
                </small>
              </a>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
