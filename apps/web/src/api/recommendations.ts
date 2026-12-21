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

/**
 * Recupera una recomendación ya generada, por su id.
 *
 * Es lo que hace que volver atrás desde una ficha no repita la llamada a la
 * IA: los resultados se leen de la base de datos en vez de generarse otra vez.
 */
export function getRecomendacion(id: string, signal?: AbortSignal) {
  return api<Recommendation>(`/recommendations/${id}`, { signal })
}

/** El historial del usuario. Requiere sesión. */
export function getHistorial(signal?: AbortSignal) {
  return api<{ recommendations: Recommendation[] }>('/recommendations', { signal })
}
