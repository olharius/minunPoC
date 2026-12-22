import { fmtMoney } from '../game/format'
import { netWorth } from '../game/fleet'
import { getScenario, score } from '../game/scenarios'
import type { GameState } from '../game/types'
import type { HighScore } from '../game/highscores'

const TITLE = { won: 'Tavoite saavutettu!', lost: 'Aika loppui', finished: 'Vuosi 2025 päättyi' }

export function ScoreTable({ state }: { state: GameState }) {
  const s = score(state)
  return (
    <dl className="facts money">
      <dt>Yhtiön arvo ({fmtMoney(netWorth(state))})</dt>
      <dd>{s.worth}</dd>
      <dt>Virstanpylväät</dt>
      <dd>{s.milestones}</dd>
      <dt>Täsmällisyys</dt>
      <dd>{s.punctuality}</dd>
      {s.goal > 0 && (
        <>
          <dt>Skenaarion tavoite</dt>
          <dd>{s.goal}</dd>
        </>
      )}
      <dt>Vaikeustason kerroin</dt>
      <dd>× {s.factor.toLocaleString('fi-FI')}</dd>
      <dt className="total">Pisteet</dt>
      <dd className="total">{s.total}</dd>
    </dl>
  )
}

/** The end of a scenario or of the free game. Play may go on. */
export function EndDialog({ state, onClose, onQuit }: { state: GameState; onClose: () => void; onQuit: () => void }) {
  const sc = getScenario(state.scenario.id)
  return (
    <div className="modal-back">
      <div className="modal" role="alertdialog" aria-modal="true">
        <p className="trophy">{state.scenario.result === 'lost' ? '⏳' : '🏆'}</p>
        <h2>{TITLE[state.scenario.result!]}</h2>
        <p>
          <strong>{sc.title}.</strong> {sc.goal}
        </p>
        <ScoreTable state={state} />
        <p className="hint">Pisteet on tallennettu ennätyslistalle. Voit jatkaa samaa peliä, mutta pisteet eivät enää muutu.</p>
        <div className="row end">
          <button onClick={onQuit}>Päävalikkoon</button>
          <button className="primary" onClick={onClose} autoFocus>
            Jatka peliä
          </button>
        </div>
      </div>
    </div>
  )
}

export function HighScoreList({ scores }: { scores: HighScore[] }) {
  if (!scores.length) return <p className="hint">Ei vielä ennätyksiä. Pisteet lasketaan, kun skenaario päättyy, vuosi 2025 loppuu tai varustamo menee konkurssiin.</p>
  return (
    <ol className="scores">
      {scores.map((h) => (
        <li key={h.game}>
          <strong>{h.points}</strong> {h.company}
          <small className="muted">
            {getScenario(h.scenario).title} · {h.level} · {h.year}
            {h.result === 'won' ? ' · tavoite saavutettu' : h.result === 'bankrupt' ? ' · konkurssi' : ''}
          </small>
        </li>
      ))}
    </ol>
  )
}
