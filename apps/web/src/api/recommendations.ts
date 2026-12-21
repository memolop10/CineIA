// Las llamadas de recomendaciones.

import { api } from './client'
import type { Recommendation } from '../types'

/**
 * Pide una recomendación a la IA.
 *
 * Es PÚBLICA: funciona con y sin sesión. Si hay cookie, el backend asocia la
 * recomendación a la cuenta; si no, la guarda con userId null.
 *
 * Tarda entre 7 y 17 segundos. Quien llame debe enseñar una espera en condiciones.
 */
export function pedirRecomendacion(prompt: string, signal?: AbortSignal) {
  return api<Recommendation>('/recommendations', {
    method: 'POST',
    body: { prompt },
    signal,
  })
}

/** El historial del usuario. Requiere sesión. */
export function getHistorial(signal?: AbortSignal) {
  return api<{ recommendations: Recommendation[] }>('/recommendations', { signal })
}
