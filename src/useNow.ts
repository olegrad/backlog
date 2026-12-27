import { useEffect, useState } from 'react'

/** Текущее время. Показания считаются от него, а не от числа тиков. */
export function useNow(every: number) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const update = () => setNow(Date.now())
    update()
    const id = setInterval(update, every)
    document.addEventListener('visibilitychange', update)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', update)
    }
  }, [every])
  return now
}
