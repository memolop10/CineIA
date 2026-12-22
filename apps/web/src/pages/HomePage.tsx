// Portada: la caja de texto y poco más.
//
// CineIA no es un catálogo. Un catálogo se navega con filtros y géneros, y eso
// ya existe en veinte sitios. Lo que hace distinto a CineIA es dejarte
// describir con tus palabras lo que te apetece. Por eso la caja es lo primero,
// lo más grande y casi lo único.
//
// Las películas populares de abajo no son relleno: son lo que llena la
// pantalla mientras la persona decide qué escribir. Y ahora vienen de
// /api/movies/popular de verdad.

import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { getPopular } from '../api/movies'
import { MovieCard } from '../components/movies/MovieCard'
import { MovieGrid } from '../components/movies/MovieGrid'
import { Button } from '../components/ui/Button'
import { Chip } from '../components/ui/Chip'
import { AvisoDespertando } from '../components/ui/AvisoDespertando'
import { Skeleton } from '../components/ui/Skeleton'
import { useFetch } from '../hooks/useFetch'
import { useTardanza } from '../hooks/useTardanza'

// Enseñan que se puede pedir CUALQUIER cosa, que es justo lo que nadie adivina
// solo. Sin ejemplos, la gente escribe "acción" y se lleva la decepción de un
// buscador de géneros corriente.
const EJEMPLOS = [
  'de terror, pero con humor',
  'para ver con mi madre',
  'cine coreano reciente',
  'algo corto, no tengo tiempo',
]

// El mismo máximo que valida la API. Repetirlo aquí no es duplicar por gusto:
// avisa antes de gastar una petición que el servidor va a rechazar igual.
const MAX_PROMPT = 500

export function HomePage() {
  const navegar = useNavigate()
  const { state } = useLocation()

  // Si se llega desde «Cambiar petición» o «Probar otra vez», el texto vuelve
  // ya escrito. Tener que teclear otra vez una petición de dos líneas, después
  // de haber esperado quince segundos, es justo lo que hace que alguien se
  // vaya.
  const promptPrevio =
    typeof state === 'object' && state !== null && 'prompt' in state
      ? String((state as { prompt: unknown }).prompt)
      : ''

  const [peticion, setPeticion] = useState(promptPrevio)

  // La lista de populares no depende de nada, así que el array de dependencias
  // va vacío: se pide una vez al abrir la página.
  const { datos, cargando, error } = useFetch((signal) => getPopular(1, signal), [])

  // Esta es la PRIMERA petición que hace cualquiera que abre CineIA, así que
  // es la que se come el arranque en frío de Render. Si tarda más de tres
  // segundos, se explica; si no, no aparece nada.
  const tarda = useTardanza(cargando)

  // min(3) en el backend; aquí se usa para desactivar el botón en vez de dejar
  // que la persona lo pulse y reciba un 400.
  const puedePedir = peticion.trim().length >= 3

  function pedir() {
    if (!puedePedir) return
    // Se pasa en el estado de navegación y no en la URL: una petición de 500
    // caracteres dentro de un query string es ilegible y acabaría en los logs
    // del servidor.
    navegar('/recomendacion', { state: { prompt: peticion.trim() } })
  }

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
            maxLength={MAX_PROMPT}
            value={peticion}
            onChange={(e) => setPeticion(e.target.value)}
            // Enter envía; Shift+Enter hace salto de línea. Es lo que espera
            // cualquiera que haya usado un chat.
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                pedir()
              }
            }}
            placeholder="algo como Interstellar pero de menos de dos horas"
            aria-label="Describe lo que te apetece ver"
            className="resize-none bg-transparent text-lg text-proyeccion placeholder:text-apagado focus:outline-none"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {EJEMPLOS.map((e) => (
                // Pulsar un ejemplo lo escribe en la caja. Es más rápido que
                // copiarlo a mano y enseña el tipo de petición que funciona.
                <button key={e} type="button" onClick={() => setPeticion(e)}>
                  <Chip>{e}</Chip>
                </button>
              ))}
            </div>
            <Button variant="marquesina" onClick={pedir} disabled={!puedePedir}>
              Recomiéndame
            </Button>
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="font-dato text-xs tracking-widest text-tenue uppercase">
          O mira qué ve la gente ahora
        </h2>

        {tarda && <AvisoDespertando />}

        {cargando && (
          // Esqueletos con la forma de los carteles, para que la rejilla no dé
          // un salto cuando lleguen.
          <MovieGrid>
            {Array.from({ length: 12 }, (_, i) => (
              <div key={i} className="flex flex-col gap-2">
                <Skeleton className="aspect-[2/3] w-full" />
                <Skeleton className="h-4 w-3/4" />
              </div>
            ))}
          </MovieGrid>
        )}

        {error && (
          // Un fallo aquí NO debe impedir pedir recomendaciones: la caja de
          // arriba sigue funcionando. Por eso el mensaje es discreto y no un
          // error a pantalla completa.
          <p className="rounded-xl border border-linea bg-butaca p-4 text-sm text-tenue">
            No se pudieron cargar las películas populares. {error.message}
          </p>
        )}

        {datos && (
          <MovieGrid>
            {datos.results.map((m) => (
              <MovieCard key={m.id} movie={m} />
            ))}
          </MovieGrid>
        )}
      </section>
    </div>
  )
}
