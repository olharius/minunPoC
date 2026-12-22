import { geoNaturalEarth1 } from 'd3-geo'

/** Map size in map units; the SVG view box moves inside this. */
export const MAP_W = 1000
export const MAP_H = 520

export const projection = geoNaturalEarth1().fitExtent(
  [
    [6, 6],
    [MAP_W - 6, MAP_H - 6],
  ],
  { type: 'Sphere' },
)
