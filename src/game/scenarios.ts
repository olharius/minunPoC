import { getShipType } from '../data/shipTypes'
import { dayOfDate } from './calendar'
import { rules } from './difficulty'
import { addShip, netWorth } from './fleet'
import { ownRank } from './rivals'
import { addLog as log } from './state'
import type { GameState } from './types'

// Ways to play: the free game to the end of 2025, or a scenario with a goal
// and a deadline. When one ends the company gets a score, and play may go on.

export interface Scenario {
  id: string
  title: string
  text: string
  goal: string
  endDay: number
  /** Changes a new game before it starts. Mutates `s`. */
  setup?: (s: GameState) => void
  /** Missing = the free game, which just ends. */
  won?: (s: GameState) => boolean
}

const M = 1_000_000
const old = (years: number) => -Math.round(years * 365.25)

export const SCENARIOS: Scenario[] = [
  {
    id: 'free',
    title: 'Vapaa peli',
    text: 'Kasvata varustamoa omaan tahtiisi vuodesta 1990 alkaen.',
    goal: 'Loppupisteet lasketaan vuoden 2025 lopussa.',
    endDay: dayOfDate(2026),
  },
  {
    id: 'debt',
    title: 'Velkainen varustamo',
    text: 'Perit suvun varustamon: neljä vanhaa laivaa ja iso pankkilaina.',
    goal: 'Maksa koko laina ja kasvata yhtiön arvo 30 miljoonaan dollariin vuoden 1994 loppuun mennessä.',
    endDay: dayOfDate(1995),
    setup: (s) => {
      s.money = 800_000
      s.loan = 12 * M
      s.ships[0].builtDay = old(14)
      s.ships[0].condition = 70
      for (const [typeId, name, age, condition] of [['mpp', 'Vanha Rouva', 13, 68], ['handysize', 'Perintö', 12, 72], ['feeder', 'Kunniamerkki', 9, 75]] as const) {
        addShip(s, getShipType(typeId), name, s.homePortId, condition, old(age))
      }
    },
    won: (s) => s.loan === 0 && netWorth(s) >= 30 * M,
  },
  {
    id: 'race',
    title: 'Nopea nousu',
    text: 'Sijoittajat uskovat sinuun, mutta heidän kärsivällisyytensä on rajallinen.',
    goal: 'Kasvata yhtiön arvo 150 miljoonaan dollariin vuoden 1996 loppuun mennessä.',
    endDay: dayOfDate(1997),
    won: (s) => netWorth(s) >= 150 * M,
  },
  {
    id: 'partner',
    title: 'Luotettu kumppani',
    text: 'Pitkät asiakassuhteet ratkaisevat.',
    goal: 'Vie loppuun kahdeksan linjasopimusta vuoden 1996 loppuun mennessä.',
    endDay: dayOfDate(1997),
    won: (s) => s.stats.linesDone >= 8,
  },
  {
    id: 'top',
    title: 'Maailman huipulle',
    text: 'Neljä kilpailijaa on sinua kaukana edellä.',
    goal: 'Nouse arvoltaan suurimmaksi varustamoksi vuoden 1999 loppuun mennessä.',
    endDay: dayOfDate(2000),
    won: (s) => ownRank(s) === 1,
  },
]

const byId = new Map(SCENARIOS.map((x) => [x.id, x]))
export const getScenario = (id: string): Scenario => byId.get(id) ?? SCENARIOS[0]

/** Has the scenario ended today? Mutates `s`. */
export function checkScenario(s: GameState) {
  if (s.scenario.result || s.bankrupt) return
  const sc = getScenario(s.scenario.id)
  if (sc.won?.(s)) s.scenario.result = 'won'
  else if (s.day >= sc.endDay) s.scenario.result = sc.won ? 'lost' : 'finished'
  else return
  log(s, { kind: s.scenario.result === 'lost' ? 'warning' : 'award', text: `${sc.title}: ${s.scenario.result === 'won' ? 'tavoite saavutettu!' : s.scenario.result === 'lost' ? 'aika loppui ennen tavoitetta.' : 'pelin viimeinen vuosi päättyi.'}` })
}

export interface Score {
  worth: number
  milestones: number
  punctuality: number
  goal: number
  factor: number
  total: number
}

/** Points: a million of worth is one point; goals and reliability add to it. */
export function score(s: GameState): Score {
  const worth = s.bankrupt ? 0 : Math.max(0, Math.round(netWorth(s) / M))
  const milestones = s.milestones.length * 20
  const punctuality = s.stats.deliveries ? Math.round((s.stats.onTime / s.stats.deliveries) * 100) : 0
  const goal = s.scenario.result === 'won' ? 200 : 0
  const factor = rules(s).score
  return { worth, milestones, punctuality, goal, factor, total: Math.round((worth + milestones + punctuality + goal) * factor) }
}
