// Versions of the game, newest first. The first one is the current version;
// its list is shown once after an update and always from the menu.

export interface Release {
  version: string
  title: string
  changes: string[]
}

export const RELEASES: Release[] = [
  {
    version: '1.1',
    title: 'Kovempi markkina',
    changes: [
      'Markkina kyllästyy: jos haet samalta alueelta paljon samanlaista lastia, rahtien hinnat laskevat siellä hetkeksi. Hajauta iso laivasto.',
      'Laivat vanhenevat: arvo laskee, kulut kasvavat, eikä telakka saa vanhaa laivaa enää uudenveroiseksi.',
      'Laivatyyppien hinnat ja rahdit on tasapainotettu, joten jokaiselle tyypille on käyttöä.',
      'Automaattiohjaus ottaa kelvollisen rahdin, mutta parhaat rahdit ja Expressit jäävät sinulle.',
      'Uudessa pelissä voit valita vaikeustason. Vanha tallennus jatkuu helpolla tasolla, ja sen laivat alkavat vanheta vasta nyt.',
    ],
  },
]

export const VERSION = RELEASES[0].version
