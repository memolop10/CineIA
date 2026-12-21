// La espera de la IA.
//
// Entre 7 y 17 segundos, medidos contra Gemini de verdad. No es una estimación
// pesimista: en las pruebas el modelo devolvió 503 por saturación varias veces,
// y cada reintento suma segundos.
//
// Eso no se arregla desde aquí, así que hay que diseñar para ello. Tres
// decisiones:
//
//   1. Un carrete girando, no una barra de progreso. El front hace UNA
//      petición y espera: no tiene forma de saber si el servidor está en
//      Gemini, en TMDB o guardando. Una barra prometería un progreso que no
//      podemos calcular.
//
//   2. Se dice cuánto suele tardar, con el número real. "Unos quince
//      segundos" convierte una espera desconcertante en una espera esperada.
//
//   3. Se repite lo que escribió la persona. Después de quince segundos
//      mirando una pantalla, ver tu propia frase confirma que se te escuchó.
//
// Lo que NO hay, a propósito: porcentajes inventados ni frases graciosas
// rotando. Lo primero miente y lo segundo cansa a la segunda vez.

import { FilmReel } from '../ui/FilmReel'
import { Skeleton } from '../ui/Skeleton'

export function WaitingForAI({ prompt }: { prompt: string }) {
  return (
    <div className="flex flex-col gap-6 rounded-2xl border border-linea bg-butaca p-6">
      <div className="flex items-center gap-4">
        <FilmReel size={44} className="shrink-0 text-marquesina" />
        <div className="flex min-w-0 flex-col gap-0.5">
          {/* aria-live="polite": el lector de pantalla lo anuncia cuando
              termina lo que estaba leyendo, sin interrumpir. */}
          <p aria-live="polite" className="text-sm text-proyeccion">
            Buscando <span className="font-medium">{prompt}</span>
          </p>
          <p className="text-xs text-tenue">
            Suele tardar unos quince segundos.
          </p>
        </div>
      </div>

      {/* Esqueletos del tamaño de las tarjetas que van a aparecer, para que la
          página no dé un salto al llegar los datos. */}
      <div className="flex flex-col gap-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-28" />
        ))}
      </div>
    </div>
  )
}
