import { useRef } from 'react'
import { rivalProfile } from '../data/rivals'
import { getRoute, pointAlong } from '../data/routes'
import type { Rival, RivalShip } from '../game/types'
import { projection } from './projection'
import { useFrame, type Clock } from './useClock'

interface Props {
  rivals: Rival[]
  /** CSS pixels per map unit. */
  k: number
  day: number
  clock: Clock
}

/** Competitors' ships: smaller, in the company colour, and not selectable. */
export function RivalShips({ rivals, k, day, clock }: Props) {
  return (
    <g pointerEvents="none">
      {rivals.flatMap((r) => {
        const p = rivalProfile(r.id)
        return r.ships.map((s) => <RivalShipMark key={s.id} ship={s} color={p.color} name={p.name} k={k} day={day} clock={clock} />)
      })}
    </g>
  )
}

function RivalShipMark({ ship, color, name, k, day, clock }: { ship: RivalShip; color: string; name: string; k: number; day: number; clock: Clock }) {
  const mark = useRef<SVGGElement>(null)
  useFrame(clock, day, (time) => {
    const route = getRoute(ship.from, ship.to)
    const t = Math.min(1, Math.max(0, (time - ship.departDay) / Math.max(1, ship.arriveDay - ship.departDay)))
    const at = (x: number) => projection(pointAlong(route, Math.min(1, Math.max(0, x)))) ?? [0, 0]
    const [x, y] = at(t)
    const size = 0.95 / k
    mark.current!.setAttribute('transform', `translate(${x},${y}) scale(${at(t + 0.02)[0] < at(t - 0.02)[0] ? -size : size},${size}) translate(-8,-6)`)
  })
  return (
    <g ref={mark} className="rival-ship">
      <title>{name}</title>
      <path d="M0 4 L16 4 L13.5 8 L2 8 Z" className="hull" fill={color} />
      <rect x="10" y="0" width="4" height="4" className="bridge" />
      <rect x="3" y="1.5" width="6" height="2.5" fill={color} />
    </g>
  )
}
