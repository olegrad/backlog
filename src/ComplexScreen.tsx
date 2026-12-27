import { useState } from 'react'
import { BackButton } from './BackButton'
import { CardActions } from './CardActions'
import { planText, plural, variantsText } from './format'
import type { LibraryData } from './Library'
import type { Complex, ComplexItem, Part, Place, Ref } from './model'
import { href } from './route'

const PARTS: [Part, string][] = [
  ['start', 'Начало'],
  ['main', 'Основа'],
  ['end', 'Конец'],
]

export function ComplexScreen({ complex, data }: { complex: Complex; data: LibraryData }) {
  const [chosen, setPlace] = useState<Place>()
  // Место могли убрать при правке.
  const place = complex.variants.find((v) => v.place === chosen)?.place ?? complex.variants[0].place
  const items = complex.items.filter((i) => !i.onlyIn || i.onlyIn === place)
  const parts = PARTS.map(([id, title]) => ({ id, title, items: items.filter((i) => i.part === id) })).filter(
    (p) => p.items.length,
  )

  return (
    <>
      <BackButton />
      <h1 className="long">{complex.name}</h1>
      <p className="hint">
        {variantsText(complex)}
        {complex.minutes && `, около ${complex.minutes} минут`}
        {complex.status === 'archive' && ', в архиве'}
      </p>
      {complex.clarify && <p className="clarify">Уточнить: {complex.clarify}</p>}
      {complex.note && <p className="hint">{complex.note}</p>}
      {complex.variants.length > 1 && (
        <div className="segmented first" role="group" aria-label="Место">
          {complex.variants.map((v) => (
            <button key={v.place} aria-pressed={v.place === place} onClick={() => setPlace(v.place)}>
              {v.place === 'home' ? 'Дома' : 'В зале'}
            </button>
          ))}
        </div>
      )}
      <p className="actions first">
        <a className="primary" href={href('today', 'start', complex.id)}>
          К тренировке
        </a>
      </p>
      <CardActions kind="complex" row={complex} complexes={data.complexes} />
      {parts.map((part) => (
        <section key={part.id}>
          {parts.length > 1 && <h2>{part.title}</h2>}
          <ul className={parts.length > 1 ? 'card' : 'card first'}>
            {part.items.map((item, i) => (
              <ItemRow key={i} item={item} place={place} data={data} />
            ))}
          </ul>
        </section>
      ))}
    </>
  )
}

function ItemRow({ item, place, data }: { item: ComplexItem; place: Place; data: LibraryData }) {
  const nameOf = (ref: Ref) =>
    'exercise' in ref ? data.exercises.get(ref.exercise)?.name : `Комплекс «${data.complexes.get(ref.complex)?.name}»`
  const extra = (
    <>
      {item.optional && <small>По желанию</small>}
      {item.alt && <small>Можно заменить: {nameOf(item.alt)}</small>}
    </>
  )

  if ('complex' in item.ref) {
    const nested = data.complexes.get(item.ref.complex)
    return (
      <li>
        <a href={href('library', 'complex', item.ref.complex)}>
          {nameOf(item.ref)}
          <small>{plural(nested?.items.length ?? 0, 'пункт', 'пункта', 'пунктов')}</small>
          {extra}
        </a>
      </li>
    )
  }

  const e = data.exercises.get(item.ref.exercise)
  if (!e) return null
  const plan = (place === 'gym' && item.gymPlan) || item.plan
  return (
    <li>
      <a href={href('library', 'exercise', e.id)}>
        {e.name}
        <small>{(plan ? [plan] : e.plans).map((p) => planText(p, e.sides)).join(' или ')}</small>
        {extra}
      </a>
    </li>
  )
}
