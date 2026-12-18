// Tests de la cache.
//
// Lo que se prueba aqui no es "guarda y lee" —eso es Prisma, y Prisma ya esta
// probado— sino las tres decisiones propias del modulo: cuando considera
// vigente una entrada, que hace si TMDB falla, y que hace con una fila cuya
// forma ya no encaja.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { prisma } from './prisma.js'
import type { MovieDetails } from './tmdb.js'

vi.mock('./tmdb.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./tmdb.js')>()),
  getMovieDetails: vi.fn(),
}))

const { getMovieDetails, TmdbError } = await import('./tmdb.js')
const { getMovieCached, getMoviesCached, purgeExpired } = await import('./movieCache.js')

const MATRIX = 603

function pelicula(id: number, title = 'Matrix'): MovieDetails {
  return {
    id,
    title,
    originalTitle: 'The Matrix',
    overview: 'sinopsis',
    posterUrl: null,
    backdropUrl: null,
    releaseDate: '1999-03-31',
    year: 1999,
    rating: 8.3,
    voteCount: 100,
    runtime: 131,
    genres: ['Accion'],
    tagline: null,
    homepage: null,
  }
}

// Mete una fila a mano, con la fecha de caducidad que se quiera.
async function sembrarCache(id: number, payload: unknown, caducaEnMs: number) {
  await prisma.movieCache.create({
    data: {
      tmdbId: id,
      payload: payload as never,
      fetchedAt: new Date(),
      expiresAt: new Date(Date.now() + caducaEnMs),
    },
  })
}

// La escritura en cache es deliberadamente "en segundo plano": no se espera a
// que termine para responder. Eso deja una carrera en los tests, asi que se
// cede el turno al bucle de eventos antes de comprobar la tabla.
const dejarQueEscriba = () => new Promise((r) => setTimeout(r, 50))

beforeEach(() => {
  vi.mocked(getMovieDetails).mockResolvedValue(pelicula(MATRIX))
})

describe('getMovieCached', () => {
  it('va a TMDB si no hay nada guardado', async () => {
    const r = await getMovieCached(MATRIX)

    expect(getMovieDetails).toHaveBeenCalledOnce()
    expect(r.title).toBe('Matrix')
  })

  it('guarda lo que trae de TMDB', async () => {
    await getMovieCached(MATRIX)
    await dejarQueEscriba()

    expect(await prisma.movieCache.count()).toBe(1)
  })

  it('NO vuelve a llamar a TMDB si la entrada esta vigente', async () => {
    await sembrarCache(MATRIX, pelicula(MATRIX, 'Desde la cache'), 60_000)

    const r = await getMovieCached(MATRIX)

    // La razon de ser del modulo entero.
    expect(getMovieDetails).not.toHaveBeenCalled()
    expect(r.title).toBe('Desde la cache')
  })

  it('vuelve a pedirla si la entrada caduco', async () => {
    await sembrarCache(MATRIX, pelicula(MATRIX, 'Vieja'), -60_000)

    const r = await getMovieCached(MATRIX)

    expect(getMovieDetails).toHaveBeenCalledOnce()
    expect(r.title).toBe('Matrix')
  })
})

describe('cuando TMDB falla', () => {
  it('sirve la copia caducada en lugar de fallar', async () => {
    await sembrarCache(MATRIX, pelicula(MATRIX, 'Copia de hace tres dias'), -60_000)
    vi.mocked(getMovieDetails).mockRejectedValue(new TmdbError('caido', 503))

    const r = await getMovieCached(MATRIX)

    // Una nota desactualizada es mejor que una ficha rota. El usuario no nota
    // la diferencia; un error si lo notaria.
    expect(r.title).toBe('Copia de hace tres dias')
  })

  it('propaga el error si no hay ninguna copia', async () => {
    vi.mocked(getMovieDetails).mockRejectedValue(new TmdbError('no existe', 404))

    // Sin copia vieja no hay nada que servir: el 404 tiene que llegar arriba.
    await expect(getMovieCached(MATRIX)).rejects.toThrow('no existe')
  })
})

describe('filas con forma invalida', () => {
  it('ignora una fila a la que le faltan campos y la vuelve a pedir', async () => {
    // Simula una fila guardada con una version anterior de MovieDetails.
    await sembrarCache(MATRIX, { title: 'Forma antigua' }, 60_000)

    const r = await getMovieCached(MATRIX)

    // Aunque estuviera VIGENTE, no sirve: validar al leer evita que llegue al
    // front un objeto incompleto sin que nada avise.
    expect(getMovieDetails).toHaveBeenCalledOnce()
    expect(r.title).toBe('Matrix')
  })

  it('repara la fila al refrescarla', async () => {
    await sembrarCache(MATRIX, { title: 'Forma antigua' }, 60_000)

    await getMovieCached(MATRIX)
    await dejarQueEscriba()

    const fila = await prisma.movieCache.findUnique({ where: { tmdbId: MATRIX } })
    expect((fila!.payload as { runtime: number }).runtime).toBe(131)
  })
})

describe('getMoviesCached (varias a la vez)', () => {
  it('solo pide a TMDB las que faltan', async () => {
    await sembrarCache(1, pelicula(1, 'Ya guardada'), 60_000)
    vi.mocked(getMovieDetails).mockImplementation(async (id: number) => pelicula(id, `Nueva ${id}`))

    const r = await getMoviesCached([1, 2, 3])

    // Tres peliculas pedidas, una ya estaba: solo dos llamadas.
    expect(getMovieDetails).toHaveBeenCalledTimes(2)
    expect(r.size).toBe(3)
    expect(r.get(1)!.title).toBe('Ya guardada')
  })

  it('no pide dos veces la misma si llega repetida', async () => {
    vi.mocked(getMovieDetails).mockImplementation(async (id: number) => pelicula(id))

    await getMoviesCached([MATRIX, MATRIX, MATRIX])

    expect(getMovieDetails).toHaveBeenCalledOnce()
  })

  it('omite del resultado las que no se pudieron traer', async () => {
    vi.mocked(getMovieDetails).mockImplementation(async (id: number) => {
      if (id === 2) throw new TmdbError('no existe', 404)
      return pelicula(id)
    })

    const r = await getMoviesCached([1, 2, 3])

    // Quien llama decide que hacer con la ausencia (la watchlist pinta
    // movie: null). Lo que no puede es quedarse sin las otras dos.
    expect(r.size).toBe(2)
    expect(r.has(2)).toBe(false)
  })

  it('devuelve un Map vacio sin pedir nada si la lista esta vacia', async () => {
    const r = await getMoviesCached([])

    expect(r.size).toBe(0)
    expect(getMovieDetails).not.toHaveBeenCalled()
  })
})

describe('purgeExpired', () => {
  it('borra solo las caducadas', async () => {
    await sembrarCache(1, pelicula(1), -60_000)
    await sembrarCache(2, pelicula(2), 60_000)

    const borradas = await purgeExpired()

    expect(borradas).toBe(1)
    expect(await prisma.movieCache.count()).toBe(1)
  })
})
