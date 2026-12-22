// Versions of the game, newest first. The first one is the current version;
// its list is shown once after an update and always from the menu.

export interface Release {
  version: string
  title: string
  changes: string[]
}

export const RELEASES: Release[] = [
  {
    version: '1.5',
    title: 'Tarina ja viimeistely',
    changes: [
      'Uuden pelin voi aloittaa skenaariolla, jossa on tavoite ja määräaika. Vapaa peli jatkuu vuoden 2025 loppuun.',
      'Pelin päättyessä saat pisteet, ja parhaat tulokset jäävät ennätyslistalle.',
      'Aikajana ulottuu vuoteen 2025: mukana ovat päästömaksut ja uudet vähäpäästöiset laivat.',
      'Kolme tallennuspaikkaa, joten uusi peli ei enää korvaa vanhaa.',
      'Äänet ja musiikki. Voit kytkeä ne pois valikosta.',
    ],
  },
  {
    version: '1.4',
    title: 'Laivasto ja lasti',
    changes: [
      'Laivaan voi ottaa täydennyslasteja samaan satamaan, kun päälasti jättää tilaa.',
      'Telakalla voi asentaa säästökoneen, isomman tankin ja jäävahvistuksen.',
      'Uusi laiva rakennetaan tilauksesta, ja se valmistuu vasta kuukausien päästä.',
      'Laivaston voi järjestää ja rajata, laivat voi nimetä uudelleen, ja monelle laivalle voi antaa saman käskyn kerralla.',
      'Näet tuloksen laivoittain ja reiteittäin.',
    ],
  },
  {
    version: '1.3',
    title: 'Kilpailijat',
    changes: [
      'Neljä kilpailevaa varustamoa purjehtii kartalla, vie rahteja ja painaa hintoja kotialueellaan.',
      'Kilpailijat-välilehdellä on sijoituslista ja huutokaupat, joissa myydään vaikeuksiin joutuneen kilpailijan laivoja.',
      'Uusia tavoitteita, kuten nousu maailman suurimmaksi varustamoksi.',
    ],
  },
  {
    version: '1.2',
    title: 'Asiakkaat ja maine',
    changes: [
      'Maine kasvaa alueittain, kun toimitat ajallaan. Hyvä maine tuo parempia hintoja ja lisää tarjouksia.',
      'Linjasopimuksessa kuljetat sovitun määrän joka kuukausi kiinteään hintaan. Laivan voi antaa linjalle automaatilla.',
      'Voit avata konttoreita satamiin: ne tuovat lisää rahteja ja alennusta satamamaksuista.',
      'Rahdin hinnasta tai aikataulusta voi neuvotella, mutta asiakas voi myös vetäytyä.',
    ],
  },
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

/** Versions newer than the one last seen; all of them when none was. */
export function newReleases(seen: string | null): Release[] {
  const i = RELEASES.findIndex((r) => r.version === seen)
  return i < 0 ? RELEASES : RELEASES.slice(0, i)
}
