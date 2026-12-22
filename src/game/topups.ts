import { CARGO_TYPES } from '../data/cargoTypes'
import { getPort } from '../data/ports'
import { routeFor } from '../data/routes'
import type { ShipType } from '../data/shipTypes'
import { rules } from './difficulty'
import { penaltyPerDay } from './economy'
import { canLoad, freightPay, marketWeek } from './market'
import { hashString, rng } from './rng'
import { saturationFactor } from './saturation'
import type { Contract, GameState, Voyage } from './types'

// Top-up lots: smaller cargoes to the port a ship is sailing to anyway. Each
// takes a day to load. Only the player finds them, not automated ships.

export const LOADING_DAYS = 1
const MAX_LOTS = 3
/** Small lots pay a little less per tonne. */
const TOPUP_RATE = 0.8

/** Lots to `to` that fit a ship of type `t` with `free` tonnes of room. */
export function topUps(state: GameState, from: string, to: string, t: ShipType, free: number): Contract[] {
  const r = rng(hashString(`${state.seed}:topup:${from}:${to}:${marketWeek(state.day)}:${t.cargoClass}`))
  const cargoes = CARGO_TYPES.filter((c) => canLoad(t, c))
  const nm = routeFor(from, to, t).nm
  const taken = new Set(state.takenOffers)
  const out: Contract[] = []
  const count = r.int(1, MAX_LOTS)
  for (let i = 0; i < count; i++) {
    const cargo = r.pick(cargoes)
    const tonnes = Math.round((t.capacity * r.range(0.08, 0.3)) / 100) * 100
    const factor = TOPUP_RATE * r.range(0.9, 1.15) * rules(state).pay * saturationFactor(state, getPort(from).region, cargo.cargoClass)
    const slack = r.int(5, 12)
    const id = `topup-${from}-${to}-${marketWeek(state.day)}-${t.cargoClass}-${i}`
    if (tonnes > free || taken.has(id)) continue
    const c: Contract = { id, cargoId: cargo.id, tonnes, from, to, pay: freightPay(cargo, tonnes, nm, factor), deadlineDay: state.day + Math.ceil((nm / (12 * 24)) * 1.3) + slack }
    c.penaltyPerDay = penaltyPerDay(c)
    out.push(c)
  }
  return out
}

/** Everything on board. */
export function voyageCargo(v: Pick<Voyage, 'contract' | 'extras'>): Contract[] {
  return v.contract ? [v.contract, ...(v.extras ?? [])] : (v.extras ?? [])
}

export const tonnesOf = (cs: Contract[]) => cs.reduce((s, c) => s + c.tonnes, 0)
