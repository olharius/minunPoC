import type { CargoClass } from '../data/shipTypes'

export const CLASS_LABEL: Record<CargoClass, string> = {
  general: 'Yleisrahti ja kontit',
  container: 'Kontit',
  bulk: 'Irtolasti',
  liquid: 'Nestemäinen lasti',
}
