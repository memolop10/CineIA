// Rutas de la lista de peliculas guardadas.
//
// TODAS son privadas: el router entero pasa por requireAuth, asi que a partir
// de ahi req.userId existe siempre. Esto es lo contrario de /api/movies, que es
// publico entero.
//
// El id del usuario sale SIEMPRE de la sesion, nunca de la URL ni del body. Si
// la ruta fuera /api/watchlist/:userId, cualquiera podria cambiar ese numero y
// leer la lista de otro. Al tomarlo de la cookie firmada, eso es imposible.

import { Router } from 'express'
import { z } from 'zod'
import { requireAuth } from '../auth/middleware.js'
import { prisma } from '../prisma.js'
import { WatchStatus } from '../generated/prisma/enums.js'
import { getMovieCached, getMoviesCached } from '../movieCache.js'
import { TmdbError } from '../tmdb.js'

export const watchlistRouter = Router()

// Se aplica a todo lo que venga despues en este archivo. Mas seguro que
// repetirlo ruta por ruta: si manana anades una y se te olvida, queda abierta.
watchlistRouter.use(requireAuth)

// --- Validacion --------------------------------------------------------------

const tmdbIdSchema = z.coerce.number().int().positive()

// z.enum a partir del objeto generado por Prisma, en lugar de escribir los tres
// valores a mano. Asi, si manana anades un estado al schema.prisma, esto lo
// recoge solo y no hay dos listas que mantener sincronizadas.
const statusSchema = z.enum(WatchStatus)

const bodySchema = z.object({
  // Si no se manda, se queda en PENDING: guardar una pelicula sin decir nada
  // mas significa "quiero verla".
  status: statusSchema.default(WatchStatus.PENDING),
})

// --- GET /api/watchlist ------------------------------------------------------
//
// Devuelve la lista con los datos de cada pelicula ya incorporados.
//
// Por que no devolver solo los tmdbId: el front tendria que pedir cada pelicula
// por separado para pintar un simple poster. Haciendolo aqui, el navegador hace
// una peticion en lugar de veintiuna.

watchlistRouter.get('/', async (req, res) => {
  // ?status=FAVORITE filtra; sin el, devuelve todo.
  const filtro = req.query.status
  let status: WatchStatus | undefined
  if (filtro !== undefined) {
    const parsed = statusSchema.safeParse(filtro)
    if (!parsed.success) {
      return res.status(400).json({ error: 'El filtro status no es válido' })
    }
    status = parsed.data
  }

  try {
    const items = await prisma.watchlistItem.findMany({
      where: { userId: req.userId, status },
      orderBy: { addedAt: 'desc' },
      select: { tmdbId: true, status: true, addedAt: true },
    })

    // UNA consulta a la cache para todas las peliculas de la lista. Solo las
    // que falten o esten caducadas llegan a TMDB, y esas van en paralelo.
    //
    // La primera vez que el usuario abre su lista se pagan N llamadas; a partir
    // de ahi, durante 24 horas, ninguna.
    const peliculas = await getMoviesCached(items.map((i) => i.tmdbId))

    return res.json({
      items: items.map((item) => ({
        ...item,
        // null cuando ni la cache ni TMDB pudieron dar la pelicula. El front
        // pinta la entrada igualmente, sin poster: perder una ficha no debe
        // hacer desaparecer la lista.
        movie: peliculas.get(item.tmdbId) ?? null,
      })),
    })
  } catch (err) {
    console.error('[watchlist] error al listar:', err)
    return res.status(500).json({ error: 'Error interno del servidor' })
  }
})

// --- GET /api/watchlist/:tmdbId ----------------------------------------------
//
// Responde "que relacion tiene este usuario con esta pelicula". La usa el front
// en la ficha de una pelicula, para saber si pintar "Guardar" o "En tu lista".

watchlistRouter.get('/:tmdbId', async (req, res) => {
  const parsed = tmdbIdSchema.safeParse(req.params.tmdbId)
  if (!parsed.success) {
    return res.status(400).json({ error: 'El id de la película debe ser un número' })
  }

  try {
    const item = await prisma.watchlistItem.findUnique({
      where: { userId_tmdbId: { userId: req.userId!, tmdbId: parsed.data } },
      select: { tmdbId: true, status: true, addedAt: true },
    })

    // 404 y no un 200 con null: "no esta en tu lista" es la ausencia del
    // recurso, y el front puede distinguirlo con el codigo sin mirar el cuerpo.
    if (!item) return res.status(404).json({ error: 'No está en tu lista' })

    return res.json(item)
  } catch (err) {
    console.error('[watchlist] error al consultar:', err)
    return res.status(500).json({ error: 'Error interno del servidor' })
  }
})

// --- PUT /api/watchlist/:tmdbId ----------------------------------------------
//
// Guarda la pelicula o cambia su estado. PUT y no POST porque es IDEMPOTENTE:
// mandarlo cinco veces deja exactamente el mismo resultado que mandarlo una.
// Eso lo hace seguro de reintentar si la red falla a medias.

watchlistRouter.put('/:tmdbId', async (req, res) => {
  const idParsed = tmdbIdSchema.safeParse(req.params.tmdbId)
  if (!idParsed.success) {
    return res.status(400).json({ error: 'El id de la película debe ser un número' })
  }

  const bodyParsed = bodySchema.safeParse(req.body ?? {})
  if (!bodyParsed.success) {
    return res.status(400).json({ error: 'El estado no es válido' })
  }

  const tmdbId = idParsed.data
  const { status } = bodyParsed.data

  try {
    // Se comprueba que la pelicula EXISTE antes de guardarla.
    //
    // Sin esto la tabla se llena de ids inventados que nadie podra pintar
    // nunca, y el error aparece mucho mas tarde: al listar, lejos de donde se
    // origino. Es mejor rechazarlo aqui, con un mensaje claro.
    //
    // Via cache: lo normal es que el usuario acabe de ver la ficha de esa
    // pelicula, asi que ya estara guardada y esta comprobacion no cuesta ni
    // una llamada a TMDB. De paso, la deja cacheada para el listado.
    await getMovieCached(tmdbId)

    const item = await prisma.watchlistItem.upsert({
      // upsert, no create: si la pelicula ya estaba, el @@unique haria fallar un
      // create. Lo que el usuario quiere al volver a guardarla es cambiarle el
      // estado, y eso es justo un update.
      where: { userId_tmdbId: { userId: req.userId!, tmdbId } },
      update: { status },
      create: { userId: req.userId!, tmdbId, status },
      select: { tmdbId: true, status: true, addedAt: true },
    })

    return res.json(item)
  } catch (err) {
    if (err instanceof TmdbError) {
      // El 404 de TMDB se reescribe con un mensaje que explica el contexto:
      // "no existe" a secas no dice por que se rechaza el guardado.
      if (err.status === 404) {
        return res.status(404).json({ error: 'Esa película no existe en TMDB' })
      }
      if (err.status >= 500) console.error('[watchlist/tmdb]', err.message)
      return res.status(err.status).json({ error: err.message })
    }
    console.error('[watchlist] error al guardar:', err)
    return res.status(500).json({ error: 'Error interno del servidor' })
  }
})

// --- DELETE /api/watchlist/:tmdbId -------------------------------------------

watchlistRouter.delete('/:tmdbId', async (req, res) => {
  const parsed = tmdbIdSchema.safeParse(req.params.tmdbId)
  if (!parsed.success) {
    return res.status(400).json({ error: 'El id de la película debe ser un número' })
  }

  try {
    // deleteMany y no delete: delete lanza una excepcion si la fila no existe,
    // y habria que capturarla para distinguir ese caso de un fallo real.
    // deleteMany devuelve cuantas borro, sin lanzar nada.
    //
    // El filtro incluye userId: sin el, cualquiera podria borrar la entrada de
    // otro usuario sabiendo el tmdbId. La restriccion va en la CONSULTA, no en
    // una comprobacion previa.
    const { count } = await prisma.watchlistItem.deleteMany({
      where: { userId: req.userId, tmdbId: parsed.data },
    })

    if (count === 0) {
      return res.status(404).json({ error: 'No está en tu lista' })
    }

    // 204 No Content: se hizo, y no hay nada que devolver.
    return res.status(204).end()
  } catch (err) {
    console.error('[watchlist] error al borrar:', err)
    return res.status(500).json({ error: 'Error interno del servidor' })
  }
})
