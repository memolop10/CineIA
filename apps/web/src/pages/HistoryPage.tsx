// Historial de recomendaciones pedidas.
//
// Solo salen las que tienen dueño. Las anónimas se guardan con userId null y
// no pertenecen a nadie — salvo que la persona las reclame al registrarse,
// que es justo lo que hace claimRecommendationId.

import { Link, useNavigate } from 'react-router'
import { getHistorial } from '../api/recommendations'
import { MovieCard } from '../components/movies/MovieCard'
import { MovieGrid } from '../components/movies/MovieGrid'
import { Button } from '../components/ui/Button'
import { FilmReel } from '../components/ui/FilmReel'
import { useFetch } from '../hooks/useFetch'

export function HistoryPage() {
  const navegar = useNavigate()
  const { datos, cargando, error } = useFetch((signal) => getHistorial(signal), [])

  if (cargando) {
    return (
      <div className="flex justify-center py-20">
        <FilmReel size={40} className="text-marquesina" />
      </div>
    )
  }

  if (error) {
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

  const historial = datos?.recommendations ?? []

  if (historial.length === 0) {
    return (
      <div className="flex flex-col items-start gap-4 py-12">
        <h1 className="font-titulo text-3xl font-extrabold tracking-tight">
          Tus recomendaciones
        </h1>
        <p className="text-tenue">
          Todavía no has pedido ninguna con la sesión abierta.
        </p>
        <Button variant="marquesina" onClick={() => navegar('/')}>
          Pedir una recomendación
        </Button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-10">
      <h1 className="font-titulo text-3xl font-extrabold tracking-tight">
        Tus recomendaciones
      </h1>

      {historial.map((rec) => (
        <section key={rec.id} className="flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            {/* El título enlaza a la recomendación entera, con sus motivos. En
                el historial se enseñan solo los carteles: veinte tarjetas
                completas con su párrafo harían la página ilegible. */}
            <Link
              to={`/recomendacion/${rec.id}`}
              className="font-titulo text-lg text-proyeccion hover:text-marquesina"
            >
              «{rec.prompt}»
            </Link>
            <span className="font-dato text-xs text-apagado">
              {new Date(rec.createdAt).toLocaleDateString('es-MX', {
                day: 'numeric',
                month: 'long',
              })}
            </span>
          </div>

          <MovieGrid>
            {rec.items.map(
              (item) => item.movie && <MovieCard key={item.tmdbId} movie={item.movie} />,
            )}
          </MovieGrid>
        </section>
      ))}
    </div>
  )
}
