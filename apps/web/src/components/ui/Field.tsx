// Campo de formulario con su etiqueta y un hueco para el error.
//
// La etiqueta es un <label> de verdad, unido al input por id. No es un detalle
// cosmetico: al pulsar sobre el texto se enfoca el campo, y un lector de
// pantalla anuncia que se esta rellenando. Un <div> encima del input no hace
// ninguna de las dos cosas.

import type { InputHTMLAttributes } from 'react'

type Props = InputHTMLAttributes<HTMLInputElement> & {
  id: string
  label: string
  error?: string
}

export function Field({ id, label, error, className = '', ...props }: Props) {
  const errorId = `${id}-error`

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-xs font-medium text-tenue">
        {label}
      </label>
      <input
        id={id}
        // Le dice al lector de pantalla que el campo esta mal y donde esta el
        // motivo, en vez de dejar el error como texto suelto sin relacion.
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={[
          'rounded-lg border bg-sala px-3 py-2 text-sm text-proyeccion',
          'placeholder:text-apagado',
          error ? 'border-error' : 'border-linea',
          className,
        ].join(' ')}
        {...props}
      />
      {error && (
        <p id={errorId} className="text-xs text-error">
          {error}
        </p>
      )}
    </div>
  )
}
