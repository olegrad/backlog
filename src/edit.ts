import type { Complex, ComplexItem, Part, Phase, Plan } from './model'

/** Оставляет в плане только то, что относится к его виду. undefined: план заполнен не до конца. */
export function cleanPlan(plan: Plan): Plan | undefined {
  const out: Plan = { kind: plan.kind }
  const range = (from: 'sets' | 'reps' | 'seconds', to: 'setsMax' | 'repsMax' | 'secondsMax') => {
    const a = plan[from]
    const b = plan[to]
    if (!a && !b) return
    out[from] = Math.min(a || b!, b || a!)
    const max = Math.max(a || 0, b || 0)
    if (max > out[from]!) out[to] = max
  }
  if (plan.kind === 'done') return out
  range('sets', 'setsMax')
  out.sets ??= 1
  if (plan.kind === 'reps') range('reps', 'repsMax')
  if (plan.kind === 'time') {
    range('seconds', 'secondsMax')
    // Серия удержаний: «6 раз по 20 секунд», длина у всех одна.
    if (plan.holds && plan.holds > 1 && out.seconds) {
      out.holds = plan.holds
      delete out.secondsMax
    }
  }
  if (plan.kind === 'phases') {
    const phases: Phase[] = (plan.phases ?? [])
      .filter((p) => p.seconds > 0)
      .map((p) => ({ name: p.name.trim() || 'Держать', seconds: p.seconds }))
    if (!phases.length) return
    out.phases = phases
    return out
  }
  if (plan.weight) out.weight = plan.weight
  return out
}

export type Row = { key: string; header: Part } | { key: string; item: ComplexItem }

const PARTS: Part[] = ['start', 'main', 'end']

/** Плоский список с заголовками частей: упражнение относится к ближайшему заголовку сверху. */
export const toRows = (items: ComplexItem[]): Row[] =>
  PARTS.flatMap((part) => [
    { key: part, header: part },
    ...items.map((item, i) => ({ key: `i${i}`, item })).filter(({ item }) => item.part === part),
  ])

export function fromRows(rows: Row[]): ComplexItem[] {
  let part: Part = 'start'
  return rows.flatMap((row) => {
    if ('header' in row) {
      part = row.header
      return []
    }
    return [{ ...row.item, part }]
  })
}

/** Первый заголовок всегда сверху, выше него ничего поставить нельзя. */
export function moveRow(rows: Row[], from: number, to: number): Row[] {
  const target = Math.min(Math.max(to, 1), rows.length - 1)
  if (from === target || 'header' in rows[from]) return rows
  const out = [...rows]
  const [row] = out.splice(from, 1)
  out.splice(target, 0, row)
  return out
}

/** Новое добавляется в конец основы. */
export function addItems(rows: Row[], items: ComplexItem[]): Row[] {
  const end = rows.findIndex((r) => 'header' in r && r.header === 'end')
  return [...rows.slice(0, end), ...items.map((item) => ({ key: crypto.randomUUID(), item })), ...rows.slice(end)]
}

/** Можно ли вложить комплекс, чтобы он не оказался внутри самого себя. */
export function canNest(candidate: string, into: string, complexes: Map<string, Complex>): boolean {
  if (candidate === into) return false
  const refs = (complexes.get(candidate)?.items ?? []).flatMap((i) => (i.alt ? [i.ref, i.alt] : [i.ref]))
  return refs.every((r) => !('complex' in r) || canNest(r.complex, into, complexes))
}

/** Комплексы, в которых упоминается упражнение или другой комплекс. */
export const usedIn = (kind: 'exercise' | 'complex', id: string, complexes: Iterable<Complex>) =>
  [...complexes].filter((c) =>
    c.items.some((i) => [i.ref, i.alt].some((r) => r && (kind === 'exercise' ? 'exercise' in r && r.exercise === id : 'complex' in r && r.complex === id))),
  )
