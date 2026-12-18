// Traduce lo que propone la IA a peliculas reales de TMDB.
//
// Este es el puente entre dos mundos que no se conocen: Gemini habla de
// "Parasitos (2019)" y el resto del proyecto trabaja con el id 496243.
//
// Es la parte mas delicada de la funcionalidad, por tres motivos:
//
//   1. La IA puede inventarse peliculas. Existen de verdad la mayoria, pero no
//      todas, y una que no existe no se puede guardar ni pintar.
//   2. Los titulos en espanol se repiten y se confunden. En una prueba real
//      Gemini devolvio "Origen / Source Code (2011)": "Origen" es el titulo en
//      espanol de Inception, no de Source Code. Buscar por el titulo en
//      espanol habria guardado la pelicula equivocada.
//   3. Una busqueda en TMDB devuelve muchos resultados y hay que elegir UNO,
//      sabiendo que elegir mal es peor que no elegir.
//
// La estrategia: buscar por titulo ORIGINAL (que es unico y no se traduce) y
// confirmar con el ano. Lo que no se pueda confirmar, se descarta en silencio.

import { getMoviesCached } from './movieCache.js'
import { searchMovies } from './tmdb.js'
import type { Suggestion } from './gemini.js'
import type { Movie, MovieDetails } from './tmdb.js'

// Cuantos anos de diferencia se toleran entre lo que dice la IA y TMDB.
//
// No es laxitud: una pelicula estrenada en festivales en diciembre y en salas
// en enero aparece con un ano u otro segun la fuente, y TMDB usa la fecha de
// estreno global. Un ano de margen cubre ese desfase sin llegar a confundir dos
// peliculas distintas con el mismo titulo.
const YEAR_TOLERANCE = 1

// Pasa a minusculas y quita los acentos, para que "Amelie" encuentre a
// "Amélie". El truco: normalize('NFD') separa cada letra acentuada en letra +
// marca de acento, y el rango ̀-ͯ borra esas marcas sueltas.
function normalizar(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
}

export type ResolvedMovie = {
  tmdbId: number
  // El porque que dio la IA. Se arrastra hasta aqui porque es la mitad del
  // valor del producto: sin el, esto es una lista de titulos cualquiera.
  reason: string
  movie: MovieDetails
}

// Elige el mejor resultado de TMDB para una sugerencia, o null si ninguno
// convence. Null es una respuesta legitima y frecuente, no un fallo.
function pickMatch(suggestion: Suggestion, results: Movie[]): Movie | null {
  if (results.length === 0) return null

  const objetivo = normalizar(suggestion.originalTitle)
  const tituloCoincide = (r: Movie) =>
    normalizar(r.originalTitle) === objetivo || normalizar(r.title) === objetivo

  const anoCoincide = (r: Movie) =>
    r.year !== null && Math.abs(r.year - suggestion.year) <= YEAR_TOLERANCE

  // EL ORDEN DE ESTAS TRES COMPROBACIONES IMPORTA, y no es el intuitivo.
  //
  // La primera version filtraba por ano antes de mirar el titulo, y con
  // "The Matrix (2001)" (ano equivocado, la pelicula es de 1999) devolvia
  // "The Matrix Revisited", un documental de 2001. El ano cuadraba y el titulo
  // se parecia lo justo para colarse.
  //
  // El titulo identifica la pelicula; el ano solo desempata entre homonimas.
  // Por eso el titulo exacto manda sobre el ano, y no al reves.

  // 1. Titulo exacto Y ano correcto: no hay duda posible.
  const ideal = results.find((r) => tituloCoincide(r) && anoCoincide(r))
  if (ideal) return ideal

  // 2. Titulo exacto aunque el ano no cuadre. Cubre que la IA se equivoque de
  //    ano en una pelicula que si existe, que es lo que pasaba arriba.
  const porTitulo = results.find(tituloCoincide)
  if (porTitulo) return porTitulo

  // 3. Sin titulo exacto en ningun resultado, se acepta el ano como ultimo
  //    recurso: cubre diferencias de puntuacion o articulos ("El club de la
  //    lucha" vs "El club de la pelea"). TMDB ordena por popularidad, asi que
  //    el primero es el mas conocido de ese ano.
  const porAno = results.filter(anoCoincide)
  if (porAno.length > 0) return porAno[0]

  // Hay resultados, pero ninguno es creible. Se descarta: devolver la pelicula
  // equivocada con una explicacion que no le corresponde es peor que devolver
  // una recomendacion menos.
  return null
}

// Busca una sugerencia en TMDB. Dos intentos: titulo original y, si falla,
// titulo en espanol.
async function findOne(suggestion: Suggestion): Promise<Movie | null> {
  // El titulo original es la mejor apuesta: no se traduce, asi que es el mismo
  // en TMDB que en cualquier otra fuente.
  const porOriginal = await searchMovies(suggestion.originalTitle)
  const match = pickMatch(suggestion, porOriginal.results)
  if (match) return match

  // Segunda oportunidad con el titulo en espanol. Util cuando la IA se
  // equivoca al dar el original pero acierta el traducido.
  if (suggestion.title.toLowerCase() !== suggestion.originalTitle.toLowerCase()) {
    const porEspanol = await searchMovies(suggestion.title)
    return pickMatch(suggestion, porEspanol.results)
  }

  return null
}

// --- La funcion que usa la ruta ----------------------------------------------
//
// Devuelve solo lo que se pudo confirmar, EN EL ORDEN en que lo propuso la IA.
// Si pedimos 6 y se resuelven 4, se devuelven 4: la alternativa seria inventar
// relleno o fallar entera, y ninguna de las dos ayuda a nadie.

export async function resolveSuggestions(suggestions: Suggestion[]): Promise<ResolvedMovie[]> {
  // Las busquedas van en paralelo. allSettled porque una busqueda que falle (un
  // 503 de TMDB, por ejemplo) no debe tumbar las demas.
  const busquedas = await Promise.allSettled(suggestions.map(findOne))

  // Parejas sugerencia-pelicula de las que si se encontraron.
  const encontradas: { suggestion: Suggestion; match: Movie }[] = []
  const vistos = new Set<number>()

  busquedas.forEach((r, idx) => {
    if (r.status !== 'fulfilled' || r.value === null) return

    // Dos sugerencias distintas pueden acabar en la misma pelicula (la IA
    // repite, o dos titulos resuelven al mismo id). Se queda la primera: la
    // tabla tiene un @@unique([recommendationId, tmdbId]) que rechazaria la
    // segunda, y es mejor filtrarlo aqui que dejar que falle el guardado.
    if (vistos.has(r.value.id)) return
    vistos.add(r.value.id)

    encontradas.push({ suggestion: suggestions[idx], match: r.value })
  })

  if (encontradas.length === 0) return []

  // La busqueda de TMDB devuelve datos basicos (sin duracion ni generos), asi
  // que hace falta la ficha completa. Se piden por la cache: en una segunda
  // recomendacion parecida, la mayoria ya estaran guardadas.
  const detalles = await getMoviesCached(encontradas.map((e) => e.match.id))

  return encontradas
    .filter((e) => detalles.has(e.match.id))
    .map((e) => ({
      tmdbId: e.match.id,
      reason: e.suggestion.reason,
      movie: detalles.get(e.match.id)!,
    }))
}
