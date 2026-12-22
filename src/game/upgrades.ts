import { getShipType, type ShipType } from '../data/shipTypes'
import { fmtMoney } from './format'
import { canRepairAt } from './fleet'
import { addLog as log, clone, getShip } from './state'
import type { GameState, OwnedShip, UpgradeId } from './types'

// Improvements fitted to a ship in dry dock. They stay for the ship's life but
// do not raise its resale value.

export interface Upgrade {
  id: UpgradeId
  name: string
  detail: string
  /** Price as a share of the new ship's price. */
  share: number
}

export const UPGRADE_DAYS = 10
const ENGINE_FUEL = 0.88
const TANK_SIZE = 1.4
const ICE_STORM = 0.8

export const UPGRADES: Upgrade[] = [
  { id: 'engine', name: 'Säästökone', detail: 'Polttoainetta kuluu 12 % vähemmän.', share: 0.05 },
  { id: 'tank', name: 'Isompi tankki', detail: 'Tankkiin mahtuu 40 % enemmän, joten voit tankata sieltä, missä on halpaa, ja ajaa pidempiä matkoja.', share: 0.02 },
  { id: 'ice', name: 'Jäävahvistus', detail: 'Jää ei pysäytä laivaa, ja myrskyvaurioita tulee 20 % harvemmin.', share: 0.03 },
]

export const hasUpgrade = (ship: Pick<OwnedShip, 'upgrades'>, id: UpgradeId) => !!ship.upgrades?.includes(id)

/** The ship's type with its own improvements built in. */
export function typeOf(ship: Pick<OwnedShip, 'typeId' | 'upgrades'>): ShipType {
  const t = getShipType(ship.typeId)
  return hasUpgrade(ship, 'tank') ? { ...t, fuelCapacity: Math.round(t.fuelCapacity * TANK_SIZE) } : t
}

export function upgradeEffects(ship: Pick<OwnedShip, 'upgrades'>): { fuel: number; storm: number } {
  return { fuel: hasUpgrade(ship, 'engine') ? ENGINE_FUEL : 1, storm: hasUpgrade(ship, 'ice') ? ICE_STORM : 1 }
}

export function upgradePrice(ship: Pick<OwnedShip, 'typeId'>, u: Upgrade): number {
  return Math.round((getShipType(ship.typeId).price * u.share) / 10_000) * 10_000
}

export function installUpgrade(state: GameState, shipId: string, id: UpgradeId): GameState {
  const u = UPGRADES.find((x) => x.id === id)!
  const s = clone(state)
  const ship = getShip(s, shipId)
  if (!ship.portId) throw new Error('Laiva on merellä.')
  if (!canRepairAt(ship.portId)) throw new Error('Satamassa ei ole telakkaa.')
  if (ship.dockUntil !== null) throw new Error('Laiva on jo telakalla.')
  if (hasUpgrade(ship, id)) throw new Error('Laivassa on jo tämä parannus.')
  const price = upgradePrice(ship, u)
  if (price > s.money) throw new Error('Kassa ei riitä parannukseen.')
  s.money -= price
  s.ledger.repairs += price
  ship.profit = (ship.profit ?? 0) - price
  ship.upgrades = [...(ship.upgrades ?? []), id]
  ship.upgrading = true
  ship.dockUntil = s.day + UPGRADE_DAYS
  log(s, { kind: 'shipyard', text: `${ship.name} sai parannuksen: ${u.name.toLowerCase()} (${fmtMoney(price)}, ${UPGRADE_DAYS} päivää telakalla).`, amount: -price })
  return s
}
