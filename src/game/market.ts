import { CARGO_TYPES, type CargoType } from '../data/cargoTypes'
import { getPort, type Port } from '../data/ports'
import { getRoute, routeFor } from '../data/routes'
import type { CargoClass, ShipType } from '../data/shipTypes'
import { tradeOf } from '../data/trade'
import { MARKET_WEEK, monthOf } from './calendar'
import { inRange, penaltyPerDay } from './economy'
import { activeEras, containerLotMax, eraPayFactor, openPorts, portOpen } from './timeline'
import { yearAt } from './calendar'
import { rules } from './difficulty'
import { NEGOTIATED_DAYS, NEGOTIATED_PAY } from './negotiation'
import { hasOffice, OFFICE_OFFERS } from './offices'
import { reputationFactor, reputationOffers } from './reputation'
import { rivalPressure } from './rivals'
import { saturationFactor } from './saturation'
import { cargoFactor, portOnStrike } from './news'
import { hashString, rng } from './rng'
import type { Contract, GameState, OwnedShip } from './types'

/** Which cargo a ship of each class can load. */
const LOADS: Record<CargoClass, CargoClass[]> = {
  general: ['general', 'container'],
  container: ['container'],
  bulk: ['bulk'],
  liquid: ['liquid'],
}

/** Typical lot sizes in tonnes. */
const LOT: Record<CargoClass, [number, number]> = {
  general: [1500, 14000],
  container: [1500, 40000],
  bulk: [8000, 65000],
  liquid: [8000, 95000],
}

/** Roughly one offer in five is an express job. */
const EXPRESS_SHARE = 0.2

/** Share of offers per cargo class (small ships should always find work). */
const CLASS_WEIGHT: Record<CargoClass, number> = { general: 3, container: 2.5, bulk: 2.5, liquid: 2 }

/** Bulk and tanker cargo is rare from ports that do not export it. */
const NON_EXPORT_SPECIAL = 0.4

/** Ordinary mixed cargo, offered everywhere a bit more than other goods. */
const BASIC_CARGO = 'general-goods'
const BASIC_WEIGHT = 2

/** A port that exports a cargo itself rarely takes it in. */
const SELF_EXPORT_DEST = 0.25

const classSize = new Map<CargoClass, number>()
for (const c of CARGO_TYPES) classSize.set(c.cargoClass, (classSize.get(c.cargoClass) ?? 0) + 1)

/** How likely a cargo is to be offered at a port, from what the port exports. */
export function cargoWeight(portId: string, cargo: CargoType): number {
  const listed = tradeOf(portId).exports[cargo.id]
  const special = cargo.cargoClass === 'bulk' || cargo.cargoClass === 'liquid'
  let mult = cargo.id === BASIC_CARGO ? BASIC_WEIGHT : (listed ?? (special ? NON_EXPORT_SPECIAL : 1))
  // Every big port ships boxes, so container hubs get only a gentle boost.
  if (cargo.cargoClass === 'container' && listed) mult = 1 + (listed - 1) / 3
  return (CLASS_WEIGHT[cargo.cargoClass] / classSize.get(cargo.cargoClass)!) * mult
}

/** How likely a port is to be the destination of a cargo, from what it imports. */
export function destWeight(dest: Port, cargoId: string): number {
  const t = tradeOf(dest.id)
  const self = (t.exports[cargoId] ?? 0) >= 3 ? SELF_EXPORT_DEST : 1
  return dest.size * dest.size * (t.imports[cargoId] ?? 1) * self
}

export function canLoad(ship: ShipType, cargo: CargoType): boolean {
  return LOADS[ship.cargoClass].includes(cargo.cargoClass)
}

const cargoById = new Map(CARGO_TYPES.map((c) => [c.id, c]))

export function getCargo(id: string): CargoType {
  const c = cargoById.get(id)
  if (!c) throw new Error(`Tuntematon lasti: ${id}`)
  return c
}

export function marketWeek(day: number): number {
  return Math.floor(day / MARKET_WEEK)
}

/** Day the current market week ends (offers refresh then). */
export function nextMarketDay(day: number): number {
  return (marketWeek(day) + 1) * MARKET_WEEK
}

/** Freight rate in dollars for a lot. Longer hauls are cheaper per mile. */
export function freightPay(cargo: CargoType, tonnes: number, nm: number, factor = 1): number {
  const perTonne = cargo.ratePer1000nm * 1.6 * Math.pow(nm / 1000, 0.85) + 6
  return Math.round((tonnes * perTonne * factor) / 100) * 100
}

/** The offers on the board at a port this week, minus ones already taken. */
export function portOffers(state: GameState, portId: string): Contract[] {
  if (portOnStrike(state, portId)) return []
  const taken = new Set(state.takenOffers)
  const region = getPort(portId).region
  // The board has a few extra offers at its end for companies with a good name or an own office.
  const shown = baseCount(getPort(portId)) + reputationOffers(state, region) + (hasOffice(state, portId) ? OFFICE_OFFERS : 0)
  // Copies, so nothing outside can change the cached board. The company's own
  // traffic changes prices from day to day, so it is not part of the cache.
  return weekBoard(state, portId)
    .filter((o) => indexOf(o) < shown && !taken.has(o.id))
    .map((o) => {
      const cls = getCargo(o.cargoId).cargoClass
      const deal = state.negotiated[o.id]
      const factor =
        rules(state).pay *
        saturationFactor(state, region, cls) *
        reputationFactor(state, region) *
        (1 - (rivalPressure(state, region, cls)?.drop ?? 0)) *
        (deal === 'pay' ? NEGOTIATED_PAY : 1)
      const c: Contract = { ...o, pay: Math.round((o.pay * factor) / 100) * 100 }
      if (deal === 'time') c.deadlineDay += NEGOTIATED_DAYS
      // The penalty follows the pay.
      delete c.penaltyPerDay
      c.penaltyPerDay = penaltyPerDay(c)
      return c
    })
    .sort((a, b) => b.pay - a.pay)
}

const MAX_EXTRA_OFFERS = 4
const baseCount = (p: Port) => 3 + p.size * 3
/** Place of an offer in the order the board was drawn (the end of its id). */
const indexOf = (o: Contract) => Number(o.id.slice(o.id.lastIndexOf('-') + 1))

// The board is drawn from the seed, so the same week always gives the same
// offers. The screen asks for it on every animation frame while the clock
// runs, so each board is drawn once and remembered. Offers also depend on
// the month's news, hence the month in the key.
const boardCache = new Map<string, readonly Contract[]>()
const BOARD_CACHE_SIZE = 64

function weekBoard(state: Pick<GameState, 'seed' | 'day'>, portId: string): readonly Contract[] {
  // Eras and the year (new ports, bigger lots) change offers too.
  const eras = activeEras(state.day).map((e) => e.id).join(',')
  const key = `${state.seed}:${portId}:${marketWeek(state.day)}:${monthOf(state.day)}:${yearAt(state.day)}:${eras}`
  let board = boardCache.get(key)
  if (!board) {
    board = drawBoard(state, portId)
    if (boardCache.size >= BOARD_CACHE_SIZE) boardCache.delete(boardCache.keys().next().value!)
    boardCache.set(key, board)
  }
  return board
}

function drawBoard(state: Pick<GameState, 'seed' | 'day'>, portId: string): readonly Contract[] {
  const week = marketWeek(state.day)
  const port = getPort(portId)
  if (!portOpen(port, state.day)) return []
  const r = rng(hashString(`${state.seed}:market:${portId}:${week}`))
  const count = baseCount(port) + MAX_EXTRA_OFFERS
  const startDay = week * MARKET_WEEK
  const offers: Contract[] = []
  const dests = openPorts(state.day).filter((p) => p.id !== portId)

  // Every board starts with two regional general-cargo jobs, so a small ship always finds work.
  // Which cargo turns up follows the port's exports, where it goes the
  // destinations' imports (see data/trade.ts).
  const regional = dests.filter((p) => getRoute(portId, p.id).nm < 5000)
  const general = CARGO_TYPES.filter((c) => c.cargoClass === 'general')
  const weight = (c: CargoType) => cargoWeight(portId, c)
  for (let i = 0; i < count; i++) {
    const starter = i < 2 && regional.length > 0
    const cargo = r.pick(starter ? general : CARGO_TYPES, weight)
    const cls = cargo.cargoClass
    const dest = r.pick(starter ? regional : dests, (p) => destWeight(p, cargo.id))
    const nm = getRoute(portId, dest.id).nm
    const [lo, hi] = starter ? [1500, 6000] : cls === 'container' ? [LOT.container[0], containerLotMax(state.day)] : LOT[cls]
    // Skewed towards smaller lots; big lots are rarer.
    const tonnes = Math.round((lo + (hi - lo) * r.next() ** 1.6) / 100) * 100
    const express = !starter && r.next() < EXPRESS_SHARE
    const rate = r.range(0.85, 1.25) * (0.9 + port.size * 0.05) * cargoFactor(state, cargo.id) * eraPayFactor(state.day, cargo.id, portId)
    const pay = freightPay(cargo, tonnes, nm, express ? rate * r.range(1.4, 1.7) : rate)
    const deadlineDay = express
      ? // Only a few days' slack for a 14-knot ship that leaves at once.
        startDay + Math.ceil(nm / (14 * 0.92 * 24)) + r.int(2, 5)
      : // Enough time for a 12-knot ship plus slack.
        startDay + Math.ceil((nm / (12 * 24)) * 1.4) + r.int(6, 14)
    const c: Contract = { id: `${portId}-${week}-${i}`, cargoId: cargo.id, tonnes, from: portId, to: dest.id, pay, deadlineDay }
    if (express) c.express = true
    c.penaltyPerDay = penaltyPerDay(c)
    offers.push(c)
  }
  return offers.sort((a, b) => b.pay - a.pay)
}

export function offerFits(ship: OwnedShip, t: ShipType, o: Contract): string | null {
  if (!canLoad(t, getCargo(o.cargoId))) return 'Väärä laivatyyppi'
  if (o.tonnes > t.capacity) return 'Ei mahdu'
  if (ship.voyage) return 'Laiva on merellä'
  if (!inRange(t, routeFor(o.from, o.to, t).nm, ship.condition)) return 'Liian pitkä matka'
  if (ship.dockUntil !== null) return 'Laiva on telakalla'
  return null
}
