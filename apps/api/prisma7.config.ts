// Configuracion de la CLI de Prisma (los comandos "npx prisma ...").
//
// Este archivo es nuevo en Prisma 7. Antes, la conexion se declaraba dentro de
// schema.prisma con url = env("DATABASE_URL") y Prisma leia el .env por su
// cuenta. Ahora ya NO lo lee automaticamente: por eso la primera linea importa
// dotenv, y sin ella todos los comandos fallarian con "DATABASE_URL undefined".
//
// Se llama prisma7.config.ts (y no prisma.config.ts) porque Prisma genera este
// nombre para que pueda convivir con configuraciones de la v6 durante una
// migracion. La CLI reconoce ambos nombres.
//
// Ojo: esto configura la CLI, no la aplicacion. El codigo de la API recibe su
// conexion a traves del adapter de src/prisma.ts.

import { join } from 'node:path'
import { config } from 'dotenv'
import { defineConfig } from 'prisma/config'

// Se carga el .env por RUTA ABSOLUTA, no con el atajo "import 'dotenv/config'".
// Ese atajo busca el .env en el directorio desde el que lanzas el comando, asi
// que funcionaba solo si estabas dentro de apps/api: desde la raiz del repo
// (que es donde viven los scripts de npm) no encontraba nada y Prisma fallaba
// con "No database URL found".
//
// import.meta.dirname es la carpeta de ESTE archivo, da igual desde donde se
// invoque. Asi "npm run db:studio" funciona desde cualquier sitio.
config({ path: join(import.meta.dirname, '.env') })

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    // Aqui se iran guardando las migraciones SQL que genere "prisma migrate dev".
    // Esta carpeta SI se commitea: es el historial de como evoluciono la DB.
    path: 'prisma/migrations',
  },
  datasource: {
    url: process.env['DATABASE_URL'],
  },
})
