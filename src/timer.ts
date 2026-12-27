import type { Slot, Timer } from './model'

export const PREP = 5
export const SWITCH = 10
export const REST = 5

export interface Segment {
  type: 'prep' | 'work' | 'rest' | 'switch'
  label: string
  start: number
  end: number
  /** Номер подхода в timer.slots, к которому относится отрезок. */
  slot: number
  hold?: number
}

/** Вся последовательность таймера в секундах от запуска. У секундомера рабочий отрезок бесконечный. */
export function timeline({ mode, slots, plan }: Timer): Segment[] {
  const out: Segment[] = []
  let t = 0
  const push = (type: Segment['type'], label: string, seconds: number, slot: number, hold?: number) => {
    out.push({ type, label, start: t, end: t + seconds, slot, hold })
    t += seconds
  }
  push('prep', 'Приготовься', PREP, 0)
  if (mode === 'stopwatch') {
    push('work', 'Держи', Infinity, 0)
    return out
  }
  slots.forEach((slot, i) => {
    if (i > 0) {
      if (slots[i - 1].side !== slot.side) push('switch', 'Смени сторону', SWITCH, i)
      else push('rest', 'Отдых', REST, i)
    }
    if (plan.kind === 'phases') {
      for (const p of plan.phases!) push('work', p.name, p.seconds, i)
      return
    }
    const holds = plan.holds || 1
    for (let h = 0; h < holds; h++) {
      if (h > 0) push('rest', 'Отдых', REST, i, h)
      push('work', 'Держи', plan.seconds!, i, h)
    }
  })
  return out
}

export interface SlotResult {
  slot: Slot
  /** Для серии удержаний: длина одного удержания. */
  seconds: number
  holds?: number
  complete: boolean
  /** Когда закончился подход, секунд от запуска. */
  endedAt: number
}

/** Результат подхода на момент elapsed. Подготовка, отдых и смена стороны не входят. */
export function slotResult(timer: Timer, index: number, elapsed: number): SlotResult | undefined {
  const work = timeline(timer).filter((s) => s.type === 'work' && s.slot === index)
  const done = (s: Segment) => Math.max(0, Math.min(elapsed, s.end) - s.start)
  const total = work.reduce((sum, s) => sum + done(s), 0)
  if (total < 1) return
  const end = work.at(-1)!.end
  const base = { slot: timer.slots[index], complete: elapsed >= end, endedAt: Math.min(elapsed, end) }
  if (timer.plan.holds && timer.mode === 'timer') {
    const full = work.filter((s) => elapsed >= s.end).length
    return full
      ? { ...base, seconds: timer.plan.seconds!, holds: full }
      : { ...base, seconds: Math.floor(total), holds: 1 }
  }
  return { ...base, seconds: Math.floor(total) }
}

export const completedSlots = (timer: Timer, elapsed: number) =>
  timer.slots.map((_, i) => slotResult(timer, i, elapsed)).filter((r) => r?.complete) as SlotResult[]

export interface Cue {
  at: number
  sound: 'tick' | 'work' | 'rest' | 'end'
}

export function cues(timer: Timer): Cue[] {
  const segments = timeline(timer)
  const out: Cue[] = segments.flatMap((s, i) => {
    const ticks: Cue[] = Number.isFinite(s.end)
      ? [3, 2, 1].filter((n) => s.end - n > s.start).map((n) => ({ at: s.end - n, sound: 'tick' }))
      : []
    return i === 0 ? ticks : [{ at: s.start, sound: s.type === 'work' ? 'work' : 'rest' } as Cue, ...ticks]
  })
  if (timer.mode === 'timer') out.push({ at: segments.at(-1)!.end, sound: 'end' })
  else if (timer.plan.seconds) out.push({ at: PREP + timer.plan.seconds, sound: 'end' })
  return out
}
