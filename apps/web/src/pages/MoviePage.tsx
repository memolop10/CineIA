// Ficha de una película.
//
// Aquí vive el momento del registro: cuando alguien sin cuenta pulsa "Guardar",
// el formulario aparece INCRUSTADO en esta misma página, no en otra.
//
// El motivo es concreto y viene del backend: las recomendaciones anónimas se
// guardan con userId = null y no se pueden recuperar después. Si mandáramos a
// la persona a otra página a registrarse, las películas que acaba de esperar
// quince segundos desaparecerían para siempre.

import { Link, useLocation, useParams } from 'react-router'
import { AuthPanel } from '../components/auth/AuthPanel'
import { Poster } from '../components/movies/Poster'
import { Button } from '../components/ui/Button'
import { Chip } from '../components/ui/Chip'
import { MATRIX } from '../fixtures/peliculas'

export function MoviePage() {
  // El id de la URL. Todavía no se usa para pedir nada: la película sale del
  // fixture. Se lee ya para que la firma no cambie al conectar los datos.
  const { id } = useParams<{ id: string }>()
  const { state } = useLocation()
  const pelicula = MATRIX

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

  return (
    <div className="flex flex-col gap-10">
      {volverA && (
        <Link
          to={volverA}
          className="-mb-6 self-start text-sm text-tenue hover:text-marquesina"
        >
          ← Volver a tus recomendaciones
        </Link>
      )}
      <article className="flex flex-col gap-6 sm:flex-row">
        <div className="w-36 shrink-0 sm:w-44">
          <Poster src={pelicula.posterUrl} title={pelicula.title} />
        </div>

        <div className="flex min-w-0 flex-col gap-3">
          <h1 className="font-titulo text-3xl leading-none font-extrabold tracking-tight text-balance">
            {pelicula.title}
          </h1>

          <div className="flex flex-wrap gap-x-4 gap-y-1 font-dato text-xs text-tenue">
            {/* El título original solo se repite si es distinto: en una
                película española, verlo dos veces es ruido. */}
            {pelicula.originalTitle !== pelicula.title && (
              <span>{pelicula.originalTitle}</span>
            )}
            {pelicula.year && <span>{pelicula.year}</span>}
            {pelicula.runtime && <span>{pelicula.runtime} min</span>}
            <span>★ {pelicula.rating.toFixed(1)}</span>
            <span>{pelicula.voteCount.toLocaleString('es-MX')} votos</span>
          </div>

          <div className="flex flex-wrap gap-2">
            {pelicula.genres.map((g) => (
              <Chip key={g}>{g}</Chip>
            ))}
          </div>

          {pelicula.tagline && (
            <p className="font-titulo text-lg text-marquesina">«{pelicula.tagline}»</p>
          )}

          <p className="max-w-prose leading-relaxed text-proyeccion/85">
            {pelicula.overview}
          </p>

          <div className="flex gap-2 pt-1">
            <Button variant="marquesina">Guardar en mi lista</Button>
          </div>

          <p className="font-dato text-[0.65rem] text-apagado">id de TMDB: {id}</p>
        </div>
      </article>

      {/* --- Solo para ver el scaffold --------------------------------------- */}
      <section className="flex max-w-md flex-col gap-4 border-t border-linea pt-10">
        <p className="font-dato text-xs tracking-widest text-apagado uppercase">
          Scaffold · al pulsar Guardar sin cuenta
        </p>
        <AuthPanel motivo={`guardar ${pelicula.title} en tu lista`} />
      </section>
    </div>
  )
}
