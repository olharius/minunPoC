import { geoGraticule10, geoPath } from 'd3-geo'
import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { feature } from 'topojson-client'
import type { GeometryCollection, Topology } from 'topojson-specification'
import landTopo from 'world-atlas/land-110m.json'
import { PORTS, type Port } from '../data/ports'
import type { Route } from '../data/routes'
import type { OwnedShip, Rival } from '../game/types'
import { dayOfDate, yearAt } from '../game/calendar'
import { portOpen } from '../game/timeline'
import { RivalShips } from './RivalShips'
import { SeaRoute, SeaShip } from './SeaShips'
import { MAP_H as H, MAP_W as W, projection } from './projection'
import type { Clock } from './useClock'

const path = geoPath(projection)
const topo = landTopo as unknown as Topology<{ land: GeometryCollection }>
const LAND_PATH = path(feature(topo, topo.objects.land)) ?? ''
const SPHERE_PATH = path({ type: 'Sphere' }) ?? ''
const GRATICULE_PATH = path(geoGraticule10()) ?? ''

function getPortSafe(id: string): Port {
  return PORTS.find((p) => p.id === id) ?? PORTS[0]
}

function project(p: Port): [number, number] {
  return projection([p.lon, p.lat]) ?? [0, 0]
}

interface View {
  x: number
  y: number
  w: number
}

/** Narrowest view when zoomed in, map units. */
const MIN_W = W / 10
/** How far from a port or ship a finger may land and still select it, CSS pixels. */
const TOUCH_REACH = 26

/** The middle of the pointers and, with two, the distance between them. */
interface Span {
  x: number
  y: number
  dist: number
}

interface Gesture {
  from: Span
  view: View
  moved: boolean
}

function spanOf(pointers: Map<number, { x: number; y: number }>): Span {
  const [a, b] = [...pointers.values()]
  return b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, dist: Math.hypot(a.x - b.x, a.y - b.y) } : { ...a, dist: 0 }
}

interface Props {
  ships: OwnedShip[]
  rivals: Rival[]
  /** Ports with an own office. */
  offices: Record<string, number>
  day: number
  /** Moves the ships between days without re-rendering the map. */
  clock: Clock
  homePortId: string
  selectedPortId: string | null
  selectedShipId: string | null
  /** A route to highlight, e.g. while choosing a destination. */
  preview: Route | null
  onSelectPort: (id: string | null) => void
  onSelectShip: (id: string) => void
}

function lineD(points: [number, number][]): string {
  return path({ type: 'LineString', coordinates: points }) ?? ''
}

export function WorldMap({ ships, rivals, offices, day, clock, homePortId, selectedPortId, selectedShipId, preview, onSelectPort, onSelectShip }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  // Fingers (or the mouse button) on the map now, in client coordinates.
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const gesture = useRef<Gesture | null>(null)
  // Container size in CSS pixels; the viewBox follows its aspect ratio so the map fills it.
  const [size, setSize] = useState({ w: 1000, h: 520 })
  const aspect = size.h / size.w
  const [view, setView] = useState<View | null>(null)
  const pendingPan = useRef<View | null>(null)
  const panFrame = useRef(0)
  useEffect(() => () => cancelAnimationFrame(panFrame.current), [])

  useEffect(() => {
    const el = wrapRef.current!
    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect
      if (width > 0 && height > 0) setSize({ w: width, h: height })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const clampView = (v: View, a = aspect): View => {
    const w = Math.min(W, Math.max(MIN_W, v.w))
    const h = w * a
    const x = Math.min(W - w, Math.max(0, v.x))
    const y = h >= H ? (H - h) / 2 : Math.min(H - h, Math.max(0, v.y))
    return { w, x, y }
  }

  const homeView = (a = aspect): View => {
    const w = Math.min(W, H / a)
    const [hx, hy] = project(getPortSafe(homePortId))
    return clampView({ w, x: hx - w / 2, y: hy - (w * a) / 2 }, a)
  }

  // Start (and re-fit on resize) around the home port.
  const v = view ? clampView(view) : homeView()
  const vh = v.w * aspect
  /** CSS pixels per map unit: sizes below are given in screen pixels. */
  const k = size.w / v.w

  const shipsByPort = useMemo(() => {
    const m = new Map<string, OwnedShip[]>()
    for (const s of ships) if (s.portId) m.set(s.portId, [...(m.get(s.portId) ?? []), s])
    return m
  }, [ships])

  const atSea = ships.filter((s) => s.voyage)

  const zoomAt = (factor: number, cx = v.x + v.w / 2, cy = v.y + vh / 2) => {
    const w = v.w / factor
    setView(clampView({ w, x: cx - ((cx - v.x) * w) / v.w, y: cy - ((cy - v.y) * w) / v.w }))
  }

  const toSvg = (clientX: number, clientY: number) => {
    const r = svgRef.current!.getBoundingClientRect()
    return [v.x + ((clientX - r.left) / r.width) * v.w, v.y + ((clientY - r.top) / r.height) * vh]
  }

  /** Begin a drag or a pinch from where the pointers and the map are now. */
  const startGesture = (moved: boolean) => {
    gesture.current = pointers.current.size ? { from: spanOf(pointers.current), view: pendingPan.current ?? v, moved } : null
  }

  const releasePointer = (id: number) => {
    pointers.current.delete(id)
    // Lifting one finger of a pinch goes on as a drag, never as a tap.
    startGesture(true)
  }

  /** Select what was clicked, or with a finger the nearest port or ship within reach. */
  const tap = (e: React.PointerEvent) => {
    const hit = (e.target as Element).closest<SVGGElement>('[data-port],[data-ship]')
    let best = hit && { port: hit.dataset.port, ship: hit.dataset.ship }
    if (e.pointerType !== 'mouse') {
      let nearest = TOUCH_REACH
      for (const el of svgRef.current!.querySelectorAll<SVGGElement>('[data-port],[data-ship]')) {
        const r = el.querySelector('.hit')!.getBoundingClientRect()
        const d = Math.hypot(r.left + r.width / 2 - e.clientX, r.top + r.height / 2 - e.clientY)
        if (d < nearest) {
          nearest = d
          best = { port: el.dataset.port, ship: el.dataset.ship }
        }
      }
    }
    if (best?.ship) onSelectShip(best.ship)
    else onSelectPort(best?.port ?? null)
  }

  const year = yearAt(day)
  const visiblePorts = useMemo(() => PORTS.filter((p) => portOpen(p, dayOfDate(year))), [year])

  // Greedy label placement: important ports first, skip labels that would overlap.
  const labelled = useMemo(() => {
    const prio = (p: Port) =>
      (p.id === selectedPortId ? 100 : 0) + (p.id === homePortId ? 50 : 0) + (shipsByPort.has(p.id) ? 20 : 0) + p.size
    const placed: [number, number, number, number][] = []
    const out = new Set<string>()
    for (const p of [...visiblePorts].sort((a, b) => prio(b) - prio(a))) {
      const [x, y] = project(p)
      const sx = x * k
      const sy = y * k
      const w = p.name.length * 6.6 + 6
      const box: [number, number, number, number] = [sx - w / 2, sy - 22, sx + w / 2, sy - 6]
      if (placed.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue
      placed.push(box)
      out.add(p.id)
    }
    return out
  }, [k, selectedPortId, homePortId, shipsByPort, visiblePorts])

  return (
    <div className="map-wrap" ref={wrapRef}>
      <svg
        ref={svgRef}
        className="world-map"
        viewBox={`${v.x} ${v.y} ${v.w} ${vh}`}
        onWheel={(e) => {
          const [cx, cy] = toSvg(e.clientX, e.clientY)
          zoomAt(e.deltaY < 0 ? 1.25 : 0.8, cx, cy)
        }}
        onPointerDown={(e) => {
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
          startGesture(pointers.current.size > 1)
        }}
        onPointerMove={(e) => {
          const p = pointers.current.get(e.pointerId)
          const g = gesture.current
          if (!p || !g) return
          // The mouse button was let go outside the map.
          if (!e.buttons) return releasePointer(e.pointerId)
          p.x = e.clientX
          p.y = e.clientY
          const now = spanOf(pointers.current)
          if (!g.moved) {
            if (Math.hypot(now.x - g.from.x, now.y - g.from.y) < 4) return
            g.moved = true
          }
          const svg = svgRef.current!
          if (!svg.hasPointerCapture(e.pointerId)) svg.setPointerCapture(e.pointerId)
          // The map point under the fingers' middle stays there while they move and spread.
          const r = svg.getBoundingClientRect()
          const w = Math.min(W, Math.max(MIN_W, now.dist && g.from.dist ? (g.view.w * g.from.dist) / now.dist : g.view.w))
          const at = (c: number, start: number, size: number) => (c - start) / size
          // At most one map update per screen frame, however often the pointer reports.
          pendingPan.current = clampView({
            w,
            x: g.view.x + at(g.from.x, r.left, r.width) * g.view.w - at(now.x, r.left, r.width) * w,
            y: g.view.y + (at(g.from.y, r.top, r.height) * g.view.w - at(now.y, r.top, r.height) * w) * aspect,
          })
          if (!panFrame.current)
            panFrame.current = requestAnimationFrame(() => {
              panFrame.current = 0
              if (pendingPan.current) setView(pendingPan.current)
              pendingPan.current = null
            })
        }}
        onPointerUp={(e) => {
          if (!pointers.current.has(e.pointerId)) return
          const moved = gesture.current?.moved ?? true
          releasePointer(e.pointerId)
          if (!moved) tap(e)
        }}
        onPointerCancel={(e) => releasePointer(e.pointerId)}
      >
        <BaseMap />

        <RivalShips rivals={rivals} k={k} day={day} clock={clock} />
        {atSea.map((ship) => (
          <SeaRoute key={ship.id} voyage={ship.voyage!} selected={ship.id === selectedShipId} k={k} day={day} clock={clock} />
        ))}
        {preview && <path d={lineD(preview.path)} className="route preview" pointerEvents="none" />}

        {visiblePorts.map((p) => {
          const [x, y] = project(p)
          const here = shipsByPort.get(p.id) ?? []
          const selected = p.id === selectedPortId
          const r = (2.5 + p.size * 1.2) / k
          const fs = 11 / k
          return (
            <g
              key={p.id}
              data-port={p.id}
              className={`port${selected ? ' selected' : ''}${p.id === homePortId ? ' home' : ''}${p.id in offices ? ' office' : ''}`}
              transform={`translate(${x},${y})`}
            >
              <circle r={Math.max(r * 1.8, 9 / k)} className="hit" />
              {selected && <circle r={r * 2.2} className="ring" />}
              <circle r={r} className="dot" />
              {labelled.has(p.id) && (
                <text y={-r - 3 / k} fontSize={fs} strokeWidth={3 / k} textAnchor="middle">
                  {p.name}
                </text>
              )}
              {here.length > 0 && <ShipMarker x={r + 3 / k} scale={1.3 / k} count={here.length} />}
            </g>
          )
        })}

        {atSea.map((ship) => (
          <SeaShip key={ship.id} ship={ship} selected={ship.id === selectedShipId} k={k} day={day} clock={clock} />
        ))}
      </svg>
      <div className="map-controls">
        <button onClick={() => zoomAt(1.5)} aria-label="Lähennä">
          +
        </button>
        <button onClick={() => zoomAt(1 / 1.5)} aria-label="Loitonna">
          −
        </button>
        <button onClick={() => setView(null)} aria-label="Kotisatamaan">
          ⤢
        </button>
      </div>
    </div>
  )
}

/** Pixels per map unit in the coast glow picture. Blurry when zoomed in, which suits a soft glow. */
const GLOW_SCALE = 2
let glowUrl: string | null = null

/** Draws the shallow-water glow around all coasts once and returns it as an image URL. */
async function makeGlow(): Promise<string | null> {
  if (glowUrl) return glowUrl
  const canvas = document.createElement('canvas')
  canvas.width = W * GLOW_SCALE
  canvas.height = H * GLOW_SCALE
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const color = getComputedStyle(document.documentElement).getPropertyValue('--shallow').trim() || '#5fa8c9'
  const land = new Path2D(LAND_PATH)
  ctx.scale(GLOW_SCALE, GLOW_SCALE)
  ctx.strokeStyle = ctx.fillStyle = ctx.shadowColor = color
  ctx.lineJoin = 'round'
  ctx.lineWidth = 3.6
  ctx.shadowBlur = 4 * GLOW_SCALE
  ctx.stroke(land)
  ctx.fill(land)
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok))
  if (!blob) return null
  glowUrl = URL.createObjectURL(blob)
  return glowUrl
}

/**
 * Ocean, grid lines and land. Drawn once and never re-rendered: it does not
 * depend on time, ships or zoom. The light "shallow water" edge along the coast
 * is a picture made once at start instead of an SVG blur filter, which the
 * browser had to recompute for the whole world on every frame of panning.
 */
const BaseMap = memo(function BaseMap() {
  const [glow, setGlow] = useState(glowUrl)
  useEffect(() => {
    if (!glow) makeGlow().then(setGlow, () => {})
  }, [glow])
  return (
    <g pointerEvents="none">
      <defs>
        <radialGradient id="ocean" cx="50%" cy="45%" r="70%">
          <stop offset="0%" stopColor="var(--ocean-light)" />
          <stop offset="100%" stopColor="var(--ocean-deep)" />
        </radialGradient>
        <linearGradient id="land" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--land-light)" />
          <stop offset="100%" stopColor="var(--land-dark)" />
        </linearGradient>
      </defs>
      <path d={SPHERE_PATH} fill="url(#ocean)" />
      <path d={GRATICULE_PATH} className="graticule" />
      {glow && <image href={glow} x={0} y={0} width={W} height={H} preserveAspectRatio="none" />}
      <path d={LAND_PATH} fill="url(#land)" className="land" />
      <path d={SPHERE_PATH} className="sphere-edge" />
    </g>
  )
})

function ShipMarker({ x, scale, count }: { x: number; scale: number; count: number }) {
  return (
    <g className="ship-marker" transform={`translate(${x},${-2 * scale}) scale(${scale})`}>
      {/* simple side-view hull + superstructure */}
      <path d="M0 4 L16 4 L13.5 8 L2 8 Z" className="hull" />
      <rect x="10" y="0" width="4" height="4" className="bridge" />
      <rect x="3" y="1.5" width="6" height="2.5" className="cargo" />
      {count > 1 && (
        <text x="19" y="8" fontSize="7" className="count">
          ×{count}
        </text>
      )}
    </g>
  )
}
