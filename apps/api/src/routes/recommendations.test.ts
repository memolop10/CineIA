// Tests de recomendaciones.
//
// Gemini va mockeado SIEMPRE. No es una preferencia: llamarlo de verdad haria
// que cada ejecucion tardara minutos, gastara cuota, fallara cuando el modelo
// este saturado (que en las pruebas fue casi siempre) y devolviera peliculas
// distintas cada vez, con lo que ningun assert serviria.
//
// Lo que se prueba es lo nuestro: que el POST sea publico, que el historial no
// lo sea, que lo guardado quede bien, y que un usuario no vea el historial de
// otro.

import request from 'supertest'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { app } from '../app.js'
import { prisma } from '../prisma.js'
import type { Suggestion } from '../gemini.js'
import type { MovieDetails } from '../tmdb.js'

vi.mock('../gemini.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../gemini.js')>()),
  suggestMovies: vi.fn(),
}))
vi.mock('../resolveSuggestions.js', () => ({ resolveSuggestions: vi.fn() }))
vi.mock('../movieCache.js', () => ({ getMoviesCached: vi.fn(), getMovieCached: vi.fn() }))

const { suggestMovies, GeminiError } = await import('../gemini.js')
const { resolveSuggestions } = await import('../resolveSuggestions.js')
const { getMoviesCached } = await import('../movieCache.js')

const MATRIX = 603
const INTERSTELLAR = 157336

function pelicula(id: number, title: string): MovieDetails {
  return {
    id,
    title,
    originalTitle: title,
    overview: '',
    posterUrl: null,
    backdropUrl: null,
    releaseDate: '1999-01-01',
    year: 1999,
    rating: 8,
    voteCount: 100,
    runtime: 120,
    genres: [],
    tagline: null,
    homepage: null,
  }
}

const SUGERENCIAS: Suggestion[] = [
  { title: 'Matrix', originalTitle: 'The Matrix', year: 1999, reason: 'motivo 1' },
  { title: 'Interestelar', originalTitle: 'Interstellar', year: 2014, reason: 'motivo 2' },
]

async function crearSesion(email: string): Promise<string> {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ email, password: 'contrasena-larga-123' })
  const cookies = res.headers['set-cookie'] as unknown as string[]
  return cookies.find((c) => c.startsWith('cineia_session='))!
}

beforeEach(() => {
  vi.mocked(suggestMovies).mockResolvedValue(SUGERENCIAS)
  vi.mocked(resolveSuggestions).mockResolvedValue([
    { tmdbId: MATRIX, reason: 'motivo 1', movie: pelicula(MATRIX, 'Matrix') },
    { tmdbId: INTERSTELLAR, reason: 'motivo 2', movie: pelicula(INTERSTELLAR, 'Interestelar') },
  ])
  vi.mocked(getMoviesCached).mockImplementation(
    async (ids: number[]) => new Map(ids.map((id) => [id, pelicula(id, `Pelicula ${id}`)])),
  )
})

describe('POST /api/recommendations (publico)', () => {
  it('funciona SIN cuenta', async () => {
    const res = await request(app)
      .post('/api/recommendations')
      .send({ prompt: 'algo como Interstellar' })

    // La decision central del producto: pedir recomendaciones no exige
    // registrarse. Si esto empezara a dar 401, CineIA dejaria de ser lo que
    // acordamos.
    expect(res.status).toBe(201)
    expect(res.body.items).toHaveLength(2)
  })

  it('guarda la recomendacion anonima con userId null', async () => {
    await request(app).post('/api/recommendations').send({ prompt: 'algo como Interstellar' })

    const guardada = await prisma.recommendation.findFirst()
    // Asi se mide el uso real sin obligar a nadie a tener cuenta.
    expect(guardada!.userId).toBeNull()
  })

  it('asocia la recomendacion al usuario si hay sesion', async () => {
    const cookie = await crearSesion('ana@test.com')

    await request(app)
      .post('/api/recommendations')
      .set('Cookie', cookie)
      .send({ prompt: 'algo como Interstellar' })

    const guardada = await prisma.recommendation.findFirst()
    expect(guardada!.userId).not.toBeNull()
  })

  it('guarda los items con su posicion y su motivo', async () => {
    await request(app).post('/api/recommendations').send({ prompt: 'algo como Interstellar' })

    const items = await prisma.recommendationItem.findMany({ orderBy: { position: 'asc' } })

    expect(items).toHaveLength(2)
    // La posicion existe porque las filas de una tabla no tienen orden propio:
    // sin ella, el historial saldria barajado.
    expect(items.map((i) => i.position)).toEqual([1, 2])
    // El motivo es la mitad del valor del producto.
    expect(items[0].reason).toBe('motivo 1')
  })

  it('guarda que modelo respondio', async () => {
    await request(app).post('/api/recommendations').send({ prompt: 'algo como Interstellar' })

    const guardada = await prisma.recommendation.findFirst()
    // Cuando las recomendaciones empeoren dentro de tres meses, esta columna
    // dice si fue por un cambio de modelo.
    expect(guardada!.model).toBe('gemini-3.5-flash-lite')
  })

  it.each([
    ['prompt vacio', { prompt: '' }],
    ['sin prompt', {}],
    ['demasiado largo', { prompt: 'a'.repeat(501) }],
  ])('rechaza con 400: %s', async (_caso, body) => {
    const res = await request(app).post('/api/recommendations').send(body)
    expect(res.status).toBe(400)
  })

  it('no llama a la IA si el prompt no es valido', async () => {
    await request(app).post('/api/recommendations').send({ prompt: '' })

    // Validar en el borde tiene un efecto concreto: no se gasta cuota en una
    // peticion que ya se sabe que esta mal.
    expect(suggestMovies).not.toHaveBeenCalled()
  })
})

describe('cuando algo falla', () => {
  it('no guarda nada si ninguna pelicula se pudo resolver', async () => {
    vi.mocked(resolveSuggestions).mockResolvedValue([])

    const res = await request(app).post('/api/recommendations').send({ prompt: 'algo rarisimo' })

    expect(res.status).toBe(502)
    // Una recomendacion sin peliculas no le sirve a nadie, y dejaria basura en
    // el historial.
    expect(await prisma.recommendation.count()).toBe(0)
  })

  it('propaga el codigo que decidio el cliente de Gemini', async () => {
    vi.mocked(suggestMovies).mockRejectedValue(new GeminiError('saturado', 503))

    const res = await request(app).post('/api/recommendations').send({ prompt: 'algo' })

    expect(res.status).toBe(503)
  })

  it('no filtra detalles internos en un error inesperado', async () => {
    vi.mocked(suggestMovies).mockRejectedValue(new Error('conexion a 10.0.0.5 rechazada'))

    const res = await request(app).post('/api/recommendations').send({ prompt: 'algo' })

    expect(res.status).toBe(500)
    // Un mensaje interno en la respuesta le regala a un atacante informacion
    // sobre la infraestructura.
    expect(res.body.error).not.toContain('10.0.0.5')
  })
})

describe('GET /api/recommendations/:id', () => {
  // Este endpoint existe para que volver atrás desde una ficha no repita la
  // llamada a Gemini. Antes de él, cada vuelta atrás generaba una
  // recomendación nueva: se vio en los datos, la misma petición guardada tres
  // veces en 27 segundos.

  async function crearAnonima() {
    const res = await request(app).post('/api/recommendations').send({ prompt: 'algo' })
    return res.body.id as string
  }

  it('devuelve una recomendación anónima a cualquiera', async () => {
    const id = await crearAnonima()

    const res = await request(app).get(`/api/recommendations/${id}`)

    expect(res.status).toBe(200)
    expect(res.body.items).toHaveLength(2)
    // Lo que de verdad importa: no se volvió a llamar a la IA.
    expect(suggestMovies).toHaveBeenCalledOnce()
  })

  it('devuelve los items en orden y con sus películas', async () => {
    const id = await crearAnonima()

    const res = await request(app).get(`/api/recommendations/${id}`)

    expect(res.body.items.map((i: { position: number }) => i.position)).toEqual([1, 2])
    expect(res.body.items[0].movie).not.toBeNull()
    expect(res.body.items[0].reason).toBe('motivo 1')
  })

  it('NO expone el userId', async () => {
    const id = await crearAnonima()

    const res = await request(app).get(`/api/recommendations/${id}`)

    // Es información interna: al front no le sirve de nada.
    expect(res.body).not.toHaveProperty('userId')
  })

  it('su dueño puede verla', async () => {
    const cookie = await crearSesion('ana@test.com')
    const creada = await request(app)
      .post('/api/recommendations')
      .set('Cookie', cookie)
      .send({ prompt: 'algo' })

    const res = await request(app)
      .get(`/api/recommendations/${creada.body.id}`)
      .set('Cookie', cookie)

    expect(res.status).toBe(200)
  })

  it('OTRO usuario no puede ver la de alguien', async () => {
    const cookieAna = await crearSesion('ana@test.com')
    const creada = await request(app)
      .post('/api/recommendations')
      .set('Cookie', cookieAna)
      .send({ prompt: 'algo de ana' })

    const cookieBeto = await crearSesion('beto@test.com')
    const res = await request(app)
      .get(`/api/recommendations/${creada.body.id}`)
      .set('Cookie', cookieBeto)

    // 404 y no 403: un 403 confirmaría que ese id existe.
    expect(res.status).toBe(404)
  })

  it('sin sesión tampoco se ve la de un usuario registrado', async () => {
    const cookie = await crearSesion('ana@test.com')
    const creada = await request(app)
      .post('/api/recommendations')
      .set('Cookie', cookie)
      .send({ prompt: 'algo' })

    const res = await request(app).get(`/api/recommendations/${creada.body.id}`)

    expect(res.status).toBe(404)
  })

  it('responde 404 con un id que no existe', async () => {
    const res = await request(app).get('/api/recommendations/cmxinventadototalmente')
    expect(res.status).toBe(404)
  })
})

describe('reclamar una recomendación anónima al identificarse', () => {
  // Quien pide una recomendación sin cuenta y luego se registra, la perdía:
  // se guarda con userId null y el historial solo enseña las que tienen dueño.

  async function pedirAnonima(prompt = 'algo') {
    const res = await request(app).post('/api/recommendations').send({ prompt })
    return res.body.id as string
  }

  it('al registrarse, la recomendación anónima pasa a ser suya', async () => {
    const id = await pedirAnonima('de un anónimo')

    const registro = await request(app).post('/api/auth/register').send({
      email: 'ana@test.com',
      password: 'contrasena-larga-123',
      claimRecommendationId: id,
    })
    expect(registro.status).toBe(201)

    const guardada = await prisma.recommendation.findUnique({ where: { id } })
    expect(guardada!.userId).toBe(registro.body.id)
  })

  it('aparece en su historial después de reclamarla', async () => {
    const id = await pedirAnonima('de un anónimo')
    const registro = await request(app).post('/api/auth/register').send({
      email: 'ana@test.com',
      password: 'contrasena-larga-123',
      claimRecommendationId: id,
    })
    const cookie = (registro.headers['set-cookie'] as unknown as string[]).find((c) =>
      c.startsWith('cineia_session='),
    )!

    const res = await request(app).get('/api/recommendations').set('Cookie', cookie)

    expect(res.body.recommendations).toHaveLength(1)
  })

  it('también funciona al ENTRAR, no solo al registrarse', async () => {
    // Quien ya tiene cuenta y pide una recomendación antes de identificarse
    // está exactamente en el mismo caso.
    await request(app)
      .post('/api/auth/register')
      .send({ email: 'ana@test.com', password: 'contrasena-larga-123' })

    const id = await pedirAnonima()
    const login = await request(app).post('/api/auth/login').send({
      email: 'ana@test.com',
      password: 'contrasena-larga-123',
      claimRecommendationId: id,
    })

    expect(login.status).toBe(200)
    const guardada = await prisma.recommendation.findUnique({ where: { id } })
    expect(guardada!.userId).toBe(login.body.id)
  })

  it('NO se puede robar la recomendación de otro usuario', async () => {
    // Este es el test que justifica el filtro userId: null del updateMany.
    const cookieAna = await crearSesion('ana@test.com')
    const deAna = await request(app)
      .post('/api/recommendations')
      .set('Cookie', cookieAna)
      .send({ prompt: 'de ana' })

    // Beto se registra mandando el id de la recomendación de Ana.
    const beto = await request(app).post('/api/auth/register').send({
      email: 'beto@test.com',
      password: 'contrasena-larga-123',
      claimRecommendationId: deAna.body.id,
    })
    expect(beto.status).toBe(201)

    const sigueSiendoDeAna = await prisma.recommendation.findUnique({
      where: { id: deAna.body.id },
    })
    expect(sigueSiendoDeAna!.userId).not.toBe(beto.body.id)
  })

  it('un id que no existe no rompe el registro', async () => {
    // Pasa de verdad: el front puede mandar un id viejo guardado en el
    // navegador. Perder el reclamo es un fastidio; fallar el registro entero
    // por eso sería mucho peor.
    const res = await request(app).post('/api/auth/register').send({
      email: 'ana@test.com',
      password: 'contrasena-larga-123',
      claimRecommendationId: 'cmxnoexisteenabsoluto',
    })

    expect(res.status).toBe(201)
  })

  it('sin claimRecommendationId el registro funciona igual', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'ana@test.com', password: 'contrasena-larga-123' })

    expect(res.status).toBe(201)
  })
})

describe('GET /api/recommendations (historial)', () => {
  it('exige sesion', async () => {
    const res = await request(app).get('/api/recommendations')
    expect(res.status).toBe(401)
  })

  it('devuelve las del usuario con sus peliculas', async () => {
    const cookie = await crearSesion('ana@test.com')
    await request(app).post('/api/recommendations').set('Cookie', cookie).send({ prompt: 'algo' })

    const res = await request(app).get('/api/recommendations').set('Cookie', cookie)

    expect(res.status).toBe(200)
    expect(res.body.recommendations).toHaveLength(1)
    expect(res.body.recommendations[0].items[0].movie).not.toBeNull()
  })

  it('NO devuelve las recomendaciones anonimas', async () => {
    await request(app).post('/api/recommendations').send({ prompt: 'de un anonimo' })
    const cookie = await crearSesion('ana@test.com')

    const res = await request(app).get('/api/recommendations').set('Cookie', cookie)

    // userId null no es "de cualquiera": es de nadie.
    expect(res.body.recommendations).toHaveLength(0)
  })

  it('un usuario no ve el historial de otro', async () => {
    const cookieAna = await crearSesion('ana@test.com')
    await request(app)
      .post('/api/recommendations')
      .set('Cookie', cookieAna)
      .send({ prompt: 'de ana' })

    const cookieBeto = await crearSesion('beto@test.com')
    const res = await request(app).get('/api/recommendations').set('Cookie', cookieBeto)

    expect(res.body.recommendations).toHaveLength(0)
  })

  it('devuelve los items en orden de posicion', async () => {
    const cookie = await crearSesion('ana@test.com')
    await request(app).post('/api/recommendations').set('Cookie', cookie).send({ prompt: 'algo' })

    const res = await request(app).get('/api/recommendations').set('Cookie', cookie)

    expect(res.body.recommendations[0].items.map((i: { position: number }) => i.position)).toEqual([
      1, 2,
    ])
  })
})

describe('borrado en cascada', () => {
  it('al borrar la cuenta desaparecen sus recomendaciones e items', async () => {
    const cookie = await crearSesion('ana@test.com')
    await request(app).post('/api/recommendations').set('Cookie', cookie).send({ prompt: 'algo' })

    await prisma.user.deleteMany()

    expect(await prisma.recommendation.count()).toBe(0)
    // El cascade tiene que llegar hasta los items, que cuelgan de la
    // recomendacion y no del usuario.
    expect(await prisma.recommendationItem.count()).toBe(0)
  })
})

describe('limite de peticiones', () => {
  it('corta al anonimo a la sexta', async () => {
    for (let i = 0; i < 5; i++) {
      const r = await request(app).post('/api/recommendations').send({ prompt: 'algo' })
      expect(r.status).toBe(201)
    }

    const sexta = await request(app).post('/api/recommendations').send({ prompt: 'algo' })

    expect(sexta.status).toBe(429)
    // El mensaje del anonimo ofrece una salida, el del registrado no podria.
    expect(sexta.body.error).toContain('cuenta')
  })

  it('el usuario con sesion tiene un cupo propio y mayor', async () => {
    // Agota el cupo de anonimo desde la misma IP.
    for (let i = 0; i < 6; i++) {
      await request(app).post('/api/recommendations').send({ prompt: 'algo' })
    }

    const cookie = await crearSesion('ana@test.com')
    const res = await request(app)
      .post('/api/recommendations')
      .set('Cookie', cookie)
      .send({ prompt: 'algo' })

    // Mismo origen, pero otro cubo: el limite sigue al usuario, no a la red.
    expect(res.status).toBe(201)
  })
})
