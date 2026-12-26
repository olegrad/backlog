export type Theme = 'system' | 'light' | 'dark'

const KEY = 'backlog.theme'
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)')

export function getTheme(): Theme {
  const saved = localStorage.getItem(KEY)
  return saved === 'light' || saved === 'dark' ? saved : 'system'
}

export function applyTheme(theme: Theme) {
  const dark = theme === 'dark' || (theme === 'system' && darkQuery.matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', dark ? '#141816' : '#f4f5f2')
}

export function setTheme(theme: Theme) {
  localStorage.setItem(KEY, theme)
  applyTheme(theme)
}

darkQuery.addEventListener('change', () => applyTheme(getTheme()))
