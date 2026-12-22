import { VERSION } from '../data/releases'
import { dedupeShipNames } from './names'
import { newStats, worldState } from './newGame'
import type { GameState } from './types'
import { snapshot, yearOfDay } from './yearReview'

// Save format. Bump SAVE_VERSION and add a step to `migrate` whenever
// GameState changes shape, so old saves keep loading.
export const SAVE_VERSION = 7
const STORAGE_KEY = 'minunpoc.autosave'
/** Games kept side by side in the browser. The first one is where older versions saved. */
export const SLOTS = [1, 2, 3]
const slotKey = (slot: number) => (slot === 1 ? STORAGE_KEY : `${STORAGE_KEY}.${slot}`)
/** Copy of the last autosave that could not be read. */
const BACKUP_KEY = 'minunpoc.autosave.varmuuskopio'

export interface SaveFile {
  game: 'minunpoc'
  version: number
  savedAt: string
  state: GameState
}

export function toSaveFile(state: GameState): SaveFile {
  return { game: 'minunpoc', version: SAVE_VERSION, savedAt: new Date().toISOString(), state }
}

/** Parses and upgrades a save. Throws an Error with a Finnish message if it is not usable. */
export function parseSave(text: string): SaveFile {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('Tiedosto ei ole kelvollinen tallennus.')
  }
  if (!isRecord(data) || data.game !== 'minunpoc' || typeof data.version !== 'number' || !isRecord(data.state)) {
    throw new Error('Tiedosto ei ole tämän pelin tallennus.')
  }
  if (data.version > SAVE_VERSION) {
    throw new Error('Tallennus on tehty pelin uudemmalla versiolla.')
  }
  let migrated: GameState
  try {
    migrated = migrate(data.version, data.state)
    validate(migrated)
  } catch {
    throw new Error('Tallennus on vioittunut.')
  }
  // Older versions allowed two ships with the same name; number the later ones.
  migrated.ships = dedupeShipNames(migrated.ships)
  return { game: 'minunpoc', version: SAVE_VERSION, savedAt: String(data.savedAt ?? ''), state: migrated }
}

function migrate(version: number, state: Record<string, unknown>): GameState {
  const s = { ...state } as Record<string, unknown>
  if (version < 2) {
    // v2: voyages, markets, log and ledger.
    s.ships = (s.ships as Record<string, unknown>[]).map((ship) => ({ ...ship, voyage: null }))
    s.seed = Math.floor(Math.random() * 2 ** 31)
    s.takenOffers = []
    s.log = []
    s.ledger = { revenue: 0, fuel: 0, harbour: 0, canal: 0, running: 0 }
  }
  if (version < 3) {
    // v3: shipyard, repairs and the bank.
    s.ships = (s.ships as Record<string, unknown>[]).map((ship) => ({ ...ship, dockUntil: null, acquiredDay: 0 }))
    s.ledger = { ...(s.ledger as object), repairs: 0, interest: 0 }
    s.loan = 0
    s.takenListings = []
    s.bankrupt = false
  }
  if (version < 4) {
    // v4: events at sea and settings.
    s.ledger = { ...(s.ledger as object), incidents: 0 }
    s.pendingEvent = null
    s.settings = { manualDocking: false, autoEvents: false }
  }
  if (version < 5) {
    // v5: express jobs and contract penalties (old contracts get the normal penalty rate).
    s.ledger = { ...(s.ledger as object), penalties: 0 }
  }
  // v7 comes before v6, because v6 values the fleet and needs the ships' age.
  if (version < 7) {
    // v7: difficulty, market saturation, ship age, customers, competitors, orders at the yard and
    // scenarios. Old games go on at the easy level, and their ships start to age only now.
    s.difficulty = 'easy'
    s.pressure = {}
    s.ships = (s.ships as Record<string, unknown>[]).map((ship) => ({ ...ship, builtDay: s.day }))
    Object.assign(s, worldState(s.seed as number, s.day as number, 'easy'))
    if (isRecord(s.stats)) s.stats = { ...s.stats, linesDone: 0, auctionsWon: 0 }
  }
  if (version < 6) {
    // v6: milestones, year reviews and awards. Ports where ships are now count as visited.
    s.ledger = { ...(s.ledger as object), awards: 0 }
    const here = (s.ships as { portId: string | null }[]).map((x) => x.portId).filter((p): p is string => !!p)
    s.stats = newStats([...new Set([s.homePortId as string, ...here])])
    s.milestones = []
    s.yearReports = []
    const g = s as unknown as GameState
    g.yearStart = snapshot(g, yearOfDay(g, g.day))
  }
  return s as unknown as GameState
}

function validate(s: GameState) {
  const ok =
    typeof s.companyName === 'string' &&
    typeof s.homePortId === 'string' &&
    typeof s.day === 'number' &&
    typeof s.money === 'number' &&
    typeof s.seed === 'number' &&
    Array.isArray(s.ships) &&
    s.ships.length > 0 &&
    [s.log, s.takenOffers, s.takenListings, s.milestones, s.yearReports, s.lines, s.takenLines, s.renewals, s.rivals, s.auctions, s.newbuilds].every(Array.isArray) &&
    [s.ledger, s.settings, s.stats, s.yearStart, s.pressure, s.reputation, s.offices, s.negotiated, s.routeStats, s.scenario].every(isRecord)
  if (!ok) throw new Error('Tallennus on vioittunut.')
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

// ---- Browser storage (autosave) ----

export function saveToBrowser(state: GameState, slot = 1): boolean {
  try {
    localStorage.setItem(slotKey(slot), JSON.stringify(toSaveFile(state)))
    return true
  } catch {
    return false
  }
}

/** A stored game this version cannot read: why, and its raw text so the player can keep it. */
export interface UnreadableSave {
  reason: string
  text: string
}

export interface StoredGame {
  save: SaveFile | null
  unreadable: UnreadableSave | null
}

/**
 * The autosaved game. If it cannot be read, it is copied aside at once, because
 * starting a new game overwrites the autosave.
 */
export function loadFromBrowser(slot = 1): StoredGame {
  let text: string | null = null
  try {
    text = localStorage.getItem(slotKey(slot))
    return { save: text ? parseSave(text) : null, unreadable: null }
  } catch (e) {
    if (text === null) return { save: null, unreadable: null }
    try {
      localStorage.setItem(slot === 1 ? BACKUP_KEY : `${BACKUP_KEY}.${slot}`, text)
    } catch {
      // No room for a copy: the start screen still offers it as a file.
    }
    return { save: null, unreadable: { reason: (e as Error).message, text } }
  }
}

export function clearBrowserSave(slot = 1) {
  try {
    localStorage.removeItem(slotKey(slot))
  } catch {
    // ignore
  }
}

// Also used when storage is off, so the news does not open at every start.
const RELEASE_KEY = 'minunpoc.versio'

/** The version whose news the player has seen, or null. */
export function lastReleaseSeen(): string | null {
  try {
    return localStorage.getItem(RELEASE_KEY)
  } catch {
    return VERSION
  }
}

export function markReleaseSeen(version: string) {
  try {
    localStorage.setItem(RELEASE_KEY, version)
  } catch {
    // ignore
  }
}

// ---- File export / import (move a game between devices) ----

export function downloadSave(state: GameState) {
  const slug = state.companyName.toLowerCase().replace(/[^a-z0-9åäö]+/g, '-').replace(/^-|-$/g, '') || 'varustamo'
  downloadText(JSON.stringify(toSaveFile(state), null, 2), `${slug}-paiva-${state.day}.json`)
}

export function downloadText(text: string, fileName: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  // Some browsers start the download only after a moment.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export async function readSaveFile(file: File): Promise<SaveFile> {
  return parseSave(await file.text())
}
