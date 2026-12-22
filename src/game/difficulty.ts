import type { Difficulty, GameState } from './types'

// Difficulty levels. Everything a level changes is listed here; the rules read
// the numbers through `rules(state)`.

export interface DifficultyRules {
  id: Difficulty
  label: string
  detail: string
  startingMoney: number
  /** Multiplier on all freight pay. */
  pay: number
  /** How strongly the company's own traffic pushes prices down (see saturation.ts). */
  saturation: number
  /** Bank interest per year. */
  loanRate: number
  /**
   * How far down its list of suitable jobs an automated ship picks:
   * 0 = the best one, 0.5 = the middle one.
   */
  autopilotRank: number
  /** Whether automated ships get express jobs. */
  autopilotExpress: boolean
  /** How fast competitors grow. */
  rivalGrowth: number
  /** Multiplier on the final score. */
  score: number
}

export const DIFFICULTIES: DifficultyRules[] = [
  {
    id: 'easy',
    label: 'Helppo',
    detail: 'Hinnat laskevat vain vähän, vaikka laivasto olisi iso, ja automaattiohjaus löytää parhaat rahdit.',
    startingMoney: 3_000_000,
    pay: 1,
    saturation: 0.4,
    loanRate: 0.09,
    autopilotRank: 0,
    autopilotExpress: true,
    rivalGrowth: 0.8,
    score: 0.8,
  },
  {
    id: 'normal',
    label: 'Normaali',
    detail: 'Iso laivasto pitää hajauttaa, ja parhaat rahdit löydät itse.',
    startingMoney: 2_000_000,
    pay: 1,
    saturation: 1,
    loanRate: 0.09,
    autopilotRank: 0.35,
    autopilotExpress: false,
    rivalGrowth: 1,
    score: 1,
  },
  {
    id: 'hard',
    label: 'Vaikea',
    detail: 'Rahdit maksavat vähemmän, laina on kalliimpaa ja markkina täyttyy nopeasti.',
    startingMoney: 1_500_000,
    pay: 0.9,
    saturation: 1.5,
    loanRate: 0.12,
    autopilotRank: 0.5,
    autopilotExpress: false,
    rivalGrowth: 1.25,
    score: 1.4,
  },
]

const byId = new Map(DIFFICULTIES.map((d) => [d.id, d]))

export function difficultyRules(id: Difficulty): DifficultyRules {
  return byId.get(id) ?? byId.get('normal')!
}

export function rules(state: Pick<GameState, 'difficulty'>): DifficultyRules {
  return difficultyRules(state.difficulty)
}
