// Mi lista.
//
// Las tres pestañas SON el enum WatchStatus de la base de datos. Como una
// película solo puede estar en un estado, no se solapan nunca y mover una de
// sitio es cambiar un valor, no borrar y volver a crear.
//
// Ruta privada: el guardia la protege en routes.tsx. Aun así, si la sesión
// caduca estando dentro, la API responde 401 y eso se maneja abajo.

import { useState } from 'react'
import { useNavigate } from 'react-router'
import { getWatchlist } from '../api/watchlist'
import { MovieCard } from '../components/movies/MovieCard'
import { MovieGrid } from '../components/movies/MovieGrid'
import { SaveButton } from '../components/movies/SaveButton'
import { Button } from '../components/ui/Button'
import { FilmReel } from '../components/ui/FilmReel'
import { useFetch } from '../hooks/useFetch'
import type { WatchStatus } from '../types'

const PESTANAS: { estado: WatchStatus; texto: string; punto: string }[] = [
  // El texto dice que significa el estado, no como se llama en la base de
  // datos: "Quiero verlas" se entiende sola, "Pendientes" hay que pensarla.
  { estado: 'PENDING', texto: 'Quiero verlas', punto: 'bg-tenue' },
  { estado: 'WATCHED', texto: 'Ya vistas', punto: 'bg-vista' },
  { estado: 'FAVORITE', texto: 'Favoritas', punto: 'bg-favorita' },
]

export function WatchlistPage() {
  const navegar = useNavigate()
  const [activa, setActiva] = useState<WatchStatus>('PENDING')

  // Se pide TODA la lista una vez y se filtra aquí, en lugar de llamar a la
  // API con ?status= en cada pestaña. Una watchlist son decenas de películas,
  // no miles: cambiar de pestaña es instantáneo y los contadores de cada una
  // salen gratis. Si algún día crece de verdad, se pasa al filtro del servidor
  // y esta página apenas cambia.
  const { datos, cargando, error, recargar } = useFetch(
    (signal) => getWatchlist(undefined, signal),
    [],
  )

  if (cargando) {
    return (
      <div className="flex justify-center py-20">
        <FilmReel size={40} className="text-marquesina" />
      </div>
    )
  }

  if (error) {
    // Si la sesión caducó mientras la persona estaba aquí, lo útil no es un
    // mensaje de error: es ofrecer entrar otra vez.
    const caducada = error.necesitaSesion
    return (
      <div className="flex flex-col items-start gap-4 py-10">
        <p className="text-proyeccion">
          {caducada ? 'Tu sesión ha caducado.' : error.message}
        </p>
        {caducada && (
          <Button variant="marquesina" onClick={() => navegar('/entrar')}>
            Entrar otra vez
          </Button>
        )}
      </div>
    )
  }

  const items = datos?.items ?? []
  const visibles = items.filter((i) => i.status === activa)

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-titulo text-3xl font-extrabold tracking-tight">Mi lista</h1>

      {/* role="tablist" + aria-selected: así un lector de pantalla anuncia
          "pestaña 1 de 3, seleccionada" en vez de leer tres botones sueltos
          sin relación entre sí. */}
      <div role="tablist" className="flex flex-wrap gap-2">
        {PESTANAS.map(({ estado, texto, punto }) => {
          const n = items.filter((i) => i.status === estado).length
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
                <div key={item.tmdbId} className="flex flex-col gap-2">
                  <MovieCard movie={item.movie} />
                  {/* El mismo control que en la ficha: desde aqui se puede
                      recategorizar o quitar sin salir de la lista. */}
                  <SaveButton
                    tmdbId={item.tmdbId}
                    titulo={item.movie.title}
                    estadoActual={item.status}
                    alCambiar={recargar}
                    size="sm"
                  />
                </div>
              ),
          )}
        </MovieGrid>
      ) : (
        // Un estado vacío que dice qué hacer, no solo que no hay nada.
        <div className="flex flex-col items-start gap-4 py-12">
          <p className="text-tenue">
            {items.length === 0
              ? 'Aquí no hay nada todavía. Pide una recomendación y guarda lo que te llame la atención.'
              : 'Ninguna película en este estado.'}
          </p>
          {items.length === 0 && (
            <Button variant="marquesina" onClick={() => navegar('/')}>
              Pedir una recomendación
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
