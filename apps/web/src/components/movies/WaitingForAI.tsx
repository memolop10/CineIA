// La espera de la IA.
//
// Entre 7 y 17 segundos, medidos contra Gemini de verdad. No es una estimación
// pesimista: en las tres pruebas que hicimos el modelo devolvió 503 por
// saturación al menos una vez, y cada reintento suma segundos.
//
// Eso no se arregla desde aquí, así que hay que diseñar para ello. Dos
// decisiones:
//
//   1. Los tres pasos son los tres de verdad (Gemini, emparejado contra TMDB,
//      fichas desde la caché). Un contador honesto que avanza hace que quince
//      segundos se sientan como un proceso; una ruedecita girando sola hace
//      que se sientan como una app colgada.
//
//   2. Se repite lo que escribió la persona. Después de quince segundos
//      mirando una pantalla, ver tu propia frase confirma que se te escuchó.

import { Skeleton } from '../ui/Skeleton'

export type Paso = 'ia' | 'tmdb' | 'fichas'

const PASOS: { id: Paso; texto: string }[] = [
  { id: 'ia', texto: 'Preguntando a la IA' },
  { id: 'tmdb', texto: 'Localizando las películas en TMDB' },
  { id: 'fichas', texto: 'Preparando las fichas' },
]

type Props = {
  prompt: string
  /** En cuál de los tres pasos va. */
  actual: Paso
}

export function WaitingForAI({ prompt, actual }: Props) {
  const indiceActual = PASOS.findIndex((p) => p.id === actual)

  return (
    <div className="flex flex-col gap-5 rounded-2xl border border-linea bg-butaca p-6">
      <p className="text-sm text-tenue">
        Buscando <span className="font-medium text-proyeccion">{prompt}</span>
      </p>

      {/* aria-live="polite": el lector de pantalla anuncia los cambios de paso
          cuando termina lo que estaba leyendo, sin interrumpir. Sin esto, quien
          no ve la pantalla no recibe ninguna señal de progreso. */}
      <ol className="flex flex-col gap-3" aria-live="polite">
        {PASOS.map((paso, i) => {
          const hecho = i < indiceActual
          const enCurso = i === indiceActual

          return (
            <li key={paso.id} className="flex items-center gap-3 text-sm">
              <span
                aria-hidden="true"
                className={[
                  'grid h-4 w-4 shrink-0 place-items-center rounded-full border-2',
                  hecho ? 'border-vista bg-vista' : '',
                  enCurso ? 'animate-spin border-marquesina border-r-transparent' : '',
                  !hecho && !enCurso ? 'border-linea' : '',
                ].join(' ')}
              />
              <span
                className={
                  enCurso ? 'text-proyeccion' : hecho ? 'text-tenue' : 'text-apagado'
                }
              >
                {paso.texto}
              </span>
            </li>
          )
        })}
      </ol>

      {/* Esqueletos del tamaño de las tarjetas que van a aparecer, para que la
          página no dé un salto al llegar los datos. */}
      <div className="flex flex-col gap-3 pt-1">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
    </div>
  )
}
