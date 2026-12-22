import { useState } from 'react'
import { getPort } from '../../data/ports'
import { getShipType } from '../../data/shipTypes'
import { builtYear } from '../../game/aging'
import { fmtDay, fmtMoney, fmtNum } from '../../game/format'
import { getCargo } from '../../game/market'
import type { GameState, OwnedShip } from '../../game/types'
import { activeHold, holdText } from '../../game/voyage'
import { shipArt } from '../art'
import { PixelArt } from '../PixelArt'

interface Props {
  state: GameState
  onSelectShip: (id: string) => void
  onOrders: (shipIds: string[]) => void
}

function statusOf(state: GameState, s: OwnedShip): { text: string; cls: string } {
  const dateOf = (day: number) => fmtDay(state, day)
  if (s.voyage) {
    const cargo = s.voyage.contract ? `${fmtNum(s.voyage.contract.tonnes)} t ${getCargo(s.voyage.contract.cargoId).name.toLowerCase()}` : 'ei lastia'
    const hold = activeHold(s.voyage, state.day)
    if (hold) return { text: `${holdText(hold, state.day)} · → ${getPort(s.voyage.to).name}, perillä ${dateOf(Math.ceil(s.voyage.arriveDay))}`, cls: 'at-sea held' }
    return { text: `→ ${getPort(s.voyage.to).name}, perillä ${dateOf(Math.ceil(s.voyage.arriveDay))} · ${cargo}`, cls: 'at-sea' }
  }
  if (s.dockUntil !== null) return { text: `Telakalla: ${getPort(s.portId!).name}, valmis ${dateOf(s.dockUntil)}`, cls: 'docked' }
  if (s.orders) return { text: `Etsii rahtia: ${getPort(s.portId!).name}`, cls: 'in-port' }
  return { text: `Odottaa satamassa: ${getPort(s.portId!).name}`, cls: 'in-port idle' }
}

type Sort = 'name' | 'profit' | 'condition' | 'age' | 'status'
type Show = 'all' | 'idle' | 'sea' | 'auto'

const SORTS: [Sort, string][] = [
  ['status', 'Tilan mukaan'],
  ['name', 'Nimen mukaan'],
  ['profit', 'Tuoton mukaan'],
  ['condition', 'Huonokuntoisin ensin'],
  ['age', 'Vanhin ensin'],
]
const SHOWS: [Show, string][] = [
  ['all', 'Kaikki'],
  ['idle', 'Odottaa'],
  ['sea', 'Merellä'],
  ['auto', 'Automaatilla'],
]

const isIdle = (s: OwnedShip) => !s.voyage && s.dockUntil === null && !s.orders
/** Ships waiting for orders first, then by arrival. */
const statusOrder = (s: OwnedShip) => (isIdle(s) ? -1 : (s.voyage?.arriveDay ?? s.dockUntil ?? 0))

const COMPARE: Record<Sort, (a: OwnedShip, b: OwnedShip) => number> = {
  status: (a, b) => statusOrder(a) - statusOrder(b),
  name: (a, b) => a.name.localeCompare(b.name, 'fi'),
  profit: (a, b) => (b.profit ?? 0) - (a.profit ?? 0),
  condition: (a, b) => a.condition - b.condition,
  age: (a, b) => a.builtDay - b.builtDay,
}

export function FleetPanel({ state, onSelectShip, onOrders }: Props) {
  const [sort, setSort] = useState<Sort>('status')
  const [show, setShow] = useState<Show>('all')
  // Ships ticked for a common order; null = not choosing.
  const [picked, setPicked] = useState<string[] | null>(null)
  const idle = state.ships.filter(isIdle).length
  const auto = state.ships.filter((s) => s.orders).length
  const list = state.ships
    .filter((s) => show === 'all' || (show === 'idle' ? isIdle(s) : show === 'sea' ? !!s.voyage : !!s.orders))
    .sort(COMPARE[sort])
  const toggle = (id: string) => setPicked((p) => (p!.includes(id) ? p!.filter((x) => x !== id) : [...p!, id]))

  return (
    <div>
      <p className="hint">
        {state.ships.length} laivaa · {state.ships.length - idle} töissä · {idle} odottaa käskyjä{auto > 0 && ` · ${auto} automaatilla`}
      </p>
      {state.ships.length > 1 && (
        <>
          <div className="row fleet-tools">
            <select value={show} onChange={(e) => setShow(e.target.value as Show)} aria-label="Näytä">
              {SHOWS.map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Järjestys">
              {SORTS.map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="btn-row">
            {picked === null ? (
              <button className="small" onClick={() => setPicked([])}>
                Käske monta laivaa…
              </button>
            ) : (
              <>
                <button className="small" onClick={() => setPicked(list.map((s) => s.id))}>
                  Valitse kaikki
                </button>
                <button
                  className="primary small"
                  disabled={!picked.length}
                  onClick={() => {
                    onOrders(picked)
                    setPicked(null)
                  }}
                >
                  Automaattiohjaus ({picked.length})…
                </button>
                <button className="small" onClick={() => setPicked(null)}>
                  Peruuta
                </button>
              </>
            )}
          </div>
        </>
      )}
      <ul className="fleet">
        {list.map((s) => {
          const t = getShipType(s.typeId)
          const st = statusOf(state, s)
          const chosen = picked?.includes(s.id)
          return (
            <li key={s.id} className={chosen ? 'picked' : ''}>
              <button
                className={`ship-card${shipArt(s.typeId) ? ' with-art' : ''}`}
                aria-pressed={picked ? !!chosen : undefined}
                onClick={() => (picked ? toggle(s.id) : onSelectShip(s.id))}
              >
                <PixelArt src={shipArt(s.typeId)} className="thumb-art" />
                <div className="ship-card-body">
                  <div className="offer-top">
                    <span className="ship-name">
                      {picked && (chosen ? '☑ ' : '☐ ')}
                      {s.orders && <span className="badge auto">{s.orders.lineId ? 'Linja' : 'Auto'}</span>}
                      {s.name}
                    </span>
                    <span className={`cond ${s.condition < 50 ? 'neg' : ''}`}>{Math.round(s.condition)} %</span>
                  </div>
                  <div className="muted">
                    {t.name} · {fmtNum(t.capacity)} t · {builtYear(s)}
                    {s.captain && ` · kapteeni ${s.captain.name} (taso ${s.captain.level})`}
                  </div>
                  {sort === 'profit' && <div className={(s.profit ?? 0) < 0 ? 'neg' : 'pos'}>Tulos {fmtMoney(Math.round(s.profit ?? 0))}</div>}
                  <div className={`status ${st.cls}`}>{st.text}</div>
                </div>
              </button>
            </li>
          )
        })}
      </ul>
      {list.length === 0 && <p className="hint">Tässä ryhmässä ei ole nyt laivoja.</p>}
      {state.newbuilds.length > 0 && (
        <>
          <h3>Rakenteilla</h3>
          <ul className="plain">
            {state.newbuilds.map((n) => (
              <li key={n.id}>
                {n.name} ({getShipType(n.typeId).name.toLowerCase()}), {getPort(n.portId).name}, valmis {fmtDay(state, n.readyDay)}
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="hint">Lisää laivoja voit ostaa minkä tahansa keskikokoisen tai suuren sataman Laivakauppa-välilehdeltä.</p>
    </div>
  )
}
