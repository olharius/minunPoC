import { useState } from 'react'
import { getPort } from '../../data/ports'
import { openPorts } from '../../game/timeline'
import { routeFor } from '../../data/routes'
import { getShipType } from '../../data/shipTypes'
import { mainExports, mainImports } from '../../data/trade'
import { BUNKER_HUBS, fuelPrice, fuelPriceLevel, harbourFee, inRange, penaltyPerDay } from '../../game/economy'
import { canRepairAt, repairQuote, sellsNewShips, shipValue, usedListings } from '../../game/fleet'
import { fmtDay, fmtMoney, fmtNum } from '../../game/format'
import { getCargo, nextMarketDay, offerFits, portOffers } from '../../game/market'
import type { Contract, GameState, OwnedShip, UpgradeId } from '../../game/types'
import { lineLoads } from '../../game/lines'
import { hasOffice, OFFICE_FEE_DISCOUNT, OFFICE_OFFERS, officeMonthly, officePrice } from '../../game/offices'
import { reputation, reputationLabel } from '../../game/reputation'
import { rivalPressure } from '../../game/rivals'
import { hasUpgrade, typeOf, UPGRADE_DAYS, upgradePrice, UPGRADES } from '../../game/upgrades'
import { priceDrop } from '../../game/saturation'
import { portOnStrike } from '../../game/news'
import { ShipyardTab } from './ShipyardTab'
import { CaptainInfo } from './CaptainInfo'
import { CaptainsTab } from './CaptainsTab'
import { shipArt } from '../art'
import { PixelArt } from '../PixelArt'

export interface PortActions {
  onChooseOffer: (shipId: string, offer: Contract) => void
  onChooseEmpty: (shipId: string, to: string) => void
  onRefuel: (shipId: string) => void
  onRepair: (shipId: string) => void
  onSell: (shipId: string) => void
  onBuyNew: (portId: string, typeId: string) => void
  onBuyUsed: (listingId: string) => void
  onPreview: (to: string | null, shipId?: string) => void
  onHire: (shipId: string, captainId: string) => void
  onOrders: (shipId: string) => void
  onUpgrade: (shipId: string, id: UpgradeId) => void
  onOffice: (portId: string, open: boolean) => void
  onRename: (shipId: string) => void
}

interface Props extends PortActions {
  state: GameState
  portId: string
  /** Ship to show first when several wait here. */
  initialShipId?: string
  onClose: () => void
}

type Tab = 'freight' | 'yard' | 'crew'

export function PortPanel(props: Props) {
  const { state, portId, onClose } = props
  const p = getPort(portId)
  const here = state.ships.filter((s) => s.portId === portId)
  const [tab, setTab] = useState<Tab>('freight')
  const [pickedShip, setPickedShip] = useState<string | null>(props.initialShipId ?? null)
  const ship = here.find((s) => s.id === pickedShip) ?? here[0] ?? null
  const t = ship ? typeOf(ship) : null
  const sizeLabel = ['', 'Pieni satama', 'Keskikokoinen satama', 'Suursatama'][p.size]
  const price = fuelPrice(state, portId)
  const hasYard = sellsNewShips(portId) || usedListings(state, portId).length > 0
  const goods = (ids: string[]) => ids.map((id) => getCargo(id).name.toLowerCase()).join(', ') || 'sekalaista rahtia'

  return (
    <div>
      <div className="panel-head">
        <h2>{p.name}</h2>
        <button className="close" onClick={onClose} aria-label="Sulje">
          ×
        </button>
      </div>
      <div className="muted">
        {p.country} · {sizeLabel}
        {p.id === state.homePortId && ' · Kotisatama'}
      </div>
      <dl className="facts">
        <dt>Polttoaine</dt>
        <dd>
          {fmtMoney(price)} / t{' '}
          {{ cheap: <span className="pos">(edullinen)</span>, dear: <span className="neg">(kallis)</span>, normal: <span className="muted">(keskitasoa)</span> }[fuelPriceLevel(state, portId)]}
          {BUNKER_HUBS.has(portId) && <span className="muted"> · tankkaussatama</span>}
        </dd>
        {t && (
          <>
            <dt>Satamamaksu</dt>
            <dd>{fmtMoney(harbourFee(p.id, t, state))}</dd>
          </>
        )}
        <dt>Vienti</dt>
        <dd>{goods(mainExports(portId))}</dd>
        <dt>Tuonti</dt>
        <dd>{goods(mainImports(portId))}</dd>
        <dt>Maine</dt>
        <dd>
          {Math.round(reputation(state, p.region))} <span className="muted">({reputationLabel(reputation(state, p.region))}, {p.region})</span>
        </dd>
        <dt>Palvelut</dt>
        <dd>{[sellsNewShips(portId) && 'uudet laivat', hasYard && 'käytetyt laivat', canRepairAt(portId) && 'korjaustelakka'].filter(Boolean).join(', ') || '–'}</dd>
      </dl>

      <OfficeRow state={state} portId={portId} onOffice={props.onOffice} />

      {portOnStrike(state, portId) && <div className="news">📰 Satamatyöläiset ovat lakossa tämän kuun: ei uusia rahteja, ja satamamaksut ovat kaksinkertaiset.</div>}

      {here.length > 0 && ship && t && (
        <div className="ship-in-port">
          <PixelArt src={shipArt(ship.typeId)} className="box-art" alt={getShipType(ship.typeId).name} />
          {here.length > 1 ? (
            <label>
              Laiva
              <select value={ship.id} onChange={(e) => setPickedShip(e.target.value)}>
                {here.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({getShipType(s.typeId).name})
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <div>
              <span className="ship-name">{ship.name}</span> <span className="muted">· {t.name}</span>
            </div>
          )}
          <div className="ship-stats">
            <span>Lastitila {fmtNum(t.capacity)} t</span>
            <span>
              Polttoaine {fmtNum(ship.fuel)}/{fmtNum(t.fuelCapacity)} t
            </span>
            <span className={ship.condition < 50 ? 'neg' : ''}>Kunto {Math.round(ship.condition)} %</span>
            <span>Arvo {fmtMoney(shipValue(ship, state.day))}</span>
            <span>Tulos {fmtMoney(Math.round(ship.profit ?? 0))}</span>
          </div>
          <CaptainInfo ship={ship} />
          {ship.orders && (
            <div className="status">
              <span className="badge auto">Automaatti</span>
              {ship.dockUntil === null ? (ship.orders.lineId ? 'Hoitaa linjasopimusta. Laiva lähtee itse, kun seuraava jakso alkaa.' : 'Etsii sopivaa rahtia. Laiva lähtee itse, kun kannattava rahti löytyy.') : 'Telakoitu automaattisesti.'}
            </div>
          )}
          {ship.dockUntil !== null ? (
            <div className="status docked">Telakalla, valmis {fmtDay(state, ship.dockUntil)}</div>
          ) : (
            <div className="btn-row">
              <button className="small" disabled={ship.fuel >= t.fuelCapacity} onClick={() => props.onRefuel(ship.id)}>
                Tankkaa ({fmtMoney(Math.round((t.fuelCapacity - ship.fuel) * price))})
              </button>
              {canRepairAt(portId) && repairQuote(ship, state.day).points > 0 && (
                <button className="small" onClick={() => props.onRepair(ship.id)}>
                  Korjaa ({repairQuote(ship, state.day).days} pv, {fmtMoney(repairQuote(ship, state.day).cost)})
                </button>
              )}
              <button className="small" disabled={state.ships.length < 2} onClick={() => props.onSell(ship.id)} title={state.ships.length < 2 ? 'Viimeistä laivaa ei voi myydä' : ''}>
                Myy ({fmtMoney(shipValue(ship, state.day))})
              </button>
              <button className="small" onClick={() => props.onOrders(ship.id)}>
                🤖 Automaattiohjaus…
              </button>
              <button className="small" onClick={() => props.onRename(ship.id)}>
                Nimeä uudelleen
              </button>
            </div>
          )}
          {ship.dockUntil === null && canRepairAt(portId) && <Upgrades ship={ship} money={state.money} onUpgrade={props.onUpgrade} />}
        </div>
      )}

      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'freight'} className={tab === 'freight' ? 'active' : ''} onClick={() => setTab('freight')}>
          Rahtimarkkina
        </button>
        <button role="tab" aria-selected={tab === 'yard'} className={tab === 'yard' ? 'active' : ''} onClick={() => setTab('yard')}>
          Laivakauppa
        </button>
        <button role="tab" aria-selected={tab === 'crew'} className={tab === 'crew' ? 'active' : ''} onClick={() => setTab('crew')}>
          Kapteenit
        </button>
      </div>

      {tab === 'freight' && <FreightTab {...props} ship={ship} />}
      {tab === 'yard' && <ShipyardTab state={state} portId={portId} onBuyNew={props.onBuyNew} onBuyUsed={props.onBuyUsed} />}
      {tab === 'crew' && <CaptainsTab state={state} portId={portId} ship={ship} onHire={props.onHire} />}
    </div>
  )
}

function OfficeRow({ state, portId, onOffice }: { state: GameState; portId: string; onOffice: PortActions['onOffice'] }) {
  const open = hasOffice(state, portId)
  return (
    <details className="more">
      <summary>{open ? '🏢 Oma konttori' : 'Avaa konttori…'}</summary>
      <p className="hint">
        Konttori tuo viikossa {OFFICE_OFFERS} rahtitarjousta lisää ja {Math.round(OFFICE_FEE_DISCOUNT * 100)} % alennuksen satamamaksusta. Kulut {fmtMoney(officeMonthly(portId))} kuukaudessa.
      </p>
      <button className="small" disabled={!open && state.money < officePrice(portId)} onClick={() => onOffice(portId, !open)}>
        {open ? 'Sulje konttori' : `Avaa konttori (${fmtMoney(officePrice(portId))})`}
      </button>
    </details>
  )
}

function Upgrades({ ship, money, onUpgrade }: { ship: OwnedShip; money: number; onUpgrade: PortActions['onUpgrade'] }) {
  return (
    <details className="more">
      <summary>Parannukset{ship.upgrades?.length ? ` (${ship.upgrades.length}/${UPGRADES.length})` : '…'}</summary>
      {UPGRADES.map((u) => (
        <div key={u.id} className="upgrade">
          <div>
            <strong>{u.name}</strong>
            <div className="muted">{u.detail}</div>
          </div>
          {hasUpgrade(ship, u.id) ? (
            <span className="pos">Asennettu</span>
          ) : (
            <button className="small" disabled={money < upgradePrice(ship, u)} onClick={() => onUpgrade(ship.id, u.id)}>
              {fmtMoney(upgradePrice(ship, u))}
            </button>
          )}
        </div>
      ))}
      <p className="hint">Asennus kestää {UPGRADE_DAYS} päivää. Parannus ei nosta laivan myyntihintaa.</p>
    </details>
  )
}

function FreightTab({ state, portId, ship, onChooseOffer, onChooseEmpty, onPreview }: Props & { ship: GameState['ships'][number] | null }) {
  const t = ship ? typeOf(ship) : null
  const [emptyTo, setEmptyTo] = useState('')
  const dateOf = (day: number) => fmtDay(state, day)
  // Offers this ship can take first, then the rest; each group by pay.
  const region = getPort(portId).region
  // Cargo of own line contracts comes first.
  const offers = [...lineLoads(state, portId, t), ...portOffers(state, portId)]
    .map((o) => ({ o, why: ship && t ? offerFits(ship, t, o) : 'Ei laivaa' }))
    .sort((a, b) => Number(!!a.why) - Number(!!b.why))

  return (
    <>
      <p className="hint">Uudet tarjoukset {dateOf(nextMarketDay(state.day))}.</p>
      {!ship && <p className="hint">Sinulla ei ole laivaa täällä. Voit silti katsoa, mitä rahteja satamassa on tarjolla.</p>}
      <ul className="offers">
        {offers.map(({ o, why }) => {
          const cargo = getCargo(o.cargoId)
          const nm = routeFor(portId, o.to, t).nm
          const drop = o.lineId ? 0 : priceDrop(state, region, cargo.cargoClass)
          const rival = o.lineId ? null : rivalPressure(state, region, cargo.cargoClass)
          return (
            <li key={o.id} className={`offer${o.express ? ' express' : ''}${o.lineId ? ' line' : ''}${why ? ' no-fit' : ''}`} onMouseEnter={() => onPreview(o.to, ship?.id)} onMouseLeave={() => onPreview(null)}>
              <div className="offer-top">
                <span className="offer-cargo">
                  {o.lineId && <span className="badge auto">{o.id.endsWith(':extra') ? 'Lisäerä' : 'Linja'}</span>}
                  {o.express && <span className="badge express">Express</span>}
                  {cargo.name} · {fmtNum(o.tonnes)} t
                </span>
                <span className="offer-pay">{fmtMoney(o.pay)}</span>
              </div>
              <div className="offer-mid">
                → <strong>{getPort(o.to).name}</strong> · {fmtNum(nm)} mpk · perillä viimeistään {dateOf(o.deadlineDay)}
              </div>
              {drop >= 5 && <div className="offer-mid neg">Hinta −{drop} %, koska olet hakenut alueelta paljon tällaista lastia</div>}
              {rival && rival.drop >= 0.03 && (
                <div className="offer-mid">
                  {rival.name} painaa hintaa −{Math.round(rival.drop * 100)} %
                </div>
              )}
              <div className="offer-mid">Sopimussakko {fmtMoney(penaltyPerDay(o))} / myöhästetty päivä</div>
              {ship && (
                <div className="offer-actions">
                  {why ? (
                    <span className="why">{why}</span>
                  ) : (
                    <button className="primary small" onClick={() => onChooseOffer(ship.id, o)}>
                      Ota rahti…
                    </button>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ul>

      {ship && t && ship.dockUntil === null && (
        <>
          <h3>Lähde ilman lastia</h3>
          <div className="row">
            <select
              value={emptyTo}
              onChange={(e) => {
                setEmptyTo(e.target.value)
                onPreview(e.target.value || null, ship.id)
              }}
            >
              <option value="">Valitse satama…</option>
              {openPorts(state.day).filter((x) => x.id !== portId)
                .sort((a, b) => a.name.localeCompare(b.name, 'fi'))
                .map((x) => {
                  const nm = routeFor(portId, x.id, t).nm
                  const ok = inRange(t, nm, ship.condition)
                  return (
                    <option key={x.id} value={x.id} disabled={!ok}>
                      {x.name} ({fmtNum(nm)} mpk){ok ? '' : ' – liian kaukana'}
                    </option>
                  )
                })}
            </select>
            <button disabled={!emptyTo} onClick={() => onChooseEmpty(ship.id, emptyTo)}>
              Suunnittele…
            </button>
          </div>
        </>
      )}
    </>
  )
}
