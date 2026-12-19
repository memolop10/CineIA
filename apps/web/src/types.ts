// Las formas que devuelve la API.
//
// Estan escritas a mano y copiadas de apps/api/src/tmdb.ts. Es duplicacion, y
// es conocida: lo ideal seria un paquete compartido en packages/ del que
// tiraran los dos lados, y es lo que haremos si el front crece. De momento,
// duplicar cinco tipos cuesta menos que montar la infraestructura para no
// duplicarlos.
//
// Si cambias algo aqui, cambialo tambien alli.

export type Movie = {
  id: number
  title: string
  originalTitle: string
  overview: string
  posterUrl: string | null
  backdropUrl: string | null
  releaseDate: string | null
  year: number | null
  rating: number
  voteCount: number
}

export type MovieDetails = Movie & {
  runtime: number | null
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

// Los tres estados de WatchStatus en schema.prisma. Una pelicula solo puede
// estar en uno: por eso las pestanas de "Mi lista" no se solapan nunca.
export type WatchStatus = 'PENDING' | 'WATCHED' | 'FAVORITE'

export type WatchlistItem = {
  tmdbId: number
  status: WatchStatus
  addedAt: string
  // null cuando ni la cache ni TMDB pudieron dar la ficha. La entrada se pinta
  // igualmente: perder un cartel no puede hacer desaparecer la lista.
  movie: MovieDetails | null
}

export type RecommendationItem = {
  position: number
  tmdbId: number
  // El porque que escribio la IA. Es el texto mas importante de la app.
  reason: string
  movie: MovieDetails | null
}

export type Recommendation = {
  id: string
  prompt: string
  model: string
  createdAt: string
  items: RecommendationItem[]
}

export type User = {
  id: string
  email: string
  displayName: string | null
  createdAt?: string
}
