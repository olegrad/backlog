import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState } from 'react'
import { type Backup, diff, type Diff, makeBackup, parseBackup } from './backup'
import { db } from './db'
import type { Complex, Exercise, PainMark, PainScale, SetRecord, Workout } from './model'

interface Preview {
  backup: Backup
  exercises: Diff<Exercise>
  complexes: Diff<Complex>
  workouts: Diff<Workout>
  sets: Diff<SetRecord>
  pain: Diff<PainMark>
  scales: Diff<PainScale>
}

const readAll = () =>
  db.transaction('r', db.tables, async () => ({
    exercises: await db.exercises.toArray(),
    complexes: await db.complexes.toArray(),
    workouts: await db.workouts.toArray(),
    sets: await db.sets.toArray(),
    pain: await db.pain.toArray(),
    scales: await db.scales.toArray(),
  }))

export function DataSettings() {
  const input = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<Preview>()
  const [message, setMessage] = useState('')
  const count = useLiveQuery(() => Promise.all([db.exercises.count(), db.pain.count()]).then(([a, b]) => a + b))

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
        workouts: diff(current.workouts, backup.workouts),
        sets: diff(current.sets, backup.sets),
        pain: diff(current.pain, backup.pain),
        scales: diff(current.scales, backup.scales),
      })
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Не получилось прочитать файл.')
    }
  }

  async function apply({ exercises, complexes, workouts, sets, pain, scales }: Preview) {
    try {
      await db.transaction('rw', db.tables, async () => {
        await db.exercises.bulkPut([...exercises.added, ...exercises.changed])
        await db.complexes.bulkPut([...complexes.added, ...complexes.changed])
        await db.workouts.bulkPut([...workouts.added, ...workouts.changed])
        await db.sets.bulkPut([...sets.added, ...sets.changed])
        await db.pain.bulkPut([...pain.added, ...pain.changed])
        await db.scales.bulkPut([...scales.added, ...scales.changed])
      })
      setPreview(undefined)
      setMessage('Готово, данные загружены.')
      void navigator.storage?.persist?.()
    } catch {
      setMessage('Не получилось сохранить. Данные на телефоне не изменились.')
    }
  }

  async function exportAll() {
    setMessage('')
    const all = await readAll()
    const name = `backlog-${new Date().toLocaleDateString('sv')}.backup.json`
    const file = new File([JSON.stringify(makeBackup(all), null, 1)], name, { type: 'application/json' })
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
    preview && [preview.exercises, preview.complexes, preview.workouts, preview.sets, preview.pain, preview.scales].every((d) => d.added.length + d.changed.length === 0)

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
          {preview.backup.workouts.length > 0 && (
            <>
              <Summary title="Тренировки" diff={preview.workouts} />
              <Summary title="Подходы" diff={{ ...preview.sets, changed: [] }} changed={preview.sets.changed.length} />
            </>
          )}
          {preview.backup.pain.length > 0 && (
            <Summary title="Отметки боли" diff={{ ...preview.pain, changed: [] }} changed={preview.pain.changed.length} />
          )}
          {preview.backup.scales.length > 0 && <Summary title="Названия шкал боли" diff={preview.scales} />}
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

function Summary({ title, diff, changed = diff.changed.length }: { title: string; diff: Omit<Diff<unknown>, 'changed'> & { changed: { name: string }[] }; changed?: number }) {
  return (
    <>
      <p>
        {title}: добавится {diff.added.length}, изменится {changed}, без изменений {diff.same}
      </p>
      {diff.changed.length > 0 && <p>Будут заменены: {diff.changed.map((x) => x.name).join(', ')}</p>}
    </>
  )
}
