// Limites de peticiones.
//
// No es una medida antiabuso generica: es proteccion de cuota. Cada
// recomendacion cuesta una llamada a Gemini mas entre 6 y 12 a TMDB, y las dos
// APIs son gratuitas con tope. Sin limite, un bucle de diez lineas vacia la
// cuota del dia en unos minutos, y CineIA deja de funcionar para todos.
//
// Son DOS NIVELES a proposito, segun se acordo: quien tiene cuenta puede pedir
// mas que quien no la tiene. Esto hace dos cosas a la vez: concentra el gasto
// en usuarios identificables (a quienes se puede limitar o bloquear uno a uno
// si hace falta) y da una razon real para registrarse, mas honesta que un muro
// que impida probar el producto.

import { MemoryStore, ipKeyGenerator, rateLimit } from 'express-rate-limit'
import type { Request } from 'express'

const MINUTO = 60 * 1000

// Los almacenes se crean a mano en lugar de dejar que la libreria los cree por
// dentro. El motivo es poder vaciarlos desde los tests: el contador vive en
// memoria del proceso y, sin reiniciarlo, los primeros tests consumirian el
// cupo y los ultimos recibirian 429 sin razon aparente.
//
// (Paso por el que ya se paso: la primera tanda fallo justo asi, y los cinco
// tests rotos eran los cinco ultimos del archivo.)
const recommendationStore = new MemoryStore()
const authStore = new MemoryStore()

// Solo para los tests. En produccion nadie llama a esto: los contadores se
// vacian solos al cumplirse la ventana.
export function resetRateLimits(): void {
  recommendationStore.resetAll()
  authStore.resetAll()
}

// Quien es "el que pide".
//
// Con sesion, el id del usuario: asi el limite le sigue aunque cambie de red, y
// no se ve afectado por lo que hagan otros.
//
// Sin sesion, la IP. Es imperfecto: una universidad entera o una oficina salen
// por la misma IP y comparten cupo. Es justo el tipo de roce que empuja a
// registrarse, asi que aqui juega a favor.
//
// ipKeyGenerator y no req.ip a secas: en IPv6 cada dispositivo tiene muchisimas
// direcciones disponibles, asi que limitar por IP exacta no limita nada. Ese
// helper agrupa por bloque /56, que es lo que se asigna a una conexion.
function quienPide(req: Request): string {
  return req.userId ? `user:${req.userId}` : `ip:${ipKeyGenerator(req.ip ?? '')}`
}

// --- Recomendaciones ---------------------------------------------------------

export const recommendationLimiter = rateLimit({
  store: recommendationStore,
  windowMs: 15 * MINUTO,

  // El limite se calcula por peticion, no es fijo: por eso puede mirar si hay
  // sesion. Para que esto funcione, optionalAuth tiene que haberse ejecutado
  // ANTES que este middleware, o req.userId siempre estara vacio y todo el
  // mundo caeria en el cupo de anonimo.
  limit: (req) => (req.userId ? 30 : 5),

  keyGenerator: quienPide,

  // Cabeceras RateLimit-* estandar, para que el front pueda avisar al usuario
  // de cuantas le quedan en vez de sorprenderle con un error.
  standardHeaders: 'draft-7',
  // Las X-RateLimit-* antiguas no se envian: duplican informacion.
  legacyHeaders: false,

  // 429 Too Many Requests. El mensaje distingue los dos casos porque la salida
  // es distinta: el anonimo puede registrarse, el registrado solo esperar.
  handler: (req, res) => {
    res.status(429).json({
      error: req.userId
        ? 'Has pedido muchas recomendaciones seguidas. Espera unos minutos.'
        : 'Límite de recomendaciones alcanzado. Crea una cuenta gratis para pedir más.',
    })
  },
})

// --- Autenticacion -----------------------------------------------------------
//
// Proposito distinto: aqui no se protege una cuota, se frena la fuerza bruta.
// bcrypt con coste 12 ya hace lento probar contrasenas, pero no impide que
// alguien lance miles de intentos en paralelo contra un email concreto.

export const authLimiter = rateLimit({
  store: authStore,
  windowMs: 15 * MINUTO,
  limit: 10,

  // Siempre por IP: en login y registro todavia no hay sesion, asi que
  // req.userId nunca existe aqui.
  keyGenerator: (req) => `ip:${ipKeyGenerator(req.ip ?? '')}`,

  // Los intentos CORRECTOS no cuentan.
  //
  // Sin esto, alguien que inicie y cierre sesion varias veces de forma legitima
  // acabaria bloqueado. Lo que interesa contar son los fallos, que es lo que
  // hace un ataque de fuerza bruta.
  skipSuccessfulRequests: true,

  standardHeaders: 'draft-7',
  legacyHeaders: false,

  handler: (_req, res) => {
    res.status(429).json({
      error: 'Demasiados intentos fallidos. Espera unos minutos antes de volver a probar.',
    })
  },
})
