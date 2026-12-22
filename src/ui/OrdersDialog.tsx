import { useState } from 'react'
import { getPort, PORTS } from '../data/ports'
import { rules } from '../game/difficulty'
import { PACES, type Pace } from '../game/economy'
import { AUTO_REPAIR_BELOW, BROKER_FEE } from '../game/orders'
import { canLoad, getCargo } from '../game/market'
import { typeOf } from '../game/upgrades'
import type { GameState, ShipOrders } from '../game/types'

const REGIONS = [...new Set(PORTS.map((p) => p.region))]

interface Props {
  state: GameState
  /** One ship, or several to get the same orders. */
  shipIds: string[]
  onSave: (orders: ShipOrders | null) => void
  onCancel: () => void
}

/** Standing orders for one ship: area, pace and auto-repair. */
export function OrdersDialog({ state, shipIds, onSave, onCancel }: Props) {
  const ships = state.ships.filter((s) => shipIds.includes(s.id))
  const current = ships[0].orders
  // A line needs a ship that can carry its cargo.
  const lines = state.lines.filter((l) => ships.every((s) => canLoad(typeOf(s), getCargo(l.cargoId))))
  const [lineId, setLineId] = useState(current?.lineId && lines.some((l) => l.id === current.lineId) ? current.lineId : '')
  const [regions, setRegions] = useState<string[]>(current?.regions ?? [])
  const [pace, setPace] = useState<Pace>(current?.pace ?? 'normal')
  const [autoRepair, setAutoRepair] = useState(current?.autoRepair ?? true)
  const toggle = (r: string) => setRegions((rs) => (rs.includes(r) ? rs.filter((x) => x !== r) : [...rs, r]))

  return (
    <div className="modal-back" onClick={onCancel}>
      <div className="modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <h2>Automaattiohjaus: {ships.length === 1 ? ships[0].name : `${ships.length} laivaa`}</h2>
        <p className="hint">
          {rules(state).autopilotRank === 0
            ? 'Laiva valitsee itse rahdin, joka tuottaa eniten päivää kohden ja ehtii perille ajoissa.'
            : 'Laiva ottaa itse kannattavan rahdin, joka ehtii perille ajoissa. Parhaat rahdit ja Expressit jäävät sinulle, joten itse ohjaamalla tienaat enemmän.'}{' '}
          Jos sopivaa rahtia ei ole viikkoon, laiva siirtyy
          tyhjänä vilkkaampaan satamaan. Rahtimeklari ottaa jokaisesta rahdista {Math.round(BROKER_FEE * 100)} % palkkion. Voit ottaa ohjauksen
          takaisin milloin tahansa.
        </p>

        {lines.length > 0 && (
          <label style={{ marginTop: 10 }}>
            Tehtävä
            <select value={lineId} onChange={(e) => setLineId(e.target.value)}>
              <option value="">Vapaat rahdit</option>
              {lines.map((l) => (
                <option key={l.id} value={l.id}>
                  Linja: {l.customer}, {getPort(l.from).name} → {getPort(l.to).name}
                </option>
              ))}
            </select>
          </label>
        )}
        {lineId ? (
          <p className="hint">Laiva hakee linjan lastia, kunnes kuukauden määrä on täynnä. Sen jälkeen se ajaa vapaita rahteja, jos se ehtii takaisin seuraavaan jaksoon. Sopimuksen lastista ei mene meklarin palkkiota.</p>
        ) : (
          <>
        <h3>Toiminta-alue</h3>
        <div className="region-grid">
          <label className="check">
            <input type="checkbox" checked={regions.length === 0} onChange={() => setRegions([])} /> Koko maailma
          </label>
          {REGIONS.map((r) => (
            <label key={r} className="check">
              <input type="checkbox" checked={regions.includes(r)} onChange={() => toggle(r)} /> {r}
            </label>
          ))}
        </div>
          </>
        )}

        <h3>Nopeus</h3>
        <div className="pace-picker" role="radiogroup" aria-label="Nopeus">
          {PACES.map((p) => (
            <button key={p.id} role="radio" aria-checked={pace === p.id} className={pace === p.id ? 'active' : ''} title={p.detail} onClick={() => setPace(p.id)}>
              <strong>{p.label}</strong>
            </button>
          ))}
        </div>

        <label className="check">
          <input type="checkbox" checked={autoRepair} onChange={(e) => setAutoRepair(e.target.checked)} /> Telakoi itse, kun kunto laskee alle {AUTO_REPAIR_BELOW} %
        </label>

        <div className="row end">
          {ships.some((s) => s.orders) && <button onClick={() => onSave(null)}>Lopeta automaatti</button>}
          <button onClick={onCancel}>Peruuta</button>
          <button className="primary" onClick={() => onSave({ regions, pace, autoRepair, ...(lineId && { lineId }) })} autoFocus>
            {current ? 'Tallenna' : 'Käynnistä'}
          </button>
        </div>
      </div>
    </div>
  )
}
