/** Диапазон задаётся парой полей: reps и repsMax. Пустое число значит «не указано». */
export interface Phase {
  name: string
  seconds: number
}

export interface Plan {
  kind: 'reps' | 'time' | 'phases' | 'done'
  sets?: number
  setsMax?: number
  reps?: number
  repsMax?: number
  seconds?: number
  secondsMax?: number
  /** Сколько удержаний подряд в одном подходе: «6 раз по 20 секунд». */
  holds?: number
  phases?: Phase[]
  /** Общий вес, кг. */
  weight?: number
}

export type Status = 'active' | 'archive'
export type Place = 'home' | 'gym'
export type Part = 'start' | 'main' | 'end'
export type ComplexType = 'soft' | 'strengthening' | 'power'

export interface Exercise {
  id: string
  name: string
  group: string
  hint?: string
  video?: string
  /** none: стороны не различаются; each: обе стороны отдельно; choose: сторона выбирается при выполнении. */
  sides: 'none' | 'each' | 'choose'
  /** Первый план основной, остальные: другие способы делать то же упражнение. */
  plans: Plan[]
  weight?: { last?: number; start?: number }
  equipment: string[]
  /** Не предлагать в первые часы после подъёма. */
  skipMorning?: boolean
  status: Status
  /** Что нужно уточнить. */
  clarify?: string
}

export type Ref = { exercise: string } | { complex: string }

export interface ComplexItem {
  ref: Ref
  /** Чем можно заменить перед стартом. */
  alt?: Ref
  part: Part
  plan?: Plan
  gymPlan?: Plan
  onlyIn?: Place
  optional?: boolean
}

export interface Complex {
  id: string
  name: string
  variants: { place: Place; type: ComplexType }[]
  items: ComplexItem[]
  status: Status
  painTag?: string
  minutes?: number
  note?: string
  clarify?: string
}
