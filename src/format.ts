import type { Complex, ComplexType, Exercise, Place, Plan } from './model'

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
