// Guardar una película y decidir EN QUÉ ESTADO.
//
// La primera versión guardaba siempre como "quiero verla", y el resultado era
// que las pestañas de «Vistas» y «Favoritas» de Mi lista no se podían alcanzar
// nunca: la interfaz prometía tres estados y solo uno funcionaba.
//
// Aquí vive también el momento del registro: pulsar sin cuenta abre el
// formulario ahí mismo y, al crearla, la película se guarda SOLA. Sin eso la
// persona crearía la cuenta y se quedaría mirando la misma pantalla,
// preguntándose si funcionó.

import { useEffect, useRef, useState } from 'react'
import { guardarPelicula, quitarPelicula } from '../../api/watchlist'
import { ApiError } from '../../api/client'
import { useAuth } from '../../hooks/useAuth'
import { AuthPanel } from '../auth/AuthPanel'
import { Button } from '../ui/Button'
import type { WatchStatus } from '../../types'

// El texto dice qué significa el estado, no cómo se llama en la base de datos.
// "Quiero verla" se entiende sola; "PENDING" hay que traducirla mentalmente.
const ESTADOS: { valor: WatchStatus; texto: string; punto: string }[] = [
  { valor: 'PENDING', texto: 'Quiero verla', punto: 'bg-tenue' },
  { valor: 'WATCHED', texto: 'Ya la vi', punto: 'bg-vista' },
  { valor: 'FAVORITE', texto: 'Favorita', punto: 'bg-favorita' },
]

type Props = {
  tmdbId: number
  /** Para nombrarla en la frase del registro: "para guardar Matrix...". */
  titulo: string
  /** El estado actual, si ya está guardada. */
  estadoActual?: WatchStatus | null
  /** Id de la recomendación de donde viene, para no perderla al registrarse. */
  reclamar?: string
  /** Se llama tras guardar, cambiar o quitar, por si hay que releer una lista. */
  alCambiar?: () => void
  size?: 'sm' | 'md'
}

export function SaveButton({
  tmdbId,
  titulo,
  estadoActual = null,
  reclamar,
  alCambiar,
  size = 'md',
}: Props) {
  const { user } = useAuth()
  const [estado, setEstado] = useState<WatchStatus | null>(estadoActual)
  const [abierto, setAbierto] = useState(false)
  const [pidiendoCuenta, setPidiendoCuenta] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Qué estado se eligió antes de que el formulario de cuenta apareciera, para
  // aplicarlo en cuanto haya sesión.
  const pendiente = useRef<WatchStatus | null>(null)
  const caja = useRef<HTMLDivElement>(null)

  // Cerrar el menú al pulsar fuera o al pulsar Escape. Las dos cosas se dan
  // por supuestas en cualquier menú, y sin ellas se queda abierto estorbando.
  useEffect(() => {
    if (!abierto) return

    function fuera(e: MouseEvent) {
      if (!caja.current?.contains(e.target as Node)) setAbierto(false)
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') setAbierto(false)
    }

    document.addEventListener('mousedown', fuera)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('mousedown', fuera)
      document.removeEventListener('keydown', escape)
    }
  }, [abierto])

  async function aplicar(nuevo: WatchStatus) {
    setAbierto(false)
    setOcupado(true)
    setError(null)
    try {
      // PUT es un upsert: mandar otro estado lo cambia, no duplica la fila.
      await guardarPelicula(tmdbId, nuevo)
      setEstado(nuevo)
      setPidiendoCuenta(false)
      pendiente.current = null
      alCambiar?.()
    } catch (err) {
      // Si la sesión caducó entre que se cargó la página y se pulsó, la API
      // responde 401. En vez de un error, se ofrece entrar: es lo que de
      // verdad resuelve el problema.
      if (err instanceof ApiError && err.necesitaSesion) {
        pendiente.current = nuevo
        setPidiendoCuenta(true)
      } else {
        setError(err instanceof ApiError ? err.message : 'No se pudo guardar')
      }
    } finally {
      setOcupado(false)
    }
  }

  async function quitar() {
    setAbierto(false)
    setOcupado(true)
    setError(null)
    try {
      await quitarPelicula(tmdbId)
      setEstado(null)
      alCambiar?.()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo quitar')
    } finally {
      setOcupado(false)
    }
  }

  function elegir(nuevo: WatchStatus) {
    // Sin sesión no se intenta la petición: ya sabemos que daría 401, y
    // gastarla solo para recibir el error es trabajo de más.
    if (!user) {
      pendiente.current = nuevo
      setAbierto(false)
      setPidiendoCuenta(true)
      return
    }
    void aplicar(nuevo)
  }

  const actual = ESTADOS.find((e) => e.valor === estado)

  return (
    <div ref={caja} className="relative flex flex-col gap-2">
      <Button
        variant={estado ? 'contorno' : 'marquesina'}
        size={size}
        disabled={ocupado}
        onClick={() => setAbierto((v) => !v)}
        // Le dice al lector de pantalla que esto abre algo y si está abierto.
        aria-haspopup="menu"
        aria-expanded={abierto}
      >
        {ocupado ? (
          'Un momento…'
        ) : actual ? (
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${actual.punto}`} />
            {actual.texto}
          </span>
        ) : (
          'Guardar'
        )}
      </Button>

      {abierto && (
        <div
          role="menu"
          className="absolute top-full left-0 z-10 mt-1 flex min-w-48 flex-col rounded-xl border border-linea bg-palco p-1 shadow-xl"
        >
          {ESTADOS.map(({ valor, texto, punto }) => (
            <button
              key={valor}
              role="menuitem"
              type="button"
              onClick={() => elegir(valor)}
              className={[
                'flex items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition',
                valor === estado
                  ? 'bg-butaca text-proyeccion'
                  : 'text-tenue hover:bg-butaca hover:text-proyeccion',
              ].join(' ')}
            >
              <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${punto}`} />
              {texto}
              {valor === estado && <span className="ml-auto text-marquesina">✓</span>}
            </button>
          ))}

          {estado && (
            <button
              role="menuitem"
              type="button"
              onClick={quitar}
              className="mt-1 border-t border-linea px-3 pt-2.5 pb-2 text-left text-sm text-tenue transition hover:text-error"
            >
              Quitar de mi lista
            </button>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs text-error">
          {error}
        </p>
      )}

      {pidiendoCuenta && !user && (
        <div className="max-w-sm">
          <AuthPanel
            motivo={`guardar ${titulo} en tu lista`}
            reclamar={reclamar}
            // AQUÍ está el "se guarda sola": en cuanto hay sesión, se aplica el
            // estado que se había elegido antes de que apareciera el formulario.
            alEntrar={() => aplicar(pendiente.current ?? 'PENDING')}
          />
        </div>
      )}
    </div>
  )
}
