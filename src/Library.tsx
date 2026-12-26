import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import { PLACE_LABEL, planText, plural, TYPE_LABEL } from './format'
import type { Complex, ComplexItem, Exercise } from './model'

export function Library() {
  const data = useLiveQuery(async () => ({
    exercises: await db.exercises.toArray(),
    complexes: await db.complexes.toArray(),
  }))
  if (!data) return null
  if (!data.exercises.length)
    return (
      <section className="empty">
        <h2>База не загружена</h2>
        <p>Открой «Настройки» и нажми «Импортировать файл».</p>
      </section>
    )

  const exercises = new Map(data.exercises.map((e) => [e.id, e]))
  const complexes = new Map(data.complexes.map((c) => [c.id, c]))
  const collator = new Intl.Collator('ru', { numeric: true })
  const byGroup = Map.groupBy(
    data.exercises.toSorted((a, b) => collator.compare(a.id, b.id)),
    (e) => e.group,
  )
  const byStatus = (status: Complex['status']) => data.complexes.filter((c) => c.status === status)

  return (
    <>
      <h2>Комплексы</h2>
      {byStatus('active').map((c) => (
        <ComplexCard key={c.id} complex={c} exercises={exercises} complexes={complexes} />
      ))}
      {byStatus('archive').length > 0 && <h2>Архив комплексов</h2>}
      {byStatus('archive').map((c) => (
        <ComplexCard key={c.id} complex={c} exercises={exercises} complexes={complexes} />
      ))}
      <h2>Упражнения</h2>
      {[...byGroup].map(([group, list]) => (
        <details key={group}>
          <summary>
            {group}
            <small>{plural(list.length, 'упражнение', 'упражнения', 'упражнений')}</small>
          </summary>
          <ul>
            {list.map((e) => (
              <li key={e.id}>
                <span>{e.name}</span>
                <small>{e.plans.map((p) => planText(p, e.sides)).join(' или ')}</small>
                {e.hint && <small>{e.hint}</small>}
                {e.status === 'archive' && <small>В архиве</small>}
                {e.clarify && <Clarify text={e.clarify} />}
              </li>
            ))}
          </ul>
        </details>
      ))}
    </>
  )
}

interface CardProps {
  complex: Complex
  exercises: Map<string, Exercise>
  complexes: Map<string, Complex>
}

function ComplexCard({ complex, exercises, complexes }: CardProps) {
  const nameOf = (ref: ComplexItem['ref']) =>
    'exercise' in ref ? exercises.get(ref.exercise)?.name : `Комплекс «${complexes.get(ref.complex)?.name}»`

  return (
    <details>
      <summary>
        {complex.name}
        <small>
          {complex.variants
            .map((v) => (complex.variants.length > 1 ? `${PLACE_LABEL[v.place]} ${TYPE_LABEL[v.type]}` : TYPE_LABEL[v.type]))
            .join(', ')}
          {', '}
          {plural(complex.items.length, 'пункт', 'пункта', 'пунктов')}
        </small>
      </summary>
      {complex.clarify && <Clarify text={complex.clarify} />}
      {complex.note && <p className="hint">{complex.note}</p>}
      <ol>
        {complex.items.map((item, i) => {
          const e = 'exercise' in item.ref ? exercises.get(item.ref.exercise) : undefined
          const plan = item.plan ?? e?.plans[0]
          return (
            <li key={i}>
              <span>{nameOf(item.ref)}</span>
              {e && plan && <small>{planText(plan, e.sides)}</small>}
              {e && item.gymPlan && <small>В зале: {planText(item.gymPlan, e.sides)}</small>}
              {item.alt && <small>Можно заменить: {nameOf(item.alt)}</small>}
              {item.onlyIn && (
                <small>
                  Только {PLACE_LABEL[item.onlyIn]}
                  {item.optional && ', по желанию'}
                </small>
              )}
            </li>
          )
        })}
      </ol>
    </details>
  )
}

const Clarify = ({ text }: { text: string }) => <small className="clarify">Уточнить: {text}</small>
