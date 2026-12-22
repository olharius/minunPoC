import { describe, expect, it } from 'vitest'
import { getShipType } from '../data/shipTypes'
import { rules } from './difficulty'
import { penaltyPerDay } from './economy'
import { getCargo, offerFits, portOffers } from './market'
import { newGame } from './newGame'
import { brokerOffer } from './orders'
import { addPressure, fadePressure, saturatedMarkets, saturationFactor } from './saturation'
import { acceptOffer } from './sim'
import type { Difficulty, GameState } from './types'

const game = (difficulty: Difficulty = 'normal'): GameState => ({ ...newGame('T', 'rotterdam', 'A', difficulty), seed: 3 })
const REGION = 'Pohjois-Eurooppa'

describe('market saturation', () => {
  it('lowers prices of the same kind of cargo in the same region only', () => {
    const s = game()
    const before = portOffers(s, 'rotterdam')
    const far = portOffers(s, 'singapore')
    addPressure(s, 'hamburg', 'container', 200_000)
    const after = new Map(portOffers(s, 'rotterdam').map((o) => [o.id, o]))
    for (const o of before) {
      const now = after.get(o.id)!
      if (getCargo(o.cargoId).cargoClass === 'container') {
        expect(now.pay).toBeLessThan(o.pay)
        const { penaltyPerDay: shown, ...rest } = now
        expect(shown).toBe(penaltyPerDay(rest))
      } else expect(now.pay).toBe(o.pay)
    }
    expect(portOffers(s, 'singapore')).toEqual(far)
  })

  it('builds up when a job is taken and fades away', () => {
    const s0 = game()
    const offer = portOffers(s0, 'rotterdam').find((o) => !offerFits(s0.ships[0], getShipType('coaster'), o))!
    const s = acceptOffer(s0, 's1', offer.id)
    const cls = getCargo(offer.cargoId).cargoClass
    expect(saturationFactor(s, REGION, cls)).toBeLessThan(1)
    // The agreed pay does not change, and the state before is untouched.
    expect(s.ships[0].voyage!.contract!.pay).toBe(offer.pay)
    expect(s0.pressure).toEqual({})
    for (let i = 0; i < 200; i++) fadePressure(s)
    expect(s.pressure).toEqual({})
  })

  it('has a floor, and bites harder on harder levels', () => {
    const factor = (d: Difficulty, tonnes: number) => {
      const s = game(d)
      addPressure(s, 'rotterdam', 'bulk', tonnes)
      return saturationFactor(s, REGION, 'bulk')
    }
    expect(factor('normal', 1e9)).toBe(0.35)
    expect(factor('easy', 300_000)).toBeGreaterThan(factor('normal', 300_000))
    expect(factor('normal', 300_000)).toBeGreaterThan(factor('hard', 300_000))
  })

  it('lists the worst markets first', () => {
    const s = game()
    addPressure(s, 'rotterdam', 'bulk', 100_000)
    addPressure(s, 'singapore', 'liquid', 900_000)
    expect(saturatedMarkets(s).map((m) => m.cargoClass)).toEqual(['liquid', 'bulk'])
  })
})

describe('difficulty', () => {
  it('sets the starting money', () => {
    expect(game('easy').money).toBeGreaterThan(game('hard').money)
    expect(rules(game()).id).toBe('normal')
  })

  it('leaves the best jobs and express jobs to the player except at the easy level', () => {
    const orders = { regions: [], pace: 'normal' as const, autoRepair: true }
    let better = 0
    for (let seed = 1; seed <= 20; seed++) {
      const pick = (d: Difficulty) => {
        const s = { ...game(d), seed }
        return brokerOffer(s, s.ships[0], orders)
      }
      const easy = pick('easy')
      const normal = pick('normal')
      if (!easy || !normal) continue
      expect(normal.contract.express).toBeFalsy()
      expect(easy.perDay).toBeGreaterThanOrEqual(normal.perDay)
      if (easy.perDay > normal.perDay) better++
    }
    expect(better).toBeGreaterThan(5)
  })
})
