// How sea routes are stored in routes.json. Only the corner points are kept, as
// whole hundredths of a degree; the points in between are added when a route is
// first used. This keeps the download small.

export type LonLat = [number, number]

/** [nautical miles, canal ids separated by commas, encoded corner points] */
export type PackedRoute = [number, string, string]

const round = (n: number) => Math.round(n * 100) / 100

export function encodePath(corners: LonLat[]): string {
  return corners.map(([lon, lat]) => `${Math.round(lon * 100)},${Math.round(lat * 100)}`).join(' ')
}

export function decodePath(text: string): LonLat[] {
  const corners = text.split(' ').map((p) => p.split(',').map((n) => Number(n) / 100) as LonLat)
  return densify(corners).map(([lon, lat]) => [round(lon), round(lat)])
}

/**
 * Add points every ≤2°. The route builder checks that lines stay at sea in
 * lon/lat space, so the drawn line must follow lon/lat space too.
 */
export function densify(pts: LonLat[]): LonLat[] {
  const out: LonLat[] = [pts[0]]
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]
    const b: LonLat = [pts[i][0], pts[i][1]]
    // across the antimeridian: interpolate the short way round
    if (b[0] - a[0] > 180) b[0] -= 360
    else if (b[0] - a[0] < -180) b[0] += 360
    const n = Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) / 2)
    for (let s = 1; s <= n; s++) {
      let lon = a[0] + ((b[0] - a[0]) * s) / n
      if (lon > 180) lon -= 360
      if (lon < -180) lon += 360
      out.push([lon, a[1] + ((b[1] - a[1]) * s) / n])
    }
  }
  return out
}
