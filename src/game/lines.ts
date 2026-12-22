import { CARGO_TYPES } from '../data/cargoTypes'
import { getPort } from '../data/ports'
import { getRoute } from '../data/routes'
import type { CargoClass, ShipType } from '../data/shipTypes'
import { MONTH, monthOf } from './calendar'
import { rules } from './difficulty'
import { penaltyPerDay } from './economy'
import { fmtMoney, fmtNum } from './format'
import { cargoWeight, destWeight, freightPay, getCargo } from './market'
import { changeReputation, reputation } from './reputation'
import { hashString, rng } from './rng'
import { addLog as log, clone } from './state'
import { eraPayFactor, openPorts } from './timeline'
import type { Contract, GameState, LineContract, LineOffer } from './types'

// Line contracts: a customer wants a fixed amount moved every 30 days for half
// a year or a year. The pay is agreed at the start and does not react to the
// market, but a period that falls short costs a penalty and reputation.

/**
 * A contract keeps one typical ship of its class busy, or two when it is big:
 * the amount depends on how many round trips fit in a period.
 */
const TYPICAL: Record<CargoClass, { capacity: number; knots: number }> = {
  general: { capacity: 12_000, knots: 14 },
  container: { capacity: 14_000, knots: 17 },
  bulk: { capacity: 28_000, knots: 13 },
  liquid: { capacity: 35_000, knots: 13 },
}
const SMALL = { capacity: 6_000, knots: 12 }
/** Port time per round trip. */
const TURNAROUND_DAYS = 3
const OFFERS_PER_MONTH = 6
/** The first offers of each month suit a small company. */
const SMALL_OFFERS = 2

export const MAX_LINES = 8
/** Days to get a ship in place before the first period starts. */
const LEAD_DAYS = 15
/** Penalty for cargo left behind, as a share of its pay. */
export const SHORTFALL_RATE = 0.5
/** Bonus for a contract without a single short period, as a share of all pay. */
export const PERFECT_BONUS = 0.05
/** The customer ends the contract after this many short periods. */
export const MAX_MISSED = 3
const RENEWAL_DAYS = 30
const P_EXTRA = 0.25
/** Pay against a single trip at the market's base rate: the ship mostly returns empty. */
const LINE_RATE: [number, number] = [1.3, 1.5]
const EXTRA_RATE = 1.3

const CUSTOMERS = ['Lindholm & Pojat', 'Vantaan Tukku', 'Meridian Trading', 'Castello Fratelli', 'Orion Kauppahuone', 'Banyan Export', 'Harlow Mills', 'Tundra Paperi',
  'Sakura Imports', 'Oasis Energy', 'Pampa Agro', 'Granit Teollisuus', 'Kestrel Foods', 'Delta Kemia', 'Monsoon Goods', 'Aurora Metalli']

/** Offers derived from the seed: the same all month. */
function monthOffers(state: Pick<GameState, 'seed' | 'day' | 'difficulty'>): LineOffer[] {
  const month = monthOf(state.day)
  const r = rng(hashString(`${state.seed}:lines:${month}`))
  const day = month * MONTH
  const ports = openPorts(day)
  const out: LineOffer[] = []
  for (let i = 0; i < OFFERS_PER_MONTH; i++) {
    const small = i < SMALL_OFFERS
    const from = r.pick(ports, (p) => p.size)
    const cargo = r.pick(small ? CARGO_TYPES.filter((c) => c.cargoClass === 'general') : CARGO_TYPES, (c) => cargoWeight(from.id, c))
    const near = ports.filter((p) => p.id !== from.id && (!small || getRoute(from.id, p.id).nm < 3500))
    const to = r.pick(near.length ? near : ports.filter((p) => p.id !== from.id), (p) => destWeight(p, cargo.id))
    const size = r.next()
    const nm = getRoute(from.id, to.id).nm
    const ship = small ? SMALL : TYPICAL[cargo.cargoClass]
    const trips = MONTH / ((2 * nm) / (ship.knots * 24) + TURNAROUND_DAYS)
    const loads = Math.max(1, Math.floor(trips * r.range(0.6, 0.95))) * (!small && size > 0.6 ? 2 : 1)
    const tonnes = Math.round((ship.capacity * loads * r.range(0.85, 1)) / 500) * 500
    const factor = r.range(...LINE_RATE) * eraPayFactor(day, cargo.id, from.id) * rules(state).pay
    const pay = freightPay(cargo, tonnes, nm, factor)
    out.push({
      id: `line-${month}-${i}`,
      customer: r.pick(CUSTOMERS),
      cargoId: cargo.id,
      from: from.id,
      to: to.id,
      tonnes,
      periods: r.next() < 0.6 ? 6 : 12,
      payPerTonne: Math.round((pay / tonnes) * 100) / 100,
      minReputation: small ? 25 : Math.round(35 + size * 40),
    })
  }
  return out
}

/** Line contracts on offer now: renewals first. */
export function lineOffers(state: GameState): LineOffer[] {
  const taken = new Set(state.takenLines)
  return [...state.renewals, ...monthOffers(state).filter((o) => !taken.has(o.id))]
}

/** Why the company cannot take the offer, or null. */
export function lineBlocked(state: GameState, o: LineOffer): string | null {
  if (state.lines.length >= MAX_LINES) return `Sinulla voi olla enintään ${MAX_LINES} linjasopimusta kerralla.`
  const region = getPort(o.from).region
  if (reputation(state, region) < o.minReputation) return `Asiakas vaatii maineen ${o.minReputation} (${region}).`
  return null
}

export function acceptLine(state: GameState, offerId: string): GameState {
  const o = lineOffers(state).find((x) => x.id === offerId)
  if (!o) throw new Error('Sopimus ei ole enää tarjolla.')
  const why = lineBlocked(state, o)
  if (why) throw new Error(why)
  const s = clone(state)
  const { id, customer, cargoId, from, to, tonnes, periods, payPerTonne } = o
  s.lines.push({ id, customer, cargoId, from, to, tonnes, periods, payPerTonne, startDay: s.day + LEAD_DAYS, done: 0, loaded: 0, missed: 0 })
  s.takenLines.push(id)
  s.renewals = s.renewals.filter((x) => x.id !== id)
  log(s, { kind: 'bank', text: `Linjasopimus solmittiin: ${customer}, ${lineText(o)}.` })
  return s
}

export function lineText(l: Pick<LineOffer, 'tonnes' | 'cargoId' | 'from' | 'to'>): string {
  return `${fmtNum(l.tonnes)} t ${getCargo(l.cargoId).name.toLowerCase()} kuussa ${getPort(l.from).name} → ${getPort(l.to).name}`
}

export function periodEnd(l: LineContract): number {
  return l.startDay + (l.done + 1) * MONTH
}

export function periodPay(l: Pick<LineOffer, 'tonnes' | 'payPerTonne'>): number {
  return Math.round(l.tonnes * l.payPerTonne)
}

/** What it costs to walk away. */
export function cancelFee(l: LineContract): number {
  return Math.round(periodPay(l) * SHORTFALL_RATE)
}

function penalise(s: GameState, amount: number, text: string) {
  s.money -= amount
  s.ledger.penalties += amount
  log(s, { kind: 'late', text, amount: -amount })
}

export function cancelLine(state: GameState, lineId: string): GameState {
  const l = state.lines.find((x) => x.id === lineId)
  if (!l) return state
  const s = clone(state)
  s.lines = s.lines.filter((x) => x.id !== lineId)
  penalise(s, cancelFee(l), `Linjasopimus irtisanottiin: ${l.customer}.`)
  changeReputation(s, getPort(l.from).region, -10)
  return s
}

/** Line cargo waiting at a port, as jobs a ship can take. Lots are cut to the ship's size. */
export function lineLoads(state: GameState, portId: string, t: Pick<ShipType, 'capacity'> | null): Contract[] {
  const out: Contract[] = []
  for (const l of state.lines) {
    if (l.from !== portId) continue
    const nm = getRoute(l.from, l.to).nm
    const add = (kind: string, tonnes: number, payPerTonne: number) => {
      const load = Math.min(tonnes, t?.capacity ?? Infinity)
      if (load <= 0) return
      const c: Contract = {
        id: `${l.id}:${kind}`,
        lineId: l.id,
        cargoId: l.cargoId,
        tonnes: load,
        from: l.from,
        to: l.to,
        pay: Math.round(load * payPerTonne),
        deadlineDay: state.day + Math.ceil((nm / (12 * 24)) * 1.4) + 8,
      }
      c.penaltyPerDay = penaltyPerDay(c)
      out.push(c)
    }
    add('base', l.tonnes - l.loaded, l.payPerTonne)
    if (l.extra) add('extra', l.extra.tonnes, l.extra.payPerTonne)
  }
  return out
}

/** Count a loaded lot towards its contract. Mutates `s`. */
export function noteLineLoad(s: GameState, c: Contract) {
  const l = s.lines.find((x) => x.id === c.lineId)
  if (!l) throw new Error('Sopimus on päättynyt.')
  if (c.id.endsWith(':extra') && l.extra) {
    l.extra.tonnes -= c.tonnes
    if (l.extra.tonnes <= 0) delete l.extra
  } else l.loaded += c.tonnes
}

/** Close periods and contracts that end today. Mutates `s`. */
export function linesDay(s: GameState) {
  s.renewals = s.renewals.filter((r) => r.untilDay > s.day)
  for (const l of [...s.lines]) {
    if (l.extra && s.day >= l.extra.untilDay) delete l.extra
    if (s.day < periodEnd(l)) continue
    const region = getPort(l.from).region
    const short = l.tonnes - l.loaded
    if (short > 0) {
      l.missed += 1
      penalise(s, Math.round(short * l.payPerTonne * SHORTFALL_RATE), `${l.customer}: ${fmtNum(short)} t jäi lastaamatta tässä jaksossa. Sopimussakko.`)
      changeReputation(s, region, -6)
    } else changeReputation(s, region, 3)
    l.done += 1
    l.loaded = 0
    if (l.missed >= MAX_MISSED) {
      s.lines = s.lines.filter((x) => x.id !== l.id)
      changeReputation(s, region, -6)
      log(s, { kind: 'warning', text: `${l.customer} purki linjasopimuksen, koska ${MAX_MISSED} jaksoa jäi vajaaksi.` })
    } else if (l.done >= l.periods) finishLine(s, l)
    else if (short <= 0 && !l.extra) offerExtra(s, l)
  }
}

function offerExtra(s: GameState, l: LineContract) {
  const r = rng(hashString(`${s.seed}:extra:${l.id}:${l.done}`))
  if (r.next() >= P_EXTRA) return
  const tonnes = Math.round((l.tonnes * r.range(0.3, 0.6)) / 100) * 100
  l.extra = { tonnes, payPerTonne: Math.round(l.payPerTonne * EXTRA_RATE * 100) / 100, untilDay: s.day + MONTH }
  log(s, { kind: 'event', text: `${l.customer} pyytää kiireellistä lisäerää: ${fmtNum(tonnes)} t satamasta ${getPort(l.from).name} kuukauden sisällä. Rahti on 30 % parempi.` })
}

function finishLine(s: GameState, l: LineContract) {
  s.lines = s.lines.filter((x) => x.id !== l.id)
  s.stats.linesDone += 1
  changeReputation(s, getPort(l.from).region, l.missed ? 3 : 8)
  if (l.missed) {
    log(s, { kind: 'award', text: `Linjasopimus päättyi: ${l.customer}.` })
    return
  }
  const bonus = Math.round(periodPay(l) * l.periods * PERFECT_BONUS)
  s.money += bonus
  s.ledger.awards += bonus
  log(s, { kind: 'award', text: `Linjasopimus hoidettiin moitteetta: ${l.customer} maksoi ${fmtMoney(bonus)} bonuksen ja tarjoaa jatkosopimusta.`, amount: bonus })
  const { customer, cargoId, from, to, tonnes, periods } = l
  s.renewals.push({
    id: `${l.id}+`, customer, cargoId, from, to, tonnes, periods,
    payPerTonne: Math.round(l.payPerTonne * 1.03 * 100) / 100,
    minReputation: 0, renewal: true, untilDay: s.day + RENEWAL_DAYS,
  })
}
