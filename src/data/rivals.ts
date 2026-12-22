import type { Region } from './ports'
import type { CargoClass } from './shipTypes'

// Computer-run shipping companies. All fictional.

export interface RivalProfile {
  id: string
  name: string
  character: string
  home: Region
  cargoClass: CargoClass
  color: string
  /** Net worth in 1990, dollars. */
  worth: number
  /** Growth per month in a normal year. */
  growth: number
  /** Chance of a crisis each month. */
  risk: number
}

export const RIVALS: RivalProfile[] = [
  { id: 'norrsken', name: 'Norrskens Linje', character: 'Vanha ja varovainen sukuyhtiö, joka kasvaa tasaisesti.', home: 'Pohjois-Eurooppa', cargoClass: 'general', color: '#7fd1c7', worth: 60_000_000, growth: 0.013, risk: 0.003 },
  { id: 'hanabi', name: 'Hanabi Kaiun', character: 'Kunnianhimoinen konttijätti, joka laajenee nopeasti.', home: 'Itä-Aasia', cargoClass: 'container', color: '#f29bb0', worth: 45_000_000, growth: 0.019, risk: 0.007 },
  { id: 'zahra', name: 'Zahra Tankers', character: 'Öljyrahojen siivittämä säiliövarustamo.', home: 'Lähi-itä', cargoClass: 'liquid', color: '#f2c14e', worth: 55_000_000, growth: 0.016, risk: 0.006 },
  { id: 'corvo', name: 'Corvo Mar', character: 'Riskejä rakastava keinottelija, jonka onni vaihtelee.', home: 'Etelä-Amerikka', cargoClass: 'bulk', color: '#b79cf0', worth: 25_000_000, growth: 0.021, risk: 0.012 },
]

const byId = new Map(RIVALS.map((r) => [r.id, r]))

export function rivalProfile(id: string): RivalProfile {
  const r = byId.get(id)
  if (!r) throw new Error(`Tuntematon kilpailija: ${id}`)
  return r
}
