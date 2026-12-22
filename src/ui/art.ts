// Pixel-art pictures made in ComfyUI and processed with scripts/art/process.py.
// Files live in public/art/<folder>/<id>.png. Add an id here when its picture lands;
// anything not listed simply shows no picture.

const SHIPS = new Set([
  'coaster',
  'mpp',
  'handysize',
  'panamax-bulk',
  'feeder',
  'panamax-container',
  'product-tanker',
  'aframax',
  'post-panamax-container',
  'supramax',
  'eco-coaster',
])
// tailwind.png exists too, for when the tailwind news gets a picture of its own.
const EVENTS = new Set(['storm', 'engine', 'pirates', 'rescue', 'ice', 'medical', 'rush'])

const url = (folder: string, id: string) => `${import.meta.env.BASE_URL}art/${folder}/${id}.png`

/** Start-screen backgrounds, wide (480×270) and tall (270×480). */
export const TITLE_ART = { wide: url('title', 'title-wide'), tall: url('title', 'title-tall') }

/** Newer ships borrow the picture of their closest relative until they get their own. */
const RELATIVE: Record<string, string> = { 'eco-feeder': 'feeder', 'eco-tanker': 'aframax', 'mega-container': 'post-panamax-container' }

export function shipArt(typeId: string): string | null {
  const id = SHIPS.has(typeId) ? typeId : RELATIVE[typeId]
  return id ? url('ships', id) : null
}

export function eventArt(kind: string): string | null {
  return EVENTS.has(kind) ? url('events', kind) : null
}
