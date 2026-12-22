import { getPort } from '../data/ports'
import { fmtMoney } from './format'
import { changeReputation } from './reputation'
import { addLog as log, clone } from './state'
import type { GameState } from './types'

// Own offices in ports: a monthly cost for more offers and cheaper calls.

export const OFFICE_OFFERS = 2
export const OFFICE_FEE_DISCOUNT = 0.3
const OFFICE_REPUTATION = 5

type Offices = Pick<GameState, 'offices'>

export const hasOffice = (s: Offices, portId: string) => portId in s.offices
export const officePrice = (portId: string) => 100_000 * getPort(portId).size
export const officeMonthly = (portId: string) => 6_000 * getPort(portId).size
export const officesMonthly = (s: Offices) => Object.keys(s.offices).reduce((sum, id) => sum + officeMonthly(id), 0)

export function openOffice(state: GameState, portId: string): GameState {
  if (hasOffice(state, portId)) throw new Error('Sinulla on jo konttori täällä.')
  const price = officePrice(portId)
  if (price > state.money) throw new Error('Kassa ei riitä konttorin avaamiseen.')
  const s = clone(state)
  s.money -= price
  s.ledger.running += price
  s.offices[portId] = s.day
  changeReputation(s, getPort(portId).region, OFFICE_REPUTATION)
  log(s, { kind: 'shipyard', text: `Avattiin konttori: ${getPort(portId).name} (${fmtMoney(officeMonthly(portId))} kuukaudessa).`, amount: -price })
  return s
}

export function closeOffice(state: GameState, portId: string): GameState {
  if (!hasOffice(state, portId)) return state
  const s = clone(state)
  delete s.offices[portId]
  log(s, { kind: 'info', text: `Konttori suljettiin: ${getPort(portId).name}.` })
  return s
}

/** Monthly rent and wages. Mutates `s`. */
export function payOffices(s: GameState) {
  const cost = officesMonthly(s)
  if (!cost) return
  s.money -= cost
  s.ledger.running += cost
  log(s, { kind: 'info', text: 'Konttorien kuukausikulut.', amount: -cost })
}
