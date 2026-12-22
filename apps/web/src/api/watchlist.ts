// Las llamadas de la lista de películas guardadas. Todas requieren sesión.

import { api } from './client'
import type { WatchStatus, WatchlistItem } from '../types'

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
