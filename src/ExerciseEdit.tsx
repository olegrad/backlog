import { useLiveQuery } from 'dexie-react-hooks'
import { useLayoutEffect, useState } from 'react'
import { db } from './db'
import { cleanPlan } from './edit'
import { EditBar, Field, PlanEditor } from './fields'
import type { Exercise, Plan } from './model'
import { replaceRoute } from './route'

const blank = (): Exercise => ({
  id: crypto.randomUUID(),
  name: '',
  group: 'Мои упражнения',
  sides: 'none',
  plans: [{ kind: 'reps', sets: 1 }],
  equipment: [],
  status: 'active',
})

/** id = «new» создаёт упражнение, copyOf берёт за основу другое. */
export function ExerciseEdit({ id, copyOf }: { id: string; copyOf?: string }) {
  const all = useLiveQuery(() => db.exercises.toArray())
  if (!all) return null
  const source = all.find((e) => e.id === (copyOf ?? id))
  if (!source && (id !== 'new' || copyOf)) return <NotFound />
  return <Form source={source} isNew={id === 'new'} all={all} />
}

export function NotFound() {
  return (
    <main>
      <h1>Запись не найдена</h1>
      <div className="actions first">
        <button className="primary" onClick={() => replaceRoute('library')}>
          К базе
        </button>
      </div>
    </main>
  )
}

function Form({ source, isNew, all }: { source?: Exercise; isNew: boolean; all: Exercise[] }) {
  const [initial] = useState<Exercise>(() =>
    isNew ? (source ? { ...source, id: crypto.randomUUID(), name: `${source.name}, копия`, status: 'active' } : blank()) : source!,
  )
  const [draft, setDraft] = useState(initial)
  const [error, setError] = useState<string>()
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [])
  const set = (change: Partial<Exercise>) => setDraft((d) => ({ ...d, ...change }))
  const setPlan = (i: number, plan: Plan) => set({ plans: draft.plans.map((p, k) => (k === i ? plan : p)) })

  const groups = [...new Set([...all.map((e) => e.group), draft.group])]
  const known = [...new Set([...all.flatMap((e) => e.equipment), ...draft.equipment])].sort((a, b) => a.localeCompare(b, 'ru'))

  async function save() {
    const plans = draft.plans.map(cleanPlan)
    if (!draft.name.trim()) return setError('Впиши название.')
    if (plans.some((p) => !p)) return setError('Добавь хотя бы одну фазу с секундами.')
    const text = (s?: string) => s?.trim() || undefined
    const video = text(draft.video)
    if (video && !/^https?:\/\/\S+$/.test(video)) return setError('Ссылка должна начинаться с https://')
    try {
      await db.exercises.put({
        ...draft,
        name: draft.name.trim(),
        hint: text(draft.hint),
        video,
        clarify: text(draft.clarify),
        plans: plans as Plan[],
      })
    } catch {
      return setError('Не получилось сохранить.')
    }
    if (isNew) replaceRoute('library', 'exercise', draft.id)
    else window.history.back()
  }

  return (
    <main className="workout">
      <h1 className="long">{isNew ? 'Новое упражнение' : 'Правка упражнения'}</h1>
      <Field label="Название">
        {(f) => <input id={f} className="input" value={draft.name} onChange={(e) => set({ name: e.target.value })} />}
      </Field>
      <Field label="Подсказка по технике">
        {(f) => <textarea id={f} rows={3} value={draft.hint ?? ''} onChange={(e) => set({ hint: e.target.value })} />}
      </Field>

      {draft.plans.map((plan, i) => (
        <section key={i}>
          <h2>{i === 0 ? 'План' : 'Другой способ'}</h2>
          <PlanEditor plan={plan} onChange={(p) => setPlan(i, p)} />
          {i > 0 && (
            <button className="link danger" onClick={() => set({ plans: draft.plans.filter((_, k) => k !== i) })}>
              Убрать этот способ
            </button>
          )}
        </section>
      ))}
      {draft.plans.length < 2 && (
        <button className="link" onClick={() => set({ plans: [...draft.plans, { kind: 'time', sets: 1 }] })}>
          Добавить другой способ
        </button>
      )}

      <Field label="Стороны">
        {(f) => (
          <select id={f} value={draft.sides} onChange={(e) => set({ sides: e.target.value as Exercise['sides'] })}>
            <option value="none">Не различаются</option>
            <option value="each">Каждая отдельно</option>
            <option value="choose">Выбирать при выполнении</option>
          </select>
        )}
      </Field>
      <Field label="Группа">
        {(f) => (
          <select id={f} value={draft.group} onChange={(e) => set({ group: e.target.value })}>
            {groups.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        )}
      </Field>
      <h2>Инвентарь</h2>
      <div className="chips">
        {known.map((x) => {
          const on = draft.equipment.includes(x)
          return (
            <button
              key={x}
              aria-pressed={on}
              onClick={() => set({ equipment: on ? draft.equipment.filter((y) => y !== x) : [...draft.equipment, x] })}
            >
              {x}
            </button>
          )
        })}
      </div>
      <div className="card first">
        <label className="toggle">
          Не предлагать утром
          <input type="checkbox" role="switch" checked={draft.skipMorning ?? false} onChange={(e) => set({ skipMorning: e.target.checked || undefined })} />
        </label>
      </div>
      <Field label="Ссылка на видео">
        {(f) => (
          <input id={f} className="input" type="url" autoCapitalize="off" autoCorrect="off" placeholder="https://" value={draft.video ?? ''} onChange={(e) => set({ video: e.target.value })} />
        )}
      </Field>
      <Field label="Уточнить позже">
        {(f) => <input id={f} className="input" value={draft.clarify ?? ''} onChange={(e) => set({ clarify: e.target.value })} />}
      </Field>
      <EditBar dirty={draft !== initial} error={error} onSave={save} />
    </main>
  )
}
