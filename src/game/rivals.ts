import { getPort, type Port } from '../data/ports'
import { getRoute } from '../data/routes'
import { rivalProfile, RIVALS, type RivalProfile } from '../data/rivals'
import { getShipType, type CargoClass, type ShipType } from '../data/shipTypes'
import { ageValueFactor } from './aging'
import { MONTH } from './calendar'
import { rules } from './difficulty'
import { addShip, netWorth } from './fleet'
import { fmtMoney } from './format'
import { lineOffers, lineText } from './lines'
import { getCargo, portOffers } from './market'
import { fleetNameKeys, uniqueName } from './names'
import { hashString, rng } from './rng'
import { addLog as log, clone } from './state'
import { availableShipTypes, openPorts } from './timeline'
import type { Auction, Difficulty, GameState, Rival, RivalShip } from './types'

// Competitors. Each grows by its own character, keeps a few ships on the map,
// takes jobs from the freight boards and line contracts from the common pool,
// and presses prices in its home waters. One in crisis sells ships by auction.

/** Ships of each competitor drawn on the map. */
const MAP_SHIPS = 5
/** Growth slows down towards this size. */
const WORTH_CAP = 1_500_000_000
const WORTH_PER_SHIP = 18_000_000
const P_TAKES_OFFER = 0.6
const AUCTION_DAYS = 20

const fleetFor = (worth: number) => 2 + Math.round(worth / WORTH_PER_SHIP)

function growth(p: RivalProfile, worth: number, pace: number, luck: number): number {
  return p.growth * pace * luck * Math.max(0, 1 - worth / WORTH_CAP)
}

/** Competitors as they stand on `day` (old saves get grown ones). */
export function initRivals(seed: number, day: number, difficulty: Difficulty): Rival[] {
  const pace = rules({ difficulty }).rivalGrowth
  return RIVALS.map((p) => {
    let worth = p.worth
    for (let m = 0; m < Math.floor(day / MONTH); m++) worth *= 1 + growth(p, worth, pace, 1)
    const rival: Rival = { id: p.id, worth: Math.round(worth), fleet: fleetFor(worth), ships: [] }
    fitMapShips(rival, seed, day)
    return rival
  })
}

function shipTypeFor(p: RivalProfile, day: number, pick: <T>(items: T[]) => T): ShipType {
  return pick(availableShipTypes(day).filter((t) => t.cargoClass === p.cargoClass))
}

function destination(p: RivalProfile, from: string, day: number, r: ReturnType<typeof rng>): Port {
  const inHome = getPort(from).region === p.home
  // Out from home and back again.
  return r.pick(openPorts(day).filter((x) => x.id !== from), (x) => x.size * (x.region === p.home ? (inHome ? 1 : 6) : 1))
}

function sail(ship: RivalShip, p: RivalProfile, from: string, day: number, r: ReturnType<typeof rng>) {
  const to = destination(p, from, day, r)
  ship.from = from
  ship.to = to.id
  ship.departDay = day
  ship.arriveDay = day + Math.max(1, Math.ceil(getRoute(from, to.id).nm / (getShipType(ship.typeId).speed * 0.92 * 24)))
}

/** Keep the right number of ships on the map. Mutates `rival`. */
function fitMapShips(rival: Rival, seed: number, day: number) {
  const p = rivalProfile(rival.id)
  const want = Math.min(MAP_SHIPS, rival.fleet)
  rival.ships.length = Math.min(rival.ships.length, want)
  while (rival.ships.length < want) {
    const n = rival.ships.length
    const r = rng(hashString(`${seed}:rival:${rival.id}:${n}:${day}`))
    const home = r.pick(openPorts(day).filter((x) => x.region === p.home), (x) => x.size)
    const ship: RivalShip = { id: `${rival.id}-${n}`, typeId: shipTypeFor(p, day, (xs) => r.pick(xs)).id, from: '', to: '', departDay: 0, arriveDay: 0 }
    sail(ship, p, home.id, day, r)
    rival.ships.push(ship)
  }
}

/** A day in the competitors' lives. Mutates `s`. */
export function rivalsDay(s: GameState) {
  for (const rival of s.rivals) {
    const p = rivalProfile(rival.id)
    for (const ship of rival.ships) {
      if (s.day < ship.arriveDay) continue
      const r = rng(hashString(`${s.seed}:rival:${ship.id}:${s.day}`))
      const from = ship.to
      sail(ship, p, from, s.day, r)
      if (r.next() < P_TAKES_OFFER) {
        const jobs = portOffers(s, from).filter((o) => getCargo(o.cargoId).cargoClass === p.cargoClass)
        if (jobs.length) s.takenOffers.push(jobs[0].id)
      }
    }
  }
  s.auctions = s.auctions.filter((a) => a.untilDay > s.day)
  if (s.day % MONTH === MONTH / 2) takeLine(s)
  if (s.day % MONTH === 0) for (const rival of s.rivals) rivalMonth(s, rival)
}

/** Halfway through the month a competitor picks one of the open line contracts. */
function takeLine(s: GameState) {
  const open = lineOffers(s).filter((o) => !o.renewal)
  for (const o of open) {
    const region = getPort(o.from).region
    const cls = getCargo(o.cargoId).cargoClass
    const p = RIVALS.find((x) => x.cargoClass === cls || x.home === region)
    if (!p) continue
    s.takenLines.push(o.id)
    log(s, { kind: 'news', text: `${p.name} sai linjasopimuksen: ${o.customer}, ${lineText(o)}.` })
    return
  }
}

function rivalMonth(s: GameState, rival: Rival) {
  const p = rivalProfile(rival.id)
  const r = rng(hashString(`${s.seed}:rivalmonth:${rival.id}:${s.day}`))
  const before = rival.fleet
  if (r.next() < p.risk) {
    rival.worth = Math.round(rival.worth * r.range(0.5, 0.7))
    rival.fleet = fleetFor(rival.worth)
    startAuctions(s, rival, r)
    log(s, { kind: 'news', text: `${p.name} on ajautunut maksuvaikeuksiin ja myy laivojaan huutokaupassa.` })
  } else {
    rival.worth = Math.round(rival.worth * (1 + growth(p, rival.worth, rules(s).rivalGrowth, r.range(-0.4, 2.4))))
    rival.fleet = fleetFor(rival.worth)
    if (Math.floor(rival.fleet / 10) > Math.floor(before / 10)) log(s, { kind: 'news', text: `${p.name} kasvaa: laivastossa on jo ${rival.fleet} laivaa.` })
  }
  fitMapShips(rival, s.seed, s.day)
}

const NAMES: Record<string, string[]> = {
  norrsken: ['Norrsken Freja', 'Norrsken Idun', 'Norrsken Saga'],
  hanabi: ['Hanabi Maru', 'Hanabi Sora', 'Hanabi Umi'],
  zahra: ['Zahra Noor', 'Zahra Pearl', 'Zahra Amal'],
  corvo: ['Corvo Bravo', 'Corvo Sul', 'Corvo Rei'],
}

function startAuctions(s: GameState, rival: Rival, r: ReturnType<typeof rng>) {
  const p = rivalProfile(rival.id)
  const names = fleetNameKeys(s)
  for (const a of s.auctions) names.add(a.name)
  NAMES[rival.id].forEach((base, i) => {
    const t = shipTypeFor(p, s.day, (xs) => r.pick(xs))
    const condition = r.int(55, 90)
    const age = Math.min(r.range(2, 10), t.availableFrom ? 1 : 10)
    const value = Math.round((t.price * (0.2 + 0.6 * (condition / 100)) * ageValueFactor(age)) / 10_000) * 10_000
    const port = r.pick(openPorts(s.day).filter((x) => x.region === p.home && x.size >= 2))
    s.auctions.push({
      id: `auction-${rival.id}-${s.day}-${i}`,
      sellerId: rival.id,
      typeId: t.id,
      name: uniqueName(base, names),
      portId: port.id,
      condition,
      builtDay: Math.round(s.day - age * 365.25),
      value,
      untilDay: s.day + AUCTION_DAYS,
    })
  })
}

/** Sealed bids: share of the ship's value and the chance to win. */
export const BIDS = [
  { share: 0.8, chance: 0.3, label: 'Matala' },
  { share: 1, chance: 0.6, label: 'Käypä' },
  { share: 1.2, chance: 0.9, label: 'Korkea' },
]

export const bidPrice = (a: Auction, bid: number) => Math.round((a.value * BIDS[bid].share) / 10_000) * 10_000

/** One bid per auction; the ship is won or gone. */
export function placeBid(state: GameState, auctionId: string, bid: number): { state: GameState; won: boolean } {
  const a = state.auctions.find((x) => x.id === auctionId)
  if (!a) throw new Error('Huutokauppa on päättynyt.')
  const price = bidPrice(a, bid)
  if (price > state.money) throw new Error('Kassa ei riitä tarjoukseen.')
  const s = clone(state)
  s.auctions = s.auctions.filter((x) => x.id !== auctionId)
  const won = rng(hashString(`${s.seed}:bid:${a.id}`)).next() < BIDS[bid].chance
  if (!won) {
    log(s, { kind: 'info', text: `Tarjous laivasta ${a.name} hävisi huutokaupassa.` })
    return { state: s, won }
  }
  s.money -= price
  s.stats.auctionsWon += 1
  const ship = addShip(s, getShipType(a.typeId), uniqueName(a.name, fleetNameKeys(s)), a.portId, a.condition, a.builtDay)
  ship.boughtUsed = { price, condition: a.condition }
  log(s, { kind: 'shipyard', text: `Voitit huutokaupan: ${ship.name} (${getPort(a.portId).name}).`, amount: -price })
  return { state: s, won }
}

/** Price pressure from competitors at home in the region: 0–0.12. */
export function rivalPressure(s: Pick<GameState, 'rivals'>, region: string, cls: CargoClass): { drop: number; name: string } | null {
  for (const rival of s.rivals) {
    const p = rivalProfile(rival.id)
    if (p.home === region && p.cargoClass === cls) return { drop: Math.min(0.12, rival.fleet * 0.005), name: p.name }
  }
  return null
}

export interface Rank {
  id: string | null
  name: string
  worth: number
  fleet: number
}

/** All companies by worth; the player has id null. */
export function ranking(s: GameState): Rank[] {
  const own: Rank = { id: null, name: s.companyName, worth: netWorth(s), fleet: s.ships.length }
  return [own, ...s.rivals.map((r) => ({ id: r.id, name: rivalProfile(r.id).name, worth: r.worth, fleet: r.fleet }))].sort((a, b) => b.worth - a.worth)
}

export const ownRank = (s: GameState) => ranking(s).findIndex((r) => r.id === null) + 1

export function rivalSummary(s: GameState, id: string): string {
  const r = s.rivals.find((x) => x.id === id)!
  return `${r.fleet} laivaa · ${fmtMoney(r.worth)}`
}
