// Capa de cache entre la aplicacion y TMDB.
//
// Se envuelve a src/tmdb.ts en lugar de meter esto dentro: asi el cliente de
// TMDB no sabe que existe una base de datos, y la cache no sabe hablar HTTP.
// Cada archivo se puede entender (y romper) por separado.
//
// Que problema resuelve: la watchlist pide los datos de cada pelicula cada vez
// que el usuario abre su lista. Veinte peliculas son veinte peticiones a TMDB,
// y manana otras veinte, con respuestas identicas. TMDB limita las peticiones y
// su plan gratuito no es infinito.

import { z } from 'zod'
import { prisma } from './prisma.js'
import { getMovieDetails } from './tmdb.js'
import type { MovieDetails } from './tmdb.js'

// Cuanto vale una entrada antes de volver a preguntar a TMDB.
//
// 24 horas es el equilibrio para estos datos: titulo, duracion y generos no
// cambian nunca, pero la nota y el numero de votos se mueven a diario. Un dia
// elimina las llamadas repetidas sin que nadie vea una nota desactualizada.
const TTL_MS = 24 * 60 * 60 * 1000

// Lo guardado se valida al leerlo, no solo al escribirlo.
//
// Parece excesivo validar algo que escribimos nosotros, pero la cache es la
// unica parte del sistema que guarda datos con una FORMA que puede quedar
// obsoleta: si manana se anade un campo a MovieDetails, las filas viejas no lo
// tendran. Sin esto, el front recibiria objetos incompletos sin que nada avise.
// Con esto, una fila con forma antigua se trata como si no existiera y se pide
// de nuevo a TMDB.
const cachedMovieSchema = z.object({
  id: z.number(),
  title: z.string(),
  originalTitle: z.string(),
  overview: z.string(),
  posterUrl: z.string().nullable(),
  backdropUrl: z.string().nullable(),
  releaseDate: z.string().nullable(),
  year: z.number().nullable(),
  rating: z.number(),
  voteCount: z.number(),
  runtime: z.number().nullable(),
  genres: z.array(z.string()),
  tagline: z.string().nullable(),
  homepage: z.string().nullable(),
})

type CacheRow = { tmdbId: number; payload: unknown; expiresAt: Date }

// Convierte una fila en pelicula, o null si no sirve (forma vieja o corrupta).
function readRow(row: CacheRow): MovieDetails | null {
  const parsed = cachedMovieSchema.safeParse(row.payload)
  return parsed.success ? parsed.data : null
}

function isFresh(row: CacheRow): boolean {
  return row.expiresAt.getTime() > Date.now()
}

async function store(movie: MovieDetails): Promise<void> {
  const data = {
    payload: movie,
    fetchedAt: new Date(),
    expiresAt: new Date(Date.now() + TTL_MS),
  }

  // upsert y no create: la entrada caducada que acabamos de refrescar ya existe.
  await prisma.movieCache.upsert({
    where: { tmdbId: movie.id },
    update: data,
    create: { tmdbId: movie.id, ...data },
  })
}

// Guardar en cache NO debe poder tumbar una peticion que ya tiene su respuesta.
// Si Postgres falla al escribir, el usuario recibe igual su pelicula; lo unico
// que se pierde es el ahorro de la proxima vez.
function storeInBackground(movie: MovieDetails): void {
  // Se lanza sin esperar, a proposito: quien llamo ya tiene su pelicula y no
  // debe quedarse esperando a que Postgres confirme la escritura.
  //
  // El void delante deja claro que la promesa se ignora queriendo, y no que
  // alguien se olvido de un await.
  void (async () => {
    try {
      await store(movie)
    } catch (err) {
      console.error('[cache] no se pudo guardar:', err)
    }
  })()
}

// --- Una pelicula ------------------------------------------------------------

export async function getMovieCached(tmdbId: number): Promise<MovieDetails> {
  const row = await prisma.movieCache.findUnique({
    where: { tmdbId },
    select: { tmdbId: true, payload: true, expiresAt: true },
  })

  if (row && isFresh(row)) {
    const movie = readRow(row)
    if (movie) return movie
  }

  try {
    const movie = await getMovieDetails(tmdbId)
    storeInBackground(movie)
    return movie
  } catch (err) {
    // SERVIR CADUCADO ANTES QUE FALLAR.
    //
    // Si TMDB esta caido y tenemos una copia vieja, es mejor una nota de hace
    // tres dias que una ficha vacia. El usuario no nota la diferencia; un error
    // si lo notaria.
    //
    // Solo aplica si la fila existe: si nunca la pedimos, no hay nada que
    // servir y el error sube tal cual.
    if (row) {
      const stale = readRow(row)
      if (stale) {
        console.warn(`[cache] TMDB fallo para ${tmdbId}, se sirve copia caducada`)
        return stale
      }
    }
    throw err
  }
}

// --- Varias peliculas a la vez -----------------------------------------------
//
// Esta es la funcion que justifica el modulo. La watchlist pide N peliculas de
// golpe; haciendo N consultas sueltas a Postgres se desperdicia casi todo el
// ahorro. Aqui se hace UNA consulta para todas y solo se va a TMDB a por las
// que falten.
//
// Devuelve un Map en lugar de un array porque quien llama necesita cruzar los
// resultados con sus propias filas por id, y el orden de TMDB no tiene por que
// coincidir. Las que fallen simplemente no estaran en el Map.

export async function getMoviesCached(tmdbIds: number[]): Promise<Map<number, MovieDetails>> {
  const resultado = new Map<number, MovieDetails>()
  if (tmdbIds.length === 0) return resultado

  // Set para no pedir dos veces la misma si llega repetida.
  const pedidos = [...new Set(tmdbIds)]

  const rows = await prisma.movieCache.findMany({
    where: { tmdbId: { in: pedidos } },
    select: { tmdbId: true, payload: true, expiresAt: true },
  })

  // Las caducadas se guardan aparte: no valen para responder, pero sirven de
  // red de seguridad si TMDB falla al refrescarlas.
  const caducadas = new Map<number, MovieDetails>()

  for (const row of rows) {
    const movie = readRow(row)
    if (!movie) continue
    if (isFresh(row)) resultado.set(row.tmdbId, movie)
    else caducadas.set(row.tmdbId, movie)
  }

  const faltan = pedidos.filter((id) => !resultado.has(id))
  if (faltan.length === 0) return resultado

  // En paralelo, y con allSettled: una pelicula que falle no puede impedir que
  // las demas se devuelvan.
  const traidas = await Promise.allSettled(faltan.map((id) => getMovieDetails(id)))

  traidas.forEach((r, idx) => {
    const id = faltan[idx]
    if (r.status === 'fulfilled') {
      resultado.set(id, r.value)
      storeInBackground(r.value)
    } else {
      const stale = caducadas.get(id)
      if (stale) {
        console.warn(`[cache] TMDB fallo para ${id}, se sirve copia caducada`)
        resultado.set(id, stale)
      }
      // Si no hay copia vieja, esa pelicula no aparece en el Map y quien llama
      // decide que hacer (la watchlist la devuelve con movie: null).
    }
  })

  return resultado
}

// --- Limpieza ----------------------------------------------------------------
//
// Las entradas caducadas se sobrescriben solas cuando alguien vuelve a pedir
// esa pelicula. Las que nadie vuelve a pedir se quedan ahi para siempre: no
// molestan, pero la tabla crece sin limite.
//
// No se llama desde ningun sitio todavia. Esta aqui para engancharla a una
// tarea programada cuando el proyecto este desplegado. Por eso MovieCache tiene
// un indice en expiresAt: sin el, este DELETE recorreria la tabla entera.

export async function purgeExpired(): Promise<number> {
  const { count } = await prisma.movieCache.deleteMany({
    where: { expiresAt: { lt: new Date() } },
  })
  return count
}
