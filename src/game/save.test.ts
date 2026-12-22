import { afterEach, describe, expect, it, vi } from 'vitest'
import { PORTS } from '../data/ports'
import { getShipType, SHIP_TYPES } from '../data/shipTypes'
import { distanceNm } from './geo'
import { loadScores, recordScore } from './highscores'
import { currentDate, newGame } from './newGame'
import { loadFromBrowser, parseSave, saveToBrowser, toSaveFile } from './save'

describe('save files', () => {
  it('round-trips a new game', () => {
    const g = newGame('Testi Oy', 'helsinki', 'Aallotar')
    const back = parseSave(JSON.stringify(toSaveFile(g)))
    expect(back.state).toEqual(g)
  })

  it('upgrades a version 4 save with a voyage under way', () => {
    const g = newGame('Vanha', 'helsinki', 'B')
    const { penalties: _, ...oldLedger } = g.ledger
    void _
    const contract = { id: 'x', cargoId: 'grain', tonnes: 1000, from: 'helsinki', to: 'london', pay: 50_000, deadlineDay: 5 }
    const ships = [{ ...g.ships[0], portId: null, voyage: { from: 'helsinki', to: 'london', departDay: 0, arriveDay: 4, contract } }]
    const v4 = { game: 'minunpoc', version: 4, savedAt: '', state: { ...g, ledger: oldLedger, ships } }
    const s = parseSave(JSON.stringify(v4)).state
    expect(s.ledger.penalties).toBe(0)
    expect(s.ships[0].voyage?.contract?.pay).toBe(50_000)
  })

  it('rejects other JSON', () => {
    expect(() => parseSave('{"foo":1}')).toThrow('ei ole tämän pelin')
    expect(() => parseSave('not json')).toThrow('kelvollinen')
  })

  it('rejects saves from a newer version', () => {
    const f = { ...toSaveFile(newGame('A', 'helsinki', 'B')), version: 999 }
    expect(() => parseSave(JSON.stringify(f))).toThrow('uudemmalla')
  })
})

describe('browser storage', () => {
  const fake = (full = false) => {
    const data = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => {
        if (full) throw new Error('QuotaExceededError')
        data.set(k, v)
      },
    })
    return data
  }
  afterEach(() => vi.unstubAllGlobals())

  it('tells when saving fails', () => {
    const g = newGame('A', 'helsinki', 'B')
    fake()
    expect(saveToBrowser(g)).toBe(true)
    expect(loadFromBrowser().save?.state).toEqual(g)
    fake(true)
    expect(saveToBrowser(g)).toBe(false)
  })

  it('keeps the save slots apart, with old saves in the first', () => {
    const data = fake()
    const a = newGame('A', 'helsinki', 'B')
    const b = newGame('Toinen', 'london', 'C')
    data.set('minunpoc.autosave', JSON.stringify(toSaveFile(a)))
    saveToBrowser(b, 2)
    expect(loadFromBrowser(1).save?.state.companyName).toBe('A')
    expect(loadFromBrowser(2).save?.state.companyName).toBe('Toinen')
    expect(loadFromBrowser(3).save).toBeNull()
  })

  it('lists the best results once per game', () => {
    fake()
    const g = newGame('A', 'helsinki', 'B')
    recordScore(g)
    expect(loadScores()).toEqual([])
    const ended = { ...g, scenario: { ...g.scenario, result: 'finished' as const } }
    recordScore(ended)
    recordScore(ended)
    recordScore({ ...ended, seed: g.seed + 1, money: 90_000_000 })
    expect(loadScores()).toHaveLength(2)
    expect(loadScores()[0].points).toBeGreaterThan(loadScores()[1].points)
  })

  it('keeps a copy of a save it cannot read before a new game replaces it', () => {
    const data = fake()
    expect(loadFromBrowser()).toEqual({ save: null, unreadable: null })
    const newer = JSON.stringify({ ...toSaveFile(newGame('A', 'helsinki', 'B')), version: 999 })
    data.set('minunpoc.autosave', newer)
    const r = loadFromBrowser()
    expect(r.save).toBeNull()
    expect(r.unreadable).toMatchObject({ text: newer, reason: expect.stringContaining('uudemmalla') })
    saveToBrowser(newGame('Uusi', 'helsinki', 'C'))
    expect([...data.values()]).toContain(newer)
  })

  it('calls a save with missing parts damaged', () => {
    const f = JSON.parse(JSON.stringify(toSaveFile(newGame('A', 'helsinki', 'B'))))
    delete f.state.settings
    expect(() => parseSave(JSON.stringify(f))).toThrow('vioittunut')
  })
})

describe('game data', () => {
  it('has unique port and ship ids', () => {
    expect(new Set(PORTS.map((p) => p.id)).size).toBe(PORTS.length)
    expect(new Set(SHIP_TYPES.map((t) => t.id)).size).toBe(SHIP_TYPES.length)
  })

  it('starts with a full tank in the home port', () => {
    const g = newGame('A', 'singapore', 'B')
    expect(g.ships[0].portId).toBe('singapore')
    expect(g.ships[0].fuel).toBe(getShipType(g.ships[0].typeId).fuelCapacity)
    expect(currentDate(g).toISOString().slice(0, 10)).toBe('1990-01-01')
  })

  it('computes plausible distances', () => {
    // Rotterdam–New York is about 3,300 nm great-circle.
    const d = distanceNm(51.95, 4.14, 40.67, -74.04)
    expect(d).toBeGreaterThan(3100)
    expect(d).toBeLessThan(3500)
  })
})
