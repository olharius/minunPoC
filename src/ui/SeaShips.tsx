import { useRef } from 'react'
import { nextPointIndex, pointAlong, voyageRoute, type Route } from '../data/routes'
import type { OwnedShip, Voyage } from '../game/types'
import { activeHold, holdText, voyageProgress } from '../game/voyage'
import { projection } from './projection'
import { useFrame, type Clock } from './useClock'

// Ships at sea and their routes. Everything that moves is written straight to
// the SVG on each frame, so React renders these only when the day, the zoom or
// the selection changes. A large fleet stays smooth that way.

const project = (p: [number, number]) => projection(p) ?? [0, 0]
const xy = (p: [number, number]) => project(p).map((n) => n.toFixed(2)).join(',')

const tails = new WeakMap<Route, string[]>()

/** For each path point, the SVG path from that point to the port (without the leading command). */
function routeTails(route: Route): string[] {
  let out = tails.get(route)
  if (out) return out
  out = []
  let rest = ''
  for (let i = route.path.length - 1; i >= 0; i--) {
    const [lon, lat] = route.path[i]
    rest = xy([lon, lat]) + rest
    out[i] = rest
    if (i === 0) break
    const [prev, prevLat] = route.path[i - 1]
    if (Math.abs(lon - prev) <= 180) rest = `L${rest}`
    else {
      // Over the date line: end the line at one edge of the map and go on from the other.
      const edge = prev > 0 ? 180 : -180
      const span = 360 - Math.abs(lon - prev)
      const cut = prevLat + ((lat - prevLat) * (180 - Math.abs(prev))) / (span || 1)
      rest = `L${xy([edge * 0.9999, cut])}M${xy([-edge * 0.9999, cut])}L${rest}`
    }
  }
  tails.set(route, out)
  return out
}

/** The rest of the route from fraction t onwards. */
function remainingD(route: Route, t: number): string {
  const i = nextPointIndex(route, t)
  const from = pointAlong(route, t)
  // While crossing the date line, start from the next point instead of drawing across the map.
  const joined = Math.abs(from[0] - route.path[i][0]) <= 180
  return `M${joined ? `${xy(from)}L` : ''}${routeTails(route)[i]}`
}

/** The line is redrawn when the ship has moved this far, CSS pixels. The hull covers the difference. */
const LINE_STEP = 3

interface SeaRouteProps {
  voyage: Voyage
  selected: boolean
  /** CSS pixels per map unit. */
  k: number
  day: number
  clock: Clock
}

export function SeaRoute({ voyage, selected, k, day, clock }: SeaRouteProps) {
  const line = useRef<SVGPathElement>(null)
  const drawn = useRef<{ route: Route; x: number; y: number } | null>(null)
  useFrame(clock, day, (time) => {
    const route = voyageRoute(voyage)
    const t = voyageProgress(voyage, time)
    const [x, y] = project(pointAlong(route, t))
    const d = drawn.current
    if (d && d.route === route && Math.hypot(x - d.x, y - d.y) * k < LINE_STEP) return
    drawn.current = { route, x, y }
    line.current!.setAttribute('d', remainingD(route, t))
  })
  return <path ref={line} className={`route${selected ? ' selected' : ''}`} pointerEvents="none" />
}

const HOLD_ICON: Record<string, string> = { pirates: '☠', rescue: '🛟', ice: '🧊', loading: '📦' }

interface SeaShipProps {
  ship: OwnedShip
  selected: boolean
  /** CSS pixels per map unit. */
  k: number
  day: number
  clock: Clock
}

export function SeaShip({ ship, selected, k, day, clock }: SeaShipProps) {
  const place = useRef<SVGGElement>(null)
  const hull = useRef<SVGGElement>(null)
  const voyage = ship.voyage!
  // Holds begin and end at midnight, so the day is enough here.
  const hold = activeHold(voyage, day)

  useFrame(clock, day, (time) => {
    const route = voyageRoute(voyage)
    const t = voyageProgress(voyage, time)
    const [x, y] = project(pointAlong(route, t))
    const [ahead] = project(pointAlong(route, Math.min(1, t + 0.02)))
    const [behind] = project(pointAlong(route, Math.max(0, t - 0.02)))
    const size = 1.5 / k
    place.current!.setAttribute('transform', `translate(${x},${y})`)
    hull.current!.setAttribute('transform', `scale(${ahead < behind ? -size : size},${size}) translate(-8,-6)`)
  })

  return (
    <g ref={place} data-ship={ship.id} className={`sea-ship${selected ? ' selected' : ''}${hold ? ' held' : ''}`}>
      <circle r={12 / k} className="hit" />
      {selected && <circle r={11 / k} className="ring" />}
      <g ref={hull}>
        {!hold && <path d="M-6 7 Q-2 6 0 7.5" className="wake" />}
        <path d="M0 4 L16 4 L13.5 8 L2 8 Z" className="hull" />
        <rect x="10" y="0" width="4" height="4" className="bridge" />
        <rect x="3" y="1.5" width="6" height="2.5" className={voyage.contract ? 'cargo' : 'cargo empty'} />
      </g>
      {hold && (
        <g transform={`translate(0,${-14 / k}) scale(${1 / k})`} className="hold-badge">
          <title>{holdText(hold, day)}</title>
          <rect x={-17} y={-9} width={34} height={14} rx={7} />
          <text y={2} textAnchor="middle">
            {HOLD_ICON[hold.reason] ?? '🔧'} {Math.max(1, Math.ceil(hold.until - day))}
          </text>
        </g>
      )}
    </g>
  )
}
