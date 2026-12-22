import { useRef, useState } from 'react'
import { PORTS } from '../data/ports'
import { fmtMoney } from '../game/format'
import { DIFFICULTIES, difficultyRules } from '../game/difficulty'
import { fmtDay } from '../game/format'
import { loadScores } from '../game/highscores'
import { newGame } from '../game/newGame'
import { getScenario, SCENARIOS } from '../game/scenarios'
import { downloadText, readSaveFile, type StoredGame } from '../game/save'
import type { Difficulty, GameState } from '../game/types'
import { VERSION } from '../data/releases'
import { HighScoreList } from './EndDialog'
import { GAME_TITLE } from './title'
import { TITLE_ART } from './art'
import type { CSSProperties } from 'react'

// Absolute URLs: a relative url() in a CSS variable would resolve against the stylesheet, not the page.
const abs = (u: string) => `url("${new URL(u, document.baseURI).href}")`
const BG = { '--title-wide': abs(TITLE_ART.wide), '--title-tall': abs(TITLE_ART.tall) } as CSSProperties

interface Props {
  slots: ({ slot: number } & StoredGame)[]
  onStart: (state: GameState, slot: number) => void
  onDelete: (slot: number) => void
}

type Mode = 'menu' | 'new' | 'scores'

export function StartScreen({ slots, onStart, onDelete }: Props) {
  const empty = slots.every((s) => !s.save && !s.unreadable)
  const [mode, setMode] = useState<Mode>(empty ? 'new' : 'menu')
  /** Where a new or loaded game goes. */
  const [slot, setSlot] = useState(1)
  const [company, setCompany] = useState('')
  const [shipName, setShipName] = useState('')
  const [home, setHome] = useState('helsinki')
  const [scenarioId, setScenarioId] = useState('free')
  const scenario = getScenario(scenarioId)
  const [difficulty, setDifficulty] = useState<Difficulty>('normal')
  const level = difficultyRules(difficulty)
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const sortedPorts = PORTS.filter((p) => !p.openFrom).sort((a, b) => a.name.localeCompare(b.name, 'fi'))
  const pickFile = (to: number) => {
    setSlot(to)
    fileRef.current?.click()
  }

  return (
    <div className="start" style={BG}>
      <div className="start-card">
        <h1>{GAME_TITLE}</h1>
        <p className="tagline">Rakenna varustamo yhdestä rannikkorahtilaivasta maailmanlaajuiseksi laivastoksi.</p>

        {mode === 'menu' && (
          <div className="stack">
            {slots.map(({ slot: n, save, unreadable }) => (
              <div key={n} className="slot">
                {save ? (
                  <>
                    <button className="primary" onClick={() => onStart(save.state, n)}>
                      Jatka: {save.state.companyName}
                      <small>
                        {fmtDay(save.state, save.state.day)} · {fmtMoney(save.state.money)} · {getScenario(save.state.scenario.id).title}
                      </small>
                    </button>
                    <button
                      className="small"
                      aria-label={`Poista peli ${save.state.companyName}`}
                      title="Poista peli"
                      onClick={() => {
                        if (window.confirm(`Poistetaanko peli ${save.state.companyName}? Sitä ei voi palauttaa, ellet ole vienyt sitä tiedostoon.`)) onDelete(n)
                      }}
                    >
                      ✕
                    </button>
                  </>
                ) : unreadable ? (
                  <div className="save-warning" role="alert">
                    <strong>Tallennettua peliä ei voitu avata.</strong> {unreadable.reason} Peli on yhä tallessa. Lataa se tiedostoksi ennen paikan tyhjentämistä, jotta voit
                    yrittää avata sen myöhemmin.
                    <button type="button" className="small" onClick={() => downloadText(unreadable.text, 'merten-keisari-vanha-tallennus.json')}>
                      Lataa vanha tallennus tiedostoksi
                    </button>
                    <button
                      type="button"
                      className="small"
                      onClick={() => {
                        if (window.confirm('Tyhjennetäänkö tallennuspaikka?')) onDelete(n)
                      }}
                    >
                      Tyhjennä paikka
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      onClick={() => {
                        setSlot(n)
                        setMode('new')
                      }}
                    >
                      Uusi peli
                      <small>Tyhjä tallennuspaikka {n}</small>
                    </button>
                    <button className="small" onClick={() => pickFile(n)}>
                      Tiedostosta…
                    </button>
                  </>
                )}
              </div>
            ))}
            <button className="link" onClick={() => setMode('scores')}>
              Ennätykset
            </button>
          </div>
        )}

        {mode === 'scores' && (
          <div className="stack">
            <h2>Ennätykset</h2>
            <HighScoreList scores={loadScores()} />
            <button onClick={() => setMode(empty ? 'new' : 'menu')}>Takaisin</button>
          </div>
        )}

        {mode === 'new' && (
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              onStart(newGame(company, home, shipName, difficulty, scenarioId), slot)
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
            <label>
              Pelitapa
              <select value={scenarioId} onChange={(e) => setScenarioId(e.target.value)}>
                {SCENARIOS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
            </label>
            <p className="hint">
              {scenario.text} <strong>{scenario.goal}</strong>
            </p>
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
            {!scenario.setup && <p className="hint">Aloitat {fmtMoney(level.startingMoney)} pääomalla ja yhdellä rannikkorahtilaivalla.</p>}
            <button className="primary" type="submit">
              Aloita peli
            </button>
            <div className="row">
              {!empty && (
                <button type="button" onClick={() => setMode('menu')}>
                  Takaisin
                </button>
              )}
              <button type="button" onClick={() => pickFile(slot)}>
                Lataa tallennustiedosto…
              </button>
              <button type="button" onClick={() => setMode('scores')}>
                Ennätykset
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
              onStart((await readSaveFile(f)).state, slot)
            } catch (err) {
              setError((err as Error).message)
            }
          }}
        />
      </div>
    </div>
  )
}
