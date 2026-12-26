import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState } from 'react'
import { type Backup, diff, type Diff, makeBackup, parseBackup } from './backup'
import { db } from './db'
import type { Complex, Exercise } from './model'

interface Preview {
  backup: Backup
  exercises: Diff<Exercise>
  complexes: Diff<Complex>
}

const readAll = () =>
  db.transaction('r', db.exercises, db.complexes, async () => ({
    exercises: await db.exercises.toArray(),
    complexes: await db.complexes.toArray(),
  }))

export function DataSettings() {
  const input = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<Preview>()
  const [message, setMessage] = useState('')
  const count = useLiveQuery(() => db.exercises.count())

  async function choose(file: File) {
    setMessage('')
    setPreview(undefined)
    try {
      const current = await readAll()
      const backup = parseBackup(await file.text(), current)
      setPreview({
        backup,
        exercises: diff(current.exercises, backup.exercises),
        complexes: diff(current.complexes, backup.complexes),
      })
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Не получилось прочитать файл.')
    }
  }

  async function apply({ exercises, complexes }: Preview) {
    try {
      await db.transaction('rw', db.exercises, db.complexes, async () => {
        await db.exercises.bulkPut([...exercises.added, ...exercises.changed])
        await db.complexes.bulkPut([...complexes.added, ...complexes.changed])
      })
      setPreview(undefined)
      setMessage('Готово, база загружена.')
      void navigator.storage?.persist?.()
    } catch {
      setMessage('Не получилось сохранить. Данные на телефоне не изменились.')
    }
  }

  async function exportAll() {
    setMessage('')
    const { exercises, complexes } = await readAll()
    const name = `backlog-${new Date().toLocaleDateString('sv')}.backup.json`
    const file = new File([JSON.stringify(makeBackup(exercises, complexes), null, 1)], name, { type: 'application/json' })
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] })
        return
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return
      }
    }
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = name
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }

  const nothingNew =
    preview && [preview.exercises, preview.complexes].every((d) => d.added.length + d.changed.length === 0)

  return (
    <>
      <h2>Данные</h2>
      <div className="actions">
        <button className="secondary" onClick={() => input.current!.click()}>
          Импортировать файл
        </button>
        <button className="secondary" disabled={!count} onClick={exportAll}>
          Сохранить копию
        </button>
      </div>
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) void choose(file)
        }}
      />
      {preview && (
        <section className="empty">
          <h2>{nothingNew ? 'Всё уже загружено' : 'Что изменится'}</h2>
          <Summary title="Упражнения" diff={preview.exercises} />
          <Summary title="Комплексы" diff={preview.complexes} />
          {!nothingNew && <p>Остальное на телефоне останется как есть.</p>}
          <div className="actions">
            {!nothingNew && (
              <button className="primary" onClick={() => apply(preview)}>
                Загрузить
              </button>
            )}
            <button className="secondary" onClick={() => setPreview(undefined)}>
              {nothingNew ? 'Закрыть' : 'Отмена'}
            </button>
          </div>
        </section>
      )}
      <p className="hint" role="status">
        {message}
      </p>
    </>
  )
}

function Summary({ title, diff }: { title: string; diff: Diff<{ name: string }> }) {
  return (
    <>
      <p>
        {title}: добавится {diff.added.length}, изменится {diff.changed.length}, без изменений {diff.same}
      </p>
      {diff.changed.length > 0 && <p>Будут заменены: {diff.changed.map((x) => x.name).join(', ')}</p>}
    </>
  )
}
