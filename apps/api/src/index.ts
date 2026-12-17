// Punto de entrada de la API. De momento solo monta el health check; las rutas
// reales (auth, peliculas, recomendaciones) iran llegando por fases.

import 'dotenv/config'
import cookieParser from 'cookie-parser'
import express from 'express'
import { prisma } from './prisma.js'
import { authRouter } from './routes/auth.js'
import { moviesRouter } from './routes/movies.js'
import { watchlistRouter } from './routes/watchlist.js'

const app = express()
// El hosting de produccion asigna el puerto por la variable PORT; en local no
// existe, asi que cae al 3000. El ?? solo sustituye null/undefined.
const port = Number(process.env.PORT ?? 3000)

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

app.listen(port, () => {
  console.log(`[cineia-api] escuchando en http://localhost:${port}`)
})
