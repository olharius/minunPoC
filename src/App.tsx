import { useEffect, useState } from 'react'
import { VERSION } from './data/releases'
import { clearBrowserSave, loadFromBrowser, markReleaseSeen, saveToBrowser, SLOTS } from './game/save'
import type { GameState } from './game/types'
import { GameScreen } from './ui/GameScreen'
import { StartScreen } from './ui/StartScreen'

const loadSlots = () => SLOTS.map((slot) => ({ slot, ...loadFromBrowser(slot) }))

export default function App() {
  const [slots, setSlots] = useState(loadSlots)
  /** The game being played and where it is saved. */
  const [game, setGame] = useState<{ state: GameState; slot: number } | null>(null)
  const [saveFailed, setSaveFailed] = useState(false)

  // Autosave on every change.
  useEffect(() => {
    if (game) setSaveFailed(!saveToBrowser(game.state, game.slot))
  }, [game])

  if (!game)
    return (
      <StartScreen
        slots={slots}
        onStart={(state, slot) => {
          // Someone who begins on this version has nothing to catch up on.
          if (state.day === 0) markReleaseSeen(VERSION)
          setGame({ state, slot })
        }}
        onDelete={(slot) => {
          clearBrowserSave(slot)
          setSlots(loadSlots())
        }}
      />
    )
  return (
    <GameScreen
      state={game.state}
      saveFailed={saveFailed}
      onChange={(state) => setGame({ state, slot: game.slot })}
      onQuit={() => {
        // When the browser refuses to save, the game in memory is newer than the stored one.
        if (saveFailed && !window.confirm('Peliä ei ole voitu tallentaa selaimeen. Jos jatkat päävalikkoon, viimeisin eteneminen katoaa. Jatketaanko?')) return
        setSlots(loadSlots())
        setGame(null)
        setSaveFailed(false)
      }}
    />
  )
}
