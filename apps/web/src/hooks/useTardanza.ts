// Avisa cuando algo lleva cargando MÁS de lo normal.
//
// Para qué: la API vive en el plan gratuito de Render, que apaga el servicio
// tras 15 minutos sin tráfico. La primera visita después lo despierta, y eso
// tarda hasta un minuto. Mientras tanto la página se ve cargada pero vacía, y
// parece rota.
//
// La condición es estricta A PROPÓSITO. Un aviso que sale en cada carga se
// convierte en ruido que nadie lee, y además mentiría: lo normal es que la
// respuesta llegue en milisegundos. Solo aparece cuando de verdad está
// pasando algo raro.

import { useEffect, useState } from 'react'

/**
 * Devuelve true cuando `cargando` lleva siendo true más de `ms`.
 *
 * El umbral por defecto son 3 segundos: muy por encima de una petición normal
 * (décimas) y muy por debajo de un arranque en frío (~50 s), así que no se
 * dispara por una red lenta cualquiera.
 */
export function useTardanza(cargando: boolean, ms = 3000): boolean {
  const [vencido, setVencido] = useState(false)

  useEffect(() => {
    // Si no se está cargando no hay nada que medir, y así no se toca el estado
    // durante el render del efecto.
    if (!cargando) return

    const t = setTimeout(() => setVencido(true), ms)

    return () => {
      // Si la respuesta llega antes del umbral, el temporizador se cancela y
      // el aviso NO llega a aparecer. Ese es todo el mecanismo.
      clearTimeout(t)
      // Y se rearma para la siguiente carga. Sin esto, una segunda petición
      // encontraría el contador ya vencido y enseñaría el aviso al instante,
      // justo lo contrario de lo que queremos.
      setVencido(false)
    }
  }, [cargando, ms])

  // Se deriva en lugar de guardarse: mientras no se esté cargando, el aviso no
  // tiene sentido aunque el temporizador hubiera vencido.
  return cargando && vencido
}
