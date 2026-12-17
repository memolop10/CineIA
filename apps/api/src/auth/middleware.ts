// Middleware de autenticacion.
//
// Hay DOS, y la diferencia importa porque en CineIA el login es opcional:
//
//   requireAuth   corta con 401 si no hay sesion.  -> watchlist, favoritos
//   optionalAuth  nunca corta, solo averigua quien -> recomendaciones, busqueda
//
// Si solo existiera requireAuth, habria que elegir entre cerrar las
// recomendaciones tras un registro (lo que acordamos NO hacer) o perder la
// posibilidad de asociarlas a su autor cuando si ha iniciado sesion.

import type { NextFunction, Request, Response } from 'express'
import { COOKIE_NAME, readSessionToken } from './tokens.js'

// Anade req.userId al tipo Request de Express.
//
// Sin esto TypeScript da error al escribir req.userId, porque no es un campo
// que Express traiga de serie. "declare global" amplia la interfaz original en
// lugar de sustituirla, asi que el resto de propiedades siguen ahi.
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      // Opcional a proposito: en las rutas publicas puede no haber nadie
      // identificado, y el tipo obliga a comprobarlo antes de usarlo.
      userId?: string
    }
  }
}

// Averigua si hay sesion y sigue en cualquier caso.
export function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  // La cookie la deja aqui cookie-parser, montado en index.ts.
  const userId = readSessionToken(req.cookies?.[COOKIE_NAME])
  if (userId) req.userId = userId
  next()
}

// Exige sesion valida. Si no la hay, la peticion termina aqui.
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const userId = readSessionToken(req.cookies?.[COOKIE_NAME])

  if (!userId) {
    // 401 y no 403: son distintos y se confunden mucho.
    //   401 Unauthorized -> "no se quien eres, identificate"
    //   403 Forbidden    -> "se quien eres, pero esto no es tuyo"
    // El front usa esta diferencia: con un 401 abre el formulario de login,
    // con un 403 muestra un mensaje de permisos.
    return res.status(401).json({ error: 'Necesitas iniciar sesion' })
  }

  req.userId = userId
  // Sin next() la peticion se queda colgada hasta que el navegador se rinde:
  // es el olvido mas comun al escribir un middleware.
  next()
}
