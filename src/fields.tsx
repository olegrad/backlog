import { type ReactNode, useId, useState } from 'react'
import { num } from './format'
import type { Plan } from './model'

export function Field({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children(id)}
    </div>
  )
}

interface NumberProps {
  label: string
  value?: number
  decimal?: boolean
  onChange: (value?: number) => void
}

function NumberInput({ label, value, decimal, onChange }: NumberProps) {
  const [text, setText] = useState<string>()
  return (
    <input
      aria-label={label}
      inputMode={decimal ? 'decimal' : 'numeric'}
      placeholder="–"
      value={text ?? (value === undefined ? '' : num(value))}
      onFocus={(e) => e.target.select()}
      onBlur={() => setText(undefined)}
      onChange={(e) => {
        setText(e.target.value)
        const n = Number(e.target.value.replace(',', '.'))
        if (e.target.value.trim() === '') onChange(undefined)
        else if (Number.isFinite(n) && n >= 0) onChange(decimal ? n : Math.round(n))
      }}
    />
  )
}

type NumberKey = 'sets' | 'setsMax' | 'reps' | 'repsMax' | 'seconds' | 'secondsMax' | 'holds' | 'weight'

const KINDS: [Plan['kind'], string][] = [
  ['reps', 'Повторы'],
  ['time', 'Время'],
  ['phases', 'Фазы'],
  ['done', 'Без счёта'],
]

export function PlanEditor({ plan, onChange }: { plan: Plan; onChange: (plan: Plan) => void }) {
  const row = (label: string, a: NumberKey, b?: NumberKey, decimal?: boolean) => (
    <div className="number-row">
      <span>{label}</span>
      <NumberInput label={b ? `${label}, от` : label} decimal={decimal} value={plan[a]} onChange={(v) => onChange({ ...plan, [a]: v })} />
      {b && (
        <>
          <span>до</span>
          <NumberInput label={`${label}, до`} value={plan[b]} onChange={(v) => onChange({ ...plan, [b]: v })} />
        </>
      )}
    </div>
  )
  const phases = plan.phases ?? []
  const setPhase = (i: number, change: Partial<(typeof phases)[number]>) =>
    onChange({ ...plan, phases: phases.map((p, k) => (k === i ? { ...p, ...change } : p)) })

  return (
    <div className="plan-editor">
      <div className="segmented" role="group" aria-label="Как считать">
        {KINDS.map(([kind, label]) => (
          <button
            key={kind}
            type="button"
            aria-pressed={plan.kind === kind}
            onClick={() =>
              onChange({ ...plan, kind, ...(kind === 'phases' && !phases.length && { phases: [{ name: 'Тянуть', seconds: 15 }] }) })
            }
          >
            {label}
          </button>
        ))}
      </div>
      {plan.kind === 'reps' && (
        <>
          {row('Подходы', 'sets', 'setsMax')}
          {row('Повторения', 'reps', 'repsMax')}
        </>
      )}
      {plan.kind === 'time' && (
        <>
          {row('Подходы', 'sets', 'setsMax')}
          {row('Секунды', 'seconds', 'secondsMax')}
          {row('Удержаний подряд', 'holds')}
        </>
      )}
      {(plan.kind === 'reps' || plan.kind === 'time') && row('Вес, кг', 'weight', undefined, true)}
      {plan.kind === 'phases' && (
        <>
          {row('Круги', 'sets')}
          {phases.map((p, i) => (
            <div key={i} className="number-row">
              <input
                className="phase-name"
                aria-label={`Фаза ${i + 1}, название`}
                value={p.name}
                onChange={(e) => setPhase(i, { name: e.target.value })}
              />
              <NumberInput label={`Фаза ${i + 1}, секунды`} value={p.seconds || undefined} onChange={(v) => setPhase(i, { seconds: v ?? 0 })} />
              <button type="button" className="remove" aria-label={`Убрать фазу ${i + 1}`} onClick={() => onChange({ ...plan, phases: phases.filter((_, k) => k !== i) })}>
                ×
              </button>
            </div>
          ))}
          <button type="button" className="link" onClick={() => onChange({ ...plan, phases: [...phases, { ...(phases.at(-2) ?? { name: 'Тянуть', seconds: 15 }) }] })}>
            Добавить фазу
          </button>
        </>
      )}
    </div>
  )
}

interface EditBarProps {
  dirty: boolean
  error?: string
  onSave: () => void
}

export function EditBar({ dirty, error, onSave }: EditBarProps) {
  return (
    <div className="bar edit-bar">
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button
        type="button"
        className="secondary"
        onClick={() => (!dirty || window.confirm('Выйти без сохранения?')) && window.history.back()}
      >
        Отмена
      </button>
      <button type="button" className="primary" onClick={onSave}>
        Сохранить
      </button>
    </div>
  )
}
