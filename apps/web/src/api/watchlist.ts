// Las llamadas de la lista de películas guardadas. Todas requieren sesión.

import { ApiError, api } from './client'
import type { WatchStatus, WatchlistItem } from '../types'

/**
 * En qué estado está una película de tu lista, o null si no está.
 *
 * Los dos casos que devuelven null son normales, no fallos:
 *   404 -> no la has guardado
 *   401 -> no has entrado, así que no tienes lista
 *
 * Tratarlos como errores obligaría a cada pantalla a distinguirlos, cuando
 * para pintar el botón los tres casos significan lo mismo: "no guardada".
 */
export async function getEstadoPelicula(tmdbId: number, signal?: AbortSignal) {
  try {
    const item = await api<Omit<WatchlistItem, 'movie'>>(`/watchlist/${tmdbId}`, { signal })
    return item.status
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.necesitaSesion)) {
      return null
    }
    throw err
  }
}

export function getWatchlist(status?: WatchStatus, signal?: AbortSignal) {
  const query = status ? `?status=${status}` : ''
  return api<{ items: WatchlistItem[] }>(`/watchlist${query}`, { signal })
}

/** Guarda o cambia el estado. PUT porque es idempotente: repetirlo no duplica. */
export function guardarPelicula(tmdbId: number, status: WatchStatus = 'PENDING') {
  return api<Omit<WatchlistItem, 'movie'>>(`/watchlist/${tmdbId}`, {
    method: 'PUT',
    body: { status },
  })
}

export function quitarPelicula(tmdbId: number) {
  return api<void>(`/watchlist/${tmdbId}`, { method: 'DELETE' })
}
