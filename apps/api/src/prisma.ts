// Punto unico de acceso a la base de datos.
//
// Se exporta UNA sola instancia de PrismaClient para toda la aplicacion.
// Esto importa: cada instancia abre su propio pool de conexiones a Postgres,
// asi que crear una por cada peticion agotaria las conexiones del servidor.

// Prisma 7 ya NO lee el archivo .env automaticamente (si lo hacia en la v6),
// por eso cargamos dotenv aqui, antes de leer process.env.
import 'dotenv/config'
import { PrismaPg } from '@prisma/adapter-pg'
// El cliente se genera como TypeScript dentro de src/generated/prisma/ (no en
// node_modules). Esa carpeta esta en .gitignore: no se commitea, se regenera
// con "npx prisma generate" cada vez que cambia schema.prisma.
// La extension .js en el import es obligatoria con modulos ESM, aunque el
// archivo real sea .ts: TypeScript no reescribe las rutas al compilar.
import { PrismaClient } from './generated/prisma/client.js'

const connectionString = process.env.DATABASE_URL
if (!connectionString) {
  // Fallar aqui, al arrancar, es mucho mejor que fallar en la primera consulta:
  // el error dice exactamente que falta en vez de un "cannot connect" confuso.
  throw new Error('Falta DATABASE_URL en el entorno (revisa apps/api/.env)')
}

// Prisma 7 elimino el motor embebido y exige un "driver adapter" explicito:
// la libreria concreta que habla con la base de datos. PrismaPg usa el driver
// pg de Node. En la v6 bastaba con new PrismaClient() y Prisma lo resolvia solo.
const adapter = new PrismaPg({ connectionString })

export const prisma = new PrismaClient({ adapter })
