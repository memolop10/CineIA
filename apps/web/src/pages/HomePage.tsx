// Portada: la caja de texto y poco más.
//
// CineIA no es un catálogo. Un catálogo se navega con filtros y géneros, y eso
// ya existe en veinte sitios. Lo que hace distinto a CineIA es dejarte
// describir con tus palabras lo que te apetece. Por eso la caja es lo primero,
// lo más grande y casi lo único.
//
// Las películas populares de abajo no son relleno: son lo que llena la
// pantalla mientras la persona decide qué escribir.

import { MovieCard } from '../components/movies/MovieCard'
import { MovieGrid } from '../components/movies/MovieGrid'
import { Button } from '../components/ui/Button'
import { Chip } from '../components/ui/Chip'
import { POPULARES } from '../fixtures/peliculas'

// Enseñan que se puede pedir CUALQUIER cosa, que es justo lo que nadie adivina
// solo. Sin ejemplos, la gente escribe "acción" y se lleva la decepción de un
// buscador de géneros corriente.
const EJEMPLOS = [
  'de terror, pero con humor',
  'para ver con mi madre',
  'cine coreano reciente',
  'algo corto, no tengo tiempo',
]

// Las que le quedan a quien no ha entrado. Vendrá de la cabecera RateLimit que
// la API ya envía.
const RESTANTES = 5
const TOTAL_ANONIMO = 5

export function HomePage() {
  return (
    <div className="flex flex-col gap-12">
      <section className="flex flex-col gap-5 pt-6">
        <h1 className="font-titulo text-4xl leading-none font-extrabold tracking-tight text-balance sm:text-5xl">
          ¿Qué te <span className="text-marquesina">apetece</span> ver?
        </h1>
        <p className="max-w-prose text-tenue">
          Descríbelo con tus palabras, como se lo contarías a alguien que sabe
          mucho de cine. Cuanto más concreto, mejor.
        </p>

        <div className="flex flex-col gap-3 rounded-2xl border border-linea bg-butaca p-4 focus-within:border-marquesina">
          {/* textarea y no input: las peticiones buenas son de dos líneas, y un
              input las recorta visualmente a una sola. */}
          <textarea
            rows={2}
            maxLength={500}
            placeholder="algo como Interstellar pero de menos de dos horas"
            aria-label="Describe lo que te apetece ver"
            className="resize-none bg-transparent text-lg text-proyeccion placeholder:text-apagado focus:outline-none"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {EJEMPLOS.map((e) => (
                <Chip key={e}>{e}</Chip>
              ))}
            </div>
            <Button variant="marquesina">Recomiéndame</Button>
          </div>
        </div>

        {/* EL LÍMITE, VISIBLE ANTES DE CHOCAR.
            Si la persona se entera al recibir un error, la app parece rota. Si
            lo ve venir, es una regla del juego. Discreto a propósito: cinco
            rayitas que se apagan, sin cuenta atrás ni avisos en rojo. */}
        <p className="flex items-center gap-2 font-dato text-xs text-tenue">
          <span className="flex gap-1" aria-hidden="true">
            {Array.from({ length: TOTAL_ANONIMO }, (_, i) => (
              <span
                key={i}
                className={`block h-[3px] w-3.5 rounded-sm ${
                  i < RESTANTES ? 'bg-vista' : 'bg-linea'
                }`}
              />
            ))}
          </span>
          {RESTANTES} recomendaciones disponibles
        </p>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="font-dato text-xs tracking-widest text-tenue uppercase">
          O mira qué ve la gente ahora
        </h2>
        <MovieGrid>
          {POPULARES.map((m) => (
            <MovieCard key={m.id} movie={m} />
          ))}
        </MovieGrid>
      </section>
    </div>
  )
}
