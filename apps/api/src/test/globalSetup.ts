// Se ejecuta UNA vez antes de toda la tanda de tests.
//
// Su trabajo: dejar la base de datos de test con el esquema al dia. Sin esto,
// los tests fallarian con "la tabla User no existe" en cuanto anadieras una
// migracion nueva y se te olvidara aplicarla a mano.
//
// migrate deploy y no migrate dev: deploy solo aplica las migraciones que ya
// existen, sin preguntar nada ni intentar generar ninguna nueva. Es el comando
// pensado para entornos automaticos.

import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { config } from 'dotenv'

export default function setup() {
  const apiDir = join(import.meta.dirname, '..', '..')
  config({ path: join(apiDir, '.env') })

  const url = process.env.TEST_DATABASE_URL
  if (!url) {
    throw new Error('Falta TEST_DATABASE_URL en apps/api/.env')
  }

  // SALVAGUARDA. Si TEST_DATABASE_URL apuntara por error a la base de
  // desarrollo, esta tanda de tests borraria los datos con los que estas
  // probando a mano. Comprobarlo cuesta tres lineas y evita un disgusto que no
  // tiene vuelta atras.
  if (!url.includes('peliculas_test')) {
    throw new Error(
      `TEST_DATABASE_URL no apunta a peliculas_test. Los tests BORRAN datos, ` +
        `asi que se cancelan antes de tocar nada.`,
    )
  }

  execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
    cwd: apiDir,
    // La CLI de Prisma lee la conexion de prisma7.config.ts, que a su vez lee
    // DATABASE_URL. Aqui se sustituye por la de test SOLO para este comando:
    // el resto del sistema no se entera.
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'pipe',
    shell: process.platform === 'win32',
  })
}
