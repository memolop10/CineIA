// Creacion y verificacion de los JWT de sesion.
//
// Un JWT es una cadena con tres partes separadas por puntos:
//   cabecera.contenido.firma
//
// Las dos primeras son JSON en base64: CUALQUIERA puede leerlas, no estan
// cifradas. Lo unico que aporta el JWT es la FIRMA: se calcula con nuestro
// JWT_SECRET, asi que un atacante puede leer el token e incluso modificarlo,
// pero no puede volver a firmarlo sin el secreto. Al verificarlo, la firma no
// cuadraria y lo rechazariamos.
//
// Consecuencia practica: NUNCA metas nada sensible en el contenido de un JWT.
// Aqui solo va el id del usuario.

import jwt from 'jsonwebtoken'

// Se lee una vez al cargar el modulo, no en cada peticion.
const SECRET = process.env.JWT_SECRET
if (!SECRET) {
  // Fallar al arrancar y no en el primer login: asi un despliegue mal
  // configurado se cae inmediatamente, en vez de funcionar a medias hasta que
  // alguien intente iniciar sesion.
  throw new Error('Falta JWT_SECRET en el entorno (revisa apps/api/.env)')
}

// Cuanto dura la sesion. Siete dias es el equilibrio habitual: no obliga a
// iniciar sesion a diario, y si a alguien le roban el token tiene fecha de
// caducidad.
//
// La contrapartida de los JWT: NO se pueden invalidar antes de tiempo. Como la
// validez se comprueba leyendo la firma, y no consultando una tabla de
// sesiones, no hay nada que borrar para echar a alguien. Si eso llega a hacer
// falta, la salida es cambiar JWT_SECRET, lo que cierra la sesion de TODOS.
const EXPIRES_IN = '7d'
// El mismo plazo en segundos, para la cookie. Deben coincidir: si la cookie
// durase mas, el navegador seguiria mandando un token ya caducado y el usuario
// veria errores raros en vez de que se le pida iniciar sesion.
export const SESSION_SECONDS = 7 * 24 * 60 * 60

// Nombre de la cookie. Sin "token" ni "jwt" en el nombre: no hay por que
// anunciar como funciona la autenticacion.
export const COOKIE_NAME = 'cineia_session'

type Payload = {
  // "sub" (subject) es el nombre estandar para "de quien es este token".
  // Podria llamarse userId, pero usar el estandar hace que cualquier
  // herramienta de JWT lo entienda.
  sub: string
}

export function createSessionToken(userId: string): string {
  return jwt.sign({ sub: userId } satisfies Payload, SECRET!, {
    expiresIn: EXPIRES_IN,
  })
}

// Devuelve el id del usuario, o null si el token falta, esta manipulado o
// caduco. Null y no una excepcion: que llegue un token invalido es lo normal
// (caduca solo con el tiempo), no un caso excepcional.
export function readSessionToken(token: string | undefined): string | null {
  if (!token) return null

  try {
    // verify hace tres cosas: comprueba la firma, comprueba que no haya
    // caducado, y devuelve el contenido. Si algo falla, lanza.
    const payload = jwt.verify(token, SECRET!) as Payload
    return payload.sub
  } catch {
    // Da igual el motivo (firma mala, caducado, texto que no es un JWT):
    // para quien llama, el resultado es el mismo.
    return null
  }
}
