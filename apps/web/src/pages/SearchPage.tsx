// Búsqueda por título.
//
// Busca mientras se teclea, pero con debounce: escribir "interstellar" sin él
// serían doce peticiones a TMDB, once de ellas obsoletas antes de llegar.
//
// Y hay una segunda protección que pasa desapercibida: useFetch aborta la
// petición en vuelo al cambiar la búsqueda. Sin eso, dos respuestas pueden
// llegar desordenadas y la de "inter" pintarse DESPUÉS de la de
// "interstellar", dejando resultados que no corresponden a lo escrito.

import { useState } from 'react'
import { searchMovies } from '../api/movies'
import { MovieCard } from '../components/movies/MovieCard'
import { MovieGrid } from '../components/movies/MovieGrid'
import { FilmReel } from '../components/ui/FilmReel'
import { useDebounce } from '../hooks/useDebounce'
import { useFetch } from '../hooks/useFetch'

export function SearchPage() {
  const [texto, setTexto] = useState('')
  const consulta = useDebounce(texto.trim())

  // Con menos de 2 caracteres no se busca: "a" devolvería miles de resultados
  // sin ningún valor y gastaría una llamada por nada.
  const buscar = consulta.length >= 2

  const { datos, cargando, error } = useFetch(
    async (signal) => (buscar ? await searchMovies(consulta, 1, signal) : null),
    [consulta, buscar],
  )

  // Hay algo escrito pero el debounce aún no ha disparado: enseñar el carrete
  // ya evita que la pantalla parezca congelada mientras se teclea.
  const esperando = cargando && buscar

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <label htmlFor="buscar" className="font-titulo text-2xl font-semibold">
          Buscar por título
        </label>
        <div className="relative">
          <input
            id="buscar"
            type="search"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Matrix, Parásitos, Amélie..."
            autoComplete="off"
            className="w-full rounded-xl border border-linea bg-butaca px-4 py-3 pr-12 text-proyeccion placeholder:text-apagado focus:border-marquesina focus:outline-none"
          />
          {esperando && (
            <FilmReel
              size={22}
              className="absolute top-1/2 right-4 -translate-y-1/2 text-marquesina"
            />
          )}
        </div>
      </div>

      {error && (
        <p className="rounded-xl border border-linea bg-butaca p-4 text-sm text-tenue">
          {error.message}
        </p>
      )}

      {datos && datos.results.length === 0 && (
        <p className="py-10 text-center text-tenue">
          Ninguna película coincide con «{consulta}».
        </p>
      )}

      {datos && datos.results.length > 0 && (
        <div className="flex flex-col gap-4">
          <p className="font-dato text-xs text-tenue">
            {datos.totalResults.toLocaleString('es-MX')} resultados
          </p>
          <MovieGrid>
            {datos.results.map((m) => (
              <MovieCard key={m.id} movie={m} />
            ))}
          </MovieGrid>
        </div>
      )}

      {!buscar && !texto && (
        <p className="py-10 text-center text-tenue">
          Escribe el título de una película.
        </p>
      )}
    </div>
  )
}
