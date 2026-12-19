// Mi lista.
//
// Las tres pestañas SON el enum WatchStatus de la base de datos. Como una
// película solo puede estar en un estado, no se solapan nunca y mover una de
// sitio es cambiar un valor, no borrar y volver a crear.

import { useState } from 'react'
import { MovieCard } from '../components/movies/MovieCard'
import { MovieGrid } from '../components/movies/MovieGrid'
import { StatusBadge } from '../components/movies/StatusBadge'
import { MI_LISTA } from '../fixtures/peliculas'
import type { WatchStatus } from '../types'

const PESTANAS: { estado: WatchStatus; texto: string; punto: string }[] = [
  { estado: 'PENDING', texto: 'Pendientes', punto: 'bg-tenue' },
  { estado: 'WATCHED', texto: 'Vistas', punto: 'bg-vista' },
  { estado: 'FAVORITE', texto: 'Favoritas', punto: 'bg-favorita' },
]

export function WatchlistPage() {
  // Estado puramente visual. El filtrado de verdad lo hará la API con
  // ?status=, que ya lo soporta.
  const [activa, setActiva] = useState<WatchStatus>('PENDING')

  const visibles = MI_LISTA.filter((i) => i.status === activa)

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-titulo text-3xl font-extrabold tracking-tight">Mi lista</h1>

      {/* role="tablist" + aria-selected: así un lector de pantalla anuncia
          "pestaña 1 de 3, seleccionada" en vez de leer tres botones sueltos
          sin relación entre sí. */}
      <div role="tablist" className="flex flex-wrap gap-2">
        {PESTANAS.map(({ estado, texto, punto }) => {
          const n = MI_LISTA.filter((i) => i.status === estado).length
          const seleccionada = activa === estado

          return (
            <button
              key={estado}
              role="tab"
              type="button"
              aria-selected={seleccionada}
              onClick={() => setActiva(estado)}
              className={[
                'flex items-center gap-2 rounded-full border px-4 py-2 text-sm transition',
                seleccionada
                  ? 'border-proyeccion text-proyeccion'
                  : 'border-linea text-tenue hover:text-proyeccion',
              ].join(' ')}
            >
              <span aria-hidden="true" className={`block h-1.5 w-1.5 rounded-full ${punto}`} />
              {texto}
              <span className="font-dato text-xs opacity-70">{n}</span>
            </button>
          )
        })}
      </div>

      {visibles.length > 0 ? (
        <MovieGrid>
          {visibles.map(
            (item) =>
              item.movie && (
                <MovieCard
                  key={item.tmdbId}
                  movie={item.movie}
                  badge={<StatusBadge status={item.status} />}
                />
              ),
          )}
        </MovieGrid>
      ) : (
        // Un estado vacío que dice qué hacer, no solo que no hay nada.
        <p className="py-12 text-center text-tenue">
          Aquí no hay nada todavía. Pide una recomendación y guarda lo que te
          llame la atención.
        </p>
      )}
    </div>
  )
}
