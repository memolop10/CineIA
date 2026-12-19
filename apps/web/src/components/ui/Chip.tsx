// Etiqueta pequena, sin accion: generos, ejemplos de busqueda, datos sueltos.
//
// NO es un boton aunque lo parezca. Si algo del chip tiene que ser pulsable,
// se envuelve en un <button> o un <Link>, para que el teclado y los lectores
// de pantalla sepan que lo es.

import type { ReactNode } from 'react'

export function Chip({ children }: { children: ReactNode }) {
  return (
    <span className="rounded-full border border-linea px-3 py-1 text-xs text-tenue">
      {children}
    </span>
  )
}
