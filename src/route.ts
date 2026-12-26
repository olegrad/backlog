import { useSyncExternalStore } from 'react'

/** Адрес внутри приложения хранится в #: тогда работает системный жест «назад». Пример: #library/exercise/a1 */
const subscribe = (cb: () => void) => {
  window.addEventListener('hashchange', cb)
  return () => window.removeEventListener('hashchange', cb)
}

export function useRoute(): string[] {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash)
  return hash.slice(1).split('/').filter(Boolean).map(decodeURIComponent)
}

export const href = (...parts: string[]) => `#${parts.map(encodeURIComponent).join('/')}`

/** Переключение вкладок не копит историю: «назад» не водит по вкладкам. */
export function replaceRoute(...parts: string[]) {
  window.location.replace(href(...parts))
}
