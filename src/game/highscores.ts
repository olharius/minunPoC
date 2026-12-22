import { yearAt } from './calendar'
import { rules } from './difficulty'
import { score } from './scenarios'
import type { GameState } from './types'

// The best results on this device.

const KEY = 'minunpoc.ennatykset'
const KEEP = 10

export interface HighScore {
  /** Identifies the game, so loading it again does not list it twice. */
  game: string
  company: string
  scenario: string
  level: string
  points: number
  year: number
  result: 'won' | 'lost' | 'finished' | 'bankrupt'
}

export function loadScores(): HighScore[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(list) ? (list as HighScore[]).filter((x) => x && typeof x.points === 'number' && typeof x.game === 'string') : []
  } catch {
    return []
  }
}

/** Add an ended game. The first result of each game counts. */
export function recordScore(s: GameState) {
  const result = s.scenario.result ?? (s.bankrupt ? 'bankrupt' : null)
  if (!result) return
  const game = `${s.seed}-${s.companyName}`
  const list = loadScores()
  if (list.some((x) => x.game === game)) return
  list.push({ game, company: s.companyName, scenario: s.scenario.id, level: rules(s).label, points: score(s).total, year: yearAt(s.day), result })
  list.sort((a, b) => b.points - a.points)
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, KEEP)))
  } catch {
    // The list is only for fun.
  }
}
