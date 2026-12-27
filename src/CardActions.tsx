import { db } from './db'
import { usedIn } from './edit'
import type { Complex, Exercise } from './model'
import { href, replaceRoute } from './route'

interface Props {
  kind: 'exercise' | 'complex'
  row: Exercise | Complex
  complexes: Map<string, Complex>
}

/** Правка, копия, архив и удаление. Прошлые тренировки хранят свою копию плана, поэтому не меняются. */
export function CardActions({ kind, row, complexes }: Props) {
  const table = kind === 'exercise' ? db.exercises : db.complexes
  const archived = row.status === 'archive'
  const users = usedIn(kind, row.id, complexes.values())

  const remove = async () => {
    if (users.length)
      return window.alert(`Сначала убери из комплексов: ${users.map((c) => c.name).join(', ')}. Или отправь в архив.`)
    if (!window.confirm(`Удалить «${row.name}»? Вернуть можно только из копии. Прошлые тренировки останутся.`)) return
    await table.delete(row.id)
    replaceRoute('library')
  }

  return (
    <div className="links card-actions">
      <a className="link" href={href('edit', kind, row.id)}>
        Изменить
      </a>
      <a className="link" href={href('edit', kind, 'new', row.id)}>
        Копия
      </a>
      <button className="link" onClick={() => table.update(row.id, { status: archived ? 'active' : 'archive' })}>
        {archived ? 'Из архива' : 'В архив'}
      </button>
      <button className="link danger" onClick={remove}>
        Удалить
      </button>
    </div>
  )
}
