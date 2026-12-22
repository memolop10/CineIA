// Ficha de una película.
//
// Aquí vive el momento del registro: cuando alguien sin cuenta pulsa
// "Guardar", el formulario aparece INCRUSTADO en esta misma página, no en
// otra.
//
// El motivo es concreto y viene del backend: las recomendaciones anónimas se
// guardan con userId null. Si mandáramos a la persona a otra página a
// registrarse, perdería de vista lo que estaba haciendo. Esa parte la resuelve
// SaveButton.

import { Link, useLocation, useParams } from 'react-router'
import { getMovie } from '../api/movies'
import { getEstadoPelicula } from '../api/watchlist'
import { useAuth } from '../hooks/useAuth'
import { Poster } from '../components/movies/Poster'
import { SaveButton } from '../components/movies/SaveButton'
import { Chip } from '../components/ui/Chip'
import { Skeleton } from '../components/ui/Skeleton'
import { useFetch } from '../hooks/useFetch'

export function MoviePage() {
  const { id } = useParams<{ id: string }>()
  const { state } = useLocation()

  // La tarjeta de recomendación pasa aquí de dónde se venía. Sirve para
  // ofrecer la vuelta explícita en vez de confiar solo en el botón del
  // navegador, que mucha gente no usa en móvil.
  //
  // Se comprueba que empiece por /recomendacion/: el estado de navegación lo
  // puede falsear cualquiera con history.pushState, y sin esto sería un
  // redirector abierto a donde quisiera.
  const volverA =
    typeof state === 'object' &&
    state !== null &&
    'volverA' in state &&
    typeof (state as { volverA: unknown }).volverA === 'string' &&
    (state as { volverA: string }).volverA.startsWith('/recomendacion/')
      ? (state as { volverA: string }).volverA
      : null

  const tmdbId = Number(id)
  const { user } = useAuth()

  const { datos, cargando, error } = useFetch(
    (signal) => getMovie(tmdbId, signal),
    [tmdbId],
  )

  // En qué estado está ya en tu lista, para que el botón lo muestre en vez de
  // decir Guardar sobre algo que ya guardaste. Sin sesión no se pregunta:
  // daría 401 y la respuesta sería la misma, null.
  const { datos: estado, recargar: releerEstado } = useFetch(
    (signal) => (user ? getEstadoPelicula(tmdbId, signal) : Promise.resolve(null)),
    [tmdbId, user],
  )

  const volver = volverA && (
    <Link
      to={volverA}
      className="self-start text-sm text-tenue hover:text-marquesina"
    >
      ← Volver a tus recomendaciones
    </Link>
  )

  if (cargando) {
    return (
      <div className="flex flex-col gap-6">
        {volver}
        <div className="flex flex-col gap-6 sm:flex-row">
          <Skeleton className="aspect-[2/3] w-36 shrink-0 sm:w-44" />
          <div className="flex flex-1 flex-col gap-3">
            <Skeleton className="h-9 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-20 w-full" />
          </div>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex flex-col items-start gap-4 py-10">
        {volver}
        <h1 className="font-titulo text-2xl font-extrabold">
          No se pudo cargar la película
        </h1>
        <p className="text-tenue">{error.message}</p>
      </div>
    )
  }

  if (!datos) return null

  return (
    <div className="flex flex-col gap-6">
      {volver}

      <article className="flex flex-col gap-6 sm:flex-row">
        <div className="w-36 shrink-0 sm:w-44">
          <Poster src={datos.posterUrl} title={datos.title} />
        </div>

        <div className="flex min-w-0 flex-col gap-3">
          <h1 className="font-titulo text-3xl leading-none font-extrabold tracking-tight text-balance">
            {datos.title}
          </h1>

          <div className="flex flex-wrap gap-x-4 gap-y-1 font-dato text-xs text-tenue">
            {/* El título original solo se repite si es distinto: en una
                película española, verlo dos veces es ruido. */}
            {datos.originalTitle !== datos.title && <span>{datos.originalTitle}</span>}
            {datos.year && <span>{datos.year}</span>}
            {datos.runtime && <span>{datos.runtime} min</span>}
            <span>★ {datos.rating.toFixed(1)}</span>
            <span>{datos.voteCount.toLocaleString('es-MX')} votos</span>
          </div>

          <div className="flex flex-wrap gap-2">
            {datos.genres.map((g) => (
              <Chip key={g}>{g}</Chip>
            ))}
          </div>

          {datos.tagline && (
            <p className="font-titulo text-lg text-marquesina">«{datos.tagline}»</p>
          )}

          {/* TMDB no siempre tiene sinopsis, y su longitud varía muchísimo
              entre películas: de 140 caracteres a más de 450. */}
          {datos.overview ? (
            <p className="max-w-prose leading-relaxed text-proyeccion/85">
              {datos.overview}
            </p>
          ) : (
            <p className="text-sm text-apagado">
              TMDB no tiene sinopsis en español para esta película.
            </p>
          )}

          <div className="pt-1">
            <SaveButton
              tmdbId={datos.id}
              titulo={datos.title}
              estadoActual={estado}
              alCambiar={releerEstado}
            />
          </div>
        </div>
      </article>
    </div>
  )
}
