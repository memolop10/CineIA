// El aviso de que el servidor está despertando.
//
// Nunca se pinta solo: quien lo usa decide cuándo, y la condición es que algo
// lleve cargando más de tres segundos. Ver useTardanza.
//
// El texto NO afirma la causa, porque no la sabemos: desde el navegador no hay
// forma de distinguir un servidor dormido de una red lenta. Dice qué está
// pasando («tarda más de lo normal») y cuál es la explicación más probable,
// sin presentarla como un hecho.
//
// Discreto a propósito: es una explicación, no un error. Nada de rojo, nada de
// iconos de alarma.

import { FilmReel } from './FilmReel'

export function AvisoDespertando() {
  return (
    <p
      // role="status" + aria-live: el lector de pantalla lo anuncia cuando
      // aparece, que es justo cuando hace falta. Sin esto, quien no ve la
      // pantalla se queda esperando sin saber por qué.
      role="status"
      aria-live="polite"
      className="flex items-start gap-3 rounded-xl border border-linea bg-butaca p-4 text-sm text-tenue"
    >
      <FilmReel size={18} className="mt-0.5 shrink-0 text-marquesina" />
      <span>
        Esto tarda más de lo normal. Si es la primera visita en un rato, el
        servidor está despertando y puede llevar hasta un minuto. Las siguientes
        van rápidas.
      </span>
    </p>
  )
}
