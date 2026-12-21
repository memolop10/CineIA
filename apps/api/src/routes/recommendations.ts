// Rutas de recomendaciones.
//
// Aqui se juntan las cuatro piezas construidas antes:
//   gemini.ts            propone peliculas a partir de lo que pide el usuario
//   resolveSuggestions   las convierte en peliculas reales de TMDB
//   movieCache.ts        evita repetir llamadas al resolverlas
//   optionalAuth         identifica al usuario si lo hay, sin exigirlo
//
// Pedir una recomendacion es PUBLICO: es lo primero que hace quien abre CineIA
// y obligar a registrarse antes de ensenar nada ahuyenta a cualquiera. Ver el
// historial propio si requiere cuenta, porque "propio" no significa nada sin
// una identidad.

import { Router } from 'express'
import { z } from 'zod'
import { optionalAuth, requireAuth } from '../auth/middleware.js'
import { GeminiError, MODEL, suggestMovies } from '../gemini.js'
import { getMoviesCached } from '../movieCache.js'
import { prisma } from '../prisma.js'
import { recommendationLimiter } from '../rateLimit.js'
import { resolveSuggestions } from '../resolveSuggestions.js'

export const recommendationsRouter = Router()

const promptSchema = z.object({
  prompt: z
    .string({ error: 'Falta el campo prompt' })
    .trim()
    .min(3, 'Describe un poco más lo que te apetece ver')
    // Un limite bajo a proposito. Lo que entra aqui se le manda a Gemini, y los
    // tokens de entrada se pagan: sin tope, alguien puede pegar un libro entero
    // en cada peticion y vaciar la cuota en minutos.
    .max(500, 'La descripción es demasiado larga'),
})

// --- POST /api/recommendations -----------------------------------------------

// EL ORDEN DE ESTOS DOS MIDDLEWARE NO ES INTERCAMBIABLE.
//
// optionalAuth va primero porque deja req.userId puesto, y el limitador lo
// necesita para decidir si aplicar el cupo de registrado (30) o el de anonimo
// (5). Al reves, req.userId estaria vacio al calcular el limite y todos los
// usuarios caerian en el cupo bajo, incluidos los que han iniciado sesion.
recommendationsRouter.post('/', optionalAuth, recommendationLimiter, async (req, res) => {
  const parsed = promptSchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0].message })
  }

  const { prompt } = parsed.data

  try {
    // 1. La IA propone titulos. Puede tardar varios segundos y reintentar por
    //    dentro si el modelo esta saturado.
    const suggestions = await suggestMovies(prompt)

    // 2. Se convierten en peliculas reales. Lo que no se pueda confirmar en
    //    TMDB se cae por el camino, asi que pueden salir menos de las pedidas.
    const resolved = await resolveSuggestions(suggestions)

    if (resolved.length === 0) {
      // La IA respondio, pero ninguna de sus propuestas existe en TMDB. Es raro
      // y casi siempre significa que el prompt era muy extrano. No se guarda
      // nada: una recomendacion sin peliculas no le sirve a nadie.
      return res.status(502).json({
        error: 'No se pudo encontrar ninguna de las películas sugeridas. Prueba a describirlo de otra forma.',
      })
    }

    // 3. Se guarda. userId va a null si no hay sesion, que es justo lo que la
    //    columna admite: asi se mide el uso real sin obligar a registrarse.
    const saved = await prisma.recommendation.create({
      data: {
        userId: req.userId ?? null,
        prompt,
        // Que modelo respondio. El dia que cambie, esta columna dira que
        // recomendaciones salieron de cual.
        model: MODEL,
        items: {
          // create anidado: la recomendacion y sus items entran en una sola
          // transaccion. Si algo falla, no queda una recomendacion vacia.
          create: resolved.map((r, idx) => ({
            tmdbId: r.tmdbId,
            reason: r.reason,
            // La IA devuelve una lista ORDENADA y las filas de una tabla no
            // tienen orden propio. Sin esto, al releerla saldrian barajadas.
            position: idx + 1,
          })),
        },
      },
      select: { id: true, prompt: true, model: true, createdAt: true },
    })

    return res.status(201).json({
      ...saved,
      items: resolved.map((r, idx) => ({
        position: idx + 1,
        tmdbId: r.tmdbId,
        reason: r.reason,
        movie: r.movie,
      })),
    })
  } catch (err) {
    if (err instanceof GeminiError) {
      if (err.status >= 500) console.error('[recommendations/gemini]', err.message)
      return res.status(err.status).json({ error: err.message })
    }
    console.error('[recommendations] error inesperado:', err)
    return res.status(500).json({ error: 'Error interno del servidor' })
  }
})

// --- GET /api/recommendations/:id --------------------------------------------
//
// Recupera una recomendacion ya generada.
//
// Por que hacia falta: sin esto, el front no tenia forma de volver a unos
// resultados. Entrar en la ficha de una pelicula y pulsar atras repetia la
// llamada a Gemini entera, con su espera de quince segundos, su fila nueva en
// la base de datos y su descuento del cupo. Se vio en los datos: la misma
// peticion guardada tres veces en 27 segundos.
//
// Con esto, cada recomendacion tiene URL propia. Ademas de arreglar el volver
// atras, hace que recargar con F5 ya no pierda los resultados.
//
// IMPORTANTE: va ANTES que el GET '/' de abajo no por necesidad de Express
// (son rutas distintas y no chocan), sino porque leerlas en este orden cuenta
// mejor la historia: primero una, luego la lista.

recommendationsRouter.get('/:id', optionalAuth, async (req, res) => {
  // Express 5 tipa los parametros como string | string[], porque una ruta
  // puede capturar varios segmentos. Se valida con zod como todo lo demas que
  // entra por la URL, y de paso queda con el tipo correcto.
  const idParsed = z.string().min(1).max(50).safeParse(req.params.id)
  if (!idParsed.success) {
    return res.status(400).json({ error: 'El id no es válido' })
  }

  try {
    const recomendacion = await prisma.recommendation.findUnique({
      where: { id: idParsed.data },
      select: {
        id: true,
        prompt: true,
        model: true,
        createdAt: true,
        userId: true,
        items: {
          orderBy: { position: 'asc' },
          select: { position: true, tmdbId: true, reason: true },
        },
      },
    })

    // QUIEN PUEDE VERLA.
    //
    // Las anonimas (userId null) las ve cualquiera que tenga el enlace: no
    // tienen dueno, y el id es un cuid imposible de adivinar.
    //
    // Las de un usuario registrado, solo ese usuario. Si algun dia quieres que
    // se puedan compartir, es quitar esta comprobacion, pero entonces el enlace
    // expondria tambien lo que esa persona escribio, que puede ser personal
    // ("peliculas para superar una ruptura").
    const esAjena =
      recomendacion?.userId !== null && recomendacion?.userId !== req.userId

    // 404 y no 403 cuando es de otro: un 403 confirmaria que ese id existe.
    // El 404 no distingue entre "no existe" y "no es tuya".
    if (!recomendacion || esAjena) {
      return res.status(404).json({ error: 'Esa recomendación no existe' })
    }

    const peliculas = await getMoviesCached(recomendacion.items.map((i) => i.tmdbId))

    // Los campos se nombran uno a uno en vez de esparcir el objeto entero.
    // Asi userId se queda fuera por construccion: es informacion interna, y
    // esparcir y luego quitar deja la puerta abierta a que un campo nuevo del
    // modelo se cuele en la respuesta sin que nadie lo decida.
    return res.json({
      id: recomendacion.id,
      prompt: recomendacion.prompt,
      model: recomendacion.model,
      createdAt: recomendacion.createdAt,
      items: recomendacion.items.map((item) => ({
        position: item.position,
        tmdbId: item.tmdbId,
        reason: item.reason,
        movie: peliculas.get(item.tmdbId) ?? null,
      })),
    })
  } catch (err) {
    console.error('[recommendations] error al leer una:', err)
    return res.status(500).json({ error: 'Error interno del servidor' })
  }
})

// --- GET /api/recommendations ------------------------------------------------
//
// El historial del usuario. requireAuth va en ESTA ruta y no en el router,
// porque el POST de arriba es publico: si se montara en el router entero,
// cerraria la funcionalidad principal tras un registro.

recommendationsRouter.get('/', requireAuth, async (req, res) => {
  try {
    const recomendaciones = await prisma.recommendation.findMany({
      where: { userId: req.userId },
      orderBy: { createdAt: 'desc' },
      // Un historial no necesita ser infinito, y sin limite esta consulta crece
      // sin control con cada recomendacion que pida el usuario.
      take: 20,
      select: {
        id: true,
        prompt: true,
        model: true,
        createdAt: true,
        items: {
          orderBy: { position: 'asc' },
          select: { position: true, tmdbId: true, reason: true },
        },
      },
    })

    // Los datos de las peliculas de TODAS las recomendaciones se piden de una
    // vez. Hacerlo recomendacion por recomendacion seria repetir la misma
    // consulta veinte veces, y ademas muchas peliculas se repiten entre ellas.
    const todosLosIds = recomendaciones.flatMap((r) => r.items.map((i) => i.tmdbId))
    const peliculas = await getMoviesCached(todosLosIds)

    return res.json({
      recommendations: recomendaciones.map((r) => ({
        ...r,
        items: r.items.map((i) => ({ ...i, movie: peliculas.get(i.tmdbId) ?? null })),
      })),
    })
  } catch (err) {
    console.error('[recommendations] error al listar:', err)
    return res.status(500).json({ error: 'Error interno del servidor' })
  }
})
