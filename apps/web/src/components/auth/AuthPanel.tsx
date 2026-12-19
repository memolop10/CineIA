// El formulario de cuenta. UNO solo para entrar y para registrarse.
//
// No son dos pantallas porque no son dos momentos: desde el punto de vista de
// quien lo usa, los dos son "quiero hacer esto y me hace falta cuenta". La
// unica diferencia es si ya la tiene. Mantener dos formularios de dos campos
// identicos seria duplicar el trabajo y duplicar los sitios donde meter un
// fallo.
//
// Este componente NO sabe donde esta. Lo mismo se incrusta en una ficha de
// pelicula que se mete en un modal: quien lo usa decide el envoltorio.

import { useState } from 'react'
import { Button } from '../ui/Button'
import { Field } from '../ui/Field'

type Props = {
  /**
   * Que se iba a hacer cuando aparecio el formulario, en una frase.
   * Por ejemplo: "guardar Matrix en tu lista".
   *
   * Nombrar la accion concreta cambia mucho como se lee: "para guardar Matrix"
   * es una explicacion, "inicia sesion para continuar" es un peaje.
   */
  motivo?: string
}

export function AuthPanel({ motivo }: Props) {
  // Unica pieza de estado del scaffold, y es puramente visual: cual de las dos
  // caras se ensena. El envio de verdad llegara con la capa de datos.
  const [modo, setModo] = useState<'registro' | 'entrar'>('registro')

  const esRegistro = modo === 'registro'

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

      {/* Un <form> de verdad, aunque todavia no envie nada: asi el Enter dentro
          de un campo funciona solo, sin escuchar teclas a mano. */}
      <form className="flex flex-col gap-3" onSubmit={(e) => e.preventDefault()}>
        <Field
          id="auth-email"
          label="Correo electrónico"
          type="email"
          // autoComplete bien puesto es lo que hace que el gestor de
          // contrasenas del navegador ofrezca rellenarlo. Sin esto, la gente
          // escribe la contrasena a mano y acaba usando una mas debil.
          autoComplete="email"
          placeholder="tu@correo.com"
        />
        <Field
          id="auth-password"
          label="Contraseña"
          type="password"
          // Cambia segun el modo: le dice al gestor si debe PROPONER una
          // contrasena nueva o RECUPERAR la guardada.
          autoComplete={esRegistro ? 'new-password' : 'current-password'}
          placeholder={esRegistro ? 'mínimo 8 caracteres' : ''}
        />

        <Button type="submit" variant="marquesina" className="mt-1 self-start">
          {esRegistro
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
            onClick={() => setModo(esRegistro ? 'entrar' : 'registro')}
            className="text-marquesina underline underline-offset-2 hover:brightness-110"
          >
            {esRegistro ? 'Entrar' : 'Crear una'}
          </button>
        </p>

        {/* El beneficio se nombra con el numero real del limite. Un "desbloquea
            todo" generico no convence a nadie; "de 5 a 30" si. */}
        {esRegistro && (
          <p className="text-xs text-tenue">
            Con cuenta pasas de 5 a 30 recomendaciones cada cuarto de hora.
          </p>
        )}
      </div>
    </div>
  )
}
