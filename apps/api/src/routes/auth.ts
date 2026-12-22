// Rutas de autenticacion: registro, inicio y cierre de sesion, y "quien soy".

import { Router } from 'express'
import type { CookieOptions, Response } from 'express'
import { z } from 'zod'
import { prisma } from '../prisma.js'
import { authLimiter } from '../rateLimit.js'
import { requireAuth } from '../auth/middleware.js'
import {
  MAX_PASSWORD_BYTES,
  hashPassword,
  passwordTooLong,
  verifyPassword,
  wastePasswordTime,
} from '../auth/password.js'
import { COOKIE_NAME, SESSION_SECONDS, createSessionToken } from '../auth/tokens.js'

export const authRouter = Router()

// --- Validacion --------------------------------------------------------------

const credentialsSchema = z.object({
  email: z
    .string({ error: 'Falta el email' })
    .trim()
    // Se guarda SIEMPRE en minusculas. Postgres distingue mayusculas, asi que
    // sin esto "Ana@x.com" y "ana@x.com" serian dos cuentas distintas y la
    // segunda podria registrarse pese a existir ya la primera.
    .toLowerCase()
    .email('El email no tiene un formato válido')
    .max(254, 'El email es demasiado largo'),
  password: z
    .string({ error: 'Falta la contraseña' })
    // 8 es el minimo razonable. Mas importante que la longitud seria comprobar
    // la contrasena contra una lista de filtradas (Have I Been Pwned), pero eso
    // es para mas adelante.
    .min(8, 'La contraseña debe tener al menos 8 caracteres')
    // Se valida en BYTES, no en caracteres, porque es el limite real de bcrypt
    // y los acentos ocupan 2 bytes. Por eso un refine y no .max().
    .refine((p) => !passwordTooLong(p), {
      error: `La contraseña no puede superar los ${MAX_PASSWORD_BYTES} bytes`,
    }),
})

// RECLAMAR LA RECOMENDACION ANONIMA.
//
// Quien entra sin cuenta, pide una recomendacion y luego se registra, perdia
// esa recomendacion para siempre: se guarda con userId null y el historial
// solo enseña las que tienen dueño.
//
// Con esto, el front manda el id de la que acaba de generar y pasa a ser suya.
// Convierte el registro en algo que suma, en lugar de un peaje que ademas te
// hace perder lo que acababas de conseguir.
const claimSchema = z.object({
  claimRecommendationId: z.string().min(1).max(50).optional(),
})

const registerSchema = credentialsSchema
  .extend({ displayName: z.string().trim().min(1).max(60).optional() })
  .extend(claimSchema.shape)

const loginSchema = credentialsSchema.extend(claimSchema.shape)

/**
 * Asigna una recomendacion anonima al usuario que acaba de identificarse.
 *
 * updateMany y no update por dos motivos: no lanza si el id no existe (que
 * pasa si el front manda uno viejo), y el filtro userId: null impide robarle
 * la recomendacion a otro usuario aunque se mande su id a proposito.
 *
 * Si falla, NO se interrumpe el registro: la cuenta ya esta creada y la sesion
 * abierta. Perder el reclamo es un fastidio; fallar el registro entero por eso
 * seria mucho peor.
 */
async function reclamarRecomendacion(id: string | undefined, userId: string) {
  if (!id) return
  try {
    await prisma.recommendation.updateMany({
      where: { id, userId: null },
      data: { userId },
    })
  } catch (err) {
    console.error('[auth] no se pudo reclamar la recomendacion:', err)
  }
}

// --- La cookie de sesion -----------------------------------------------------

function cookieOptions(): CookieOptions {
  return {
    // LO MAS IMPORTANTE de todo el archivo: el JavaScript de la pagina no puede
    // leer esta cookie. Si un atacante logra inyectar un script en tu front
    // (XSS), no podra robarse la sesion. Guardar el token en localStorage, que
    // es lo que se ve en muchos tutoriales, no tiene esta proteccion.
    httpOnly: true,

    // Solo viaja por HTTPS. En desarrollo va en false porque localhost es http
    // y, con true, el navegador descartaria la cookie y nada funcionaria.
    secure: process.env.NODE_ENV === 'production',

    // Controla si la cookie se manda cuando la peticion viene de OTRO sitio.
    // "lax" la bloquea en peticiones cruzadas salvo al navegar normal, que es
    // la defensa basica contra CSRF.
    //
    // Esto es lo que ata el despliegue: si el front acaba en un dominio y la
    // API en otro, "lax" no la mandaria. Por eso en produccion los dos van
    // detras del mismo dominio, con el rewrite de netlify.toml.
    sameSite: 'lax',

    // En milisegundos, mientras que el JWT se mide en segundos. Deben coincidir:
    // si la cookie durase mas, el navegador seguiria enviando un token caducado
    // y el usuario veria errores en vez de que se le pida iniciar sesion.
    maxAge: SESSION_SECONDS * 1000,

    // Valida para toda la API, no solo para /api/auth.
    path: '/',
  }
}

function startSession(res: Response, userId: string) {
  res.cookie(COOKIE_NAME, createSessionToken(userId), cookieOptions())
}

// --- POST /api/auth/register -------------------------------------------------

authRouter.post('/register', authLimiter, async (req, res) => {
  const parsed = registerSchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0].message })
  }

  const { email, password, displayName, claimRecommendationId } = parsed.data

  try {
    const user = await prisma.user.create({
      data: { email, passwordHash: await hashPassword(password), displayName },
      // select explicito: sin el, Prisma devuelve TODAS las columnas, incluida
      // passwordHash, y acabaria en la respuesta HTTP. Es el descuido mas facil
      // de cometer y de los mas graves.
      select: { id: true, email: true, displayName: true, createdAt: true },
    })

    // La recomendacion que acababa de pedir sin cuenta pasa a ser suya.
    await reclamarRecomendacion(claimRecommendationId, user.id)

    // Se inicia sesion automaticamente al registrarse: obligar a rellenar el
    // formulario otra vez, justo despues de crear la cuenta, es friccion sin
    // ninguna ganancia de seguridad.
    startSession(res, user.id)
    return res.status(201).json(user)
  } catch (err) {
    // P2002 es el codigo de Prisma para "violaste un @unique": el email ya
    // existe. Se intenta crear y se captura el fallo, en lugar de consultar
    // antes si existe. Consultar primero deja una ventana entre la consulta y
    // la insercion en la que otro registro simultaneo puede colarse; la
    // restriccion de la base de datos no tiene esa ventana.
    if (typeof err === 'object' && err !== null && 'code' in err && err.code === 'P2002') {
      // 409 Conflict: la peticion es correcta, pero choca con el estado actual.
      //
      // Esto revela que ese email tiene cuenta. Es inevitable en un registro
      // (hay que decirle a la persona por que no puede continuar), pero por eso
      // el LOGIN de abajo no revela lo mismo.
      return res.status(409).json({ error: 'Ese email ya tiene una cuenta' })
    }
    console.error('[auth] error en registro:', err)
    return res.status(500).json({ error: 'Error interno del servidor' })
  }
})

// --- POST /api/auth/login ----------------------------------------------------

authRouter.post('/login', authLimiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body)
  if (!parsed.success) {
    // Mensaje generico tambien aqui: decir "el email no tiene formato valido"
    // esta bien, pero no damos pistas sobre la contrasena.
    return res.status(400).json({ error: 'Email o contraseña no válidos' })
  }

  const { email, password, claimRecommendationId } = parsed.data

  try {
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, displayName: true, passwordHash: true },
    })

    if (!user) {
      // Se gastan los mismos ~190ms que costaria verificar un hash real.
      //
      // Sin esto, responder al instante cuando el email no existe y tardar
      // 190ms cuando si existe permitiria averiguar que direcciones tienen
      // cuenta en CineIA solo midiendo el tiempo de respuesta.
      await wastePasswordTime(password)
      // EXACTAMENTE el mismo mensaje y codigo que si la contrasena fuera
      // incorrecta. Cualquier diferencia convierte el login en un detector de
      // emails registrados.
      return res.status(401).json({ error: 'Email o contraseña incorrectos' })
    }

    if (!(await verifyPassword(password, user.passwordHash))) {
      return res.status(401).json({ error: 'Email o contraseña incorrectos' })
    }

    // Tambien al entrar, no solo al registrarse: quien ya tiene cuenta y
    // pide una recomendacion antes de identificarse esta en el mismo caso.
    await reclamarRecomendacion(claimRecommendationId, user.id)

    startSession(res, user.id)
    // passwordHash NO se incluye en la respuesta, aunque si se haya consultado.
    return res.json({ id: user.id, email: user.email, displayName: user.displayName })
  } catch (err) {
    console.error('[auth] error en login:', err)
    return res.status(500).json({ error: 'Error interno del servidor' })
  }
})

// --- POST /api/auth/logout ---------------------------------------------------
//
// POST y no GET: un GET puede dispararlo cualquier etiqueta <img> de una pagina
// ajena, y te cerrarian la sesion sin querer. Los GET no deben cambiar estado.

authRouter.post('/logout', (_req, res) => {
  // Las opciones deben ser LAS MISMAS con las que se creo (salvo maxAge), o el
  // navegador no la reconoce como la misma cookie y no la borra.
  res.clearCookie(COOKIE_NAME, { ...cookieOptions(), maxAge: undefined })

  // El JWT sigue siendo valido hasta que caduque: no hay forma de invalidarlo
  // desde el servidor. Lo que se consigue es que el navegador deje de enviarlo,
  // que para una sesion normal es suficiente.
  res.status(204).end()
})

// --- GET /api/auth/me --------------------------------------------------------
//
// Al cargar la pagina, el front no sabe si hay sesion: la cookie es httpOnly y
// no puede leerla. Esta ruta es como lo averigua.

authRouter.get('/me', requireAuth, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      select: { id: true, email: true, displayName: true, createdAt: true },
    })

    if (!user) {
      // Token con firma valida pero cuyo usuario ya no existe: cuenta borrada
      // mientras la sesion seguia abierta. La cookie sobra, se retira.
      res.clearCookie(COOKIE_NAME, { ...cookieOptions(), maxAge: undefined })
      return res.status(401).json({ error: 'Necesitas iniciar sesión' })
    }

    return res.json(user)
  } catch (err) {
    console.error('[auth] error en /me:', err)
    return res.status(500).json({ error: 'Error interno del servidor' })
  }
})
