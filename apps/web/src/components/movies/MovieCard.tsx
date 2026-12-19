// Cartel con sus datos debajo. Es la pieza de las rejillas: portada, resultados
// de busqueda y Mi lista usan todas esta.

import { Link } from 'react-router'
import { Poster } from './Poster'
import type { Movie, MovieDetails } from '../../types'

type Props = {
  movie: Movie | MovieDetails
  /** Marca de estado en la esquina, para Mi lista. */
  badge?: React.ReactNode
}

export function MovieCard({ movie, badge }: Props) {
  return (
    // El cartel entero es el enlace, no solo el titulo: un area grande es mas
    // facil de acertar, sobre todo en movil.
    <Link
      to={`/pelicula/${movie.id}`}
      className="group flex flex-col gap-2 rounded-lg transition hover:opacity-90"
    >
      <Poster src={movie.posterUrl} title={movie.title} overlay={badge} />
      <div className="flex flex-col gap-0.5">
        <h3 className="truncate font-titulo text-sm leading-tight text-proyeccion">
          {movie.title}
        </h3>
        <div className="flex items-center justify-between font-dato text-[0.65rem] text-tenue">
          {/* ?? y no ||: un ano 0 no existe, pero la costumbre de usar || hace
              que un 0 legitimo desaparezca en otros campos. */}
          <span>{movie.year ?? 's/f'}</span>
          <span className="text-marquesina">{movie.rating.toFixed(1)}</span>
        </div>
      </div>
    </Link>
  )
}
