import { getPort } from '../data/ports'
import { reputation } from './reputation'
import { hashString, rng } from './rng'
import { addLog as log, clone } from './state'
import type { GameState } from './types'

// One round of bargaining per freight offer: ask for more pay or more time.
// The customer agrees, holds on to the first terms, or walks away.

export const NEGOTIATED_PAY = 1.12
export const NEGOTIATED_DAYS = 5

/** Chances of agreement and of losing the job; a good name helps. */
export function negotiationOdds(state: GameState, portId: string): { yes: number; lost: number } {
  const yes = 0.35 + reputation(state, getPort(portId).region) / 250
  return { yes, lost: (1 - yes) * 0.4 }
}

export type NegotiationResult = 'yes' | 'no' | 'lost'

export function negotiate(state: GameState, portId: string, offerId: string, ask: 'pay' | 'time'): { state: GameState; result: NegotiationResult } {
  if (state.negotiated[offerId]) throw new Error('Tästä rahdista on jo neuvoteltu.')
  const { yes, lost } = negotiationOdds(state, portId)
  const roll = rng(hashString(`${state.seed}:deal:${offerId}`)).next()
  const result: NegotiationResult = roll < yes ? 'yes' : roll < yes + lost ? 'lost' : 'no'
  const s = clone(state)
  s.negotiated[offerId] = result === 'yes' ? ask : 'no'
  if (result === 'lost') {
    s.takenOffers.push(offerId)
    log(s, { kind: 'info', text: `Asiakas vetäytyi rahtineuvottelusta (${getPort(portId).name}).` })
  }
  return { state: s, result }
}
