import { getShipType, type ShipType } from '../../data/shipTypes'
import { availableShipTypes, openPorts } from '../../game/timeline'
import { ageCostFactor, builtYear, shipAge } from '../../game/aging'
import { creditAvailable } from '../../game/bank'
import { buildDays, sellsNewShips, usedListings } from '../../game/fleet'
import { fmtMoney, fmtNum } from '../../game/format'
import type { GameState } from '../../game/types'
import { CLASS_LABEL } from '../labels'
import { shipArt } from '../art'
import { PixelArt } from '../PixelArt'

interface Props {
  state: GameState
  portId: string
  onBuyNew: (portId: string, typeId: string) => void
  onBuyUsed: (listingId: string) => void
}

export function ShipyardTab({ state, portId, onBuyNew, onBuyUsed }: Props) {
  const used = usedListings(state, portId)
  const newHere = sellsNewShips(portId)
  const buyingPower = state.money + creditAvailable(state)
  const hubs = openPorts(state.day).filter((p) => sellsNewShips(p.id))
    .map((p) => p.name)
    .join(', ')

  return (
    <div>
      <p className="hint">
        Käytössäsi on {fmtMoney(state.money)} kassaa ja {fmtMoney(creditAvailable(state))} lainavaraa.
      </p>
      <h3>Käytetyt laivat</h3>
      {used.length === 0 ? (
        <p className="hint">Tässä satamassa ei ole myynnissä käytettyjä laivoja. Ne vaihtuvat kuukausittain keskikokoisissa ja suurissa satamissa.</p>
      ) : (
        <ul className="offers">
          {used.map((l) => {
            const t = getShipType(l.typeId)
            return (
              <li key={l.id} className="offer">
                <PixelArt src={shipArt(l.typeId)} className="offer-art" alt={t.name} />
                <div className="offer-top">
                  <span>{l.name}</span>
                  <span className="offer-pay">{fmtMoney(l.price)}</span>
                </div>
                <ShipSpecs t={t} condition={l.condition} builtDay={l.builtDay} day={state.day} />
                <div className="offer-actions">
                  <button className="primary small" disabled={l.price > buyingPower} onClick={() => onBuyUsed(l.id)}>
                    Osta…
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <h3>Uudet laivat</h3>
      {!newHere ? (
        <p className="hint">Uusia laivoja myydään suurissa satamissa: {hubs}.</p>
      ) : (
        <ul className="offers">
          {availableShipTypes(state.day).map((t) => (
            <li key={t.id} className="offer">
              <PixelArt src={shipArt(t.id)} className="offer-art" alt={t.name} />
              <div className="offer-top">
                <span>{t.name}</span>
                <span className="offer-pay">{fmtMoney(t.price)}</span>
              </div>
              <ShipSpecs t={t} />
              <div className="offer-mid">{t.description}</div>
              <div className="offer-mid">Rakennusaika {buildDays(t)} päivää</div>
              <div className="offer-actions">
                <button className="primary small" disabled={t.price > buyingPower} onClick={() => onBuyNew(portId, t.id)}>
                  Tilaa…
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="hint">Käytetyn laivan saat heti, ja uusi laiva valmistuu tähän satamaan rakennusajan kuluttua. Uusi laiva maksetaan tilattaessa. Laivat luovutetaan täällä, ja tankki on kolmanneksen täynnä.</p>
    </div>
  )
}

function ShipSpecs({ t, condition, builtDay, day = 0 }: { t: ShipType; condition?: number; builtDay?: number; day?: number }) {
  const dailyCost = Math.round(t.dailyCost * ageCostFactor(builtDay === undefined ? 0 : shipAge({ builtDay }, day)))
  return (
    <div className="offer-mid">
      {t.name} · {CLASS_LABEL[t.cargoClass]}
      <br />
      {fmtNum(t.capacity)} t · {t.speed} solmua · {fmtMoney(dailyCost)}/pv
      {condition !== undefined && <> · kunto {condition} %</>}
      {builtDay !== undefined && <> · rakennettu {builtYear({ builtDay })}</>}
    </div>
  )
}
