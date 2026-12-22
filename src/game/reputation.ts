import { getPort } from '../data/ports'
import type { Contract, GameState } from './types'

// Reputation by region, 0–100. Punctual deliveries raise it where the cargo
// came from, late ones lower it. A good name brings a little better pay, more
// offers and the larger line contracts.

export const START_REPUTATION = 30

export function reputation(s: Pick<GameState, 'reputation'>, region: string): number {
  return s.reputation[region] ?? START_REPUTATION
}

/** Mutates `s`. A rise is worth less the better the name already is. */
export function changeReputation(s: Pick<GameState, 'reputation'>, region: string, by: number) {
  const now = reputation(s, region)
  const next = now + (by > 0 ? by * (1 - now / 125) : by)
  s.reputation[region] = Math.round(Math.min(100, Math.max(0, next)) * 10) / 10
}

/** A delivery is judged by the customer who sent it. Mutates `s`. */
export function rateDelivery(s: Pick<GameState, 'reputation'>, c: Contract, daysLate: number) {
  changeReputation(s, getPort(c.from).region, daysLate > 0 ? -3 - Math.min(5, daysLate) : c.express ? 3 : 2)
}

/** Freight pay multiplier: 0.97–1.07. */
export function reputationFactor(s: Pick<GameState, 'reputation'>, region: string): number {
  return 1 + (reputation(s, region) - START_REPUTATION) * 0.001
}

/** Additional offers on each board of the region. */
export function reputationOffers(s: Pick<GameState, 'reputation'>, region: string): number {
  const r = reputation(s, region)
  return r >= 75 ? 2 : r >= 50 ? 1 : 0
}

export function reputationLabel(r: number): string {
  return r >= 75 ? 'erinomainen' : r >= 50 ? 'hyvä' : r >= 25 ? 'tavallinen' : 'huono'
}
