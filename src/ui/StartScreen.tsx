import { useRef, useState } from 'react'
import { PORTS } from '../data/ports'
import { fmtMoney } from '../game/format'
import { DIFFICULTIES, difficultyRules } from '../game/difficulty'
import { newGame } from '../game/newGame'
import { downloadText, readSaveFile, type SaveFile, type UnreadableSave } from '../game/save'
import type { Difficulty, GameState } from '../game/types'
import { VERSION } from '../data/releases'
import { GAME_TITLE } from './title'
import { TITLE_ART } from './art'
import type { CSSProperties } from 'react'

// Absolute URLs: a relative url() in a CSS variable would resolve against the stylesheet, not the page.
const abs = (u: string) => `url("${new URL(u, document.baseURI).href}")`
const BG = { '--title-wide': abs(TITLE_ART.wide), '--title-tall': abs(TITLE_ART.tall) } as CSSProperties

interface Props {
  autosave: SaveFile | null
  /** A stored game this version could not open. */
  unreadable: UnreadableSave | null
  onStart: (state: GameState) => void
}

export function StartScreen({ autosave, unreadable, onStart }: Props) {
  const [mode, setMode] = useState<'menu' | 'new'>(autosave ? 'menu' : 'new')
  const [company, setCompany] = useState('')
  const [shipName, setShipName] = useState('')
  const [home, setHome] = useState('helsinki')
  const [difficulty, setDifficulty] = useState<Difficulty>('normal')
  const level = difficultyRules(difficulty)
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const sortedPorts = PORTS.filter((p) => !p.openFrom).sort((a, b) => a.name.localeCompare(b.name, 'fi'))

  return (
    <div className="start" style={BG}>
      <div className="start-card">
        <h1>{GAME_TITLE}</h1>
        <p className="tagline">Rakenna varustamo yhdestä rannikkorahtilaivasta maailmanlaajuiseksi laivastoksi.</p>

        {unreadable && (
          <div className="save-warning" role="alert">
            <strong>Tallennettua peliä ei voitu avata.</strong> {unreadable.reason} Peli on yhä tallessa. Lataa se tiedostoksi ennen uuden pelin aloittamista, jotta
            voit yrittää avata sen myöhemmin.
            <button type="button" className="small" onClick={() => downloadText(unreadable.text, 'merten-keisari-vanha-tallennus.json')}>
              Lataa vanha tallennus tiedostoksi
            </button>
          </div>
        )}

        {mode === 'menu' && autosave && (
          <div className="stack">
            <button className="primary" onClick={() => onStart(autosave.state)}>
              Jatka: {autosave.state.companyName}
              <small>
                päivä {autosave.state.day} · {fmtMoney(autosave.state.money)}
              </small>
            </button>
            <button onClick={() => setMode('new')}>Uusi peli</button>
            <button onClick={() => fileRef.current?.click()}>Lataa tallennustiedosto…</button>
          </div>
        )}

        {mode === 'new' && (
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              onStart(newGame(company, home, shipName, difficulty))
            }}
          >
            <label>
              Varustamon nimi
              <input value={company} onChange={(e) => setCompany(e.target.value)} placeholder="esim. Pohjolan Linjat Oy" maxLength={40} autoFocus />
            </label>
            <label>
              Ensimmäisen laivasi nimi
              <input value={shipName} onChange={(e) => setShipName(e.target.value)} placeholder="esim. Aallotar" maxLength={30} />
            </label>
            <label>
              Kotisatama
              <select value={home} onChange={(e) => setHome(e.target.value)}>
                {sortedPorts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.country})
                  </option>
                ))}
              </select>
            </label>
            <div>
              <strong id="difficulty-label" className="field-label">Vaikeustaso</strong>
              <div className="pace-picker" role="radiogroup" aria-labelledby="difficulty-label">
                {DIFFICULTIES.map((d) => (
                  <button key={d.id} type="button" role="radio" aria-checked={difficulty === d.id} className={difficulty === d.id ? 'active' : ''} onClick={() => setDifficulty(d.id)}>
                    <strong>{d.label}</strong>
                  </button>
                ))}
              </div>
              <p className="hint">{level.detail}</p>
            </div>
            <p className="hint">
              Aloitat {fmtMoney(level.startingMoney)} pääomalla ja yhdellä rannikkorahtilaivalla.
              {autosave && ' Uusi peli korvaa selaimeen tallennetun pelin, joten vie se ensin tiedostoon, jos haluat säilyttää sen.'}
            </p>
            <button className="primary" type="submit">
              Aloita peli
            </button>
            <div className="row">
              {autosave && (
                <button type="button" onClick={() => setMode('menu')}>
                  Takaisin
                </button>
              )}
              <button type="button" onClick={() => fileRef.current?.click()}>
                Lataa tallennustiedosto…
              </button>
            </div>
          </form>
        )}

        <p className="version">Versio {VERSION}</p>
        {error && <p className="error">{error}</p>}
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            try {
              onStart((await readSaveFile(f)).state)
            } catch (err) {
              setError((err as Error).message)
            }
          }}
        />
      </div>
    </div>
  )
}
