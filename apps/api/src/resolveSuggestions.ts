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

// Cuanto vale cada senal al elegir entre los resultados de TMDB. Ver el
// comentario largo dentro de pickMatch: son sumandos, no una jerarquia.
//
// Titulo y ano pesan igual a proposito. Cada uno falla en casos distintos y
// ninguno es mas fiable que el otro: la IA se equivoca de ano tanto como da
// el titulo original romanizado.
const PESO_TITULO = 2
const PESO_ANO = 2
// Dividido entre la posicion, asi que el primer resultado se lleva 1.5 y el
// quinto 0.3. Nunca basta por si solo: ese es el trabajo del umbral.
const PESO_POPULARIDAD = 1.5
// El minimo para aceptar un resultado. Por debajo se descarta la sugerencia.
const UMBRAL = 2.5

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

  // POR QUE SE PUNTUA EN VEZ DE APLICAR REGLAS EN ORDEN.
  //
  // Hubo dos intentos previos, y cada uno arreglaba un caso rompiendo el otro:
  //
  //   Ano primero  "The Matrix (2001)" (ano equivocado) devolvia "The Matrix
  //                Revisited", un documental de 2001.
  //   Titulo primero  "Paprika (2006)" con el titulo original romanizado en
  //                vez de パプリカ devolvia la Paprika italiana de 1959, porque
  //                CINCO peliculas se llaman exactamente asi.
  //
  // El fallo era tratar las senales como una jerarquia fija, cuando lo que
  // cambia es cuanto vale cada una en esa busqueda concreta. En Matrix el ano
  // era el dato malo; en Paprika, el titulo.
  //
  // Mirando los resultados reales de los dos casos aparece lo que tenian en
  // comun: LA PELICULA CORRECTA ERA LA PRIMERA DE TMDB EN AMBOS. Su orden por
  // popularidad ya hace la mayor parte del trabajo, y el titulo y el ano
  // confirman o descartan.
  //
  // Asi que cada candidato suma puntos y gana el mejor. Ninguna senal manda
  // sobre las otras: se suman.

  const puntuar = (r: Movie, posicion: number): number => {
    let p = 0
    if (tituloCoincide(r)) p += PESO_TITULO
    if (anoCoincide(r)) p += PESO_ANO
    // La popularidad decae rapido: el primero vale mucho, el quinto casi nada.
    // TMDB ordena por lo conocida que es la pelicula, y la IA recomienda cine
    // que la gente conoce.
    p += PESO_POPULARIDAD / (1 + posicion)
    return p
  }

  let mejor: Movie | null = null
  let mejorPuntos = 0

  results.forEach((r, i) => {
    const p = puntuar(r, i)
    if (p > mejorPuntos) {
      mejor = r
      mejorPuntos = p
    }
  })

  // EL UMBRAL ES LO QUE DESCARTA LAS ALUCINACIONES.
  //
  // Sin el, el primer resultado de cualquier busqueda ganaria por su sola
  // posicion: una pelicula inventada devolveria lo primero que TMDB tuviera a
  // mano, con la explicacion de otra pelicula pegada.
  //
  // Con 2.5, hace falta que el titulo O el ano encajen ademas de estar bien
  // colocado. Solo la popularidad no basta.
  return mejorPuntos >= UMBRAL ? mejor : null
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
