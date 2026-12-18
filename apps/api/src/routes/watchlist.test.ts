// Tests de la lista de peliculas guardadas.
//
// Aqui SI se mockea TMDB. En auth no hacia falta porque todo era nuestro, pero
// estas rutas llaman a una API ajena, y dejarlas llamar de verdad traeria tres
// problemas: los tests tardarian segundos, fallarian cuando TMDB tenga un mal
// dia, y gastarian cuota en cada ejecucion. Lo que se prueba aqui es NUESTRA
// logica, no que TMDB funcione.

import request from 'supertest'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { app } from '../app.js'
import { prisma } from '../prisma.js'
import type { MovieDetails } from '../tmdb.js'

// El mock sustituye al modulo de cache, que es por donde las rutas piden las
// peliculas. Se intercepta ahi y no en tmdb.js porque es la frontera real de
// estas rutas: lo que haya por debajo es asunto del modulo de cache, que tiene
// sus propios tests.
vi.mock('../movieCache.js', () => ({
  getMovieCached: vi.fn(),
  getMoviesCached: vi.fn(),
}))

const { getMovieCached, getMoviesCached } = await import('../movieCache.js')

function peliculaFalsa(id: number, title: string): MovieDetails {
  return {
    id,
    title,
    originalTitle: title,
    overview: '',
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

const MATRIX = 603
const INTERSTELLAR = 157336

// Crea una cuenta y devuelve su cookie de sesion.
async function crearSesion(email: string): Promise<string> {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ email, password: 'contrasena-larga-123' })
  const cookies = res.headers['set-cookie'] as unknown as string[]
  return cookies.find((c) => c.startsWith('cineia_session='))!
}

beforeEach(() => {
  vi.mocked(getMovieCached).mockResolvedValue(peliculaFalsa(MATRIX, 'Matrix'))
  vi.mocked(getMoviesCached).mockResolvedValue(
    new Map([
      [MATRIX, peliculaFalsa(MATRIX, 'Matrix')],
      [INTERSTELLAR, peliculaFalsa(INTERSTELLAR, 'Interestelar')],
    ]),
  )
})

describe('sin sesion', () => {
  it.each([
    ['GET', '/api/watchlist'],
    ['GET', '/api/watchlist/603'],
    ['PUT', '/api/watchlist/603'],
    ['DELETE', '/api/watchlist/603'],
  ])('%s %s responde 401', async (metodo, ruta) => {
    const res = await request(app)[metodo.toLowerCase() as 'get'](ruta)
    expect(res.status).toBe(401)
  })
})

describe('guardar peliculas', () => {
  let cookie: string
  beforeEach(async () => {
    cookie = await crearSesion('ana@test.com')
  })

  it('guarda con estado PENDING si no se indica otro', async () => {
    const res = await request(app).put(`/api/watchlist/${MATRIX}`).set('Cookie', cookie).send({})

    expect(res.status).toBe(200)
    expect(res.body.status).toBe('PENDING')
  })

  it('guarda con el estado indicado', async () => {
    const res = await request(app)
      .put(`/api/watchlist/${MATRIX}`)
      .set('Cookie', cookie)
      .send({ status: 'FAVORITE' })

    expect(res.body.status).toBe('FAVORITE')
  })

  it('al volver a guardarla cambia el estado y conserva la fecha', async () => {
    const primera = await request(app)
      .put(`/api/watchlist/${MATRIX}`)
      .set('Cookie', cookie)
      .send({})

    const segunda = await request(app)
      .put(`/api/watchlist/${MATRIX}`)
      .set('Cookie', cookie)
      .send({ status: 'WATCHED' })

    expect(segunda.status).toBe(200)
    expect(segunda.body.status).toBe('WATCHED')
    // addedAt es la fecha en que la guardo por primera vez: cambiar el estado
    // no deberia reescribirla. Es lo que distingue un upsert de un borrar y
    // volver a crear.
    expect(segunda.body.addedAt).toBe(primera.body.addedAt)
    // Y sigue habiendo UNA sola fila, no dos.
    expect(await prisma.watchlistItem.count()).toBe(1)
  })

  it('rechaza un estado que no existe', async () => {
    const res = await request(app)
      .put(`/api/watchlist/${MATRIX}`)
      .set('Cookie', cookie)
      .send({ status: 'ME_GUSTA_MUCHO' })

    expect(res.status).toBe(400)
  })

  it('rechaza un id que no es un numero', async () => {
    const res = await request(app).put('/api/watchlist/abc').set('Cookie', cookie).send({})
    expect(res.status).toBe(400)
  })

  it('rechaza una pelicula que no existe en TMDB', async () => {
    const { TmdbError } = await import('../tmdb.js')
    vi.mocked(getMovieCached).mockRejectedValueOnce(new TmdbError('no existe', 404))

    const res = await request(app).put('/api/watchlist/999999999').set('Cookie', cookie).send({})

    expect(res.status).toBe(404)
    // Y no se guarda nada: la tabla no debe llenarse de ids inventados.
    expect(await prisma.watchlistItem.count()).toBe(0)
  })
})

describe('listar', () => {
  let cookie: string
  beforeEach(async () => {
    cookie = await crearSesion('ana@test.com')
    await request(app)
      .put(`/api/watchlist/${MATRIX}`)
      .set('Cookie', cookie)
      .send({ status: 'FAVORITE' })
    await request(app)
      .put(`/api/watchlist/${INTERSTELLAR}`)
      .set('Cookie', cookie)
      .send({ status: 'WATCHED' })
  })

  it('devuelve las peliculas con sus datos incorporados', async () => {
    const res = await request(app).get('/api/watchlist').set('Cookie', cookie)

    expect(res.status).toBe(200)
    expect(res.body.items).toHaveLength(2)
    // Lo importante: el front recibe el titulo, no solo el id. Si esto se
    // rompiera, la lista se pintaria vacia sin que nada diera error.
    expect(res.body.items[0].movie.title).toBeDefined()
  })

  it('filtra por estado', async () => {
    const res = await request(app).get('/api/watchlist?status=FAVORITE').set('Cookie', cookie)

    expect(res.body.items).toHaveLength(1)
    expect(res.body.items[0].tmdbId).toBe(MATRIX)
  })

  it('rechaza un filtro invalido', async () => {
    const res = await request(app).get('/api/watchlist?status=INVENTADO').set('Cookie', cookie)
    expect(res.status).toBe(400)
  })

  it('devuelve movie: null si TMDB no da esa pelicula, sin tumbar la lista', async () => {
    // Solo una de las dos vuelve del cache.
    vi.mocked(getMoviesCached).mockResolvedValue(
      new Map([[MATRIX, peliculaFalsa(MATRIX, 'Matrix')]]),
    )

    const res = await request(app).get('/api/watchlist').set('Cookie', cookie)

    expect(res.status).toBe(200)
    // Siguen saliendo las dos entradas: perder una ficha no puede hacer
    // desaparecer la lista entera.
    expect(res.body.items).toHaveLength(2)
    expect(res.body.items.filter((i: { movie: unknown }) => i.movie === null)).toHaveLength(1)
  })
})

describe('aislamiento entre usuarios', () => {
  // El grupo de tests mas importante del archivo. Un fallo aqui no es un bug
  // molesto: es que cualquiera puede leer y borrar las listas de los demas.
  let cookieAna: string
  let cookieBeto: string

  beforeEach(async () => {
    cookieAna = await crearSesion('ana@test.com')
    cookieBeto = await crearSesion('beto@test.com')
    await request(app).put(`/api/watchlist/${MATRIX}`).set('Cookie', cookieAna).send({})
  })

  it('beto no ve las peliculas de ana', async () => {
    const res = await request(app).get('/api/watchlist').set('Cookie', cookieBeto)
    expect(res.body.items).toHaveLength(0)
  })

  it('beto no puede consultar una pelicula de ana', async () => {
    const res = await request(app).get(`/api/watchlist/${MATRIX}`).set('Cookie', cookieBeto)
    expect(res.status).toBe(404)
  })

  it('beto no puede borrar una pelicula de ana', async () => {
    const borrado = await request(app)
      .delete(`/api/watchlist/${MATRIX}`)
      .set('Cookie', cookieBeto)

    expect(borrado.status).toBe(404)
    // Y lo que de verdad importa: la de ana sigue ahi.
    const deAna = await request(app).get(`/api/watchlist/${MATRIX}`).set('Cookie', cookieAna)
    expect(deAna.status).toBe(200)
  })

  it('los dos pueden guardar la misma pelicula por separado', async () => {
    const res = await request(app)
      .put(`/api/watchlist/${MATRIX}`)
      .set('Cookie', cookieBeto)
      .send({ status: 'WATCHED' })

    // El @@unique es por (usuario, pelicula), no por pelicula: que una la
    // tenga ana no puede impedir que beto la guarde.
    expect(res.status).toBe(200)
    expect(await prisma.watchlistItem.count()).toBe(2)
  })
})

describe('borrar', () => {
  let cookie: string
  beforeEach(async () => {
    cookie = await crearSesion('ana@test.com')
    await request(app).put(`/api/watchlist/${MATRIX}`).set('Cookie', cookie).send({})
  })

  it('borra y responde 204', async () => {
    const res = await request(app).delete(`/api/watchlist/${MATRIX}`).set('Cookie', cookie)

    expect(res.status).toBe(204)
    expect(await prisma.watchlistItem.count()).toBe(0)
  })

  it('responde 404 al borrar algo que no esta', async () => {
    await request(app).delete(`/api/watchlist/${MATRIX}`).set('Cookie', cookie)
    const segunda = await request(app).delete(`/api/watchlist/${MATRIX}`).set('Cookie', cookie)

    expect(segunda.status).toBe(404)
  })
})

describe('borrado en cascada', () => {
  it('al borrar la cuenta desaparecen sus peliculas', async () => {
    const cookie = await crearSesion('ana@test.com')
    await request(app).put(`/api/watchlist/${MATRIX}`).set('Cookie', cookie).send({})

    await prisma.user.deleteMany()

    // Sin el onDelete: Cascade del modelo, esta fila quedaria huerfana
    // apuntando a un usuario que ya no existe.
    expect(await prisma.watchlistItem.count()).toBe(0)
  })
})
