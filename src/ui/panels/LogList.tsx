import { useState } from 'react'
import { fmtDay, fmtMoney } from '../../game/format'
import { isImportant } from '../../game/state'
import type { GameState, LogKind } from '../../game/types'

const ICON: Record<LogKind, string> = {
  arrival: '⚓',
  delivery: '✅',
  late: '⏰',
  departure: '🚢',
  info: '•',
  warning: '⚠️',
  bank: '🏦',
  shipyard: '🛠️',
  event: '🌊',
  news: '📰',
  award: '🏆',
}

export function LogList({ state }: { state: GameState }) {
  const [importantOnly, setImportantOnly] = useState(false)
  const entries = importantOnly ? state.log.filter(isImportant) : state.log
  return (
    <>
      <label className="check">
        <input type="checkbox" checked={importantOnly} onChange={(e) => setImportantOnly(e.target.checked)} /> Vain tärkeät
      </label>
      {entries.length === 0 && <p className="hint">Ei vielä tärkeitä tapahtumia.</p>}
      <ul className="log">
        {entries.map((e, i) => (
          <li key={entries.length - i} className={`log-${e.kind}`}>
            <span className="log-icon">{ICON[e.kind]}</span>
            <span className="log-text">
              <span className="log-date">{fmtDay(state, e.day)}</span> {e.text}
            </span>
            {e.amount !== undefined && <span className={`log-amount ${e.amount < 0 ? 'neg' : 'pos'}`}>{fmtMoney(e.amount)}</span>}
          </li>
        ))}
      </ul>
    </>
  )
}
