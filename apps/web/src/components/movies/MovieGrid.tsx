// Rejilla de carteles que se adapta sola al ancho.
//
// auto-fill con un minimo de 140px: el navegador decide cuantas columnas caben
// en lugar de fijarlas por punto de ruptura. Un breakpoint equivocado deja
// huecos raros en tamanos intermedios; esto no.

import type { ReactNode } from 'react'

export function MovieGrid({ children }: { children: ReactNode }) {
  return (
    <div
      className="grid gap-4"
      style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))' }}
    >
      {children}
    </div>
  )
}
