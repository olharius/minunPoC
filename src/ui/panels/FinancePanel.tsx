import { useState } from 'react'
import { getPort } from '../../data/ports'
import { creditAvailable, creditLimit, loanRate, monthlyInterest } from '../../game/bank'
import { fleetValue } from '../../game/fleet'
import { fmtCost, fmtMoney } from '../../game/format'
import type { GameState } from '../../game/types'
import { saturatedMarkets } from '../../game/saturation'
import { CLASS_LABEL } from '../labels'
import { ledgerCosts } from '../../game/yearReview'

interface Props {
  state: GameState
  onBorrow: (amount: number) => void
  onRepay: (amount: number) => void
  onShowYear: (year: number) => void
}

const STEPS = [500_000, 2_000_000, 10_000_000]

export function FinancePanel({ state, onBorrow, onRepay, onShowYear }: Props) {
  const l = state.ledger
  const costs = ledgerCosts(l)
  const fleet = fleetValue(state)
  const avail = creditAvailable(state)
  const [allRoutes, setAllRoutes] = useState(false)
  const routes = Object.entries(state.routeStats).sort(([, a], [, b]) => b.profit / b.trips - a.profit / a.trips)
  const markets = saturatedMarkets(state).slice(0, 8)
  const short = (n: number) => (n >= 1e6 ? `${n / 1e6} M` : `${n / 1000} k`)

  return (
    <div>
      <h3>Tase</h3>
      <dl className="facts money">
        <dt>Kassa</dt>
        <dd className={state.money < 0 ? 'neg' : ''}>{fmtMoney(state.money)}</dd>
        <dt>Laivaston arvo</dt>
        <dd>{fmtMoney(fleet)}</dd>
        <dt>Laina</dt>
        <dd>{fmtCost(state.loan)}</dd>
        <dt className="total">Nettovarallisuus</dt>
        <dd className="total">{fmtMoney(state.money + fleet - state.loan)}</dd>
      </dl>

      <h3>Pankki</h3>
      <dl className="facts money">
        <dt>Luottoraja</dt>
        <dd>{fmtMoney(creditLimit(state))}</dd>
        <dt>Lainavaraa jäljellä</dt>
        <dd>{fmtMoney(avail)}</dd>
        <dt>Korko</dt>
        <dd>
          {Math.round(loanRate(state) * 100)} % / v ({fmtMoney(monthlyInterest(state))} / kk)
        </dd>
      </dl>
      <p className="hint">Luottoraja on 60 % laivaston arvosta + 500 000 $. Jos kassa on kuun lopussa miinuksella, pankki kattaa vajeen lainalla. Jos lainavara ei riitä, varustamo menee konkurssiin.</p>
      <div className="btn-row">
        {STEPS.map((a) => (
          <button key={`b${a}`} className="small" disabled={a > avail} onClick={() => onBorrow(a)}>
            Lainaa {short(a)}
          </button>
        ))}
        <button className="small" disabled={avail <= 0} onClick={() => onBorrow(avail)}>
          Lainaa kaikki ({fmtMoney(avail)})
        </button>
      </div>
      <div className="btn-row">
        {STEPS.map((a) => (
          <button key={`r${a}`} className="small" disabled={state.loan <= 0 || state.money <= 0} onClick={() => onRepay(a)}>
            Lyhennä {short(a)}
          </button>
        ))}
        <button className="small" disabled={state.loan <= 0 || state.money <= 0} onClick={() => onRepay(state.loan)}>
          Maksa kaikki
        </button>
      </div>

      <h3>Markkinatilanne</h3>
      {markets.length === 0 ? (
        <p className="hint">Oma laivastosi ei paina rahtien hintoja millään alueella.</p>
      ) : (
        <>
          <dl className="facts money">
            {markets.map((m) => (
              <div key={`${m.region}-${m.cargoClass}`} style={{ display: 'contents' }}>
                <dt>
                  {m.region}: {CLASS_LABEL[m.cargoClass].toLowerCase()}
                </dt>
                <dd className="neg nowrap">−{m.drop} %</dd>
              </div>
            ))}
          </dl>
          <p className="hint">Olet hakenut näiltä alueilta paljon lastia, joten hinnat ovat laskeneet. Ne palautuvat vähitellen, kun haet lastia muualta.</p>
        </>
      )}

      <h3>Tuloslaskelma (koko peli)</h3>
      <dl className="facts money">
        <dt>Rahtitulot</dt>
        <dd className="pos">{fmtMoney(l.revenue)}</dd>
        <dt>Polttoaine</dt>
        <dd>{fmtCost(l.fuel)}</dd>
        <dt>Satamamaksut</dt>
        <dd>{fmtCost(l.harbour)}</dd>
        <dt>Kanavamaksut</dt>
        <dd>{fmtCost(l.canal)}</dd>
        <dt>Miehistö ja vakuutus</dt>
        <dd>{fmtCost(l.running)}</dd>
        <dt>Korjaukset</dt>
        <dd>{fmtCost(l.repairs)}</dd>
        <dt>Korot</dt>
        <dd>{fmtCost(l.interest)}</dd>
        <dt>Välikohtaukset merellä</dt>
        <dd>{fmtCost(l.incidents)}</dd>
        <dt>Sopimussakot</dt>
        <dd>{fmtCost(l.penalties ?? 0)}</dd>
        <dt>Palkinnot ja bonukset</dt>
        <dd className="pos">{fmtMoney(l.awards)}</dd>
        <dt className="total">Tulos</dt>
        <dd className={`total ${l.revenue + l.awards - costs < 0 ? 'neg' : 'pos'}`}>{fmtMoney(l.revenue + l.awards - costs)}</dd>
      </dl>

      {routes.length > 0 && (
        <>
          <h3>Reittien tulos</h3>
          <table className="years">
            <thead>
              <tr>
                <th>Reitti</th>
                <th>Matkoja</th>
                <th>Tulos / matka</th>
              </tr>
            </thead>
            <tbody>
              {(allRoutes ? routes : routes.slice(0, 6)).map(([key, r]) => {
                const [from, to] = key.split('|')
                return (
                  <tr key={key}>
                    <td>
                      {getPort(from).name} → {getPort(to).name}
                    </td>
                    <td>{r.trips}</td>
                    <td className={r.profit < 0 ? 'neg' : 'pos'}>{fmtMoney(Math.round(r.profit / r.trips))}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {routes.length > 6 && (
            <button className="link" onClick={() => setAllRoutes(!allRoutes)}>
              {allRoutes ? 'Näytä vähemmän' : `Näytä kaikki ${routes.length} reittiä`}
            </button>
          )}
          <p className="hint">Tulos on rahdit vähennettynä polttoaineella, satama- ja kanavamaksuilla sekä päiväkuluilla. Laivojen tulokset näet Laivasto-välilehdeltä, kun järjestät ne tuoton mukaan.</p>
        </>
      )}

      {state.yearReports.length > 0 && (
        <>
          <h3>Vuodet</h3>
          <table className="years">
            <thead>
              <tr>
                <th>Vuosi</th>
                <th>Tulos</th>
                <th>Yhtiön arvo</th>
              </tr>
            </thead>
            <tbody>
              {[...state.yearReports].reverse().map((r) => (
                <tr key={r.year}>
                  <td>
                    <button className="link" onClick={() => onShowYear(r.year)}>
                      {r.year}
                    </button>
                  </td>
                  <td className={r.revenue - r.costs < 0 ? 'neg' : 'pos'}>{fmtMoney(r.revenue - r.costs)}</td>
                  <td>{fmtMoney(r.netWorthEnd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  )
}
