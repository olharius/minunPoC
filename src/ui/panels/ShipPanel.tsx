import { useRef } from 'react'
import { getPort } from '../../data/ports'
import { fmtDay, fmtMoney, fmtNum } from '../../game/format'
import { latePenalty, penaltyPerDay } from '../../game/economy'
import { getCargo } from '../../game/market'
import type { GameState, Voyage } from '../../game/types'
import { activeHold, holdText, voyageProgress } from '../../game/voyage'
import { builtYear, maxCondition, OLD_SHIP_AGE, shipAge } from '../../game/aging'
import { shipDailyCost } from '../../game/captains'
import { captainMods } from '../../game/captains'
import { tonnesOf } from '../../game/topups'
import { typeOf, UPGRADES } from '../../game/upgrades'
import { CaptainInfo } from './CaptainInfo'
import { shipArt } from '../art'
import { PixelArt } from '../PixelArt'
import { useFrame, type Clock } from '../useClock'

interface Props {
  state: GameState
  shipId: string
  clock: Clock
  onClose: () => void
  onSelectPort: (id: string) => void
  onOrders: (shipId: string) => void
  onRename: (shipId: string) => void
  onDismissCaptain: (shipId: string) => void
}

export function ShipPanel({ state, shipId, clock, onClose, onSelectPort, onOrders, onRename, onDismissCaptain }: Props) {
  const ship = state.ships.find((s) => s.id === shipId)
  if (!ship) return null
  const t = typeOf(ship)
  const v = ship.voyage
  const line = state.lines.find((l) => l.id === ship.orders?.lineId)
  const dateOf = (day: number) => fmtDay(state, day)
  const hold = v ? activeHold(v, state.day) : null

  return (
    <div>
      <div className="panel-head">
        <h2>{ship.name}</h2>
        <button className="close" onClick={onClose} aria-label="Sulje">
          ×
        </button>
      </div>
      <PixelArt src={shipArt(ship.typeId)} className="panel-art" alt={t.name} />
      <div className="muted">{t.name}</div>
      <p className="hint">{t.description}</p>
      <CaptainInfo ship={ship} />
      <div className="btn-row">
        <button className="small" onClick={() => onOrders(ship.id)}>
          🤖 {ship.orders ? 'Muuta automaattiohjausta…' : 'Automaattiohjaus…'}
        </button>
        <button className="small" onClick={() => onRename(ship.id)}>
          Nimeä uudelleen
        </button>
        {ship.captain && (
          <button className="small" onClick={() => onDismissCaptain(ship.id)}>
            Erota kapteeni
          </button>
        )}
      </div>
      {ship.orders && (
        <p className="status">
          <span className="badge auto">Automaatti</span>
          {line ? `Linja: ${line.customer}` : ship.orders.regions.length ? ship.orders.regions.join(', ') : 'Koko maailma'}
        </p>
      )}

      {v ? (
        <div className="voyage-box">
          <div className="route-line">
            <button className="link" onClick={() => onSelectPort(v.from)}>
              {getPort(v.from).name}
            </button>
            <span>→</span>
            <button className="link" onClick={() => onSelectPort(v.to)}>
              {getPort(v.to).name}
            </button>
          </div>
          {hold && <div className="hold-note">{hold.reason === 'loading' ? '📦' : hold.reason === 'pirates' ? '☠' : hold.reason === 'rescue' ? '🛟' : hold.reason === 'ice' ? '🧊' : '🔧'} {holdText(hold, state.day)}</div>}
          <VoyageBar voyage={v} day={state.day} clock={clock} />
          <dl className="facts">
            <dt>Lähti</dt>
            <dd>{dateOf(v.departDay)}</dd>
            <dt>Saapuu</dt>
            <dd>{dateOf(Math.ceil(v.arriveDay))}</dd>
            {v.contract ? (
              <>
                <dt>Lasti</dt>
                <dd>
                  {fmtNum(v.contract.tonnes)} t {getCargo(v.contract.cargoId).name.toLowerCase()}
                </dd>
                {v.extras && (
                  <>
                    <dt>Täydennys</dt>
                    <dd>
                      {fmtNum(tonnesOf(v.extras))} t, {fmtMoney(v.extras.reduce((sum, c) => sum + c.pay, 0))}
                    </dd>
                  </>
                )}
                <dt>Rahti</dt>
                <dd>{fmtMoney(v.contract.pay)}</dd>
                <dt>Määräaika</dt>
                <dd className={Math.ceil(v.arriveDay) > v.contract.deadlineDay ? 'neg' : ''}>
                  {dateOf(v.contract.deadlineDay)}
                  {v.contract.express && ' · Express'}
                </dd>
                {Math.ceil(v.arriveDay) > v.contract.deadlineDay && (
                  <>
                    <dt>Sopimussakko</dt>
                    <dd className="neg">
                      {Math.ceil(v.arriveDay) - v.contract.deadlineDay} pv × {fmtMoney(penaltyPerDay(v.contract))} ={' '}
                      {fmtMoney(latePenalty(v.contract, Math.ceil(v.arriveDay) - v.contract.deadlineDay))}
                    </dd>
                  </>
                )}
              </>
            ) : (
              <>
                <dt>Lasti</dt>
                <dd>Ei lastia</dd>
              </>
            )}
          </dl>
        </div>
      ) : (
        <p>
          Satamassa:{' '}
          <button className="link" onClick={() => onSelectPort(ship.portId!)}>
            {getPort(ship.portId!).name}
          </button>
          . {ship.orders ? 'Automaatti etsii sopivaa rahtia.' : 'Avaa satama ottaaksesi rahdin.'}
        </p>
      )}

      <h3>Tekniset tiedot</h3>
      <dl className="facts">
        <dt>Rakennettu</dt>
        <dd>
          {builtYear(ship)} ({fmtNum(Math.floor(shipAge(ship, state.day)))} v)
        </dd>
        <dt>Lastitila</dt>
        <dd>{fmtNum(t.capacity)} t</dd>
        <dt>Nopeus</dt>
        <dd>{t.speed} solmua</dd>
        <dt>Polttoaine</dt>
        <dd>
          {fmtNum(ship.fuel)} / {fmtNum(t.fuelCapacity)} t
        </dd>
        <dt>Kulutus</dt>
        <dd>{(t.fuelPerDay * captainMods(ship).fuel).toLocaleString('fi-FI', { maximumFractionDigits: 1 })} t/päivä</dd>
        <dt>Päiväkulut</dt>
        <dd>{fmtMoney(shipDailyCost(ship, state.day))}</dd>
        <dt>Tulos</dt>
        <dd className={(ship.profit ?? 0) < 0 ? 'neg' : 'pos'}>{fmtMoney(Math.round(ship.profit ?? 0))}</dd>
        <dt>Parannukset</dt>
        <dd>{ship.upgrades?.length ? UPGRADES.filter((u) => ship.upgrades!.includes(u.id)).map((u) => u.name.toLowerCase()).join(', ') : '–'}</dd>
        <dt>Kunto</dt>
        <dd>{Math.round(ship.condition)} %</dd>
      </dl>
      {shipAge(ship, state.day) >= OLD_SHIP_AGE && (
        <p className="hint">
          Laiva on vanha: kulut kasvavat vuosi vuodelta, ja telakka saa sen kunnon enää {maxCondition(ship, state.day)} prosenttiin. Harkitse uuden ostamista.
        </p>
      )}
    </div>
  )
}

/** Progress bar that moves with the clock without re-rendering the panel. */
function VoyageBar({ voyage, day, clock }: { voyage: Voyage; day: number; clock: Clock }) {
  const bar = useRef<HTMLDivElement>(null)
  useFrame(clock, day, (time) => {
    bar.current!.style.width = `${voyageProgress(voyage, time) * 100}%`
  })
  return (
    <div className="progress">
      <div ref={bar} />
    </div>
  )
}
