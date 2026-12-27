import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState, type ReactNode } from 'react'
import { APP_NAME } from '../app.config'
import { activeWorkout } from './actions'
import { DataSettings } from './DataSettings'
import { Library } from './Library'
import { ComplexEdit } from './ComplexEdit'
import { db } from './db'
import { ExerciseEdit } from './ExerciseEdit'
import { usePainScales } from './usePainScales'
import { usePref, useTextPref } from './prefs'
import { Progress } from './Progress'
import { replaceRoute, useRoute } from './route'
import { StartScreen } from './StartScreen'
import { getTheme, setTheme, type Theme } from './theme'
import { Today } from './Today'
import { useWakeLock } from './useWakeLock'
import { WorkoutScreen } from './WorkoutScreen'

type Tab = 'today' | 'library' | 'progress' | 'settings'

const TABS: { id: Tab; label: string; icon: ReactNode }[] = [
  {
    id: 'today',
    label: 'Сегодня',
    icon: (
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" />
      </>
    ),
  },
  { id: 'library', label: 'База', icon: <path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" /> },
  { id: 'progress', label: 'Прогресс', icon: <path d="M4 5v14h16M8 14l3.5-4 3 2.5L20 7" /> },
  {
    id: 'settings',
    label: 'Настройки',
    icon: (
      <>
        <path d="M4 8h9M19 8h1M4 16h1M11 16h9" />
        <circle cx="16" cy="8" r="2.5" />
        <circle cx="8" cy="16" r="2.5" />
      </>
    ),
  },
]

const THEMES: { id: Theme; label: string }[] = [
  { id: 'system', label: 'Как в системе' },
  { id: 'light', label: 'Светлая' },
  { id: 'dark', label: 'Тёмная' },
]

export function App() {
  const [first, second, id, copyOf, limit] = useRoute()
  const tab = TABS.find((t) => t.id === first)?.id ?? 'today'
  const active = useLiveQuery(async () => (await activeWorkout())?.id ?? null)
  const [keepAwake] = usePref('wakeLock')
  const wakeLock = useWakeLock(Boolean(active) && keepAwake)

  // Приложение закрыли посреди тренировки: открываем сразу её.
  useEffect(() => {
    if (active && !window.location.hash) replaceRoute('workout')
  }, [active])

  if (first === 'workout') return <WorkoutScreen wakeLockFailed={wakeLock.failed} />

  if (first === 'edit' && id) {
    const Edit = second === 'complex' ? ComplexEdit : ExerciseEdit
    return <Edit key={`${second}:${id}:${copyOf}`} id={id} copyOf={copyOf} />
  }

  return (
    <>
      <main key={tab}>
        {tab === 'library' ? (
          <Library />
        ) : tab === 'progress' ? (
          <Progress />
        ) : tab === 'today' && second === 'start' ? (
          <StartScreen key={id} id={id} place={copyOf} limit={limit} />
        ) : (
          <>
            <h1>{TABS.find((t) => t.id === tab)!.label}</h1>
            {tab === 'settings' ? <Settings /> : <Today />}
          </>
        )}
      </main>
      <nav aria-label="Разделы">
        {TABS.map((t) => (
          <button key={t.id} aria-current={t.id === tab ? 'page' : undefined} onClick={() => replaceRoute(t.id)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {t.icon}
            </svg>
            {t.label}
          </button>
        ))}
      </nav>
    </>
  )
}

function Settings() {
  const [theme, setThemeState] = useState(getTheme)
  const [sound, setSound] = usePref('sound')
  const [wakeLock, setWakeLock] = usePref('wakeLock')
  const [wake, setWake] = useTextPref('wake', '07:00')
  const offlineReady = useOfflineReady()
  const installed = window.matchMedia('(display-mode: standalone)').matches

  return (
    <>
      <h2 id="theme-title">Тема</h2>
      <div className="segmented" role="group" aria-labelledby="theme-title">
        {THEMES.map((t) => (
          <button
            key={t.id}
            aria-pressed={t.id === theme}
            onClick={() => {
              setTheme(t.id)
              setThemeState(t.id)
            }}
          >
            {t.label}
          </button>
        ))}
      </div>
      <h2>Тренировка</h2>
      <div className="card">
        <Toggle label="Звук таймера" on={sound} onChange={setSound} />
        <Toggle label="Не гасить экран" on={wakeLock} onChange={setWakeLock} />
        <label className="toggle">
          Обычный подъём
          <input className="time" type="time" value={wake} onChange={(e) => e.target.value && setWake(e.target.value)} />
        </label>
      </div>
      <ScaleNames />
      <DataSettings />
      <h2>Приложение</h2>
      <dl>
        <div>
          <dt>Работа без интернета</dt>
          <dd>{offlineReady ? 'Готова' : 'Ещё не готова'}</dd>
        </div>
        <div>
          <dt>Открыто с экрана «Домой»</dt>
          <dd>{installed ? 'Да' : 'Нет'}</dd>
        </div>
        <div>
          <dt>{APP_NAME}</dt>
          <dd>{__APP_VERSION__}</dd>
        </div>
      </dl>
      {!installed && (
        <p className="hint">
          Чтобы установить на айфон: открой в Safari, нажми «Поделиться», затем «На экран „Домой“».
        </p>
      )}
    </>
  )
}

function ScaleNames() {
  const scales = usePainScales()
  return (
    <>
      <h2>Шкалы боли</h2>
      <div className="card">
        {scales.map((s, i) => (
          <label key={s.id} className="toggle">
            {i + 1}
            <input
              key={s.name}
              className="text"
              defaultValue={s.name}
              maxLength={30}
              enterKeyHint="done"
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              onBlur={(e) => {
                const name = e.target.value.trim()
                if (name && name !== s.name) void db.scales.put({ id: s.id, name })
                else e.target.value = s.name
              }}
            />
          </label>
        ))}
      </div>
    </>
  )
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="toggle">
      {label}
      <input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} />
    </label>
  )
}

/** Service worker активен, значит файлы приложения уже сохранены на устройстве. */
function useOfflineReady() {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let alive = true
    navigator.serviceWorker?.ready.then(() => alive && setReady(true))
    return () => {
      alive = false
    }
  }, [])
  return ready
}
