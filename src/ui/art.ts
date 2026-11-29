// Pixel-art pictures made in ComfyUI and processed with scripts/art/process.py.
// Files live in public/art/<folder>/<id>.png. Add an id here when its picture lands;
// anything not listed simply shows no picture.

const SHIPS = new Set(['coaster', 'feeder'])
const EVENTS = new Set(['storm'])

const url = (folder: string, id: string) => `${import.meta.env.BASE_URL}art/${folder}/${id}.png`

export function shipArt(typeId: string): string | null {
  return SHIPS.has(typeId) ? url('ships', typeId) : null
}

export function eventArt(kind: string): string | null {
  return EVENTS.has(kind) ? url('events', kind) : null
}
