// Punto de color que marca en que estado esta una pelicula de tu lista.
//
// El color NO es la unica senal: lleva tambien un texto accesible. Quien no
// distinga el cian del rosa (y es mas gente de la que parece) necesita otra
// via para saber cual es cual.

import type { WatchStatus } from '../../types'

const estados: Record<WatchStatus, { color: string; texto: string }> = {
  PENDING: { color: 'bg-tenue', texto: 'Pendiente' },
  WATCHED: { color: 'bg-vista', texto: 'Vista' },
  FAVORITE: { color: 'bg-favorita', texto: 'Favorita' },
}

export function StatusBadge({ status }: { status: WatchStatus }) {
  const { color, texto } = estados[status]

  return (
    <span className="flex items-center gap-1.5 rounded-full bg-sala/80 px-2 py-1 backdrop-blur-sm">
      <span aria-hidden="true" className={`block h-1.5 w-1.5 rounded-full ${color}`} />
      <span className="text-[0.65rem] text-proyeccion">{texto}</span>
    </span>
  )
}
