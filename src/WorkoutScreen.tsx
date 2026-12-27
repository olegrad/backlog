import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { activeWorkout, checkStep, deleteWorkout, recordSet, settleTimer, uncheckStep, updateStep } from './actions'
import { db } from './db'
import { clock, dayText, planText, setsText, SIDE_LABEL } from './format'
import type { SetRecord, Side, Slot, Timer, Workout } from './model'
import { getPref, usePref } from './prefs'
import { replaceRoute } from './route'
import { playCues, stopCues } from './sound'
import { Stepper } from './Stepper'
import { completedSlots, cues, timeline } from './timer'
import { useNow } from './useNow'
import { type Amount, changeWeight, defaultAmount, openSlots, stepPlan } from './workout'

export function WorkoutScreen({ wakeLockFailed }: { wakeLockFailed: boolean }) {
  const data = useLiveQuery(async () => {
    const workout = await activeWorkout()
    if (!workout) return { workout }
    const exerciseId = workout.steps[workout.current].exerciseId
    const [records, history] = await Promise.all([
      db.sets.where('workoutId').equals(workout.id).toArray(),
      db.sets.where('exerciseId').equals(exerciseId).toArray(),
    ])
    return { workout, records, history, exerciseId }
  })
  const [preferList, setPreferList] = usePref('listView')
  const [view, setView] = useState<'step' | 'list'>(preferList ? 'list' : 'step')

  if (!data) return null
  const { workout, records, history } = data
  if (!workout || !records || !history)
    return (
      <main>
        <h1>Тренировка</h1>
        <section className="empty">
          <h2>Сейчас ничего не идёт</h2>
          <div className="actions">
            <button className="primary" onClick={() => replaceRoute('today')}>
              К списку тренировок
            </button>
          </div>
        </section>
      </main>
    )

  if (workout.timer) return <RunningTimer key={workout.timer.startedAt} workout={workout} timer={workout.timer} />
  if (workout.end) return <Finish workout={workout} records={records} />

  const go = (current: number) => {
    void db.workouts.update(workout.id, { current })
    setView('step')
    window.scrollTo(0, 0)
  }

  const isDone = (i: number) => !openSlots(workout.steps[i], records.filter((r) => r.step === i)).length
  const choose = (next: 'step' | 'list') => {
    setPreferList(next === 'list')
    // Из списка открываем первое несделанное, а не то, что уже отмечено.
    const open = workout.steps.findIndex((_, i) => !isDone(i))
    if (next === 'step' && view === 'list' && isDone(workout.current) && open >= 0) go(open)
    else setView(next)
  }

  return (
    <main className="workout">
      <header>
        <span className="done-count">
          Сделано {workout.steps.filter((_, i) => isDone(i)).length} из {workout.steps.length}
        </span>
        <Total start={workout.start} />
        <button className="chip" onClick={() => db.workouts.update(workout.id, { end: Date.now() })}>
          Завершить
        </button>
      </header>
      <div className="segmented" role="group" aria-label="Вид">
        <button aria-pressed={view === 'list'} onClick={() => choose('list')}>
          Списком
        </button>
        <button aria-pressed={view === 'step'} onClick={() => choose('step')}>
          По одному
        </button>
      </div>
      {wakeLockFailed && (
        <p className="hint">Айфон не даёт держать экран включённым. Проверь режим энергосбережения.</p>
      )}
      {view === 'list' ? (
        <Checklist workout={workout} records={records} isDone={isDone} go={go} />
      ) : (
        <StepView
          key={`${workout.current}:${workout.steps[workout.current].planIndex}`}
          workout={workout}
          records={records.filter((r) => r.step === workout.current)}
          lastAt={Math.max(0, ...records.map((r) => r.at))}
          history={history}
          upcoming={workout.steps.map((_, i) => i).filter((i) => i > workout.current && !isDone(i))}
          go={go}
        />
      )}
    </main>
  )
}

interface ChecklistProps {
  workout: Workout
  records: SetRecord[]
  isDone: (index: number) => boolean
  go: (index: number) => void
}

function Checklist({ workout, records, isDone, go }: ChecklistProps) {
  const allDone = workout.steps.every((_, i) => isDone(i))
  return (
    <>
      <ul className="card first">
        {workout.steps.map((s, i) => {
          const mine = records.filter((r) => r.step === i)
          const done = isDone(i)
          const toggle = () => {
            if (!done) return void checkStep(workout, i)
            // Введённый вручную результат не стираем случайным касанием.
            if (mine.some((r) => !r.quick) && !window.confirm(`Убрать отметку и записанные подходы: «${s.name}»?`)) return
            void uncheckStep(workout, i)
          }
          return (
            <li key={i} className="check-row">
              <button className="check" role="checkbox" aria-checked={done} aria-label={`Сделано: ${s.name}`} onClick={toggle}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="m5 12.5 4.5 4.5L19 7.5" />
                </svg>
              </button>
              <button className="row-button" onClick={() => go(i)}>
                {s.name}
                <small>
                  {mine.length ? `${done ? '' : 'Начато: '}${setsText(mine)}` : planText(stepPlan(s), s.sides)}
                  {s.optional && ', по желанию'}
                </small>
              </button>
            </li>
          )
        })}
      </ul>
      {allDone && (
        <div className="bar">
          <button className="primary" onClick={() => db.workouts.update(workout.id, { end: Date.now() })}>
            Завершить
          </button>
        </div>
      )}
    </>
  )
}

function Total({ start }: { start: number }) {
  const now = useNow(1000)
  return <time className="total">{clock((now - start) / 1000)}</time>
}

function RestClock({ since }: { since: number }) {
  const now = useNow(1000)
  return <p className="hint">Отдых {clock((now - since) / 1000)}</p>
}

interface StepProps {
  workout: Workout
  records: SetRecord[]
  lastAt: number
  history: SetRecord[]
  /** Следующие несделанные упражнения. */
  upcoming: number[]
  go: (index: number) => void
}

function StepView({ workout, records, lastAt, history, upcoming, go }: StepProps) {
  const index = workout.current
  const step = workout.steps[index]
  const plan = stepPlan(step)
  const open = openSlots(step, records)
  const slot: Slot | undefined = open[0]
  const isLast = index === workout.steps.length - 1

  const [chosenSide, setChosenSide] = useState<Side>()
  const [stopwatch, setStopwatch] = useState(false)
  const [draft, setDraft] = useState<{ key: string; amount: Amount }>()
  const lastTap = useRef(0)

  const side = step.sides === 'choose' ? chosenSide : slot?.side
  const key = `${slot?.set}:${side}`
  const amount = draft?.key === key ? draft.amount : defaultAmount(plan, side, history)
  const change = (part: Partial<Amount>) => setDraft({ key, amount: { ...amount, ...part } })
  const needSide = step.sides === 'choose' && !chosenSide

  const timed = plan.kind === 'time' || plan.kind === 'phases'
  const onlyStopwatch = plan.kind === 'time' && !amount.seconds
  const useStopwatch = plan.kind === 'time' && !plan.holds && (stopwatch || onlyStopwatch)

  const previous = history.filter((r) => r.workoutId !== workout.id)
  const previousId = previous.toSorted((a, b) => b.at - a.at)[0]?.workoutId
  const previousSets = previous.filter((r) => r.workoutId === previousId)

  /** Случайное двойное касание не должно записать два подхода. */
  const once = (action: () => void) => () => {
    if (Date.now() - lastTap.current < 400) return
    lastTap.current = Date.now()
    action()
  }

  const next = () => (upcoming.length ? go(upcoming[0]) : void db.workouts.update(workout.id, { end: Date.now() }))
  const record = once(async () => {
    if (!slot) return
    await recordSet(workout, index, { ...slot, side }, amount)
    if (plan.kind === 'done' && open.length === 1 && upcoming.length) go(upcoming[0])
  })
  const startTimer = once(() => {
    const slots =
      plan.kind === 'phases' ? open : useStopwatch ? open.slice(0, 1) : open.filter((s) => s.set === slot!.set)
    const timer: Timer = {
      startedAt: Date.now(),
      mode: useStopwatch ? 'stopwatch' : 'timer',
      step: index,
      slots: slots.map((s) => ({ ...s, side: s.side ?? side })),
      plan: { ...plan, seconds: amount.seconds, weight: amount.weight },
    }
    if (getPref('sound')) playCues(cues(timer), 0)
    void db.workouts.update(workout.id, { timer })
  })
  const undo = () => {
    const last = records.toSorted((a, b) => b.at - a.at)[0]
    if (last) void db.sets.delete(last.id)
  }

  return (
    <>
      <h1 className="long">{step.name}</h1>
      {step.optional && <p className="hint">По желанию</p>}
      {step.hint && <p className="lead">{step.hint}</p>}
      {step.video && /^https?:\/\//.test(step.video) && (
        <a className="secondary lead" href={step.video} target="_blank" rel="noreferrer">
          Открыть видео
        </a>
      )}
      <dl className="first">
        <div>
          <dt>План</dt>
          <dd>{planText(plan, step.sides)}</dd>
        </div>
        {previousSets.length > 0 && (
          <div>
            <dt>Прошлый раз, {dayText(previousSets[0].at)}</dt>
            <dd>{setsText(previousSets)}</dd>
          </div>
        )}
        {records.length > 0 && (
          <div>
            <dt>Сегодня</dt>
            <dd>{setsText(records)}</dd>
          </div>
        )}
      </dl>

      {step.plans.length > 1 && !records.length && (
        <div className="segmented first" role="group" aria-label="Как делать">
          {step.plans.map((p, i) => (
            <button key={i} aria-pressed={i === step.planIndex} onClick={() => updateStep(workout, index, { planIndex: i })}>
              {p.kind === 'time' ? 'Удержание' : 'Повторения'}
            </button>
          ))}
        </div>
      )}

      {slot && (
        <section className="slot">
          {step.sides === 'choose' ? (
            <div className="segmented" role="group" aria-label="Сторона">
              {(['left', 'right'] as const).map((s) => (
                <button key={s} aria-pressed={s === chosenSide} onClick={() => setChosenSide(s)}>
                  {SIDE_LABEL[s]}
                </button>
              ))}
            </div>
          ) : (
            plan.kind !== 'done' && (
              <h2>
                {[slot.side && SIDE_LABEL[slot.side], ((plan.sets ?? 1) + step.extra > 1) && `${plan.kind === 'phases' ? 'круг' : 'подход'} ${slot.set + 1}`]
                  .filter(Boolean)
                  .join(', ') || 'Подход'}
              </h2>
            )
          )}
          {plan.kind === 'reps' && (
            <Stepper label="Повторения" value={amount.reps} onChange={(reps) => change({ reps })} step={(v, d) => Math.max(1, v + d)} />
          )}
          {plan.kind === 'time' && !plan.holds && (
            <Stepper label="Секунды" value={amount.seconds} onChange={(seconds) => change({ seconds })} step={(v, d) => Math.max(5, v + 5 * d)} />
          )}
          {plan.kind !== 'done' && plan.kind !== 'phases' &&
            (amount.weight !== undefined ? (
              <Stepper label="Вес, кг" decimal value={amount.weight} onChange={(weight) => change({ weight })} step={changeWeight} />
            ) : (
              <button
                className="link"
                onClick={() =>
                  updateStep(workout, index, {
                    plans: step.plans.map((p, i) => (i === step.planIndex ? { ...p, weight: 0 } : p)),
                  })
                }
              >
                Добавить вес
              </button>
            ))}
          {plan.kind === 'time' && !plan.holds && !onlyStopwatch && (
            <div className="segmented" role="group" aria-label="Как считать время">
              <button aria-pressed={!stopwatch} onClick={() => setStopwatch(false)}>
                Таймер
              </button>
              <button aria-pressed={stopwatch} onClick={() => setStopwatch(true)}>
                Секундомер
              </button>
            </div>
          )}
        </section>
      )}

      <div className="links">
        {records.length > 0 && (
          <button className="link" onClick={undo}>
            Отменить подход
          </button>
        )}
        {!slot && plan.kind !== 'done' && (
          <button className="link" onClick={() => updateStep(workout, index, { extra: step.extra + 1 })}>
            Ещё подход
          </button>
        )}
        {slot && timed && !onlyStopwatch && !plan.holds && plan.kind !== 'phases' && (
          <button className="link" onClick={record}>
            Записать без таймера
          </button>
        )}
      </div>
      {slot && records.length > 0 && <RestClock since={lastAt} />}

      {upcoming.length > 0 && (
        <section className="upcoming">
          <h2>Дальше</h2>
          <ul className="card">
            {upcoming.slice(0, 2).map((i) => (
              <li key={i}>
                <button className="row-button" onClick={() => go(i)}>
                  {workout.steps[i].name}
                  <small>{planText(stepPlan(workout.steps[i]), workout.steps[i].sides)}</small>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="bar">
        <button className="secondary arrow" aria-label="Предыдущее упражнение" disabled={index === 0} onClick={() => go(index - 1)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m15 5-7 7 7 7" />
          </svg>
        </button>
        {slot ? (
          <button className="primary" disabled={needSide} onClick={timed ? startTimer : record}>
            {needSide ? 'Выбери сторону' : timed ? (useStopwatch ? 'Пуск секундомера' : 'Пуск таймера') : 'Готово'}
          </button>
        ) : (
          <button className="primary" onClick={once(next)}>
            {upcoming.length ? 'Дальше' : 'Завершить'}
          </button>
        )}
        <button className="secondary arrow" aria-label="Следующее упражнение" disabled={isLast} onClick={() => go(index + 1)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m9 5 7 7-7 7" />
          </svg>
        </button>
      </div>
    </>
  )
}

function RunningTimer({ workout, timer }: { workout: Workout; timer: Timer }) {
  const now = useNow(100)
  const elapsed = Math.max(0, (now - timer.startedAt) / 1000)
  const segments = timeline(timer)
  const current = segments.find((s) => elapsed < s.end)
  const completed = completedSlots(timer, elapsed).length
  const finished = !current

  useEffect(() => {
    if (completed || finished) void settleTimer(workout.id, false)
  }, [workout.id, completed, finished])

  // Пока приложение было свёрнуто, звук стоял на паузе: после возврата расставляем сигналы заново.
  useEffect(() => {
    const resume = () => {
      if (document.visibilityState === 'visible' && getPref('sound'))
        playCues(cues(timer), (Date.now() - timer.startedAt) / 1000)
    }
    document.addEventListener('visibilitychange', resume)
    return () => document.removeEventListener('visibilitychange', resume)
  }, [timer])

  if (!current) return null
  const slot = timer.slots[current.slot]
  const next = segments[segments.indexOf(current) + 1]
  const value =
    timer.mode === 'stopwatch' && current.type === 'work' ? Math.floor(elapsed - current.start) : Math.ceil(current.end - elapsed)
  const rounds = new Set(timer.slots.map((s) => s.set)).size
  const details = [
    slot.side && SIDE_LABEL[slot.side],
    timer.plan.holds && `${(current.hold ?? 0) + 1} из ${timer.plan.holds}`,
    timer.plan.kind === 'phases' && rounds > 1 && `круг ${slot.set + 1}`,
  ].filter(Boolean)

  return (
    <button
      className={`timer ${current.type}`}
      onClick={() => {
        // Второе касание сразу после «Пуск» не должно остановить таймер.
        if (Date.now() - timer.startedAt < 600) return
        stopCues()
        void settleTimer(workout.id, true)
      }}
    >
      <span className="timer-name">{workout.steps[timer.step].name}</span>
      <span className="timer-label">{current.label}</span>
      <span className="timer-value">{value}</span>
      <span className="timer-side">{details.join(', ')}</span>
      <span className="timer-next">
        {next
          ? `Дальше: ${next.label.toLowerCase()}${Number.isFinite(next.end) ? ` ${next.end - next.start} с` : ''}`
          : timer.mode === 'stopwatch' && timer.plan.seconds
            ? `План ${timer.plan.seconds} с`
            : ' '}
      </span>
      <span>Коснись, чтобы остановить</span>
    </button>
  )
}

function Finish({ workout, records }: { workout: Workout; records: SetRecord[] }) {
  const end = workout.end!
  const lastAt = Math.max(0, ...records.map((r) => r.at))
  const longPause = lastAt > 0 && end - lastAt > 20 * 60_000
  const [byLast, setByLast] = useState(longPause)
  const [note, setNote] = useState(workout.note ?? '')
  const finalEnd = byLast ? lastAt : end
  const done = new Set(records.map((r) => r.step)).size

  const discard = async () => {
    if (!window.confirm('Удалить эту тренировку и все её подходы?')) return
    await deleteWorkout(workout.id)
    replaceRoute('today')
  }

  return (
    <main className="workout">
      <h1 className="long">{workout.name}</h1>
      <dl className="first">
        <div>
          <dt>Время</dt>
          <dd>{clock((finalEnd - workout.start) / 1000)}</dd>
        </div>
        <div>
          <dt>Сделано упражнений</dt>
          <dd>
            {done} из {workout.steps.length}
          </dd>
        </div>
      </dl>
      {longPause && (
        <>
          <p className="hint">После последнего подхода прошло больше 20 минут. Когда закончил?</p>
          <div className="segmented first" role="group" aria-label="Когда закончил">
            <button aria-pressed={byLast} onClick={() => setByLast(true)}>
              С последним подходом
            </button>
            <button aria-pressed={!byLast} onClick={() => setByLast(false)}>
              Сейчас
            </button>
          </div>
        </>
      )}
      <h2 id="note">Заметка</h2>
      <textarea aria-labelledby="note" rows={3} placeholder="Если хочешь" value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="links">
        <button className="link" onClick={() => db.workouts.update(workout.id, { end: undefined })}>
          Вернуться к тренировке
        </button>
        <button className="link danger" onClick={discard}>
          Удалить
        </button>
      </div>
      <div className="bar">
        <button
          className="primary"
          disabled={!records.length}
          onClick={async () => {
            await db.workouts.update(workout.id, { status: 'done', end: finalEnd, note: note.trim() || undefined })
            replaceRoute('progress')
          }}
        >
          {records.length ? 'Сохранить' : 'Нет ни одного подхода'}
        </button>
      </div>
    </main>
  )
}
