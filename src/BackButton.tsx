import { replaceRoute } from './route'

export function BackButton() {
  return (
    <button
      className="back"
      onClick={() => (window.history.length > 1 ? window.history.back() : replaceRoute('library'))}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="m15 5-7 7 7 7" />
      </svg>
      Назад
    </button>
  )
}
