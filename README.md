# Merten Keisari

Selaimessa pelattava laivanvarustamopeli. Aloitat yhdellä pienellä rahtilaivalla ja kasvatat siitä maailmanlaajuisen varustamon: valitset rahdit ja reitit, ostat laivoja, hoidat lainat ja pidät laivaston kunnossa. Pelin innoittajana ovat klassiset 80- ja 90-luvun varustamopelit, mutta nimi, grafiikka ja sisältö ovat omia.

**Pelaa:** https://olharius.github.io/minunPoC/

Peli tallentuu automaattisesti selaimeen. Valikon kohdalla *Vie tallennus tiedostoon* saat tallennuksen tiedostona, jonka voit ladata toisella laitteella.

## Tiekartta

1. **Perusta** (valmis): maailmankartta, satamat, uusi peli, tallennus ja julkaisu.
2. **Pelin ydin** (valmis): rahtimarkkina, merireitit kanavineen, matkat, polttoaine, satamamaksut, kuluva aika ja tapahtumaloki.
3. **Varustamon kasvu** (valmis): kahdeksan laivatyyppiä, uudet ja käytetyt laivat, myynti, kuluminen ja korjaukset, pankkilaina, konkurssi sekä laivasto- ja talousnäkymä.
4. **Pelimekaniikka** (valmis): tapahtumat merellä valintoineen, maailmanuutiset (suhdanteet ja lakot) sekä satamaan ohjaaminen minipelinä.
5. **Mielenkiintoisuus** (työn alla): virstanpylväät palkintoineen, vuosikatsaus, matkan nopeuden valinta, isommat polttoaineen hintaerot sekä uudet tapahtumat (hätämerkki, kiirebonus). Laivaston hallinta: automaattiohjaus toiminta-alueineen ja kapteenit erikoistaitoineen. Elävämpi maailma: 49 satamaa, aikajana vuodesta 1990 (talouden aikakaudet, uudet satamat ja laivatyypit) sekä lisää tapahtumia.
6. **Versiot 1.1–1.5** (valmis):
   - 1.1 Kovempi markkina: oman laivaston vaikutus rahtien hintoihin, laivojen vanheneminen, tasapainotetut laivatyypit ja vaikeustasot.
   - 1.2 Asiakkaat ja maine: maine alueittain, linjasopimukset, konttorit ja neuvottelu.
   - 1.3 Kilpailijat: neljä tietokoneen varustamoa, sijoituslista ja huutokaupat.
   - 1.4 Laivasto ja lasti: täydennyslastit, laivojen parannukset, tilattavat uudet laivat, laivaston hallinta ja tulokset laivoittain ja reiteittäin.
   - 1.5 Tarina ja viimeistely: skenaariot, pisteet ja ennätykset, aikajana vuoteen 2025, kolme tallennuspaikkaa sekä äänet ja musiikki.
7. **Myöhemmin:** lisää pikseligrafiikkaa.

## Kehittäjälle

```bash
npm install
npm run dev     # kehityspalvelin
npm test        # testit
npm run build   # tuotantoversio kansioon dist/
npm run routes  # laske merireitit uudelleen (satamien lisäämisen jälkeen)
```

Pelin sisältö on datatiedostoissa, joten sitä voi laajentaa koskematta pelilogiikkaan:

- `src/data/ports.ts`: satamat (uusi satama tarvitsee myös rivin `src/data/trade.ts`-tiedostoon ja `npm run routes` -ajon; `openFrom` avaa sataman myöhemmin)
- `src/game/timeline.ts`: talouden aikakaudet vuodesta 1990
- `src/data/releases.ts`: versionumero ja Mitä uutta -lista (päivitä myös `package.json`)
- `src/game/difficulty.ts`: vaikeustasot
- `src/data/shipTypes.ts`: laivatyypit
- `src/data/rivals.ts`: kilpailijat
- `src/game/scenarios.ts`: skenaariot ja pisteet
- `src/data/cargoTypes.ts`: lastityypit
- `src/data/canals.ts`: kanavat ja niiden maksut
- `src/data/routes.json`: satamien väliset merireitit, jotka `npm run routes` laskee Natural Earth -rantaviivoista (`scripts/buildRoutes.ts`); mukana on myös kiertoreitti laivoille, jotka eivät mahdu Panaman kanavaan

Pelisäännöt ovat kansiossa `src/game/`: `economy.ts` (hinnat ja kulut), `market.ts` (rahtitarjoukset), `saturation.ts` (markkinan kyllästyminen), `fleet.ts` (laivakauppa ja korjaukset), `aging.ts` (laivojen ikä), `bank.ts` (lainat ja konkurssi), `reputation.ts`, `lines.ts`, `offices.ts` ja `negotiation.ts` (asiakkaat), `rivals.ts` (kilpailijat), `topups.ts` (täydennyslastit), `upgrades.ts` (laivojen parannukset) ja `sim.ts` (päivän kulku, lähdöt ja saapumiset).

Pelitila (`src/game/types.ts`) on pelkkää JSONia. Kun sen rakenne muuttuu, nosta `SAVE_VERSION`-arvoa ja lisää muunnos `src/game/save.ts`-tiedoston `migrate`-funktioon, jotta vanhat tallennukset toimivat edelleen.

Jokainen muutos `main`-haaraan julkaistaan automaattisesti GitHub Pagesiin.

Karttadata: [Natural Earth](https://www.naturalearthdata.com/) (public domain) [world-atlas](https://github.com/topojson/world-atlas)-paketin kautta.
