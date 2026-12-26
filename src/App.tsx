import { useEffect, useState, type ReactNode } from 'react'
import { APP_NAME } from '../app.config'
import { DataSettings } from './DataSettings'
import { Library } from './Library'
import { replaceRoute, useRoute } from './route'
import { getTheme, setTheme, type Theme } from './theme'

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

const EMPTY: Record<'today' | 'progress', { title: string; text: string }> = {
  today: { title: 'Пока пусто', text: 'Здесь появятся отметка боли и тренировка на сегодня.' },
  progress: { title: 'Данных ещё нет', text: 'Здесь будут графики боли и весов и календарь тренировок.' },
}

const THEMES: { id: Theme; label: string }[] = [
  { id: 'system', label: 'Как в системе' },
  { id: 'light', label: 'Светлая' },
  { id: 'dark', label: 'Тёмная' },
]

export function App() {
  const [first] = useRoute()
  const tab = TABS.find((t) => t.id === first)?.id ?? 'today'

  return (
    <>
      <main key={tab}>
        {tab !== 'library' && <h1>{TABS.find((t) => t.id === tab)!.label}</h1>}
        {tab === 'settings' ? (
          <Settings />
        ) : tab === 'library' ? (
          <Library />
        ) : (
          <section className="empty">
            <h2>{EMPTY[tab].title}</h2>
            <p>{EMPTY[tab].text}</p>
          </section>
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
