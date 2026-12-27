import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { db } from './db'
import { addItems, canNest, cleanPlan, fromRows, moveRow, type Row, toRows } from './edit'
import { NotFound } from './ExerciseEdit'
import { EditBar, Field, PlanEditor } from './fields'
import { planText, plural, TYPE_LABEL } from './format'
import type { LibraryData } from './Library'
import type { Complex, ComplexItem, ComplexType, Part, Place, Plan, Ref } from './model'
import { Picker } from './Picker'
import { replaceRoute } from './route'

const PART_LABEL: Record<Part, string> = { start: 'Начало', main: 'Основа', end: 'Конец' }
const PLACES: [Place, string][] = [
  ['home', 'Дома'],
  ['gym', 'В зале'],
]

const blank = (): Complex => ({
  id: crypto.randomUUID(),
  name: '',
  variants: [{ place: 'home', type: 'soft' }],
  items: [],
  status: 'active',
})

export function ComplexEdit({ id, copyOf }: { id: string; copyOf?: string }) {
  const data = useLiveQuery(async (): Promise<LibraryData> => {
    const [exercises, complexes] = await Promise.all([db.exercises.toArray(), db.complexes.toArray()])
    return { exercises: new Map(exercises.map((e) => [e.id, e])), complexes: new Map(complexes.map((c) => [c.id, c])) }
  })
  if (!data) return null
  const source = data.complexes.get(copyOf ?? id)
  if (!source && (id !== 'new' || copyOf)) return <NotFound />
  return <Form source={source} isNew={id === 'new'} data={data} />
}

function Form({ source, isNew, data }: { source?: Complex; isNew: boolean; data: LibraryData }) {
  const [initial] = useState<Complex>(() =>
    isNew ? (source ? { ...source, id: crypto.randomUUID(), name: `${source.name}, копия`, status: 'active' } : blank()) : source!,
  )
  const [draft, setDraft] = useState(initial)
  const [initialRows] = useState(() => toRows(initial.items))
  const [rows, setRows] = useState<Row[]>(initialRows)
  const [open, setOpen] = useState<string>()
  const [picking, setPicking] = useState(false)
  const [error, setError] = useState<string>()
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [])
  const set = (change: Partial<Complex>) => setDraft((d) => ({ ...d, ...change }))
  const { list, dragging, start } = useDrag(setRows)

  const hasGym = draft.variants.some((v) => v.place === 'gym')
  const bothPlaces = draft.variants.length > 1
  const count = rows.length - 3
  const nameOf = (ref: Ref) =>
    'exercise' in ref ? data.exercises.get(ref.exercise)?.name : `Комплекс «${data.complexes.get(ref.complex)?.name}»`

  const setItem = (key: string, change: Partial<ComplexItem>) =>
    setRows((all) => all.map((r) => (r.key === key && 'item' in r ? { ...r, item: { ...r.item, ...change } } : r)))

  const setType = (place: Place, type: ComplexType | '') =>
    set({
      variants: PLACES.flatMap(([p]) => {
        const t = p === place ? type : draft.variants.find((v) => v.place === p)?.type
        return t ? [{ place: p, type: t }] : []
      }),
    })

  async function save() {
    if (!draft.name.trim()) return setError('Впиши название.')
    if (!draft.variants.length) return setError('Выбери, где делаешь: дома или в зале.')
    if (!count) return setError('Добавь хотя бы одно упражнение.')
    const items: ComplexItem[] = []
    for (const item of fromRows(rows)) {
      const plan = item.plan && cleanPlan(item.plan)
      const gymPlan = bothPlaces && item.gymPlan ? cleanPlan(item.gymPlan) : undefined
      if ((item.plan && !plan) || (bothPlaces && item.gymPlan && !gymPlan))
        return setError(`Заполни фазы: «${nameOf(item.ref)}».`)
      items.push({ ...item, plan, gymPlan, onlyIn: bothPlaces ? item.onlyIn : undefined })
    }
    try {
      await db.complexes.put({
        ...draft,
        name: draft.name.trim(),
        note: draft.note?.trim() || undefined,
        clarify: draft.clarify?.trim() || undefined,
        items,
      })
    } catch {
      return setError('Не получилось сохранить.')
    }
    if (isNew) replaceRoute('library', 'complex', draft.id)
    else window.history.back()
  }

  if (picking)
    return (
      <Picker
        data={data}
        nestable={[...data.complexes.values()].filter((c) => c.status === 'active' && canNest(c.id, draft.id, data.complexes))}
        onCancel={() => setPicking(false)}
        onAdd={(refs) => {
          setRows((r) => addItems(r, refs.map((ref) => ({ ref, part: 'main' }))))
          setPicking(false)
        }}
      />
    )

  return (
    <main className="workout">
      <h1 className="long">{isNew ? 'Новый комплекс' : 'Правка комплекса'}</h1>
      <Field label="Название">
        {(f) => <input id={f} className="input" value={draft.name} onChange={(e) => set({ name: e.target.value })} />}
      </Field>
      <div className="two">
        {PLACES.map(([place, label]) => (
          <Field key={place} label={label}>
            {(f) => (
              <select id={f} value={draft.variants.find((v) => v.place === place)?.type ?? ''} onChange={(e) => setType(place, e.target.value as ComplexType | '')}>
                <option value="">не делаю</option>
                {Object.entries(TYPE_LABEL).map(([type, text]) => (
                  <option key={type} value={type}>
                    {text}
                  </option>
                ))}
              </select>
            )}
          </Field>
        ))}
      </div>

      <div className="card first">
        <label className="toggle">
          Предлагать утром
          <input type="checkbox" role="switch" checked={draft.morning ?? false} onChange={(e) => set({ morning: e.target.checked || undefined })} />
        </label>
      </div>

      <h2>{plural(count, 'пункт', 'пункта', 'пунктов')}</h2>
      <ul className="edit-list" ref={list}>
        {rows.map((row, i) => {
          if ('header' in row)
            return (
              <li key={row.key} className="part-header">
                {PART_LABEL[row.header]}
              </li>
            )
          const { item } = row
          const e = 'exercise' in item.ref ? data.exercises.get(item.ref.exercise) : undefined
          const expanded = open === row.key
          const base = item.plan ?? e?.plans[0]
          return (
            <li key={row.key} className={dragging === row.key ? 'edit-item dragging' : 'edit-item'}>
              <div className="edit-head">
                <button className="row-button" aria-expanded={expanded} onClick={() => setOpen(expanded ? undefined : row.key)}>
                  {nameOf(item.ref) ?? 'Удалённая запись'}
                  <small>
                    {e && base ? planText(base, e.sides) : ''}
                    {e && bothPlaces && item.gymPlan && `; в зале ${planText(item.gymPlan, e.sides)}`}
                    {item.optional && ', по желанию'}
                  </small>
                </button>
                <button
                  className="handle"
                  aria-label={`Переместить: ${nameOf(item.ref)}. Стрелки вверх и вниз`}
                  onPointerDown={(ev) => {
                    ev.preventDefault()
                    setOpen(undefined)
                    start(row.key, ev.clientY)
                  }}
                  onKeyDown={(ev) => {
                    const by = ev.key === 'ArrowUp' ? -1 : ev.key === 'ArrowDown' ? 1 : 0
                    if (!by) return
                    ev.preventDefault()
                    setRows((r) => moveRow(r, i, i + by))
                  }}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M5 8h14M5 12h14M5 16h14" />
                  </svg>
                </button>
              </div>
              {expanded && (
                <div className="edit-body">
                  {e && (
                    <OwnPlan
                      label={bothPlaces ? 'Свой план для дома' : 'Свой план в этом комплексе'}
                      plan={item.plan}
                      fallback={e.plans[0]}
                      onChange={(plan) => setItem(row.key, { plan })}
                    />
                  )}
                  {e && bothPlaces && hasGym && (
                    <OwnPlan label="Свой план для зала" plan={item.gymPlan} fallback={base!} onChange={(gymPlan) => setItem(row.key, { gymPlan })} />
                  )}
                  {bothPlaces && (
                    <Field label="Где делать">
                      {(f) => (
                        <select id={f} value={item.onlyIn ?? ''} onChange={(ev) => setItem(row.key, { onlyIn: (ev.target.value || undefined) as Place | undefined })}>
                          <option value="">Дома и в зале</option>
                          <option value="home">Только дома</option>
                          <option value="gym">Только в зале</option>
                        </select>
                      )}
                    </Field>
                  )}
                  <label className="toggle">
                    По желанию
                    <input type="checkbox" role="switch" checked={item.optional ?? false} onChange={(ev) => setItem(row.key, { optional: ev.target.checked || undefined })} />
                  </label>
                  {item.alt && (
                    <button className="link" onClick={() => setItem(row.key, { alt: undefined })}>
                      Убрать замену: {nameOf(item.alt)}
                    </button>
                  )}
                  <button className="link danger" onClick={() => setRows((r) => r.filter((x) => x.key !== row.key))}>
                    Убрать из комплекса
                  </button>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <button className="secondary wide" onClick={() => setPicking(true)}>
        Добавить упражнения
      </button>
      <Field label="Заметка">
        {(f) => <textarea id={f} rows={2} value={draft.note ?? ''} onChange={(e) => set({ note: e.target.value })} />}
      </Field>
      <Field label="Уточнить позже">
        {(f) => <input id={f} className="input" value={draft.clarify ?? ''} onChange={(e) => set({ clarify: e.target.value })} />}
      </Field>
      <EditBar dirty={draft !== initial || rows !== initialRows} error={error} onSave={save} />
    </main>
  )
}

interface OwnPlanProps {
  label: string
  plan?: Plan
  fallback: Plan
  onChange: (plan?: Plan) => void
}

function OwnPlan({ label, plan, fallback, onChange }: OwnPlanProps) {
  return (
    <>
      <label className="toggle">
        {label}
        <input type="checkbox" role="switch" checked={Boolean(plan)} onChange={(e) => onChange(e.target.checked ? { ...fallback } : undefined)} />
      </label>
      {plan && <PlanEditor plan={plan} onChange={onChange} />}
    </>
  )
}

/** Перетаскивание за ручку. Строка меняется местами, когда палец проходит середину соседней. */
function useDrag(setRows: React.Dispatch<React.SetStateAction<Row[]>>) {
  const list = useRef<HTMLUListElement>(null)
  const [dragging, setDragging] = useState<string>()
  const pointer = useRef(0)

  useEffect(() => {
    if (!dragging) return
    let frame = 0
    const onMove = (e: PointerEvent) => {
      pointer.current = e.clientY
    }
    const onEnd = () => setDragging(undefined)
    const tick = () => {
      const y = pointer.current
      // У края экрана список сам прокручивается.
      if (y < 90) window.scrollBy(0, -8)
      else if (y > window.innerHeight - 150) window.scrollBy(0, 8)
      const boxes = [...list.current!.children].map((el) => el.getBoundingClientRect())
      setRows((rows) => {
        const i = rows.findIndex((r) => r.key === dragging)
        const middle = (k: number) => boxes[k].top + boxes[k].height / 2
        if (i < 0 || boxes.length !== rows.length) return rows
        if (i > 1 && y < middle(i - 1)) return moveRow(rows, i, i - 1)
        if (i < rows.length - 1 && y > middle(i + 1)) return moveRow(rows, i, i + 1)
        return rows
      })
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onEnd)
    window.addEventListener('pointercancel', onEnd)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onEnd)
      window.removeEventListener('pointercancel', onEnd)
    }
  }, [dragging, setRows])

  return {
    list,
    dragging,
    start: (key: string, y: number) => {
      pointer.current = y
      setDragging(key)
    },
  }
}
