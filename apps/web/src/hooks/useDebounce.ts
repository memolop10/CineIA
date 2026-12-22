// Retrasa un valor hasta que deja de cambiar durante un rato.
//
// Para qué sirve aquí: buscar mientras se teclea. Sin esto, escribir
// "interstellar" son DOCE peticiones a tu API y doce a TMDB, de las cuales
// once se quedan obsoletas antes de llegar. Con 350 ms de espera son una.
//
// Esto es el arreglo de verdad del problema; un límite de peticiones en el
// servidor sería solo la red por si esto falla. Conviene no confundirlos: un
// límite no evita las peticiones de más, solo hace que el buscador deje de
// funcionar cuando las provocas.

import { useEffect, useState } from 'react'

export function useDebounce<T>(valor: T, ms = 350): T {
  const [retrasado, setRetrasado] = useState(valor)

  useEffect(() => {
    const t = setTimeout(() => setRetrasado(valor), ms)

    // La clave está aquí: cada tecla cancela el temporizador anterior. Así
    // solo sobrevive el último, el de cuando la persona deja de escribir.
    return () => clearTimeout(t)
  }, [valor, ms])

  return retrasado
}
