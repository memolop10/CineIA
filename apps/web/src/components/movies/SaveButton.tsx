// Botón de guardar una película, con el momento del registro incorporado.
//
// Es la pieza donde se cumple lo que acordamos: la cuenta no se pide al
// entrar, se ofrece justo cuando sirve para algo. Y al crearla, la película se
// guarda SOLA, sin que haya que volver a pulsar el botón que trajo aquí.
//
// Cómo funciona ese "sola": al entrar en sesión, el AuthPanel llama a
// alEntrar, y ahí se ejecuta el guardado que se había quedado pendiente. Sin
// eso, la persona crearía la cuenta y se quedaría mirando la misma pantalla,
// preguntándose si funcionó.

import { useState } from 'react'
import { guardarPelicula } from '../../api/watchlist'
import { ApiError } from '../../api/client'
import { useAuth } from '../../hooks/useAuth'
import { AuthPanel } from '../auth/AuthPanel'
import { Button } from '../ui/Button'

type Props = {
  tmdbId: number
  /** Para nombrarla en la frase del registro: "para guardar Matrix...". */
  titulo: string
  /** Id de la recomendación de donde viene, para no perderla al registrarse. */
  reclamar?: string
  size?: 'sm' | 'md'
}

export function SaveButton({ tmdbId, titulo, reclamar, size = 'md' }: Props) {
  const { user } = useAuth()
  const [pidiendoCuenta, setPidiendoCuenta] = useState(false)
  const [guardada, setGuardada] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function guardar() {
    setGuardando(true)
    setError(null)
    try {
      await guardarPelicula(tmdbId)
      setGuardada(true)
      setPidiendoCuenta(false)
    } catch (err) {
      // Si la sesión caducó entre que se cargó la página y se pulsó el botón,
      // la API responde 401. En vez de un error, se ofrece entrar: es lo que
      // de verdad resuelve el problema.
      if (err instanceof ApiError && err.necesitaSesion) {
        setPidiendoCuenta(true)
      } else {
        setError(err instanceof ApiError ? err.message : 'No se pudo guardar')
      }
    } finally {
      setGuardando(false)
    }
  }

  function alPulsar() {
    // Sin sesión no se intenta la petición: ya sabemos que daría 401, y
    // gastarla solo para recibir el error es trabajo de más.
    if (!user) return setPidiendoCuenta(true)
    void guardar()
  }

  if (guardada) {
    return (
      <Button variant="contorno" size={size} disabled>
        En tu lista
      </Button>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <Button
          variant="marquesina"
          size={size}
          onClick={alPulsar}
          disabled={guardando}
        >
          {guardando ? 'Guardando…' : 'Guardar'}
        </Button>
        {error && (
          <p role="alert" className="text-xs text-error">
            {error}
          </p>
        )}
      </div>

      {pidiendoCuenta && !user && (
        <div className="max-w-sm">
          <AuthPanel
            motivo={`guardar ${titulo} en tu lista`}
            reclamar={reclamar}
            // AQUÍ está el "se guarda sola": en cuanto hay sesión, se ejecuta
            // la acción que se había quedado a medias.
            alEntrar={guardar}
          />
        </div>
      )}
    </div>
  )
}
