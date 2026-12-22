import { describe, expect, it } from 'vitest'
import { getPort, PORTS } from '../data/ports'
import { getShipType } from '../data/shipTypes'
import { MONTH } from './calendar'
import { voyageEstimate } from './economy'
import { addShip, renameShip } from './fleet'
import { acceptLine, cancelFee, cancelLine, lineBlocked, lineLoads, lineOffers, MAX_MISSED, periodEnd, periodPay, SHORTFALL_RATE } from './lines'
import { portOffers } from './market'
import { NEGOTIATED_DAYS, NEGOTIATED_PAY, negotiate } from './negotiation'
import { newGame } from './newGame'
import { closeOffice, hasOffice, OFFICE_OFFERS, officePrice, openOffice } from './offices'
import { setOrders } from './orders'
import { reputation } from './reputation'
import { BIDS, bidPrice, ownRank, placeBid, ranking } from './rivals'
import { checkScenario, SCENARIOS, score } from './scenarios'
import { acceptOffer, advanceDay } from './sim'
import { tonnesOf, topUps } from './topups'
import type { Auction, GameState, LineContract } from './types'
import { hasUpgrade, installUpgrade, typeOf, UPGRADE_DAYS, upgradePrice, UPGRADES } from './upgrades'

const game = (): GameState => ({ ...newGame('Testi', 'rotterdam', 'Aallotar'), seed: 7, money: 50_000_000, settings: { manualDocking: false, autoEvents: true } })
const days = (s: GameState, n: number) => {
  for (let i = 0; i < n; i++) s = advanceDay(s)
  return s
}
const line = (over: Partial<LineContract> = {}): LineContract => ({
  id: 'l', customer: 'Asiakas', cargoId: 'general-goods', from: 'rotterdam', to: 'hamburg', tonnes: 3000, periods: 6, payPerTonne: 20, startDay: 0, done: 0, loaded: 0, missed: 0, ...over,
})

describe('line contracts', () => {
  it('are offered monthly, and an accepted one leaves the list', () => {
    const s = game()
    const offers = lineOffers(s)
    expect(offers.length).toBeGreaterThan(3)
    const o = offers.find((x) => !lineBlocked(s, x))!
    const next = acceptLine(s, o.id)
    expect(next.lines).toHaveLength(1)
    expect(lineOffers(next).map((x) => x.id)).not.toContain(o.id)
    expect(() => acceptLine(next, o.id)).toThrow('tarjolla')
  })

  it('always has something a new company can take at the start', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const s = { ...game(), seed }
      expect(lineOffers(s).some((o) => !lineBlocked(s, o))).toBe(true)
    }
  })

  it('counts loaded cargo and closes a full period without a penalty', () => {
    let s: GameState = { ...game(), lines: [line()] }
    const load = lineLoads(s, 'rotterdam', getShipType('coaster'))[0]
    expect(load.tonnes).toBeLessThanOrEqual(getShipType('coaster').capacity)
    s = acceptOffer(s, 's1', load.id)
    expect(s.lines[0].loaded).toBe(load.tonnes)
    const full = { ...s, lines: [{ ...s.lines[0], loaded: 3000 }] }
    const after = days(full, MONTH)
    expect(after.lines[0]).toMatchObject({ done: 1, loaded: 0, missed: 0 })
    expect(after.log.some((e) => e.text.includes('jäi lastaamatta'))).toBe(false)
  })

  it('fines a short period and ends after too many', () => {
    const l = line()
    const s: GameState = { ...game(), lines: [l] }
    const after = days(s, periodEnd(l))
    expect(after.ledger.penalties).toBe(Math.round(periodPay(l) * SHORTFALL_RATE))
    expect(after.lines[0].missed).toBe(1)
    expect(reputation(after, getPort('rotterdam').region)).toBeLessThan(reputation(s, getPort('rotterdam').region))
    expect(days(s, MAX_MISSED * MONTH).lines).toEqual([])
  })

  it('pays a bonus and offers renewal after a perfect contract', () => {
    const s: GameState = { ...game(), day: MONTH - 1, lines: [line({ periods: 1, loaded: 3000 })] }
    const after = advanceDay(s)
    expect(after.stats.linesDone).toBe(1)
    expect(after.renewals).toHaveLength(1)
    expect(lineOffers(after)[0].renewal).toBe(true)
  })

  it('can be cancelled for a fee', () => {
    const s: GameState = { ...game(), lines: [line()] }
    const after = cancelLine(s, 'l')
    expect(after.lines).toEqual([])
    expect(after.money).toBe(s.money - cancelFee(s.lines[0]))
  })

  it('an automated ship serves its line', () => {
    let s: GameState = { ...game(), lines: [line({ periods: 12 })] }
    s = setOrders(s, 's1', { regions: [], pace: 'normal', autoRepair: true, lineId: 'l' })
    s = days(s, 60)
    expect(s.lines[0].done).toBe(2)
    expect(s.lines[0].missed).toBe(0)
  })
})

describe('offices and negotiation', () => {
  it('an office costs money and brings more offers', () => {
    const s = game()
    const open = openOffice(s, 'rotterdam')
    expect(open.money).toBe(s.money - officePrice('rotterdam'))
    expect(portOffers(open, 'rotterdam')).toHaveLength(portOffers(s, 'rotterdam').length + OFFICE_OFFERS)
    expect(hasOffice(closeOffice(open, 'rotterdam'), 'rotterdam')).toBe(false)
  })

  it('bargaining changes the terms once at most', () => {
    const seen = new Set<string>()
    for (let seed = 1; seed <= 40; seed++) {
      const s = { ...game(), seed }
      const o = portOffers(s, 'rotterdam')[0]
      const ask = seed % 2 ? 'pay' : 'time'
      const r = negotiate(s, 'rotterdam', o.id, ask)
      seen.add(r.result)
      const now = portOffers(r.state, 'rotterdam').find((x) => x.id === o.id)
      if (r.result === 'lost') expect(now).toBeUndefined()
      else if (r.result === 'no') expect(now).toMatchObject({ pay: o.pay, deadlineDay: o.deadlineDay })
      else if (ask === 'pay') expect(now!.pay / o.pay).toBeCloseTo(NEGOTIATED_PAY, 2)
      else expect(now!.deadlineDay).toBe(o.deadlineDay + NEGOTIATED_DAYS)
      expect(() => negotiate(r.state, 'rotterdam', o.id, 'pay')).toThrow('jo neuvoteltu')
    }
    expect(seen).toEqual(new Set(['yes', 'no', 'lost']))
  })
})

describe('competitors', () => {
  it('rank with the player and move their ships', () => {
    const s = game()
    expect(ranking(s)).toHaveLength(s.rivals.length + 1)
    expect(ownRank(s)).toBe(ranking(s).findIndex((r) => r.id === null) + 1)
    const later = days(s, 200)
    for (const r of later.rivals) {
      expect(r.ships.length).toBeGreaterThan(0)
      for (const x of r.ships) expect(x.arriveDay).toBeGreaterThanOrEqual(later.day)
    }
  })

  it('auctions take one bid per ship and charge only the winner', () => {
    const results = new Set<boolean>()
    for (let i = 0; i < 40; i++) {
      const s = game()
      const a: Auction = { id: `a${i}`, sellerId: s.rivals[0].id, typeId: 'mpp', name: 'Huuto', portId: 'rotterdam', condition: 70, builtDay: -2000, value: 9_000_000, untilDay: 20 }
      const r = placeBid({ ...s, auctions: [a] }, a.id, 1)
      results.add(r.won)
      expect(r.state.auctions).toEqual([])
      expect(r.state.money).toBe(s.money - (r.won ? bidPrice(a, 1) : 0))
      expect(r.state.ships).toHaveLength(r.won ? 2 : 1)
    }
    expect(results.size).toBe(2)
    expect(BIDS).toHaveLength(3)
  })
})

describe('fleet and cargo', () => {
  it('top-up lots add pay and loading time and must fit', () => {
    const s = game()
    const t = getShipType('coaster')
    for (const o of portOffers(s, 'rotterdam')) {
      const lots = topUps(s, 'rotterdam', o.to, t, t.capacity - o.tonnes)
      if (!lots.length || o.tonnes > t.capacity) continue
      const extras = [lots[0]]
      const plain = voyageEstimate(s, 's1', o.to, o, 'normal')
      const more = voyageEstimate(s, 's1', o.to, o, 'normal', extras)
      expect(more.arrivalDay).toBe(plain.arrivalDay + 1)
      const gone = acceptOffer(s, 's1', o.id, 'normal', extras)
      expect(tonnesOf(gone.ships[0].voyage!.extras!)).toBe(lots[0].tonnes)
      const home = days(gone, 60)
      expect(home.ships[0].voyage).toBeNull()
      expect(home.ledger.revenue).toBe(o.pay + lots[0].pay)
      return
    }
    throw new Error('no lot to test with')
  })

  it('refuses top-ups that do not fit', () => {
    const s = game()
    const o = portOffers(s, 'rotterdam').find((x) => x.tonnes <= getShipType('coaster').capacity && x.cargoId !== 'crude-oil')!
    const huge = { ...o, id: 'huge', tonnes: 1e6 }
    expect(() => acceptOffer(s, 's1', o.id, 'normal', [huge])).toThrow()
  })

  it('fits improvements in dock', () => {
    const s = game()
    const tank = UPGRADES.find((u) => u.id === 'tank')!
    const up = installUpgrade(s, 's1', 'tank')
    expect(up.money).toBe(s.money - upgradePrice(s.ships[0], tank))
    expect(typeOf(up.ships[0]).fuelCapacity).toBeGreaterThan(typeOf(s.ships[0]).fuelCapacity)
    const out = days(up, UPGRADE_DAYS)
    expect(out.ships[0].dockUntil).toBeNull()
    expect(out.ships[0].condition).toBe(up.ships[0].condition)
    expect(hasUpgrade(out.ships[0], 'tank')).toBe(true)
    expect(() => installUpgrade(out, 's1', 'tank')).toThrow('jo tämä')
  })

  it('renames a ship but not to a name in use', () => {
    const s = game()
    addShip(s, getShipType('coaster'), 'Toinen', 'rotterdam', 100, 0)
    expect(renameShip(s, 's1', ' Meritähti ').ships[0].name).toBe('Meritähti')
    expect(() => renameShip(s, 's1', 'toinen')).toThrow('jo laiva')
  })
})

describe('scenarios', () => {
  it('start, end at the deadline and give points', () => {
    for (const sc of SCENARIOS) {
      const s = newGame('T', 'rotterdam', 'A', 'normal', sc.id)
      expect(sc.won?.(s) ?? false).toBe(false)
      const end: GameState = { ...s, day: sc.endDay }
      checkScenario(end)
      expect(end.scenario.result).toBe(sc.won ? 'lost' : 'finished')
      expect(score(end).total).toBeGreaterThanOrEqual(0)
    }
  })

  it('reward reaching the goal once', () => {
    const s: GameState = { ...newGame('T', 'rotterdam', 'A', 'normal', 'race'), money: 200_000_000 }
    checkScenario(s)
    expect(s.scenario.result).toBe('won')
    expect(score(s).goal).toBe(200)
    s.money = 0
    checkScenario(s)
    expect(s.scenario.result).toBe('won')
  })

  it('every port can host the inherited fleet', () => {
    for (const p of PORTS.filter((x) => !x.openFrom)) expect(newGame('T', p.id, 'A', 'normal', 'debt').ships).toHaveLength(4)
  })
})
