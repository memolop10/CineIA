// Búsqueda por título.
//
// Aquí es donde irá el debounce: buscar mientras se teclea convierte
// "interstellar" en 12 peticiones a TMDB. Esperar ~300ms a que la persona pare
// las reduce a una. El límite en el servidor será la red por si esto falla,
// no el arreglo.

import { MovieCard } from '../components/movies/MovieCard'
import { MovieGrid } from '../components/movies/MovieGrid'
import { POPULARES } from '../fixtures/peliculas'

export function SearchPage() {
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <label htmlFor="buscar" className="font-titulo text-2xl font-semibold">
          Buscar por título
        </label>
        <input
          id="buscar"
          type="search"
          placeholder="Matrix, Parásitos, Amélie..."
          className="rounded-xl border border-linea bg-butaca px-4 py-3 text-proyeccion placeholder:text-apagado focus:border-marquesina focus:outline-none"
        />
      </div>

      <MovieGrid>
        {POPULARES.map((m) => (
          <MovieCard key={m.id} movie={m} />
        ))}
      </MovieGrid>
    </div>
  )
}
