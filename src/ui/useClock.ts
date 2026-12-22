import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { flushSync } from 'react-dom'

/** Real milliseconds per game day at each speed setting. */
export const SPEEDS = [
  { label: '▶', msPerDay: 1200 },
  { label: '▶▶', msPerDay: 500 },
  { label: '▶▶▶', msPerDay: 180 },
] as const

/** The part of the current day that has passed (0–1), for things that move smoothly. */
export interface Clock {
  fraction: () => number
  /** Calls `draw` on every animation frame while time runs. Returns the unsubscribe function. */
  onFrame: (draw: () => void) => () => void
  /** Back to the start of the day. */
  reset: () => void
}

/**
 * Drives game time. Calls `onDay` once per elapsed game day. The fraction of
 * the day is deliberately not React state: only the few things that move
 * follow it (see useFrame), so the rest of the screen renders once per day.
 */
export function useClock(running: boolean, speed: number, onDay: () => void): Clock {
  const frac = useRef(0)
  const listeners = useRef(new Set<() => void>())
  const cb = useRef(onDay)
  useLayoutEffect(() => {
    cb.current = onDay
  })

  useEffect(() => {
    if (!running) return
    let last = performance.now()
    let alive = true
    let raf = 0
    const tick = (now: number) => {
      const ms = SPEEDS[speed].msPerDay
      frac.current += Math.min(Math.max(0, now - last), 250) / ms
      last = now
      if (frac.current >= 1) {
        frac.current -= 1
        // Render the new day at once, so the frame never shows a new time with the old day.
        flushSync(() => cb.current())
      }
      for (const draw of listeners.current) draw()
      // The new day may have stopped the clock.
      if (alive) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      alive = false
      cancelAnimationFrame(raf)
    }
  }, [running, speed])

  return useMemo(
    () => ({
      fraction: () => Math.min(frac.current, 1),
      onFrame: (draw) => {
        listeners.current.add(draw)
        return () => void listeners.current.delete(draw)
      },
      reset: () => {
        frac.current = 0
      },
    }),
    [],
  )
}

/** Runs `draw(time)` after every render and on every frame while time runs. */
export function useFrame(clock: Clock, day: number, draw: (time: number) => void) {
  const latest = useRef(() => {})
  useLayoutEffect(() => {
    latest.current = () => draw(day + clock.fraction())
    latest.current()
  })
  useEffect(() => clock.onFrame(() => latest.current()), [clock])
}
