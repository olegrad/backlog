import { plural } from './format'
import type { Exercise } from './model'
import { type Filter, NO_EQUIPMENT } from './search'

interface Props {
  exercises: Exercise[]
  filter: Filter
  onFilter: (f: Filter) => void
  count: number
}

export function ExerciseFilters({ exercises, filter, onFilter, count }: Props) {
  const groups = [...new Set(exercises.map((e) => e.group))]
  const equipment = [...new Set(exercises.flatMap((e) => e.equipment))].sort((a, b) => a.localeCompare(b, 'ru'))
  const active = Boolean(filter.text || filter.group || filter.equipment)

  return (
    <>
      <div className="filters">
        <input
          type="search"
          placeholder="Найти упражнение"
          aria-label="Найти упражнение"
          autoComplete="off"
          autoCorrect="off"
          enterKeyHint="search"
          value={filter.text}
          onChange={(e) => onFilter({ ...filter, text: e.target.value })}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
        <select
          aria-label="Группа"
          value={filter.group}
          onChange={(e) => onFilter({ ...filter, group: e.target.value })}
        >
          <option value="">Все группы</option>
          {groups.map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
        <select
          aria-label="Инвентарь"
          value={filter.equipment}
          onChange={(e) => onFilter({ ...filter, equipment: e.target.value })}
        >
          <option value="">Любой инвентарь</option>
          <option value={NO_EQUIPMENT}>Без инвентаря</option>
          {equipment.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      <div className="found">
        <p role="status">{plural(count, 'упражнение', 'упражнения', 'упражнений')}</p>
        {active && <button onClick={() => onFilter({ text: '', group: '', equipment: '' })}>Сбросить</button>}
      </div>
    </>
  )
}
