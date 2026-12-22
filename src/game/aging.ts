import { yearAt } from './calendar'
import type { OwnedShip } from './types'

// Ships grow old: the hull loses value, upkeep and wear grow, and a repair no
// longer makes an old ship as good as new. At some point a new one pays off.

type Hull = Pick<OwnedShip, 'builtDay'>

export function shipAge(ship: Hull, day: number): number {
  return Math.max(0, (day - ship.builtDay) / 365.25)
}

export function builtYear(ship: Hull): number {
  return yearAt(ship.builtDay)
}

/** Share of the value left at this age: 3 % less each year, never under a quarter. */
export function ageValueFactor(age: number): number {
  return Math.max(0.25, 1 - 0.03 * age)
}

/** Upkeep and wear grow by 4 % a year after the fifth year. */
export function ageCostFactor(age: number): number {
  return 1 + 0.04 * Math.max(0, age - 5)
}

/** The best condition a dry dock can reach: 2 points less for each year past ten, at least 70. */
export function maxCondition(ship: Hull, day: number): number {
  return Math.round(Math.max(70, 100 - 2 * Math.max(0, shipAge(ship, day) - 10)))
}

/** The company is told when a ship reaches this age. */
export const OLD_SHIP_AGE = 15
