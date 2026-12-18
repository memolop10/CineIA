// Se ejecuta antes de CADA archivo de test.
//
// Hace dos cosas, y el orden importa muchisimo:
//
//   1. Apunta DATABASE_URL a la base de test. Esto TIENE que pasar antes de
//      que nadie importe src/prisma.ts, porque ese archivo lee la variable al
//      cargarse y abre el pool con lo que encuentre. Vitest ejecuta este
//      archivo antes de cargar el de test, asi que llegamos a tiempo.
//
//   2. Vacia las tablas antes de cada prueba, para que ninguna dependa de lo
//      que dejo la anterior.

import { join } from 'node:path'
import { config } from 'dotenv'
import { beforeEach } from 'vitest'

config({ path: join(import.meta.dirname, '..', '..', '.env') })

const testUrl = process.env.TEST_DATABASE_URL
if (!testUrl?.includes('peliculas_test')) {
  throw new Error('TEST_DATABASE_URL debe apuntar a peliculas_test')
}

// La linea que separa los datos de test de los tuyos.
process.env.DATABASE_URL = testUrl

// Secreto fijo para los tests. No se usa el real: asi la tanda funciona aunque
// el .env no tenga JWT_SECRET, y los tokens de test nunca valen fuera de aqui.
process.env.JWT_SECRET ??= 'secreto-solo-para-tests-no-usar-en-ningun-sitio-real'

// El import va DESPUES de fijar DATABASE_URL, a proposito: si estuviera arriba
// con los demas, JavaScript lo cargaria antes de ejecutar nada de este archivo
// y prisma abriria la conexion contra la base de desarrollo.
const { prisma } = await import('../prisma.js')
const { resetRateLimits } = await import('../rateLimit.js')

beforeEach(async () => {
  // Los contadores de peticiones viven en memoria del proceso y NO se reinician
  // solos entre tests. Sin esto, los tests de validacion (que provocan 400 y
  // 409 a proposito) agotan el cupo de fallos y los ultimos tests del archivo
  // reciben 429 sin tener nada que ver.
  resetRateLimits()

  // El orden de borrado NO es arbitrario: las claves foraneas impiden borrar
  // una fila de la que todavia cuelga otra. Se va de las hojas al tronco.
  //
  // (Con onDelete: Cascade bastaria con borrar User, pero MovieCache y las
  // recomendaciones anonimas no cuelgan de nadie, asi que se listan todas.)
  await prisma.recommendationItem.deleteMany()
  await prisma.recommendation.deleteMany()
  await prisma.watchlistItem.deleteMany()
  await prisma.user.deleteMany()
  await prisma.movieCache.deleteMany()
})
