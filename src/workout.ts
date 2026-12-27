import type { Complex, Exercise, Place, Plan, Ref, SetRecord, Side, Slot, Step } from './model'

interface Library {
  exercises: Map<string, Exercise>
  complexes: Map<string, Complex>
}

/** Раскладывает комплекс в список упражнений. Повтор одного упражнения из вложенного комплекса убирается. */
export function buildSteps(complex: Complex, place: Place, useAlt: boolean, library: Library): Step[] {
  const steps: Step[] = []
  const add = (c: Complex) => {
    for (const item of c.items) {
      if (item.onlyIn && item.onlyIn !== place) continue
      const ref: Ref = useAlt && item.alt ? item.alt : item.ref
      if ('complex' in ref) {
        const nested = library.complexes.get(ref.complex)
        if (nested) add(nested)
        continue
      }
      const e = library.exercises.get(ref.exercise)
      if (!e || steps.some((s) => s.exerciseId === e.id)) continue
      const plan = ref === item.ref ? ((place === 'gym' && item.gymPlan) || item.plan) : undefined
      steps.push({
        exerciseId: e.id,
        name: e.name,
        hint: e.hint,
        video: e.video,
        sides: e.sides,
        plans: plan ? [plan] : e.plans,
        planIndex: 0,
        extra: 0,
        optional: item.optional,
      })
    }
  }
  add(complex)
  return steps
}

export const stepPlan = (step: Step): Plan => step.plans[step.planIndex]

/** Подходы упражнения по порядку. В растяжке по фазам сначала все круги одной стороны, потом другой. */
export function stepSlots(step: Step): Slot[] {
  const plan = stepPlan(step)
  const sets = Array.from({ length: (plan.sets || 1) + step.extra }, (_, set) => set)
  if (step.sides !== 'each') return sets.map((set) => ({ set }))
  const sides: Side[] = ['left', 'right']
  return plan.kind === 'phases'
    ? sides.flatMap((side) => sets.map((set) => ({ set, side })))
    : sets.flatMap((set) => sides.map((side) => ({ set, side })))
}

/** Незаписанные подходы. Если сторону выбирают при выполнении, сравниваем только номер подхода. */
export function openSlots(step: Step, records: SetRecord[]): Slot[] {
  return stepSlots(step).filter(
    (slot) => !records.some((r) => r.set === slot.set && (slot.side === undefined || r.side === slot.side)),
  )
}

export const setId = (workoutId: string, step: number, slot: Slot) =>
  `${workoutId}:${step}:${slot.set}:${slot.side ?? ''}`

export interface Amount {
  reps?: number
  seconds?: number
  weight?: number
}

const clamp = (last: number | undefined, from?: number, to = from) =>
  from === undefined ? last : last === undefined ? from : Math.min(Math.max(last, from), to!)

/** Что подставить в подход: прошлый результат в границах плана, иначе план. */
export function defaultAmount(plan: Plan, side: Side | undefined, history: SetRecord[]): Amount {
  const recent = history.filter((r) => r.kind === plan.kind).sort((a, b) => b.at - a.at)
  const same = recent.find((r) => r.side === side) ?? recent[0]
  return {
    reps: plan.kind === 'reps' ? clamp(same?.reps, plan.reps, plan.repsMax ?? plan.reps) : undefined,
    seconds:
      plan.kind === 'time' && !plan.holds
        ? clamp(same?.seconds, plan.seconds, plan.secondsMax ?? plan.seconds)
        : plan.kind === 'time'
          ? plan.seconds
          : undefined,
    weight:
      plan.weight === undefined
        ? undefined
        : ((recent.find((r) => r.weight && r.side === side) ?? recent.find((r) => r.weight))?.weight ?? plan.weight),
  }
}

/** До 10 кг шаг 1 кг, дальше 2,5 кг. */
export const changeWeight = (w: number, dir: 1 | -1) =>
  Math.max(0, dir > 0 ? w + (w < 10 ? 1 : 2.5) : w - (w <= 10 ? 1 : 2.5))

/** Записи для галочки в списке: все незакрытые подходы с обычными значениями. */
export function quickRecords(workoutId: string, index: number, step: Step, history: SetRecord[], now: number): SetRecord[] {
  const plan = stepPlan(step)
  const mine = history.filter((r) => r.workoutId === workoutId && r.step === index)
  return openSlots(step, mine).map((slot) => {
    const amount = defaultAmount(plan, slot.side, history)
    const seconds = plan.kind === 'phases' ? plan.phases!.reduce((sum, p) => sum + p.seconds, 0) : amount.seconds
    return {
      id: setId(workoutId, index, slot),
      workoutId,
      exerciseId: step.exerciseId,
      step: index,
      set: slot.set,
      at: now,
      kind: plan.kind,
      quick: true,
      ...(slot.side && { side: slot.side }),
      ...(amount.reps && { reps: amount.reps }),
      ...(seconds && { seconds }),
      ...(plan.holds && { holds: plan.holds }),
      ...(amount.weight && { weight: amount.weight }),
    }
  })
}
