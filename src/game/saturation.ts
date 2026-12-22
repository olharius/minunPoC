import type { CargoClass } from '../data/shipTypes'
import { getPort } from '../data/ports'
import { rules } from './difficulty'
import { openPorts } from './timeline'
import type { GameState } from './types'

// Market saturation: every cargo the company lifts from a region leaves less
// demand for the next ship there, so prices of that kind of cargo fall for a
// while. Spreading a big fleet over regions and cargo classes pays off.

/** Tonnes a region can ship per unit of port size before prices react clearly. */
const VOLUME: Record<CargoClass, number> = { general: 6_000, container: 12_000, bulk: 20_000, liquid: 25_000 }

/** Share of the pressure that fades each day (half is gone in about 17 days). */
const FADE_PER_DAY = 0.04

/** Prices never fall below this share of the normal rate. */
const FLOOR = 0.35

/** Forget pressure too small to matter. */
const EPSILON = 0.005

type MarketState = Pick<GameState, 'pressure' | 'day' | 'difficulty'>

const keyOf = (region: string, cls: CargoClass) => `${region}|${cls}`

/** Note a cargo lifted from a port. Mutates `s`. */
export function addPressure(s: MarketState, fromPortId: string, cls: CargoClass, tonnes: number) {
  const region = getPort(fromPortId).region
  const size = openPorts(s.day).reduce((sum, p) => (p.region === region ? sum + p.size : sum), 0)
  const key = keyOf(region, cls)
  s.pressure[key] = (s.pressure[key] ?? 0) + tonnes / (Math.max(1, size) * VOLUME[cls])
}

/** A day passes and demand recovers. Mutates `s`. */
export function fadePressure(s: Pick<GameState, 'pressure'>) {
  for (const [key, p] of Object.entries(s.pressure)) {
    const left = p * (1 - FADE_PER_DAY)
    if (left < EPSILON) delete s.pressure[key]
    else s.pressure[key] = left
  }
}

/** Freight pay multiplier (0.35–1) from the company's own recent traffic. */
export function saturationFactor(s: MarketState, region: string, cls: CargoClass): number {
  return Math.max(FLOOR, 1 / (1 + rules(s).saturation * (s.pressure[keyOf(region, cls)] ?? 0)))
}

/** Price drop in whole per cents, e.g. 18. */
export function priceDrop(s: MarketState, region: string, cls: CargoClass): number {
  return Math.round((1 - saturationFactor(s, region, cls)) * 100)
}

export interface SaturatedMarket {
  region: string
  cargoClass: CargoClass
  drop: number
}

/** Markets where the company's own traffic has cut prices by at least 5 %, worst first. */
export function saturatedMarkets(s: MarketState): SaturatedMarket[] {
  return Object.keys(s.pressure)
    .map((key) => {
      const [region, cls] = key.split('|') as [string, CargoClass]
      return { region, cargoClass: cls, drop: priceDrop(s, region, cls) }
    })
    .filter((m) => m.drop >= 5)
    .sort((a, b) => b.drop - a.drop)
}
