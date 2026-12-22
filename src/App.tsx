import { useEffect, useState } from 'react'
import { VERSION } from './data/releases'
import { loadFromBrowser, markReleaseSeen, saveToBrowser } from './game/save'
import type { GameState } from './game/types'
import { GameScreen } from './ui/GameScreen'
import { StartScreen } from './ui/StartScreen'

export default function App() {
  const [stored, setStored] = useState(loadFromBrowser)
  const [state, setState] = useState<GameState | null>(null)
  const [saveFailed, setSaveFailed] = useState(false)

  const start = (s: GameState) => {
    // Someone who begins on this version has nothing to catch up on.
    if (s.day === 0) markReleaseSeen(VERSION)
    setState(s)
  }

  // Autosave on every change.
  useEffect(() => {
    if (state) setSaveFailed(!saveToBrowser(state))
  }, [state])

  if (!state) return <StartScreen autosave={stored.save} unreadable={stored.unreadable} onStart={start} />
  return (
    <GameScreen
      state={state}
      saveFailed={saveFailed}
      onChange={setState}
      onQuit={() => {
        // When the browser refuses to save, the game in memory is newer than the stored one.
        if (saveFailed && !window.confirm('Peliä ei ole voitu tallentaa selaimeen. Jos jatkat päävalikkoon, viimeisin eteneminen katoaa. Jatketaanko?')) return
        setStored(loadFromBrowser())
        setState(null)
        setSaveFailed(false)
      }}
    />
  )
}
