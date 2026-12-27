import { useState } from 'react'
import { num } from './format'

interface Props {
  label: string
  value?: number
  decimal?: boolean
  onChange: (value: number | undefined) => void
  step: (value: number, dir: 1 | -1) => number
}

export function Stepper({ label, value, decimal, onChange, step }: Props) {
  const [text, setText] = useState<string>()
  const shown = text ?? (value === undefined ? '' : num(value))
  const type = (raw: string) => {
    setText(raw)
    const n = Number(raw.replace(',', '.'))
    if (raw.trim() === '') onChange(decimal ? 0 : undefined)
    else if (Number.isFinite(n) && n >= 0) onChange(decimal ? n : Math.round(n))
  }
  const press = (dir: 1 | -1) => {
    setText(undefined)
    onChange(step(value ?? 0, dir))
  }

  return (
    <div className="stepper" role="group" aria-label={label}>
      <button aria-label={`${label}: меньше`} onClick={() => press(-1)}>
        −
      </button>
      <label>
        <input
          inputMode={decimal ? 'decimal' : 'numeric'}
          placeholder="?"
          value={shown}
          onFocus={(e) => e.target.select()}
          onChange={(e) => type(e.target.value)}
          onBlur={() => setText(undefined)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
        <small>{label}</small>
      </label>
      <button aria-label={`${label}: больше`} onClick={() => press(1)}>
        +
      </button>
    </div>
  )
}
