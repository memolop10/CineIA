// Datos de ejemplo para desarrollo.
//
// Para que sirve: poder abrir Prisma Studio y ver las tablas con contenido real
// en lugar de vacias, y tener con que probar las consultas antes de que exista
// el front. NO se ejecuta en produccion.
//
// Uso:  npm run db:seed
//
// Es IDEMPOTENTE: puedes lanzarlo las veces que quieras sin duplicar nada.
// Lo consigue con upsert (actualiza si existe, crea si no) en lugar de create,
// que fallaria al segundo intento por el email unico.

import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/prisma/client.js'

const connectionString = process.env.DATABASE_URL
if (!connectionString) {
  throw new Error('Falta DATABASE_URL (lanza este script con npm run db:seed)')
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) })

// Peliculas reales de TMDB: los ids son los de verdad, asi que las rutas
// /api/movies/:id funcionan con ellos.
const MATRIX = 603
const INTERSTELLAR = 157336
const PARASITOS = 496243
const DUNA = 438631

async function main() {
  // --- Usuario de prueba -----------------------------------------------------
  //
  // OJO: este passwordHash NO es un hash de bcrypt real, es texto puesto a mano.
  // Sirve para rellenar la columna, pero con este usuario NO se puede iniciar
  // sesion. Cuando exista el registro con bcrypt, habra que regenerarlo.
  const ana = await prisma.user.upsert({
    where: { email: 'ana@cineia.test' },
    update: {},
    create: {
      email: 'ana@cineia.test',
      passwordHash: 'NO-ES-UN-HASH-REAL-solo-para-desarrollo',
      displayName: 'Ana',
    },
  })

  // --- Su lista de peliculas -------------------------------------------------
  // Una de cada estado, para ver el enum funcionando en Studio.
  const guardadas: { tmdbId: number; status: 'PENDING' | 'WATCHED' | 'FAVORITE' }[] = [
    { tmdbId: MATRIX, status: 'FAVORITE' },
    { tmdbId: INTERSTELLAR, status: 'WATCHED' },
    { tmdbId: DUNA, status: 'PENDING' },
  ]

  for (const item of guardadas) {
    await prisma.watchlistItem.upsert({
      // userId_tmdbId es el nombre que Prisma le da al @@unique([userId, tmdbId]):
      // une los dos campos con guion bajo.
      where: { userId_tmdbId: { userId: ana.id, tmdbId: item.tmdbId } },
      update: { status: item.status },
      create: { userId: ana.id, tmdbId: item.tmdbId, status: item.status },
    })
  }

  // --- Una recomendacion de usuaria registrada -------------------------------
  // deleteMany + create en lugar de upsert porque el id es un cuid aleatorio:
  // no hay forma estable de buscar "la recomendacion de ejemplo". Borrar las
  // suyas y recrearlas mantiene el script idempotente.
  await prisma.recommendation.deleteMany({ where: { userId: ana.id } })
  await prisma.recommendation.create({
    data: {
      userId: ana.id,
      prompt: 'algo como Interstellar pero mas corto',
      model: 'gemini-2.5-flash',
      // create anidado: Prisma inserta la recomendacion y sus items en una sola
      // transaccion, y rellena el recommendationId solo.
      items: {
        create: [
          { tmdbId: PARASITOS, position: 1, reason: 'Tension creciente y un giro que reordena todo lo anterior, en 132 minutos.' },
          { tmdbId: MATRIX, position: 2, reason: 'Misma pregunta sobre que es real, resuelta como cine de accion.' },
        ],
      },
    },
  })

  // --- Una recomendacion ANONIMA ---------------------------------------------
  // Sin userId: asi es como se guardan las de quien no ha iniciado sesion.
  // Esta es la fila que demuestra que la columna admite null.
  await prisma.recommendation.deleteMany({ where: { userId: null } })
  await prisma.recommendation.create({
    data: {
      prompt: 'ciencia ficcion de los 90 que no sea Matrix',
      model: 'gemini-2.5-flash',
      items: { create: [{ tmdbId: DUNA, position: 1, reason: 'Misma ambicion visual, otra decada.' }] },
    },
  })

  // --- Una entrada de cache --------------------------------------------------
  // Imita lo que guardara el cliente de TMDB: la pelicula ya mapeada a nuestra
  // forma, no el JSON crudo de TMDB.
  await prisma.movieCache.upsert({
    where: { tmdbId: MATRIX },
    update: {},
    create: {
      tmdbId: MATRIX,
      payload: { id: MATRIX, title: 'Matrix', year: 1999, rating: 8.3 },
      // Caduca en 24h. El valor real lo decidira el codigo de la cache.
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    },
  })

  console.log('\nDatos de ejemplo cargados:')
  console.log(`  usuarios:       ${await prisma.user.count()}`)
  console.log(`  en watchlist:   ${await prisma.watchlistItem.count()}`)
  console.log(`  recomendaciones:${await prisma.recommendation.count()} (1 anonima)`)
  console.log(`  items de IA:    ${await prisma.recommendationItem.count()}`)
  console.log(`  en cache:       ${await prisma.movieCache.count()}`)
  console.log('\nAbrelos con: npm run db:studio\n')
}

main()
  .catch((err) => {
    console.error(err)
    // Codigo 1 para que npm marque el script como fallido.
    process.exit(1)
  })
  // finally y no solo en el camino feliz: si falla a medias, la conexion debe
  // cerrarse igualmente o el proceso se queda colgado sin terminar.
  .finally(() => prisma.$disconnect())
