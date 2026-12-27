import type { Cue } from './timer'

let context: AudioContext | undefined
let output: GainNode | undefined

/** Safari: 'playback' даёт звук даже при выключенном переключателе звонка. */
function setSession(type: 'playback' | 'auto') {
  const session = (navigator as { audioSession?: { type: string } }).audioSession
  if (session) session.type = type
}

const TONES: Record<Cue['sound'], [frequency: number, seconds: number][]> = {
  tick: [[660, 0.09]],
  work: [[990, 0.35]],
  rest: [[440, 0.35]],
  end: [[880, 0.18], [1175, 0.45]],
}

/**
 * Сигналы сразу ставятся на часы звуковой системы и не зависят от задержек страницы.
 * Первый вызов должен быть из касания, иначе iOS не включит звук.
 */
export function playCues(list: Cue[], elapsed: number) {
  stopCues()
  setSession('playback')
  context ??= new AudioContext()
  const ctx = context
  const gain = ctx.createGain()
  gain.gain.value = 0.6
  gain.connect(ctx.destination)
  output = gain
  const last = Math.max(0, ...list.map((c) => c.at))
  setTimeout(() => output === gain && stopCues(), (last - elapsed + 1.5) * 1000)
  const requested = performance.now()
  void ctx.resume().then(() => {
    if (output !== gain) return
    const zero = ctx.currentTime - elapsed - (performance.now() - requested) / 1000
    for (const cue of list) {
      let at = zero + cue.at
      if (at < ctx.currentTime) continue
      for (const [frequency, seconds] of TONES[cue.sound]) {
        const osc = ctx.createOscillator()
        const env = ctx.createGain()
        osc.frequency.value = frequency
        env.gain.setValueAtTime(0, at)
        env.gain.linearRampToValueAtTime(1, at + 0.01)
        env.gain.setValueAtTime(1, at + seconds - 0.03)
        env.gain.linearRampToValueAtTime(0, at + seconds)
        osc.connect(env).connect(gain)
        osc.start(at)
        osc.stop(at + seconds)
        at += seconds
      }
    }
  })
}

export function stopCues() {
  output?.disconnect()
  output = undefined
  if (context) setSession('auto')
}
