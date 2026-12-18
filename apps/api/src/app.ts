// Construccion de la aplicacion Express: middleware y rutas, sin arrancar nada.
//
// Por que esta separado de index.ts: para poder probar la API sin levantar un
// servidor. Supertest recibe este objeto `app`, le lanza peticiones en memoria
// y lee las respuestas, sin abrir ningun puerto. Si el listen() estuviera aqui,
// cada archivo de test intentaria ocupar el 3000 y chocarian entre si.
//
// index.ts es ahora solo el arranque: importa esto y lo pone a escuchar.

import cookieParser from 'cookie-parser'
import express from 'express'
import { prisma } from './prisma.js'
import { authRouter } from './routes/auth.js'
import { moviesRouter } from './routes/movies.js'
import { recommendationsRouter } from './routes/recommendations.js'
import { watchlistRouter } from './routes/watchlist.js'

export const app = express()

// CONFIANZA EN EL PROXY
//
// En produccion la API no recibe las peticiones directamente: delante hay un
// proxy (el de Render, y el rewrite de Netlify). Para Express, TODAS las
// peticiones vendrian entonces de la IP de ese proxy, y el limitador por IP
// metria a todos los usuarios anonimos del mundo en un unico cupo compartido.
//
// Con esto, Express lee la IP real de la cabecera X-Forwarded-For.
//
// El 1 significa "fiate de UN salto". No se pone true: esa cabecera la puede
// escribir cualquiera, y confiar en toda la cadena permitiria a un atacante
// inventarse una IP distinta en cada peticion para saltarse el limite. Con 1,
// solo se cree al proxy inmediato, que es el nuestro.
//
// En local no hay proxy, asi que queda desactivado: activarlo haria que
// Express se creyera una X-Forwarded-For falsa enviada a mano.
if (process.env.NODE_ENV === 'production') {
  app.set('trust proxy', 1)
}

// Middleware: parsea el body JSON de las peticiones y lo deja en req.body.
// Sin esto, req.body llega undefined en los POST.
app.use(express.json())

// Lee la cabecera Cookie de cada peticion y la deja parseada en req.cookies.
// Sin esto, req.cookies llega undefined y el middleware de auth no encontraria
// nunca la sesion. Va ANTES de montar las rutas: Express ejecuta los middleware
// en el orden en que se declaran.
app.use(cookieParser())

// HEALTH CHECK
//
// Endpoint cuyo unico trabajo es responder "puedo trabajar". No lo consumen
// personas, lo consultan maquinas:
//   - El hosting (Render, Railway...) cada pocos segundos. Si deja de responder
//     200, asume que el proceso se colgo y lo reinicia solo. Tras un despliegue,
//     espera a que responda antes de apagar la version anterior.
//   - Un balanceador de carga, para no mandar usuarios a instancias rotas.
//   - La monitorizacion, para avisarte si se cae.
//
// Hay dos conceptos distintos:
//   - liveness  = "el proceso esta en pie"      -> bastaria con res.json()
//   - readiness = "ademas puedo atender de verdad" -> hay que mirar la DB
// Este hace las dos: la API puede estar perfectamente viva y ser incapaz de
// servir nada porque Postgres no responde.
//
// Tres reglas al escribir un health check:
//   1. Sin autenticacion: el balanceador no tiene tu cookie de sesion.
//   2. Sin secretos: es un endpoint publico, nada de versiones ni rutas internas.
//   3. Sin llamadas en cascada: NUNCA llamar desde aqui a TMDB o Gemini. Una
//      caida suya provocaria que el hosting reinicie tu API en bucle por algo
//      que no es culpa tuya, y encima te quemaria cuota en cada ping.
app.get('/api/health', async (_req, res) => {
  try {
    // La consulta mas barata que existe: no lee ninguna tabla, solo confirma
    // que la conexion esta abierta y que el servidor contesta.
    await prisma.$queryRaw`SELECT 1`
    res.json({ status: 'ok', db: 'up' })
  } catch {
    // 503 Service Unavailable, no 500. No es un error de programacion: es la API
    // diciendo "ahora mismo no puedo servir, no me mandes trafico". Cuando
    // Postgres vuelve, este endpoint pasa a 200 solo, sin reiniciar nada.
    res.status(503).json({ status: 'degraded', db: 'down' })
  }
})

// AUTENTICACION
//
// Registro e inicio de sesion son publicos por definicion. La unica ruta
// protegida de este router es /me, que lleva su propio requireAuth dentro.
app.use('/api/auth', authRouter)

// PELICULAS (TMDB)
//
// Se monta bajo /api/movies, asi que dentro del router las rutas se escriben
// relativas: "/search" aqui es "/api/movies/search" de puertas afuera. La
// ventaja de montarlo asi es que el prefijo se cambia en un solo sitio.
// Son rutas publicas: no pasan por ningun middleware de autenticacion.
app.use('/api/movies', moviesRouter)

// WATCHLIST
//
// Router PRIVADO entero: requireAuth se aplica dentro, a todas sus rutas de
// golpe. Es la primera parte de CineIA que exige cuenta.
app.use('/api/watchlist', watchlistRouter)

// RECOMENDACIONES (Gemini)
//
// Router MIXTO: el POST que genera recomendaciones es publico y el GET del
// historial exige cuenta. Por eso el middleware va ruta por ruta dentro del
// router, y no aplicado al conjunto como en watchlist.
app.use('/api/recommendations', recommendationsRouter)
