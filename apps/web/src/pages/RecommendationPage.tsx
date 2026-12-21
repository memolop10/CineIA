// Resultados de una recomendación.
//
// El prompt llega en el estado de navegación, no en la URL. Una petición de
// 500 caracteres dentro de un query string sería ilegible y acabaría escrita
// en los logs del servidor y en el historial del navegador.
//
// La contrapartida de eso es que al recargar la página con F5 el estado se
// pierde, y hay que llevar a la persona de vuelta a la portada. Es el caso que
// cubre el redirect de abajo.

import { Navigate, useLocation, useNavigate } from 'react-router'
import { pedirRecomendacion } from '../api/recommendations'
import { RecommendationCard } from '../components/movies/RecommendationCard'
import { WaitingForAI } from '../components/movies/WaitingForAI'
import { Button } from '../components/ui/Button'
import { useFetch } from '../hooks/useFetch'

export function RecommendationPage() {
  const { state } = useLocation()

  // El estado de navegación es unknown: cualquiera puede llegar aquí con
  // history.pushState y meter lo que quiera, así que se comprueba el tipo.
  const prompt =
    typeof state === 'object' && state !== null && 'prompt' in state
      ? String((state as { prompt: unknown }).prompt)
      : null

  return prompt ? <Resultados prompt={prompt} /> : <Navigate to="/" replace />
}

function Resultados({ prompt }: { prompt: string }) {
  const navegar = useNavigate()

  // La petición se dispara al montar y solo se repite si cambia el prompt.
  const { datos, cargando, error } = useFetch(
    (signal) => pedirRecomendacion(prompt, signal),
    [prompt],
  )

  if (cargando) return <WaitingForAI prompt={prompt} />

  if (error) {
    // EL 429 SE TRATA DISTINTO DEL RESTO.
    //
    // No es un fallo: es el límite funcionando. Y para quien no tiene cuenta
    // hay una salida concreta —crearla— mientras que para los demás errores
    // solo cabe reintentar. Mezclarlos en un "algo salió mal" desperdiciaría
    // el único momento en que registrarse resuelve el problema que tienes
    // delante.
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
            // Volver a la portada con el texto ya escrito: reintentar sin
            // tener que teclearlo otra vez.
            <Button
              variant="marquesina"
              onClick={() => navegar('/', { state: { prompt } })}
            >
              Probar otra vez
            </Button>
          )}
          <Button variant="plano" onClick={() => navegar('/')}>
            Pedir otra cosa
          </Button>
        </div>
      </div>
    )
  }

  if (!datos) return null

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-tenue">
        {datos.items.length}{' '}
        {datos.items.length === 1 ? 'película' : 'películas'} para{' '}
        <span className="font-medium text-proyeccion">{prompt}</span> ·{' '}
        <button
          type="button"
          onClick={() => navegar('/', { state: { prompt } })}
          className="text-marquesina hover:brightness-110"
        >
          Cambiar petición
        </button>
      </p>

      <div className="flex flex-col gap-3">
        {datos.items.map((item) => (
          <RecommendationCard key={item.tmdbId} item={item} />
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
