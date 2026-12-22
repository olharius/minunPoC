import type { GameState, LogEntry, LogKind, OwnedShip } from './types'

// Small helpers shared by the rule modules (sim, fleet, bank). Actions copy
// the state with `clone` and then change the copy, so the old state is never
// mutated and React re-renders and autosave keep working.

/** How many everyday log entries (arrivals, departures, deliveries) a save keeps. */
export const LOG_LIMIT = 120
/** Important entries are kept longer, so a big fleet's daily traffic does not push them out. */
export const IMPORTANT_LOG_LIMIT = 200

const IMPORTANT: ReadonlySet<LogKind> = new Set<LogKind>(['late', 'warning', 'bank', 'shipyard', 'event', 'news', 'award'])
export const isImportant = (e: Pick<LogEntry, 'kind'>) => IMPORTANT.has(e.kind)

export function clone(state: GameState): GameState {
  // Log entries never change once written, so the copy can share them.
  return { ...structuredClone({ ...state, log: [] }), log: state.log }
}

/** Add an entry dated today to the top of the log. Mutates `s`. */
export function addLog(s: GameState, e: Omit<LogEntry, 'day'>) {
  const important = isImportant(e)
  let room = important ? IMPORTANT_LOG_LIMIT : LOG_LIMIT
  s.log = [{ day: s.day, ...e }, ...s.log].filter((x) => isImportant(x) !== important || room-- > 0)
}

/** The ship with this id; throws a Finnish error if there is none. */
export function getShip(s: GameState, id: string): OwnedShip {
  const ship = s.ships.find((x) => x.id === id)
  if (!ship) throw new Error('Tuntematon laiva.')
  return ship
}
