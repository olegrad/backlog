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
  /** Утром предлагать первым. */
  morning?: boolean
  minutes?: number
  note?: string
  clarify?: string
}

export type Side = 'left' | 'right'

export interface Step {
  exerciseId: string
  name: string
  hint?: string
  video?: string
  sides: Exercise['sides']
  plans: Plan[]
  planIndex: number
  /** Подходы сверх плана. */
  extra: number
  optional?: boolean
}

export interface Slot {
  /** Номер подхода с нуля. */
  set: number
  side?: Side
}

/** Запущенный таймер. Время считается от startedAt, поэтому переживает блокировку экрана и перезапуск. */
export interface Timer {
  startedAt: number
  mode: 'timer' | 'stopwatch'
  step: number
  slots: Slot[]
  plan: Plan
}

export interface Workout {
  id: string
  name: string
  complexId?: string
  place: Place
  start: number
  end?: number
  status: 'active' | 'done'
  /** Копия плана на момент старта: правка комплекса не меняет историю. */
  steps: Step[]
  current: number
  timer?: Timer
  note?: string
}

export interface SetRecord {
  id: string
  workoutId: string
  exerciseId: string
  step: number
  set: number
  side?: Side
  at: number
  kind: Plan['kind']
  reps?: number
  seconds?: number
  holds?: number
  weight?: number
  /** Отмечено галочкой в списке, без ввода результата. */
  quick?: boolean
}

export type Period = 'morning' | 'evening'
export type ScaleId = 'back' | 'leg'

/** Название шкалы пользователь задаёт сам, в коде только общие слова. */
export interface PainScale {
  id: ScaleId
  name: string
}

export interface PainMark {
  /** День и время суток: «2026-01-31:morning». Поэтому на утро и вечер ровно по одной отметке. */
  id: string
  day: string
  period: Period
  at: number
  back?: number
  leg?: number
}
