import { BackButton } from './BackButton'
import { CardActions } from './CardActions'
import { usedIn } from './edit'
import { num, planText } from './format'
import type { LibraryData } from './Library'
import type { Exercise } from './model'
import { href } from './route'

const SIDES: Record<Exercise['sides'], string> = {
  none: '',
  each: 'Каждая отдельно',
  choose: 'Выбирается при выполнении',
}

export function ExerciseScreen({ exercise: e, data }: { exercise: Exercise; data: LibraryData }) {
  const users = usedIn('exercise', e.id, data.complexes.values())
  const facts: [string, string | undefined][] = [
    ['План', e.plans.map((p) => planText(p, e.sides)).join(' или ')],
    ['Стороны', SIDES[e.sides]],
    ['Последний вес', e.weight?.last && `${num(e.weight.last)} кг`],
    ['Начать с', e.weight?.start && e.weight.start !== e.weight.last ? `${num(e.weight.start)} кг` : undefined],
    ['Инвентарь', e.equipment.join(', ')],
    ['Группа', e.group],
    ['Утром', e.skipMorning ? 'Не предлагать' : undefined],
  ].map(([k, v]) => [k as string, v ? String(v) : undefined])

  return (
    <>
      <BackButton />
      <h1 className="long">{e.name}</h1>
      {e.status === 'archive' && <p className="hint">В архиве</p>}
      {e.hint && <p className="lead">{e.hint}</p>}
      {e.clarify && <p className="clarify">Уточнить: {e.clarify}</p>}
      {e.video && /^https?:\/\//.test(e.video) && (
        <p className="actions lead">
          <a className="secondary" href={e.video} target="_blank" rel="noreferrer">
            Открыть видео
          </a>
        </p>
      )}
      <dl className="first">
        {facts.map(
          ([label, value]) =>
            value && (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ),
        )}
      </dl>
      <p>
        <a className="link" href={href('progress', 'exercise', e.id)}>
          Прогресс по упражнению
        </a>
      </p>
      <CardActions kind="exercise" row={e} complexes={data.complexes} />
      {users.length > 0 && (
        <>
          <h2>В комплексах</h2>
          <ul className="card">
            {users.map((c) => (
              <li key={c.id}>
                <a href={href('library', 'complex', c.id)}>
                  {c.name}
                  {c.status === 'archive' && <small>В архиве</small>}
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}
