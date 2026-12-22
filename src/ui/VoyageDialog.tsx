import { getCanal } from '../data/canals'
import { getPort } from '../data/ports'
import { useState } from 'react'
import { PACES, penaltyPerDay, voyageEstimate, type Pace } from '../game/economy'
import { fmtCost, fmtDay, fmtMoney, fmtNum } from '../game/format'
import { getCargo } from '../game/market'
import { NEGOTIATED_DAYS, NEGOTIATED_PAY, negotiationOdds } from '../game/negotiation'
import { LOADING_DAYS, tonnesOf, topUps } from '../game/topups'
import { typeOf } from '../game/upgrades'
import type { Contract, GameState } from '../game/types'

interface Props {
  state: GameState
  shipId: string
  to: string
  contract: Contract | null
  onConfirm: (pace: Pace, extras: Contract[]) => void
  onNegotiate: (ask: 'pay' | 'time') => void
  onCancel: () => void
}

export function VoyageDialog({ state, shipId, to, contract, onConfirm, onNegotiate, onCancel }: Props) {
  const ship = state.ships.find((s) => s.id === shipId)!
  const t = typeOf(ship)
  const capacity = t.fuelCapacity
  const [picked, setPicked] = useState<string[]>([])
  // Lots offered for the room that the main cargo leaves.
  const free = t.capacity - (contract?.tonnes ?? 0)
  const lots = contract && ship.portId ? topUps(state, ship.portId, to, t, free) : []
  const extras = lots.filter((c) => picked.includes(c.id))
  const room = free - tonnesOf(extras)
  const canBargain = contract && !contract.lineId && !state.negotiated[contract.id]
  const odds = ship.portId ? negotiationOdds(state, ship.portId) : null
  const options = PACES.map((p) => ({ pace: p, ...voyageEstimate(state, shipId, to, contract, p.id, extras) }))
  const [pace, setPace] = useState<Pace>('normal')
  const { plan, burned, arrivalDay, late, revenue, payBonus, penalty, profit } = options.find((o) => o.pace.id === pace)!
  const dateOf = (day: number) => fmtDay(state, day)
  const cashNeeded = plan.fuelCost + plan.canalTolls

  return (
    <div className="modal-back" onClick={onCancel}>
      <div className="modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <h2>
          {getPort(plan.from).name} → {getPort(to).name}
        </h2>
        <p className="muted">
          {contract?.express && <span className="badge express">Express</span>}
          {ship.name} · {contract ? `${fmtNum(contract.tonnes)} t ${getCargo(contract.cargoId).name.toLowerCase()}` : 'ilman lastia'}
        </p>
        <div className="pace-picker" role="radiogroup" aria-label="Nopeus">
          {options.map((o) => {
            const tooFar = o.plan.fuelNeeded > capacity
            return (
              <button
                key={o.pace.id}
                role="radio"
                aria-checked={pace === o.pace.id}
                className={pace === o.pace.id ? 'active' : ''}
                disabled={tooFar}
                title={o.pace.detail}
                onClick={() => setPace(o.pace.id)}
              >
                <strong>{o.pace.label}</strong>
                <span>{tooFar ? 'polttoaine ei riitä' : `${o.arrivalDay - state.day} pv`}</span>
                {!tooFar && <span className={o.late > 0 ? 'neg' : o.profit < 0 ? 'neg' : 'pos'}>{fmtMoney(o.profit)}</span>}
              </button>
            )
          })}
        </div>
        <p className="hint">{PACES.find((p) => p.id === pace)!.detail}</p>
        <dl className="facts">
          <dt>Matka</dt>
          <dd>{fmtNum(plan.nm)} meripeninkulmaa</dd>
          <dt>Kesto</dt>
          <dd>
            {arrivalDay - state.day} päivää, perillä {dateOf(arrivalDay)}
          </dd>
          {plan.canals.length > 0 && (
            <>
              <dt>Reitti</dt>
              <dd>{plan.canals.map((c) => getCanal(c)?.name ?? c).join(', ')}</dd>
            </>
          )}
          {contract && (
            <>
              <dt>Määräaika</dt>
              <dd className={late > 0 ? 'neg' : ''}>
                {dateOf(contract.deadlineDay)}
                {late > 0 ? ` (myöhässä ${late} pv)` : ` (pelivaraa ${-late} pv)`}
              </dd>
              <dt>Sopimussakko</dt>
              <dd>{fmtMoney(penaltyPerDay(contract))} / myöhästetty päivä</dd>
            </>
          )}
        </dl>

        {canBargain && odds && (
          <>
            <h3>Neuvottele</h3>
            <div className="btn-row">
              <button className="small" onClick={() => onNegotiate('pay')}>
                Pyydä {Math.round((NEGOTIATED_PAY - 1) * 100)} % parempi hinta
              </button>
              <button className="small" onClick={() => onNegotiate('time')}>
                Pyydä {NEGOTIATED_DAYS} päivää lisäaikaa
              </button>
            </div>
            <p className="hint">
              Voit pyytää yhden kerran. Asiakas suostuu {Math.round(odds.yes * 100)} % todennäköisyydellä ja vetäytyy {Math.round(odds.lost * 100)} % todennäköisyydellä.
            </p>
          </>
        )}
        {contract && state.negotiated[contract.id] && (
          <p className="hint">{state.negotiated[contract.id] === 'no' ? 'Asiakas piti kiinni alkuperäisistä ehdoista.' : 'Neuvottelu onnistui, ja uudet ehdot ovat voimassa.'}</p>
        )}

        {lots.length > 0 && (
          <>
            <h3>Täydennyslastit</h3>
            {lots.map((c) => {
              const on = picked.includes(c.id)
              return (
                <label key={c.id} className="check">
                  <input type="checkbox" checked={on} disabled={!on && c.tonnes > room} onChange={() => setPicked(on ? picked.filter((x) => x !== c.id) : [...picked, c.id])} />
                  <span>
                    {fmtNum(c.tonnes)} t {getCargo(c.cargoId).name.toLowerCase()}, {fmtMoney(c.pay)}, viimeistään {dateOf(c.deadlineDay)}
                  </span>
                </label>
              )
            })}
            <p className="hint">
              Jokainen erä vie {LOADING_DAYS} päivän lastausaikaa. Tilaa jäljellä {fmtNum(room)} t.
            </p>
          </>
        )}

        <h3>Arvio</h3>
        <dl className="facts money">
          {contract && (
            <>
              <dt>Rahtimaksu</dt>
              <dd className="pos">{fmtMoney(revenue)}</dd>
              {payBonus > 0 && (
                <>
                  <dt>Kapteenin kauppataito</dt>
                  <dd className="pos">{fmtMoney(payBonus)}</dd>
                </>
              )}
            </>
          )}
          <dt>Polttoaine (kulutus)</dt>
          <dd>{fmtCost(burned)}</dd>
          <dt>Miehistö ja vakuutus</dt>
          <dd>{fmtCost(plan.runningCost)}</dd>
          <dt>Satamamaksu ({getPort(to).name})</dt>
          <dd>{fmtCost(plan.harbourFee)}</dd>
          {plan.canalTolls > 0 && (
            <>
              <dt>Kanavamaksut</dt>
              <dd>{fmtCost(plan.canalTolls)}</dd>
            </>
          )}
          {penalty > 0 && (
            <>
              <dt>Sopimussakot</dt>
              <dd className="neg">{fmtCost(penalty)}</dd>
            </>
          )}
          <dt className="total">Tulos</dt>
          <dd className={`total ${profit < 0 ? 'neg' : 'pos'}`}>{fmtMoney(profit)}</dd>
        </dl>
        {contract && late <= 0 && late >= -3 && <p className="hint">Aikataulu on tiukka: myrsky tai konevika voi myöhästyttää toimitusta, ja jokainen myöhästetty päivä maksaa {fmtMoney(penaltyPerDay(contract))}.</p>}
        {plan.fuelToBuy > 0 && (
          <p className="hint">
            Laivaan tankataan ennen lähtöä {fmtNum(plan.fuelToBuy)} t polttoainetta ({fmtMoney(plan.fuelCost)}).
          </p>
        )}
        {cashNeeded > state.money && <p className="error">Kassa ei riitä polttoaineeseen ja kanavamaksuihin, mutta voit silti lähteä velaksi.</p>}
        <div className="row end">
          <button onClick={onCancel}>Peruuta</button>
          <button className="primary" onClick={() => onConfirm(pace, extras)} autoFocus>
            Lähde matkaan
          </button>
        </div>
      </div>
    </div>
  )
}

