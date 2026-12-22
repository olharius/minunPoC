import { getPort, PORTS } from '../../data/ports'
import { fmtDay, fmtMoney, fmtNum } from '../../game/format'
import { cancelFee, lineBlocked, lineOffers, lineText, periodEnd, periodPay } from '../../game/lines'
import { officeMonthly } from '../../game/offices'
import { reputation, reputationLabel } from '../../game/reputation'
import type { GameState } from '../../game/types'

const REGIONS = [...new Set(PORTS.map((p) => p.region))]

interface Props {
  state: GameState
  onAccept: (offerId: string) => void
  onCancel: (lineId: string) => void
  onSelectPort: (portId: string) => void
}

/** Line contracts, reputation by region and own offices. */
export function ContractsPanel({ state, onAccept, onCancel, onSelectPort }: Props) {
  const offers = lineOffers(state)
  const offices = Object.keys(state.offices)
  return (
    <div>
      <h3>Voimassa olevat linjasopimukset</h3>
      {state.lines.length === 0 && (
        <p className="hint">Ei sopimuksia. Linjasopimuksessa asiakas maksaa saman hinnan kuukaudesta toiseen, mutta vajaasta kuukaudesta tulee sakko.</p>
      )}
      <ul className="offers">
        {state.lines.map((l) => {
          const auto = state.ships.filter((s) => s.orders?.lineId === l.id).length
          return (
            <li key={l.id} className="offer">
              <div className="offer-top">
                <span>{l.customer}</span>
                <span className="offer-pay">{fmtMoney(periodPay(l))}/kk</span>
              </div>
              <div className="offer-mid">{lineText(l)}</div>
              <div className="progress" aria-hidden="true">
                <div style={{ width: `${Math.min(100, (l.loaded / l.tonnes) * 100)}%` }} />
              </div>
              <div className="offer-mid">
                Lastattu {fmtNum(l.loaded)} / {fmtNum(l.tonnes)} t · jakso päättyy {fmtDay(state, periodEnd(l))}
              </div>
              <div className="offer-mid">
                Jakso {l.done + 1}/{l.periods}
                {l.missed > 0 && <span className="neg"> · vajaita {l.missed}</span>} · {auto ? `${auto} laivaa automaatilla` : 'ei omaa laivaa automaatilla'}
              </div>
              {l.extra && (
                <div className="offer-mid extra">
                  Lisäerä {fmtNum(l.extra.tonnes)} t, {fmtMoney(l.extra.tonnes * l.extra.payPerTonne)}, viimeistään {fmtDay(state, l.extra.untilDay)}
                </div>
              )}
              <div className="offer-actions">
                <button className="small" onClick={() => onSelectPort(l.from)}>
                  Avaa {getPort(l.from).name}
                </button>
                <button className="small" onClick={() => onCancel(l.id)}>
                  Irtisano ({fmtMoney(cancelFee(l))})
                </button>
              </div>
            </li>
          )
        })}
      </ul>
      {state.lines.length > 0 && <p className="hint">Lastaa sopimuksen lasti lähtösatamassa, tai anna laivalle automaattiohjauksessa tehtäväksi tämä linja.</p>}

      <h3>Tarjolla tässä kuussa</h3>
      {offers.length === 0 && <p className="hint">Kaikki tämän kuun sopimukset on jaettu.</p>}
      <ul className="offers">
        {offers.map((o) => {
          const why = lineBlocked(state, o)
          return (
            <li key={o.id} className={`offer${why ? ' no-fit' : ''}`}>
              <div className="offer-top">
                <span>
                  {o.renewal && <span className="badge auto">Jatko</span>}
                  {o.customer}
                </span>
                <span className="offer-pay">{fmtMoney(periodPay(o))}/kk</span>
              </div>
              <div className="offer-mid">{lineText(o)}</div>
              <div className="offer-mid">
                {o.periods} kk · yhteensä {fmtMoney(periodPay(o) * o.periods)}
              </div>
              <div className="offer-actions">
                {why ? (
                  <span className="why">{why}</span>
                ) : (
                  <button className="primary small" onClick={() => onAccept(o.id)}>
                    Solmi sopimus
                  </button>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      <p className="hint">Ensimmäinen jakso alkaa 15 päivän päästä sopimuksesta. Kuun puolivälissä kilpailija vie yleensä yhden sopimuksista.</p>

      <h3>Maine</h3>
      <dl className="facts reputation">
        {REGIONS.map((r) => {
          const v = Math.round(reputation(state, r))
          return (
            <div key={r} style={{ display: 'contents' }}>
              <dt>{r}</dt>
              <dd>
                <div className="progress" aria-hidden="true">
                  <div style={{ width: `${v}%` }} />
                </div>
                <span title={reputationLabel(v)}>{v}</span>
              </dd>
            </div>
          )
        })}
      </dl>
      <p className="hint">Maine nousee, kun viet alueelta lähtevän lastin perille ajallaan. Hyvä maine tuo parempaa hintaa, lisää tarjouksia ja isompia sopimuksia.</p>

      <h3>Konttorit</h3>
      {offices.length === 0 ? (
        <p className="hint">Ei konttoreita. Voit avata konttorin sataman näkymästä.</p>
      ) : (
        <ul className="plain">
          {offices.map((id) => (
            <li key={id}>
              <button className="link" onClick={() => onSelectPort(id)}>
                {getPort(id).name}
              </button>{' '}
              ({fmtMoney(officeMonthly(id))}/kk)
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
