// Tests del emparejador de titulos.
//
// Es la logica mas fragil del proyecto y la unica que ya produjo un bug real:
// filtrar por ano antes que por titulo hacia que "The Matrix (2001)" resolviera
// a "The Matrix Revisited", un documental. El caso esta abajo, y existe para
// que ese fallo no vuelva.
//
// TMDB va mockeado entero. No se prueba que TMDB funcione, sino COMO ELEGIMOS
// entre lo que devuelve: para eso hay que controlar exactamente lo que llega.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Movie, MovieDetails, SearchResult } from './tmdb.js'
import type { Suggestion } from './gemini.js'

vi.mock('./tmdb.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./tmdb.js')>()),
  searchMovies: vi.fn(),
}))
vi.mock('./movieCache.js', () => ({ getMoviesCached: vi.fn() }))

const { searchMovies } = await import('./tmdb.js')
const { getMoviesCached } = await import('./movieCache.js')
const { resolveSuggestions } = await import('./resolveSuggestions.js')

function resultado(id: number, title: string, originalTitle: string, year: number): Movie {
  return {
    id,
    title,
    originalTitle,
    overview: '',
    posterUrl: null,
    backdropUrl: null,
    releaseDate: `${year}-01-01`,
    year,
    rating: 8,
    voteCount: 100,
  }
}

function busqueda(results: Movie[]): SearchResult {
  return { page: 1, totalPages: 1, totalResults: results.length, results }
}

function sugerencia(title: string, originalTitle: string, year: number): Suggestion {
  return { title, originalTitle, year, reason: 'porque si' }
}

// El cache devuelve una ficha para cualquier id que se le pida, para que los
// tests se centren en el emparejamiento y no en los detalles.
beforeEach(() => {
  vi.mocked(getMoviesCached).mockImplementation(async (ids: number[]) => {
    return new Map(ids.map((id) => [id, { id } as MovieDetails]))
  })
})

describe('eleccion del resultado correcto', () => {
  it('elige el que coincide en titulo y ano', async () => {
    vi.mocked(searchMovies).mockResolvedValue(
      busqueda([
        resultado(999, 'Otra cosa', 'Something Else', 1999),
        resultado(603, 'Matrix', 'The Matrix', 1999),
      ]),
    )

    const r = await resolveSuggestions([sugerencia('Matrix', 'The Matrix', 1999)])

    expect(r).toHaveLength(1)
    expect(r[0].tmdbId).toBe(603)
  })

  // LOS DATOS DE ESTOS DOS TESTS SON REALES, copiados de lo que devuelve TMDB.
  //
  // No es pedanteria: la primera version de este archivo inventaba resultados
  // simplificados y puso el documental de Matrix EN PRIMERA POSICION, algo que
  // TMDB nunca hace. El test pasaba y el codigo fallaba contra la API de
  // verdad. Un mock que no se parece a la realidad da una confianza falsa, que
  // es peor que no tener test.

  it('EL PRIMER BUG: ano equivocado en una pelicula conocida', async () => {
    // Resultados reales de searchMovies("The Matrix"), en su orden real.
    // Fijate en que hay DOS titulos exactos: 603 y 1386216.
    vi.mocked(searchMovies).mockResolvedValue(
      busqueda([
        resultado(603, 'Matrix', 'The Matrix', 1999),
        resultado(604, 'Matrix recargado', 'The Matrix Reloaded', 2003),
        resultado(624860, 'Matrix resurrecciones', 'The Matrix Resurrections', 2021),
        resultado(605, 'Matrix: Revoluciones', 'The Matrix Revolutions', 2003),
        resultado(14543, 'The Matrix Revisited', 'The Matrix Revisited', 2001),
        resultado(1386216, 'The Matrix', 'The Matrix', 2004),
      ]),
    )

    // La IA se equivoca de ano: Matrix es de 1999, no de 2001.
    const r = await resolveSuggestions([sugerencia('Matrix', 'The Matrix', 2001)])

    // 603 gana por titulo exacto (+2) y primera posicion (+1.5) = 3.5, frente
    // al documental, que solo tiene el ano (+2) y la quinta posicion (+0.3).
    expect(r[0].tmdbId).toBe(603)
  })

  it('EL SEGUNDO BUG: el titulo original mal y cinco homonimas', async () => {
    // Resultados reales de searchMovies("Paprika"), en su orden real.
    //
    // La IA propuso "Paprika (2006)" con el titulo original romanizado en vez
    // de パプリカ, asi que el anime NO coincide de titulo. Y CINCO peliculas se
    // llaman exactamente "Paprika". La version anterior daba prioridad
    // absoluta al titulo exacto y elegia la italiana de 1959.
    vi.mocked(searchMovies).mockResolvedValue(
      busqueda([
        resultado(4977, 'Paprika: El reino de los sueños', 'パプリカ', 2006),
        resultado(315646, 'Paprika', 'Paprika', 1959),
        resultado(1179987, 'Paprika', 'Paprika', 1933),
        resultado(492038, 'Paprika', 'Paprika', 1932),
        resultado(493397, 'Paprika', 'Paprika', 2018),
      ]),
    )

    const r = await resolveSuggestions([sugerencia('Paprika', 'Paprika', 2006)])

    // 4977 gana por ano (+2) y primera posicion (+1.5) = 3.5, frente a la de
    // 1959, que tiene el titulo (+2) y la segunda posicion (+0.75) = 2.75.
    expect(r[0].tmdbId).toBe(4977)
  })

  it('cuando ninguna senal es fuerte, descarta en vez de adivinar', async () => {
    // Resultados plausibles pero flojos: el titulo no coincide, el ano tampoco.
    // Solo queda la posicion, y eso NO basta.
    vi.mocked(searchMovies).mockResolvedValue(
      busqueda([
        resultado(111, 'Otra cosa', 'Something Unrelated', 1975),
        resultado(222, 'Y otra mas', 'Another Thing', 1980),
      ]),
    )

    const r = await resolveSuggestions([sugerencia('Zorg', 'The Last Voyage of Zorg', 2017)])

    // Sin umbral, el primer resultado ganaria por su sola posicion y
    // devolveriamos una pelicula al azar con la explicacion de otra.
    expect(r).toHaveLength(0)
  })

  it('el titulo exacto en primera posicion basta aunque falle el ano', async () => {
    // Si la IA nombra bien una pelicula que existe y se equivoca de ano, y ese
    // titulo es lo primero que devuelve TMDB, se acepta: es lo que haria
    // cualquiera. 2 + 1.5 = 3.5, por encima del umbral.
    vi.mocked(searchMovies).mockResolvedValue(
      busqueda([
        resultado(315646, 'Paprika', 'Paprika', 1959),
        resultado(492038, 'Paprika', 'Paprika', 1932),
      ]),
    )

    const r = await resolveSuggestions([sugerencia('Paprika', 'Paprika', 1990)])

    expect(r[0].tmdbId).toBe(315646)
  })

  it('acepta el ano como ultimo recurso si ningun titulo encaja', async () => {
    vi.mocked(searchMovies).mockResolvedValue(
      busqueda([resultado(550, 'El club de la pelea', 'Fight Club', 1999)]),
    )

    // Titulo traducido distinto del que conoce TMDB: ni el original ni el
    // espanol coinciden exactamente, pero el ano si.
    const r = await resolveSuggestions([sugerencia('El club de la lucha', 'Fight Clubb', 1999)])

    expect(r[0].tmdbId).toBe(550)
  })

  it('ignora los acentos al comparar titulos', async () => {
    vi.mocked(searchMovies).mockResolvedValue(
      busqueda([resultado(194, 'Amélie', 'Le Fabuleux Destin d’Amélie Poulain', 2001)]),
    )

    // Sin normalizar, "Amelie" nunca encontraria a "Amélie".
    const r = await resolveSuggestions([sugerencia('Amelie', 'Amélie', 2001)])

    expect(r[0].tmdbId).toBe(194)
  })

  it('tolera un ano de diferencia', async () => {
    vi.mocked(searchMovies).mockResolvedValue(
      busqueda([resultado(496243, 'Parásitos', 'Gisaengchung', 2019)]),
    )

    // Estreno en festival un ano y en salas al siguiente: pasa de verdad.
    const r = await resolveSuggestions([sugerencia('Parasitos', 'Gisaengchung', 2020)])

    expect(r[0].tmdbId).toBe(496243)
  })
})

describe('descartes', () => {
  it('descarta una pelicula inventada por la IA', async () => {
    vi.mocked(searchMovies).mockResolvedValue(busqueda([]))

    const r = await resolveSuggestions([sugerencia('Zorg', 'The Last Voyage of Zorg', 2017)])

    expect(r).toHaveLength(0)
  })

  it('descarta cuando hay resultados pero ninguno es creible', async () => {
    vi.mocked(searchMovies).mockResolvedValue(
      busqueda([resultado(111, 'Cualquier cosa', 'Something Unrelated', 1975)]),
    )

    const r = await resolveSuggestions([sugerencia('Zorg', 'The Last Voyage of Zorg', 2017)])

    // Devolver la pelicula equivocada con la explicacion de otra es peor que
    // devolver una recomendacion menos.
    expect(r).toHaveLength(0)
  })

  it('una busqueda que falla no tumba a las demas', async () => {
    vi.mocked(searchMovies)
      .mockRejectedValueOnce(new Error('TMDB caido'))
      .mockResolvedValue(busqueda([resultado(603, 'Matrix', 'The Matrix', 1999)]))

    const r = await resolveSuggestions([
      sugerencia('La que falla', 'The One That Fails', 2000),
      sugerencia('Matrix', 'The Matrix', 1999),
    ])

    expect(r).toHaveLength(1)
    expect(r[0].tmdbId).toBe(603)
  })
})

describe('duplicados y orden', () => {
  it('fusiona dos sugerencias que resuelven a la misma pelicula', async () => {
    vi.mocked(searchMovies).mockResolvedValue(
      busqueda([resultado(603, 'Matrix', 'The Matrix', 1999)]),
    )

    const r = await resolveSuggestions([
      sugerencia('Matrix', 'The Matrix', 1999),
      sugerencia('Matrix', 'The Matrix', 1999),
    ])

    // La tabla tiene un @@unique([recommendationId, tmdbId]): si llegaran dos,
    // el guardado fallaria entero.
    expect(r).toHaveLength(1)
  })

  it('conserva el orden en que las propuso la IA', async () => {
    vi.mocked(searchMovies)
      .mockResolvedValueOnce(busqueda([resultado(1, 'Primera', 'First', 2000)]))
      .mockResolvedValueOnce(busqueda([resultado(2, 'Segunda', 'Second', 2001)]))
      .mockResolvedValueOnce(busqueda([resultado(3, 'Tercera', 'Third', 2002)]))

    const r = await resolveSuggestions([
      sugerencia('Primera', 'First', 2000),
      sugerencia('Segunda', 'Second', 2001),
      sugerencia('Tercera', 'Third', 2002),
    ])

    // La IA devuelve una lista ORDENADA por relevancia. Si se barajara, la
    // posicion que se guarda en RecommendationItem no significaria nada.
    expect(r.map((x) => x.tmdbId)).toEqual([1, 2, 3])
  })

  it('arrastra el motivo de cada sugerencia a su pelicula', async () => {
    vi.mocked(searchMovies).mockResolvedValue(
      busqueda([resultado(603, 'Matrix', 'The Matrix', 1999)]),
    )

    const r = await resolveSuggestions([
      { title: 'Matrix', originalTitle: 'The Matrix', year: 1999, reason: 'el motivo exacto' },
    ])

    // Sin esto el producto se queda en una lista de titulos: el porque es la
    // mitad del valor.
    expect(r[0].reason).toBe('el motivo exacto')
  })
})

describe('segundo intento con el titulo en espanol', () => {
  it('busca por titulo espanol si el original no da nada', async () => {
    vi.mocked(searchMovies)
      // Primera llamada (titulo original): nada.
      .mockResolvedValueOnce(busqueda([]))
      // Segunda (titulo en espanol): aparece.
      .mockResolvedValueOnce(busqueda([resultado(603, 'Matrix', 'The Matrix', 1999)]))

    const r = await resolveSuggestions([sugerencia('Matrix', 'Mal Escrito Original', 1999)])

    expect(searchMovies).toHaveBeenCalledTimes(2)
    expect(r[0].tmdbId).toBe(603)
  })

  it('no repite la busqueda si los dos titulos son iguales', async () => {
    vi.mocked(searchMovies).mockResolvedValue(busqueda([]))

    await resolveSuggestions([sugerencia('The Matrix', 'The Matrix', 1999)])

    // Gastar dos llamadas a TMDB para buscar exactamente lo mismo no tiene
    // sentido.
    expect(searchMovies).toHaveBeenCalledTimes(1)
  })
})
