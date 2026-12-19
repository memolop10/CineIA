// Historial de recomendaciones pedidas.
//
// Solo salen las que se pidieron CON la sesión abierta. Las anónimas se guardan
// con userId = null y no pertenecen a nadie, así que no hay forma de
// recuperarlas: por eso conviene que el registro no haga perder la que se acaba
// de generar.

import { RecommendationCard } from '../components/movies/RecommendationCard'
import { RECOMENDACION } from '../fixtures/peliculas'

export function HistoryPage() {
  const historial = [RECOMENDACION]

  return (
    <div className="flex flex-col gap-8">
      <h1 className="font-titulo text-3xl font-extrabold tracking-tight">
        Tus recomendaciones
      </h1>

      {historial.map((rec) => (
        <section key={rec.id} className="flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 className="font-titulo text-lg text-proyeccion">«{rec.prompt}»</h2>
            <span className="font-dato text-xs text-apagado">
              {new Date(rec.createdAt).toLocaleDateString('es-MX', {
                day: 'numeric',
                month: 'long',
              })}
            </span>
          </div>
          <div className="flex flex-col gap-3">
            {rec.items.map((item) => (
              <RecommendationCard key={item.tmdbId} item={item} />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
