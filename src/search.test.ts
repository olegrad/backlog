import { expect, it } from 'vitest'
import type { Exercise } from './model'
import { findExercises, NO_EQUIPMENT } from './search'

const ex = (id: string, name: string, group: string, ...equipment: string[]): Exercise => ({
  id, name, group, equipment, sides: 'none', status: 'active', plans: [{ kind: 'done' }],
})
const all = [ex('1', 'Подъём ног', 'Пресс'), ex('2', 'Мост на ролике', 'Ноги', 'ролл'), ex('3', 'Присед', 'Ноги')]
const find = (f: Partial<Parameters<typeof findExercises>[1]>) =>
  findExercises(all, { text: '', group: '', equipment: '', ...f }).map((e) => e.id).join()

it('поиск и фильтры упражнений', () => {
  expect(find({})).toBe('1,2,3')
  expect(find({ text: 'подъем' })).toBe('1')
  expect(find({ text: ' ролик МОСТ ' })).toBe('2')
  expect(find({ group: 'Ноги' })).toBe('2,3')
  expect(find({ equipment: NO_EQUIPMENT })).toBe('1,3')
  expect(find({ group: 'Ноги', equipment: 'ролл' })).toBe('2')
  expect(find({ text: 'нет такого' })).toBe('')
})
