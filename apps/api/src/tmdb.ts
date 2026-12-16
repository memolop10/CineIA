// Cliente de TMDB: el unico sitio del proyecto que habla con api.themoviedb.org.
//
// Por que concentrarlo en un archivo y no llamar a fetch desde cada ruta:
//   - La cabecera de autenticacion se escribe UNA vez. Si manana cambia el
//     token o el metodo de auth, se toca aqui y nada mas.
//   - El token nunca llega al navegador. El front pide a NUESTRA API, y esta
//     consulta a TMDB. Si el front llamara directo, la clave seria publica:
//     cualquiera abriria DevTools y se la llevaria.
//   - La forma de los datos de TMDB queda encerrada aqui dentro. Fuera de este
//     archivo nadie sabe que existe "poster_path" ni "vote_average".

const BASE_URL = 'https://api.themoviedb.org/3'

// Las imagenes NO vienen en la respuesta: TMDB devuelve rutas sueltas como
// "/abc123.jpg" y hay que componer la URL con un dominio y un tamano.
// Pedir el tamano justo importa: "original" puede pesar varios MB por poster.
const IMAGE_BASE_URL = 'https://image.tmdb.org/t/p'
const POSTER_SIZE = 'w500'
const BACKDROP_SIZE = 'w1280'

// Idioma de los textos (titulos y sinopsis traducidos) y region para fechas de
// estreno. Si una pelicula no tiene traduccion al espanol, TMDB devuelve el
// campo vacio en lugar del ingles: por eso mas abajo hay fallbacks al titulo
// original.
const LANGUAGE = 'es-MX'

// Cuanto esperamos a TMDB antes de rendirnos. Sin esto, una peticion que se
// queda colgada bloquea un hueco de nuestro servidor indefinidamente: con
// suficientes peticiones colgadas, la API deja de responder a todo lo demas.
const TIMEOUT_MS = 8000

// Error propio para distinguir "TMDB fallo" de cualquier otro error del
// servidor. La ruta lo captura y decide que codigo HTTP devolver al usuario;
// sin un tipo propio habria que adivinar leyendo el mensaje.
export class TmdbError extends Error {
  // Codigo HTTP que nosotros deberiamos devolver (no necesariamente el de TMDB).
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'TmdbError'
    this.status = status
  }
}

// --- Tipos de lo que SALE de este modulo -------------------------------------
// Estos son nuestros, no los de TMDB. Son los que vera el front.

export type Movie = {
  id: number
  title: string
  originalTitle: string
  overview: string
  posterUrl: string | null
  backdropUrl: string | null
  releaseDate: string | null // "2024-03-15", o null si TMDB no la tiene
  year: number | null
  rating: number // 0-10, redondeado a un decimal
  voteCount: number
}

export type MovieDetails = Movie & {
  runtime: number | null // minutos
  genres: string[]
  tagline: string | null
  homepage: string | null
}

export type SearchResult = {
  page: number
  totalPages: number
  totalResults: number
  results: Movie[]
}

// --- La funcion que hace la llamada ------------------------------------------

async function tmdbFetch<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const token = process.env.TMDB_ACCESS_TOKEN
  if (!token) {
    // Error de configuracion nuestro, no culpa del usuario: 500.
    throw new TmdbError('Falta TMDB_ACCESS_TOKEN en el entorno', 500)
  }

  // URLSearchParams se encarga de escapar los valores. Concatenar a mano
  // romperia con una busqueda como "Rocky II & III" o cualquier acento.
  const url = new URL(`${BASE_URL}${path}`)
  url.searchParams.set('language', LANGUAGE)
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value)
  }

  let response: Response
  try {
    response = await fetch(url, {
      headers: {
        // Autenticacion v4: el token viaja en la cabecera, no en la URL.
        // Lo que va en la URL acaba en los logs del servidor y de cualquier
        // proxy por el camino; una cabecera no se registra por defecto.
        Authorization: `Bearer ${token}`,
        accept: 'application/json',
      },
      // Corta la peticion a los 8s y hace que fetch lance TimeoutError.
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch (err) {
    // Aqui solo caen fallos de red: DNS, conexion rechazada o el timeout.
    // Un 404 o un 401 NO lanzan: fetch los considera respuestas validas.
    const reason =
      err instanceof Error && err.name === 'TimeoutError'
        ? 'TMDB tardo demasiado en responder'
        : 'No se pudo conectar con TMDB'
    // 503: el problema es de un servicio del que dependemos, no del cliente.
    throw new TmdbError(reason, 503)
  }

  if (!response.ok) {
    // Traducimos el error de TMDB al que tiene sentido para NUESTRO cliente.
    // Un 401 de TMDB significa que nuestro token esta mal: para el usuario eso
    // es un 500 (fallo nuestro), nunca un 401, que le haria pensar que es el
    // quien debe iniciar sesion.
    if (response.status === 401) {
      throw new TmdbError('Token de TMDB invalido o revocado', 500)
    }
    if (response.status === 404) {
      throw new TmdbError('La pelicula no existe en TMDB', 404)
    }
    if (response.status === 429) {
      // TMDB limita las peticiones por segundo. Se propaga tal cual para que
      // el cliente sepa que puede reintentar mas tarde.
      throw new TmdbError('Limite de peticiones de TMDB alcanzado', 429)
    }
    throw new TmdbError(`TMDB respondio ${response.status}`, 502)
  }

  return (await response.json()) as T
}

// --- Traduccion de la forma de TMDB a la nuestra -----------------------------

// Forma cruda de TMDB. Solo se declara lo que usamos; la respuesta real trae
// bastantes campos mas que no nos interesan.
type RawMovie = {
  id: number
  title: string
  original_title: string
  overview: string
  poster_path: string | null
  backdrop_path: string | null
  release_date: string | null
  vote_average: number
  vote_count: number
}

function imageUrl(path: string | null, size: string): string | null {
  // null explicito, no cadena vacia: obliga al front a decidir que pintar
  // cuando no hay poster, en vez de intentar cargar una imagen rota.
  return path ? `${IMAGE_BASE_URL}/${size}${path}` : null
}

function toMovie(raw: RawMovie): Movie {
  // TMDB usa "" (no null) cuando no conoce la fecha. Lo normalizamos a null
  // para que el front solo tenga que comprobar un caso.
  const releaseDate = raw.release_date || null

  return {
    id: raw.id,
    // Si no hay traduccion al espanol, el titulo llega vacio: cae al original.
    title: raw.title || raw.original_title,
    originalTitle: raw.original_title,
    overview: raw.overview,
    posterUrl: imageUrl(raw.poster_path, POSTER_SIZE),
    backdropUrl: imageUrl(raw.backdrop_path, BACKDROP_SIZE),
    releaseDate,
    year: releaseDate ? Number(releaseDate.slice(0, 4)) : null,
    // vote_average llega con muchos decimales (7.2839999...). Un decimal basta
    // y evita que el front tenga que formatearlo en cada sitio donde se pinte.
    rating: Math.round(raw.vote_average * 10) / 10,
    voteCount: raw.vote_count,
  }
}

// Las tres operaciones de listado devuelven la misma envoltura paginada.
type RawPaginated = {
  page: number
  total_pages: number
  total_results: number
  results: RawMovie[]
}

function toSearchResult(data: RawPaginated): SearchResult {
  return {
    page: data.page,
    totalPages: data.total_pages,
    totalResults: data.total_results,
    results: data.results.map(toMovie),
  }
}

// --- Las operaciones que expone el modulo ------------------------------------

export async function searchMovies(query: string, page = 1): Promise<SearchResult> {
  const data = await tmdbFetch<RawPaginated>('/search/movie', {
    query,
    page: String(page),
    // Sin esto TMDB cuela porno y contenido explicito en resultados inocentes.
    include_adult: 'false',
  })

  return toSearchResult(data)
}

export async function getPopularMovies(page = 1): Promise<SearchResult> {
  const data = await tmdbFetch<RawPaginated>('/movie/popular', { page: String(page) })

  return toSearchResult(data)
}

export async function getMovieDetails(id: number): Promise<MovieDetails> {
  type RawDetails = RawMovie & {
    runtime: number | null
    genres: { id: number; name: string }[]
    tagline: string | null
    homepage: string | null
  }

  const raw = await tmdbFetch<RawDetails>(`/movie/${id}`)

  return {
    ...toMovie(raw),
    // TMDB manda 0 en peliculas cuya duracion no conoce. Mostrar "0 min" seria
    // una mentira; null deja claro que el dato no existe.
    runtime: raw.runtime || null,
    // Al front solo le interesan los nombres: los ids de genero son un detalle
    // interno de TMDB.
    genres: raw.genres.map((g) => g.name),
    tagline: raw.tagline || null,
    homepage: raw.homepage || null,
  }
}
