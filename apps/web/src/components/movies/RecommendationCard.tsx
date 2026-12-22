// La tarjeta de una pelicula recomendada por la IA.
//
// Es LA pieza del producto. La diferencia entre CineIA y cualquier catalogo no
// es la lista de titulos: es el parrafo que explica por que esa pelicula
// responde a lo que la persona pidio.
//
// Por eso el motivo tiene mas peso visual que la sinopsis, lleva la barra
// amarilla al lado, y no se recorta con puntos suspensivos aunque sea largo.

import { Link, useLocation } from 'react-router'
import { Poster } from './Poster'
import { Button } from '../ui/Button'
import { SaveButton } from './SaveButton'
import type { RecommendationItem } from '../../types'

type Props = {
  item: RecommendationItem
  /** Id de la recomendacion, para no perderla si se registra desde aqui. */
  recomendacionId?: string
}

export function RecommendationCard({ item, recomendacionId }: Props) {
  // De donde se viene, para que la ficha pueda ofrecer "volver a las
  // recomendaciones" en vez de dejar a la persona sin salida.
  const { pathname } = useLocation()
  const volverA = pathname.startsWith('/recomendacion/') ? pathname : undefined

  const { movie, reason, position } = item

  // La pelicula puede venir a null si ni la cache ni TMDB la pudieron dar. En
  // ese caso la tarjeta no se pinta: una recomendacion sin titulo ni cartel no
  // le dice nada a nadie, y es mejor ensenar cinco que seis con un hueco.
  if (!movie) return null

  return (
    <article className="flex gap-4 rounded-xl border border-linea bg-butaca p-4">
      <Link
        to={`/pelicula/${movie.id}`}
        state={{ volverA }}
        className="w-20 shrink-0 sm:w-24"
      >
        <Poster src={movie.posterUrl} title={movie.title} />
      </Link>

      <div className="flex min-w-0 flex-col gap-2.5">
        <div className="flex items-baseline gap-2.5">
          {/* La posicion que decidio la IA. padStart para que 01 y 02 ocupen
              lo mismo y los titulos queden alineados. */}
          <span className="font-dato text-xs text-tenue">
            {String(position).padStart(2, '0')}
          </span>
          <Link
            to={`/pelicula/${movie.id}`}
            state={{ volverA }}
            className="font-titulo text-lg leading-tight text-proyeccion hover:text-marquesina"
          >
            {movie.title}
          </Link>
        </div>

        <div className="flex flex-wrap gap-x-3 gap-y-1 font-dato text-[0.65rem] text-tenue">
          {movie.year && <span>{movie.year}</span>}
          {movie.runtime && <span>{movie.runtime} min</span>}
          <span>★ {movie.rating.toFixed(1)}</span>
          {movie.genres[0] && <span>{movie.genres[0]}</span>}
        </div>

        {/* EL MOTIVO. La barra amarilla lo separa de todo lo demas. */}
        <div className="border-l-2 border-marquesina pl-3">
          <p className="mb-0.5 font-dato text-[0.6rem] tracking-widest text-marquesina uppercase">
            Por qué esta
          </p>
          <p className="text-sm leading-relaxed text-proyeccion/85">{reason}</p>
        </div>

        <div className="flex gap-2 pt-0.5">
          <SaveButton
            tmdbId={movie.id}
            titulo={movie.title}
            reclamar={recomendacionId}
            size="sm"
          />
          <Link to={`/pelicula/${movie.id}`} state={{ volverA }}>
            <Button variant="contorno" size="sm">
              Ver ficha
            </Button>
          </Link>
        </div>
      </div>
    </article>
  )
}
