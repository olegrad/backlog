import type { Complex, ComplexType, Exercise, Place, Plan, SetRecord, Side } from './model'

export const TYPE_LABEL: Record<ComplexType, string> = {
  soft: 'мягкий',
  strengthening: 'укрепляющий',
  power: 'силовой',
}
export const PLACE_LABEL: Record<Place, string> = { home: 'дома', gym: 'в зале' }

const range = (a?: number, b?: number) => (a === undefined ? '' : b && b !== a ? `${a}–${b}` : `${a}`)

export const num = (n: number) => String(n).replace('.', ',')

export function planText(plan: Plan, sides: Exercise['sides'] = 'none'): string {
  const sets = range(plan.sets, plan.setsMax)
  let text = ''
  if (plan.kind === 'done') return 'без счёта'
  if (plan.kind === 'phases') {
    text = `${sets || 1} × (${plan.phases!.map((p) => p.seconds).join('–')} с)`
  } else {
    const amount =
      plan.kind === 'reps'
        ? range(plan.reps, plan.repsMax)
        : plan.seconds === undefined
          ? ''
          : `${plan.holds ? `${plan.holds} раз по ` : ''}${range(plan.seconds, plan.secondsMax)} с`
    if (!amount) return 'план не задан'
    text = sets && sets !== '1' ? `${sets} × ${amount}` : plan.kind === 'reps' ? `${amount} раз` : amount
  }
  if (sides === 'each') text += ' на сторону'
  if (plan.weight) text += `, ${num(plan.weight)} кг`
  return text
}

/** plural(5, 'раз', 'раза', 'раз') */
export function plural(n: number, one: string, few: string, many: string) {
  const d = n % 10
  const h = n % 100
  return `${n} ${d === 1 && h !== 11 ? one : d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many}`
}

export const variantsText = ({ variants }: Complex) =>
  variants
    .map((v) => (variants.length > 1 ? `${PLACE_LABEL[v.place]} ${TYPE_LABEL[v.type]}` : TYPE_LABEL[v.type]))
    .join(', ')

export const SIDE_LABEL: Record<Side, string> = { left: 'Левая', right: 'Правая' }

/** 65 → «1:05», 3725 → «1:02:05» */
export function clock(totalSeconds: number) {
  const t = Math.max(0, Math.floor(totalSeconds))
  const two = (n: number) => String(n).padStart(2, '0')
  const h = Math.floor(t / 3600)
  const m = Math.floor((t % 3600) / 60)
  return h ? `${h}:${two(m)}:${two(t % 60)}` : `${m}:${two(t % 60)}`
}

export const minutes = (ms: number) => plural(Math.max(1, Math.round(ms / 60_000)), 'минута', 'минуты', 'минут')
export const dayText = (at: number) => new Date(at).toLocaleDateString('ru', { day: 'numeric', month: 'short' })
export const timeText = (at: number) => new Date(at).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' })

export function daysAgo(at: number, now = Date.now()) {
  const day = (t: number) => new Date(t).setHours(12, 0, 0, 0)
  const days = Math.round((day(now) - day(at)) / 86_400_000)
  return days <= 0 ? 'сегодня' : days === 1 ? 'вчера' : `${plural(days, 'день', 'дня', 'дней')} назад`
}

export function setText(r: SetRecord): string {
  const amount =
    r.kind === 'done' || (r.reps === undefined && r.seconds === undefined)
      ? 'сделано'
      : r.kind === 'reps'
        ? `${r.reps}`
        : r.holds
          ? `${r.holds}×${r.seconds} с`
          : `${r.seconds} с`
  return r.weight ? `${amount} × ${num(r.weight)} кг` : amount
}

/** Подходы одной строкой, стороны отдельно: «Л 12, 12; П 12, 10». */
export function setsText(records: SetRecord[]): string {
  const sorted = records.toSorted((a, b) => a.set - b.set)
  const list = (side?: Side) => sorted.filter((r) => r.side === side).map(setText).join(', ')
  return [list(), list('left') && `Л ${list('left')}`, list('right') && `П ${list('right')}`].filter(Boolean).join('; ')
}
