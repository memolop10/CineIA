// Datos de ejemplo para ver el scaffold funcionando sin backend.
//
// Son peliculas REALES con sus ids y rutas de cartel de TMDB, asi que las
// pantallas se ven tal como se veran de verdad. Es intencionado: con datos
// inventados de tres caracteres, los problemas de maquetacion (titulos que no
// caben, sinopsis de cinco lineas) no aparecen hasta que ya es tarde.
//
// ESTA CARPETA SE BORRA cuando el front hable con la API. Si llega el momento
// de desplegar y sigue aqui, algo no se conecto.

import type { MovieDetails, Recommendation, WatchlistItem } from '../types'

const IMG = 'https://image.tmdb.org/t/p/w500'

export const MATRIX: MovieDetails = {
  id: 603,
  title: 'Matrix',
  originalTitle: 'The Matrix',
  overview:
    'Un hacker informático aprende de misteriosos rebeldes la verdadera naturaleza de su realidad y su papel en la guerra contra sus controladores.',
  posterUrl: `${IMG}/2P14LNK2zDBf84tF016blkz4Q4C.jpg`,
  backdropUrl: `${IMG}/tlm8UkiQsitc8rSuIAscQDCnP8d.jpg`,
  releaseDate: '1999-03-31',
  year: 1999,
  rating: 8.3,
  voteCount: 29530,
  runtime: 131,
  genres: ['Acción', 'Ciencia ficción'],
  tagline: 'Bienvenido al mundo real.',
  homepage: null,
}

export const INTERESTELAR: MovieDetails = {
  id: 157336,
  title: 'Interestelar',
  originalTitle: 'Interstellar',
  overview:
    'Un grupo de exploradores emprende la misión más importante de la historia de la humanidad: viajar más allá de nuestra galaxia para descubrir si la especie tiene futuro entre las estrellas.',
  posterUrl: `${IMG}/nCbkOyOMTEwlEV0LtCOvCnwEONA.jpg`,
  backdropUrl: null,
  releaseDate: '2014-11-05',
  year: 2014,
  rating: 8.5,
  voteCount: 36000,
  runtime: 169,
  genres: ['Aventura', 'Drama', 'Ciencia ficción'],
  tagline: 'La humanidad nació en la Tierra. No estaba destinada a morir aquí.',
  homepage: null,
}

export const PARASITOS: MovieDetails = {
  id: 496243,
  title: 'Parásitos',
  originalTitle: '기생충',
  overview:
    'Toda la familia de Ki-taek está en el paro. Cuando el hijo mayor empieza a dar clases particulares en casa de los Park, se desencadena una serie de incidentes imparables.',
  posterUrl: `${IMG}/7IiTTgloJzvGI1TAYymCfbfl3vT.jpg`,
  backdropUrl: null,
  releaseDate: '2019-05-30',
  year: 2019,
  rating: 8.5,
  voteCount: 18000,
  runtime: 132,
  genres: ['Drama', 'Thriller'],
  tagline: null,
  homepage: null,
}

// A proposito SIN cartel: es el caso que hay que ver pintado, porque TMDB
// devuelve posterUrl a null mas a menudo de lo que uno espera.
export const PRIMER: MovieDetails = {
  id: 14337,
  title: 'Primer',
  originalTitle: 'Primer',
  overview:
    'Dos ingenieros descubren por accidente una forma de viajar en el tiempo mientras trabajan en su garaje.',
  posterUrl: null,
  backdropUrl: null,
  releaseDate: '2004-10-08',
  year: 2004,
  rating: 6.7,
  voteCount: 2400,
  runtime: 77,
  genres: ['Ciencia ficción', 'Drama'],
  tagline: null,
  homepage: null,
}

export const EN_LA_LUNA: MovieDetails = {
  id: 17431,
  title: 'En la luna',
  originalTitle: 'Moon',
  overview:
    'Sam Bell cumple un contrato de tres años en una estación lunar, extrayendo un gas que resuelve la crisis energética de la Tierra. A dos semanas de volver a casa, empieza a perder la cabeza.',
  posterUrl: `${IMG}/6c3ll5lULUaqeNNko1p8q8pmroi.jpg`,
  backdropUrl: null,
  releaseDate: '2009-06-12',
  year: 2009,
  rating: 7.6,
  voteCount: 5400,
  runtime: 97,
  genres: ['Ciencia ficción', 'Drama', 'Misterio'],
  tagline: null,
  homepage: null,
}

export const DUNA: MovieDetails = {
  id: 438631,
  title: 'Duna',
  originalTitle: 'Dune',
  overview:
    'Paul Atreides llega a un planeta desértico y hostil para asegurar el futuro de su familia y de su pueblo.',
  posterUrl: `${IMG}/1Op57Khovv3ANSWn3TvhMStBboV.jpg`,
  backdropUrl: null,
  releaseDate: '2021-09-15',
  year: 2021,
  rating: 7.8,
  voteCount: 12000,
  runtime: 155,
  genres: ['Ciencia ficción', 'Aventura'],
  tagline: null,
  homepage: null,
}

export const POPULARES: MovieDetails[] = [
  DUNA,
  INTERESTELAR,
  PARASITOS,
  MATRIX,
  EN_LA_LUNA,
  PRIMER,
]

export const RECOMENDACION: Recommendation = {
  id: 'ejemplo',
  prompt: 'algo como Interstellar pero de menos de dos horas',
  model: 'gemini-3.5-flash-lite',
  createdAt: '2026-12-19T10:00:00.000Z',
  items: [
    {
      position: 1,
      tmdbId: EN_LA_LUNA.id,
      reason:
        'Comparte con Interstellar la soledad del espacio profundo y el misterio científico, pero lo resuelve en 97 minutos.',
      movie: EN_LA_LUNA,
    },
    {
      position: 2,
      tmdbId: PRIMER.id,
      reason:
        'Ciencia ficción dura sobre física y tiempo que dura apenas 77 minutos, con la misma ambición conceptual y una fracción del presupuesto.',
      movie: PRIMER,
    },
    {
      position: 3,
      tmdbId: PARASITOS.id,
      reason:
        'No es espacial, pero comparte la tensión creciente y el giro que reordena todo lo anterior. 132 minutos.',
      movie: PARASITOS,
    },
  ],
}

export const MI_LISTA: WatchlistItem[] = [
  { tmdbId: MATRIX.id, status: 'FAVORITE', addedAt: '2026-12-01T10:00:00.000Z', movie: MATRIX },
  {
    tmdbId: INTERESTELAR.id,
    status: 'WATCHED',
    addedAt: '2026-12-05T10:00:00.000Z',
    movie: INTERESTELAR,
  },
  { tmdbId: DUNA.id, status: 'PENDING', addedAt: '2026-12-10T10:00:00.000Z', movie: DUNA },
  { tmdbId: PRIMER.id, status: 'PENDING', addedAt: '2026-12-12T10:00:00.000Z', movie: PRIMER },
]
