// Resultados de una recomendación.
//
// En el scaffold se pintan los tres estados posibles uno debajo de otro para
// poder verlos. En la app real solo habrá uno a la vez, según lo que esté
// pasando.

import { RecommendationCard } from '../components/movies/RecommendationCard'
import { WaitingForAI } from '../components/movies/WaitingForAI'
import { Button } from '../components/ui/Button'
import { RECOMENDACION } from '../fixtures/peliculas'

export function RecommendationPage() {
  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-col gap-4">
        <p className="text-sm text-tenue">
          {RECOMENDACION.items.length} películas para{' '}
          <span className="font-medium text-proyeccion">{RECOMENDACION.prompt}</span>{' '}
          · <button type="button" className="text-marquesina hover:brightness-110">
            Cambiar petición
          </button>
        </p>

        <div className="flex flex-col gap-3">
          {RECOMENDACION.items.map((item) => (
            <RecommendationCard key={item.tmdbId} item={item} />
          ))}
        </div>
      </section>

      {/* --- Solo para ver el scaffold: los otros dos estados ----------------- */}
      <section className="flex flex-col gap-4 border-t border-linea pt-10">
        <p className="font-dato text-xs tracking-widest text-apagado uppercase">
          Scaffold · estado de espera
        </p>
        <WaitingForAI prompt={RECOMENDACION.prompt} actual="tmdb" />
      </section>

      <section className="flex flex-col gap-4 border-t border-linea pt-10">
        <p className="font-dato text-xs tracking-widest text-apagado uppercase">
          Scaffold · estado de error
        </p>
        {/* El 429 del anónimo es el único error que ofrece una salida concreta,
            así que se trata distinto del resto: no es un fallo, es una invitación. */}
        <div className="flex flex-col items-start gap-3 rounded-2xl border border-marquesina bg-butaca p-6">
          <p className="text-sm text-proyeccion">
            Has usado tus 5 recomendaciones de este cuarto de hora. Con una cuenta
            gratis pasas a 30.
          </p>
          <Button variant="marquesina">Crear cuenta</Button>
        </div>
      </section>
    </div>
  )
}
