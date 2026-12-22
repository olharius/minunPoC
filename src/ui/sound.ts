// Sounds and music made with the Web Audio API, so there are no audio files to
// load. Browsers allow sound only after the first click or key press.

export interface SoundSettings {
  effects: boolean
  music: boolean
}

const KEY = 'minunpoc.aanet'

export function loadSoundSettings(): SoundSettings {
  try {
    const s: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (typeof s === 'object' && s !== null) return { effects: (s as SoundSettings).effects !== false, music: (s as SoundSettings).music !== false }
  } catch {
    // Use the defaults.
  }
  return { effects: true, music: true }
}

let settings = loadSoundSettings()
let ctx: AudioContext | null = null
let musicTimer = 0
let bar = 0
let nextBarAt = 0

function audio(): AudioContext | null {
  if (ctx) return ctx
  try {
    ctx = new AudioContext()
  } catch {
    return null
  }
  return ctx
}

function tone(freq: number, at: number, length: number, volume: number, type: OscillatorType = 'triangle') {
  const a = ctx!
  const osc = a.createOscillator()
  const gain = a.createGain()
  osc.type = type
  osc.frequency.value = freq
  gain.gain.setValueAtTime(0, at)
  gain.gain.linearRampToValueAtTime(volume, at + Math.min(0.03, length / 4))
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
  osc.connect(gain).connect(a.destination)
  osc.start(at)
  osc.stop(at + length)
}

export type Effect = 'horn' | 'coins' | 'alert' | 'fanfare'

export function play(effect: Effect) {
  if (!settings.effects || !ctx || ctx.state !== 'running') return
  const t = ctx.currentTime
  if (effect === 'horn') {
    tone(110, t, 0.9, 0.12, 'sawtooth')
    tone(138.6, t, 0.9, 0.07, 'sawtooth')
  } else if (effect === 'coins') {
    tone(988, t, 0.12, 0.07, 'square')
    tone(1319, t + 0.09, 0.3, 0.07, 'square')
  } else if (effect === 'alert') {
    tone(660, t, 0.18, 0.1, 'square')
    tone(495, t + 0.2, 0.3, 0.1, 'square')
  } else [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.12, 0.45, 0.09, 'square'))
}

// A calm sea tune: four chords, a slow bass and a melody that varies by bar.
const CHORDS = [
  [220, 261.6, 329.6],
  [174.6, 220, 261.6],
  [196, 246.9, 293.7],
  [164.8, 196, 246.9],
]
const MELODY = [
  [0, 2, 1, 2],
  [2, 1, 0, 1],
  [1, 2, 2, 0],
  [0, 1, 2, 1],
  [2, 2, 1, 0],
]
const BAR_SECONDS = 3.2

/** Keeps the next bars scheduled a little ahead. */
function musicTick() {
  if (!ctx || ctx.state !== 'running' || !settings.music) return
  if (nextBarAt < ctx.currentTime) nextBarAt = ctx.currentTime + 0.1
  while (nextBarAt < ctx.currentTime + 2) {
    const chord = CHORDS[bar % CHORDS.length]
    tone(chord[0] / 2, nextBarAt, BAR_SECONDS, 0.05)
    for (const f of chord) tone(f, nextBarAt, BAR_SECONDS, 0.013, 'sine')
    // Every fourth round is quiet, so the tune does not wear out.
    if (Math.floor(bar / 4) % 4 !== 3) {
      MELODY[(bar * 3 + Math.floor(bar / 4)) % MELODY.length].forEach((n, i) => tone(chord[n] * 2, nextBarAt + (i * BAR_SECONDS) / 4, 0.7, 0.025))
    }
    bar++
    nextBarAt += BAR_SECONDS
  }
}

function apply() {
  window.clearInterval(musicTimer)
  if (settings.music && ctx) {
    musicTimer = window.setInterval(musicTick, 500)
    musicTick()
  }
}

export function setSound(next: SoundSettings) {
  settings = next
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // Not remembered, but in use now.
  }
  if (next.effects || next.music) audio()?.resume().then(apply, () => {})
  apply()
}

/** Call once: starts sound at the first click or key and silences it in a hidden tab. */
export function initSound() {
  const start = () => {
    window.removeEventListener('pointerdown', start)
    window.removeEventListener('keydown', start)
    if (settings.effects || settings.music) audio()?.resume().then(apply, () => {})
  }
  window.addEventListener('pointerdown', start)
  window.addEventListener('keydown', start)
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return
    if (document.hidden) void ctx.suspend()
    else void ctx.resume().then(apply)
  })
}
