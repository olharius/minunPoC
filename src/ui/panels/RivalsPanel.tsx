import { getPort } from '../../data/ports'
import { rivalProfile } from '../../data/rivals'
import { getShipType } from '../../data/shipTypes'
import { builtYear } from '../../game/aging'
import { fmtDay, fmtMoney } from '../../game/format'
import { BIDS, bidPrice, ranking } from '../../game/rivals'
import type { GameState } from '../../game/types'
import { CLASS_LABEL } from '../labels'

interface Props {
  state: GameState
  onBid: (auctionId: string, bid: number) => void
}

/** Companies by worth and the ships of those in trouble. */
export function RivalsPanel({ state, onBid }: Props) {
  return (
    <div>
      <h3>Sijoituslista</h3>
      <ol className="ranking">
        {ranking(state).map((r, i) => {
          const p = r.id ? rivalProfile(r.id) : null
          return (
            <li key={r.id ?? 'own'} className={p ? '' : 'own'}>
              <div className="offer-top">
                <span>
                  {i + 1}. {p && <span className="rival-dot" style={{ background: p.color }} />}
                  {r.name}
                </span>
                <span>{fmtMoney(r.worth)}</span>
              </div>
              <div className="offer-mid">
                {r.fleet} {r.fleet === 1 ? 'laiva' : 'laivaa'}
                {p && ` · ${p.home} · ${CLASS_LABEL[p.cargoClass].toLowerCase()}`}
              </div>
              {p && <div className="offer-mid">{p.character}</div>}
            </li>
          )
        })}
      </ol>
      <p className="hint">Kilpailijat vievät rahteja satamista ja painavat hintoja kotialueellaan. Osa niiden laivoista näkyy kartalla yhtiön värissä.</p>

      <h3>Huutokaupat</h3>
      {state.auctions.length === 0 ? (
        <p className="hint">Ei käynnissä olevia huutokauppoja. Kun kilpailija joutuu vaikeuksiin, sen laivoja tulee tänne myyntiin.</p>
      ) : (
        <ul className="offers">
          {state.auctions.map((a) => (
            <li key={a.id} className="offer">
              <div className="offer-top">
                <span>{a.name}</span>
                <span>noin {fmtMoney(a.value)}</span>
              </div>
              <div className="offer-mid">
                {getShipType(a.typeId).name} · kunto {a.condition} % · rakennettu {builtYear(a)}
              </div>
              <div className="offer-mid">
                Myyjä {rivalProfile(a.sellerId).name} · {getPort(a.portId).name} · {fmtDay(state, a.untilDay)} asti
              </div>
              <div className="btn-row">
                {BIDS.map((b, i) => (
                  <button key={b.label} className="small" disabled={bidPrice(a, i) > state.money} onClick={() => onBid(a.id, i)}>
                    {b.label}: {fmtMoney(bidPrice(a, i))}
                    <small>voitto {Math.round(b.chance * 100)} %</small>
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
      {state.auctions.length > 0 && <p className="hint">Voit tehdä jokaisesta laivasta yhden suljetun tarjouksen. Maksat vain, jos voitat.</p>}
    </div>
  )
}
