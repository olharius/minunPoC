import { describe, expect, it } from 'vitest'
import { PORTS } from '../data/ports'
import { maxCondition } from './aging'
import { shipDailyCost } from './captains'
import { repairQuote, shipValue, startRepair, usedListings } from './fleet'
import { newGame } from './newGame'
import { parseSave } from './save'
import { advanceDay } from './sim'
import type { GameState } from './types'

const YEAR = 365.25
const game = (age = 0): GameState => {
  const s = { ...newGame('T', 'rotterdam', 'A'), seed: 3 }
  s.ships[0].builtDay = -Math.round(age * YEAR)
  return s
}

describe('ship age', () => {
  it('lowers the value and raises the running cost', () => {
    const young = game().ships[0]
    const old = game(20).ships[0]
    expect(shipValue(old, 0)).toBeLessThan(shipValue(young, 0) * 0.5)
    expect(shipValue(game(60).ships[0], 0)).toBeGreaterThan(0)
    expect(shipDailyCost(old, 0)).toBeGreaterThan(shipDailyCost(young, 0))
    expect(shipDailyCost(game(5).ships[0], 0)).toBe(shipDailyCost(young, 0))
  })

  it('limits what a dry dock can do', () => {
    let s = game(20)
    s.ships[0].condition = 60
    expect(maxCondition(s.ships[0], 0)).toBe(80)
    const q = repairQuote(s.ships[0], 0)
    expect(q.points).toBe(20)
    s = startRepair(s, 's1')
    for (let i = 0; i < q.days; i++) s = advanceDay(s)
    expect(s.ships[0].condition).toBe(80)
    expect(() => startRepair(s, 's1')).toThrow('niin hyvässä kunnossa')
  })

  it('is told once when a ship turns old', () => {
    let s = game(15)
    s.ships[0].builtDay += 2
    for (let i = 0; i < 6; i++) s = advanceDay(s)
    expect(s.log.filter((e) => e.text.includes('täytti 15 vuotta'))).toHaveLength(1)
  })

  it('never lists a ship older than its type', () => {
    const s = { ...game(), day: 365 * 8 }
    for (const p of PORTS) for (const l of usedListings(s, p.id)) if (l.typeId === 'post-panamax-container') expect(l.builtDay).toBeGreaterThan(365 * 5)
  })
})

describe('save v6 → v7', () => {
  it('goes on at the easy level with ships that start to age now', () => {
    const { difficulty: _d, pressure: _p, ...old } = game()
    void _d
    void _p
    const ships = old.ships.map(({ builtDay: _b, ...x }) => (void _b, x))
    const value = shipValue(game().ships[0], 0)
    const s = parseSave(JSON.stringify({ game: 'minunpoc', version: 6, savedAt: '', state: { ...old, day: 4000, ships } })).state
    expect(s.difficulty).toBe('easy')
    expect(s.pressure).toEqual({})
    expect(s.ships[0].builtDay).toBe(4000)
    expect(shipValue(s.ships[0], s.day)).toBe(value)
  })

  it('values the fleet of an even older save', () => {
    const g = game()
    const ships = g.ships.map(({ builtDay: _b, ...x }) => (void _b, x))
    const s = parseSave(JSON.stringify({ game: 'minunpoc', version: 5, savedAt: '', state: { ...g, ships } })).state
    expect(s.yearStart.netWorth).toBeGreaterThan(0)
  })
})
