// El formulario de cuenta. UNO solo para entrar y para registrarse.
//
// No son dos pantallas porque no son dos momentos: desde el punto de vista de
// quien lo usa, los dos son "quiero hacer esto y me hace falta cuenta". La
// única diferencia es si ya la tiene. Mantener dos formularios de dos campos
// idénticos sería duplicar el trabajo y duplicar los sitios donde meter un
// fallo.
//
// Este componente NO sabe dónde está. Lo mismo se incrusta en una ficha de
// película que se mete en un modal: quien lo usa decide el envoltorio.

import { useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { ApiError } from '../../api/client'
import { Button } from '../ui/Button'
import { Field } from '../ui/Field'

type Props = {
  /**
   * Qué se iba a hacer cuando apareció el formulario, en una frase.
   * Por ejemplo: "guardar Matrix en tu lista".
   *
   * Nombrar la acción concreta cambia mucho cómo se lee: "para guardar Matrix"
   * es una explicación, "inicia sesión para continuar" es un peaje.
   */
  motivo?: string

  /**
   * Qué hacer cuando la sesión queda abierta.
   *
   * Es lo que hace que la película se guarde SOLA después de registrarse, sin
   * que la persona tenga que volver a pulsar el botón que la trajo aquí.
   */
  alEntrar?: () => void

  /**
   * Id de la recomendación que se acaba de pedir sin cuenta, para que no se
   * pierda al registrarse.
   */
  reclamar?: string
}

export function AuthPanel({ motivo, alEntrar, reclamar }: Props) {
  const { registrarse, iniciarSesion } = useAuth()

  const [modo, setModo] = useState<'registro' | 'entrar'>('registro')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  const esRegistro = modo === 'registro'

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    if (enviando) return

    setEnviando(true)
    setError(null)

    try {
      const datos = { email, password, claimRecommendationId: reclamar }
      if (esRegistro) await registrarse(datos)
      else await iniciarSesion(datos)
      alEntrar?.()
    } catch (err) {
      // Los mensajes de la API están escritos para leerse («Ese email ya tiene
      // una cuenta»), así que se enseñan tal cual en lugar de inventar otros.
      setError(
        err instanceof ApiError ? err.message : 'No se pudo conectar con el servidor',
      )
    } finally {
      setEnviando(false)
    }
  }

  function cambiarModo() {
    setModo(esRegistro ? 'entrar' : 'registro')
    // El error del modo anterior deja de tener sentido: «ese email ya tiene
    // una cuenta» es justo el motivo por el que alguien pasa a «Entrar».
    setError(null)
  }

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-marquesina bg-palco p-5">
      <p className="text-sm leading-relaxed text-proyeccion">
        {motivo ? (
          <>
            Para {motivo} necesitas una cuenta.{' '}
            {esRegistro && <>Son dos campos y vuelves justo aquí.</>}
          </>
        ) : (
          <>{esRegistro ? 'Crea tu cuenta de CineIA.' : 'Entra en tu cuenta.'}</>
        )}
      </p>

      <form className="flex flex-col gap-3" onSubmit={enviar}>
        <Field
          id="auth-email"
          label="Correo electrónico"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          // autoComplete bien puesto es lo que hace que el gestor de
          // contraseñas del navegador ofrezca rellenarlo. Sin esto, la gente
          // escribe la contraseña a mano y acaba usando una más débil.
          autoComplete="email"
          placeholder="tu@correo.com"
        />
        <Field
          id="auth-password"
          label="Contraseña"
          type="password"
          required
          // El mismo mínimo que valida la API: avisa antes de gastar una
          // petición que el servidor va a rechazar igual.
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          // Cambia según el modo: le dice al gestor si debe PROPONER una
          // contraseña nueva o RECUPERAR la guardada.
          autoComplete={esRegistro ? 'new-password' : 'current-password'}
          placeholder={esRegistro ? 'mínimo 8 caracteres' : ''}
        />

        {error && (
          // role="alert" hace que el lector de pantalla lo anuncie en cuanto
          // aparece. Sin esto, quien no ve la pantalla rellena el formulario
          // otra vez sin saber qué falló.
          <p role="alert" className="text-sm text-error">
            {error}
          </p>
        )}

        <Button
          type="submit"
          variant="marquesina"
          disabled={enviando}
          className="mt-1 self-start"
        >
          {enviando
            ? 'Un momento…'
            : esRegistro
              ? motivo
                ? 'Crear cuenta y guardar'
                : 'Crear cuenta'
              : motivo
                ? 'Entrar y guardar'
                : 'Entrar'}
        </Button>
      </form>

      <div className="flex flex-col gap-2 border-t border-linea pt-3">
        <p className="text-xs text-tenue">
          {esRegistro ? '¿Ya tienes cuenta?' : '¿Todavía no tienes cuenta?'}{' '}
          <button
            type="button"
            onClick={cambiarModo}
            className="text-marquesina underline underline-offset-2 hover:brightness-110"
          >
            {esRegistro ? 'Entrar' : 'Crear una'}
          </button>
        </p>

        {/* El beneficio se nombra con el número real del límite. Un "desbloquea
            todo" genérico no convence a nadie; "de 5 a 30" sí. */}
        {esRegistro && (
          <p className="text-xs text-tenue">
            Con cuenta pasas de 5 a 30 recomendaciones cada cuarto de hora.
          </p>
        )}
      </div>
    </div>
  )
}
