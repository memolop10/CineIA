// Las llamadas de películas, con el tipo de lo que devuelve cada una.
//
// Existe este archivo, y no llamar a api() desde los componentes, para que las
// rutas y sus tipos estén en un sitio: si mañana /popular empieza a devolver
// otra cosa, se arregla aquí y TypeScript señala todo lo que haya que tocar.

import { api } from './client'
import type { MovieDetails, SearchResult } from '../types'

export function getPopular(page = 1, signal?: AbortSignal) {
  return api<SearchResult>(`/movies/popular?page=${page}`, { signal })
}

export function searchMovies(q: string, page = 1, signal?: AbortSignal) {
  // encodeURIComponent: sin esto, una búsqueda con & o # rompería la URL y
  // llegaría cortada al servidor.
  return api<SearchResult>(
    `/movies/search?q=${encodeURIComponent(q)}&page=${page}`,
    { signal },
  )
}

export function getMovie(id: number, signal?: AbortSignal) {
  return api<MovieDetails>(`/movies/${id}`, { signal })
}
