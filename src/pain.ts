import type { PainMark, PainScale, Period, ScaleId } from './model'

export const DEFAULT_SCALES: PainScale[] = [
  { id: 'back', name: 'Поясница' },
  { id: 'leg', name: 'Нога' },
]

export const PERIOD_LABEL: Record<Period, string> = { morning: 'Утро', evening: 'Вечер' }

/** Расшифровка баллов: чтобы оценки разных дней можно было сравнивать. */
export const LEVELS: [level: string, meaning: string][] = [
  ['Нет боли', 'Ничего не чувствую'],
  ['Слабая', 'Замечаю, только если прислушаться'],
  ['Слабая', 'Есть фоном, легко забываю о ней'],
  ['Слабая', 'Чувствую часто, но делаю всё как обычно'],
  ['Умеренная', 'Отвлекает, но дела не меняю'],
  ['Умеренная', 'Мешает сосредоточиться, часть дел делаю иначе'],
  ['Умеренная', 'От части дел отказываюсь, но справляюсь сам'],
  ['Сильная', 'Обычные дела почти не получаются'],
  ['Сильная', 'Трудно думать о чём-то, кроме боли'],
  ['Нестерпимая', 'Почти не могу двигаться, нужна помощь'],
  ['Нестерпимая', 'Самая сильная боль, какую могу представить'],
]

const two = (n: number) => String(n).padStart(2, '0')

/** День по местному времени, а не по UTC. */
export function dayKey(at: number | Date) {
  const d = new Date(at)
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`
}

/** Полдень дня: сдвиг на сутки не ломается при переводе часов. */
export const dayDate = (key: string) => new Date(`${key}T12:00:00`)

export function addDays(key: string, days: number) {
  const d = dayDate(key)
  d.setDate(d.getDate() + days)
  return dayKey(d)
}

export const periodAt = (at: number): Period => (new Date(at).getHours() < 15 ? 'morning' : 'evening')

export const markId = (day: string, period: Period) => `${day}:${period}`

export interface Point {
  day: string
  morning?: number
  evening?: number
}

/** По точке на каждый день. Пропущенный день остаётся пустым, а не нулём. */
export function painSeries(marks: PainMark[], scale: ScaleId, from: string, to: string): Point[] {
  const byId = new Map(marks.map((m) => [m.id, m[scale]]))
  const out: Point[] = []
  for (let day = from; day <= to; day = addDays(day, 1))
    out.push({ day, morning: byId.get(markId(day, 'morning')), evening: byId.get(markId(day, 'evening')) })
  return out
}

/** Среднее за 7 дней, которые заканчиваются днём to. Пропуски не считаются. */
export function average7(marks: PainMark[], scale: ScaleId, period: Period, to: string): number | undefined {
  const values = painSeries(marks, scale, addDays(to, -6), to)
    .map((p) => p[period])
    .filter((v) => v !== undefined)
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : undefined
}
