// Hook para leer datos de la API: devuelve { datos, cargando, error }.
//
// Por qué uno propio y no TanStack Query: ahora mismo el front hace cuatro
// llamadas distintas, y ninguna necesita caché compartida entre componentes ni
// reintentos ni invalidación. Treinta líneas cubren el caso; una librería de
// 40 kB sería más código del que ahorra. Si el front crece hasta necesitarlas,
// este hook se reemplaza y los componentes no se enteran.

import { useCallback, useEffect, useState } from 'react'
import { ApiError } from '../api/client'

type Estado<T> = {
  datos: T | null
  cargando: boolean
  error: ApiError | null
}

type Resultado<T> = Estado<T> & {
  /**
   * Vuelve a pedir los datos.
   *
   * Hace falta cuando algo cambia en el servidor por una acción nuestra: al
   * mover una película de "quiero verla" a "favorita", la lista en pantalla
   * se ha quedado vieja y hay que releerla.
   */
  recargar: () => void
}

export function useFetch<T>(
  // La función que pide los datos. Recibe la señal para poder cancelarse.
  pedir: (signal: AbortSignal) => Promise<T>,
  // De qué depende. Mismo papel que el array de useEffect: cuando cambia, se
  // vuelve a pedir.
  deps: unknown[],
): Resultado<T> {
  const [estado, setEstado] = useState<Estado<T>>({
    datos: null,
    cargando: true,
    error: null,
  })

  // Un contador que, al cambiar, vuelve a disparar el efecto. Es la forma mas
  // simple de "pide esto otra vez" sin duplicar la logica de peticion.
  const [intento, setIntento] = useState(0)
  const recargar = useCallback(() => setIntento((n) => n + 1), [])

  // oxlint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    const controlador = new AbortController()

    // El linter avisa de este setState dentro del efecto, y tiene razón en el
    // caso general: provoca un render extra.
    //
    // Aquí es deliberado. Cuando cambian las dependencias (otra página, otra
    // búsqueda) hay que volver a "cargando" ANTES de que llegue la respuesta.
    // Sin esto, la pantalla seguiría enseñando los datos viejos como si fueran
    // los nuevos, y la persona no vería que algo está pasando.
    //
    // El render de más es un precio real pero trivial; enseñar datos
    // equivocados no lo es.
    // oxlint-disable-next-line react/set-state-in-effect
    setEstado((s) => ({ ...s, cargando: true, error: null }))

    // La función va dentro del efecto porque useEffect no puede ser async:
    // devolvería una promesa donde React espera la función de limpieza.
    async function leer() {
      try {
        const datos = await pedir(controlador.signal)
        setEstado({ datos, cargando: false, error: null })
      } catch (err) {
        // Si se canceló, el componente ya no está o la petición quedó
        // obsoleta: escribir el estado aquí provocaría un parpadeo o pisaría
        // la respuesta de una petición más reciente.
        if (err instanceof DOMException && err.name === 'AbortError') return
        setEstado({
          datos: null,
          cargando: false,
          error: err instanceof ApiError ? err : new ApiError('Algo salió mal', 0),
        })
      }
    }

    // void: se lanza y no se espera, pero el void deja claro que es a
    // propósito y no una promesa que se olvidó de await.
    void leer()

    // Al desmontar o al cambiar las dependencias se aborta la petición en
    // vuelo. Sin esto, dos respuestas pueden llegar desordenadas y la vieja
    // pisar a la nueva.
    return () => controlador.abort()
    // Las dependencias las declara quien usa el hook, igual que en useEffect:
    // si se calcularan aqui, la funcion pedir cambiaria de identidad en cada
    // render y se dispararia un bucle infinito de peticiones.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, intento])

  return { ...estado, recargar }
}
