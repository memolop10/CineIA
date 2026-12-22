// Resultados de una recomendación.
//
// Esta página tiene DOS modos, y la diferencia importa:
//
//   /recomendacion          con el prompt en el estado de navegación
//                           -> genera una nueva (llama a la IA, ~15 s)
//
//   /recomendacion/:id      -> lee una ya generada de la base de datos
//
// En cuanto la generación termina, se sustituye la URL por la del segundo
// modo con replace. A partir de ahí la recomendación tiene dirección propia, y
// eso arregla tres cosas de golpe:
//
//   - Entrar en una ficha y volver atrás ya no repite la llamada a Gemini.
//     Antes sí: se vio en los datos, la misma petición guardada tres veces en
//     27 segundos, gastando cupo y cuota en cada vuelta.
//   - Recargar con F5 ya no pierde los resultados.
//   - El enlace se puede compartir.
//
// replace y no push: si se apilara, volver atrás desde los resultados llevaría
// a la pantalla de carga, que volvería a generar otra recomendación.

import { useEffect } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router'
import { getRecomendacion, pedirRecomendacion } from '../api/recommendations'
import { RecommendationCard } from '../components/movies/RecommendationCard'
import { WaitingForAI } from '../components/movies/WaitingForAI'
import { Button } from '../components/ui/Button'
import { useFetch } from '../hooks/useFetch'
import type { ApiError } from '../api/client'
import type { Recommendation } from '../types'

export function RecommendationPage() {
  const { id } = useParams<{ id: string }>()
  const { state } = useLocation()

  // El estado de navegación es unknown: cualquiera puede llegar aquí con
  // history.pushState y meter lo que quiera, así que se comprueba el tipo.
  const prompt =
    typeof state === 'object' && state !== null && 'prompt' in state
      ? String((state as { prompt: unknown }).prompt)
      : null

  if (id) return <Guardada id={id} />
  if (prompt) return <Generando prompt={prompt} />

  // Ni id ni prompt: alguien escribió /recomendacion a mano. No hay nada que
  // enseñar, así que a la portada.
  return <Navigate to="/" replace />
}

// --- Generar una nueva -------------------------------------------------------

function Generando({ prompt }: { prompt: string }) {
  const navegar = useNavigate()
  const { datos, cargando, error } = useFetch(
    (signal) => pedirRecomendacion(prompt, signal),
    [prompt],
  )

  // En cuanto llega, se cambia la URL por la de la recomendación guardada.
  //
  // Va en un efecto porque navegar durante el render está prohibido en React:
  // es un efecto secundario, y hacerlo ahí deja el árbol a medio pintar.
  useEffect(() => {
    if (!datos) return
    // Se pasan los datos en el estado para que la pantalla de destino los
    // pinte al instante en vez de pedirlos otra vez. Si alguien recarga, el
    // estado se pierde y entonces sí los lee de la base: los dos caminos
    // funcionan.
    navegar(`/recomendacion/${datos.id}`, { replace: true, state: { datos } })
  }, [datos, navegar])

  if (cargando || datos) return <WaitingForAI prompt={prompt} />
  if (error) return <Fallo error={error} prompt={prompt} />
  return null
}

// --- Leer una ya guardada ----------------------------------------------------

function Guardada({ id }: { id: string }) {
  const { state } = useLocation()

  // Si venimos de generarla, los datos ya vienen puestos y no hace falta
  // pedirlos. Esto evita una petición redundante justo después de esperar
  // quince segundos.
  const precargada =
    typeof state === 'object' && state !== null && 'datos' in state
      ? ((state as { datos: Recommendation }).datos ?? null)
      : null

  const { datos, cargando, error } = useFetch(
    async (signal) => precargada ?? (await getRecomendacion(id, signal)),
    [id, precargada],
  )

  if (cargando) return <WaitingForAI prompt="tu recomendación" />
  if (error) return <Fallo error={error} />
  if (!datos) return null

  return <Resultados datos={datos} />
}

// --- Lo que se pinta ---------------------------------------------------------

function Resultados({ datos }: { datos: Recommendation }) {
  const navegar = useNavigate()

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-tenue">
        {datos.items.length}{' '}
        {datos.items.length === 1 ? 'película' : 'películas'} para{' '}
        <span className="font-medium text-proyeccion">{datos.prompt}</span> ·{' '}
        <button
          type="button"
          onClick={() => navegar('/', { state: { prompt: datos.prompt } })}
          className="text-marquesina hover:brightness-110"
        >
          Cambiar petición
        </button>
      </p>

      <div className="flex flex-col gap-3">
        {datos.items.map((item) => (
          // Se pasa el id de la recomendacion para que, si alguien se registra
          // desde el boton de guardar, no la pierda: el backend se la asigna.
          <RecommendationCard key={item.tmdbId} item={item} recomendacionId={datos.id} />
        ))}
      </div>

      {/* Puede devolver menos de las seis pedidas: las que la IA se inventa no
          existen en TMDB y se descartan. Decirlo es más honesto que dejar que
          la persona cuente y se pregunte si falta algo. */}
      {datos.items.length < 6 && (
        <p className="text-xs text-apagado">
          Algunas sugerencias no se pudieron localizar en TMDB y se descartaron.
        </p>
      )}
    </div>
  )
}

// --- Errores -----------------------------------------------------------------

function Fallo({ error, prompt }: { error: ApiError; prompt?: string }) {
  const navegar = useNavigate()

  // EL 429 SE TRATA DISTINTO DEL RESTO.
  //
  // No es un fallo: es el límite funcionando. Y para quien no tiene cuenta hay
  // una salida concreta —crearla— mientras que para los demás errores solo
  // cabe reintentar. Mezclarlos en un "algo salió mal" desperdiciaría el único
  // momento en que registrarse resuelve el problema que tienes delante.
  const esLimite = error.limiteAlcanzado

  return (
    <div
      className={[
        'flex flex-col items-start gap-4 rounded-2xl border bg-butaca p-6',
        esLimite ? 'border-marquesina' : 'border-linea',
      ].join(' ')}
    >
      <p className="text-sm text-proyeccion">{error.message}</p>
      <div className="flex flex-wrap gap-2">
        {esLimite ? (
          <Button variant="marquesina" onClick={() => navegar('/entrar')}>
            Crear cuenta
          </Button>
        ) : (
          prompt && (
            // Volver a la portada con el texto ya escrito: reintentar sin
            // tener que teclearlo otra vez.
            <Button
              variant="marquesina"
              onClick={() => navegar('/', { state: { prompt } })}
            >
              Probar otra vez
            </Button>
          )
        )}
        <Button variant="plano" onClick={() => navegar('/')}>
          Pedir otra cosa
        </Button>
      </div>
    </div>
  )
}
