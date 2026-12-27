import { useEffect, useState } from 'react'

/** Не даёт экрану гаснуть. Система снимает блокировку при уходе из приложения, поэтому просим её заново. */
export function useWakeLock(active: boolean): { failed: boolean } {
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!active) return
    let lock: WakeLockSentinel | undefined
    let stopped = false
    const request = async () => {
      if (document.visibilityState !== 'visible' || (lock && !lock.released)) return
      try {
        const next = await navigator.wakeLock.request('screen')
        if (stopped) return void next.release()
        lock = next
        setFailed(false)
      } catch {
        if (!stopped) setFailed(true)
      }
    }
    void request()
    document.addEventListener('visibilitychange', request)
    // После отказа (например, в режиме экономии) пробуем ещё раз при касании.
    document.addEventListener('click', request)
    return () => {
      stopped = true
      document.removeEventListener('visibilitychange', request)
      document.removeEventListener('click', request)
      void lock?.release()
    }
  }, [active])
  return { failed: active && failed }
}
