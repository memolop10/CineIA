// Rutas de peliculas. Son PUBLICAS: buscar y consultar no requiere cuenta
// (solo watchlist, favoritos e historial la pediran mas adelante).
//
// Estas rutas no contienen logica: validan lo que llega, piden los datos y
// traducen los errores a respuestas HTTP.
//
// La ficha de una pelicula se pide a traves de src/movieCache.ts, que consulta
// Postgres antes de ir a TMDB. Busqueda y populares van directas a src/tmdb.ts:
// sus resultados cambian cada dia y dependen del texto buscado, asi que
// cachearlos ocuparia mucho para acertar poco.

import { Router } from 'express'
import type { Response } from 'express'
import { z } from 'zod'
import { getMovieCached } from '../movieCache.js'
import { TmdbError, getPopularMovies, searchMovies } from '../tmdb.js'

export const moviesRouter = Router()

// --- Validacion de lo que llega ----------------------------------------------
//
// Todo lo que entra por la URL es texto escrito por un desconocido. Validarlo
// aqui, en el borde, significa que a partir de esta linea el resto del codigo
// trabaja con datos del tipo correcto y dentro de rango, sin comprobar nada.

const pageSchema = z.coerce
  .number()
  // coerce convierte "3" en 3, pero tambien "3.7" en 3.7 y "abc" en NaN:
  // int() y los limites son los que hacen el trabajo de verdad.
  .int()
  .min(1)
  // TMDB no sirve mas alla de la pagina 500: pedir 9999 es un 400 suyo que
  // preferimos evitar antes de gastar la llamada.
  .max(500)
  .default(1)

const searchSchema = z.object({
  q: z
    // El mensaje del constructor cubre el caso de que q no venga en la URL.
    // Sin el, zod suelta su texto por defecto en ingles ("Invalid input:
    // expected string, received undefined"), que delata la libreria que
    // usamos y no le dice nada util a quien consume la API.
    .string({ error: 'Falta el parametro de busqueda (q)' })
    // Quita espacios de los extremos: " batman " y "batman" son la misma
    // busqueda y no tiene sentido mandar la primera a TMDB.
    .trim()
    // Una busqueda vacia devolveria resultados aleatorios o un error de TMDB.
    .min(1, 'La busqueda no puede estar vacia')
    // Nadie busca con 200 caracteres: el limite corta abusos baratos.
    .max(200, 'La busqueda es demasiado larga'),
  page: pageSchema,
})

const idSchema = z.coerce.number().int().positive()

// --- Traduccion de errores a HTTP --------------------------------------------

function sendError(res: Response, err: unknown) {
  if (err instanceof TmdbError) {
    // El cliente de TMDB ya decidio que codigo corresponde a cada fallo.
    // Los 5xx son culpa nuestra o de TMDB, asi que ademas los dejamos en el
    // log del servidor: al usuario no le sirve el detalle, a nosotros si.
    if (err.status >= 500) console.error('[tmdb]', err.message)
    return res.status(err.status).json({ error: err.message })
  }

  // Cualquier otra cosa es un bug nuestro. Se registra entero y al cliente le
  // va un mensaje generico: un stack trace en la respuesta le regala a un
  // atacante la estructura interna del proyecto.
  console.error('[movies] error inesperado:', err)
  return res.status(500).json({ error: 'Error interno del servidor' })
}

// --- Rutas -------------------------------------------------------------------
//
// OJO AL ORDEN: Express prueba las rutas de arriba abajo y se queda con la
// primera que encaja. Si "/:id" estuviera antes, una peticion a
// "/api/movies/popular" entraria por ahi con id = "popular". Las rutas con
// texto fijo van siempre antes que las que llevan parametro.

// GET /api/movies/popular?page=1
// Lo que se pinta en la portada cuando el usuario todavia no ha buscado nada.
moviesRouter.get('/popular', async (req, res) => {
  const parsed = pageSchema.safeParse(req.query.page ?? undefined)
  if (!parsed.success) {
    return res.status(400).json({ error: 'El parametro page no es valido' })
  }

  try {
    res.json(await getPopularMovies(parsed.data))
  } catch (err) {
    sendError(res, err)
  }
})

// GET /api/movies/search?q=batman&page=1
moviesRouter.get('/search', async (req, res) => {
  const parsed = searchSchema.safeParse(req.query)
  if (!parsed.success) {
    // issues[0] basta: solo hay dos campos y mostrar el primer problema es
    // mas claro que volcarle al usuario la lista entera de errores.
    return res.status(400).json({ error: parsed.error.issues[0].message })
  }

  const { q, page } = parsed.data
  try {
    res.json(await searchMovies(q, page))
  } catch (err) {
    sendError(res, err)
  }
})

// GET /api/movies/123
moviesRouter.get('/:id', async (req, res) => {
  const parsed = idSchema.safeParse(req.params.id)
  if (!parsed.success) {
    // 400 y no 404: "abc" no es un id que pueda existir ni dejar de existir,
    // esta mal formado. El 404 lo devuelve TMDB cuando el id es valido pero
    // no corresponde a ninguna pelicula.
    return res.status(400).json({ error: 'El id de la pelicula debe ser un numero' })
  }

  try {
    // Via cache: la ficha de una pelicula popular la piden muchos usuarios
    // y su contenido apenas cambia. Es el caso que mas se beneficia.
    res.json(await getMovieCached(parsed.data))
  } catch (err) {
    sendError(res, err)
  }
})
