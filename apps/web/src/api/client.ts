// El único sitio del front que hace peticiones HTTP.
//
// Igual que src/tmdb.ts en el backend: concentrar las llamadas en un archivo
// significa que el día que cambie la forma de los errores, la cabecera de
// autenticación o la URL base, se toca aquí y nada más.

/** Error de la API, con el código HTTP ya separado del mensaje. */
export class ApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }

  /** La sesión no existe o caducó: hay que pedir que entre. */
  get necesitaSesion() {
    return this.status === 401
  }

  /** Se acabó el cupo de peticiones. */
  get limiteAlcanzado() {
    return this.status === 429
  }
}

type Opciones = {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  body?: unknown
  signal?: AbortSignal
}

export async function api<T>(path: string, opciones: Opciones = {}): Promise<T> {
  const { method = 'GET', body, signal } = opciones

  let res: Response
  try {
    // Ruta relativa, sin dominio. En desarrollo el proxy de Vite la reenvía al
    // backend; en producción, el rewrite de Netlify. El código es el mismo en
    // los dos casos, y así el navegador siempre ve un único origen: sin CORS y
    // sin que la cookie de sesión sea de terceros.
    res = await fetch(`/api${path}`, {
      method,
      // LO MÁS IMPORTANTE de este archivo. Sin esto el navegador NO envía la
      // cookie de sesión y todas las rutas privadas responderían 401, aunque
      // la persona haya iniciado sesión correctamente.
      credentials: 'include',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal,
    })
  } catch (err) {
    // Cancelar una petición a propósito (por el debounce de la búsqueda, por
    // ejemplo) lanza AbortError. No es un fallo: se deja pasar para que quien
    // llama lo distinga de un problema real.
    if (err instanceof DOMException && err.name === 'AbortError') throw err
    throw new ApiError('No se pudo conectar con el servidor', 0)
  }

  // 204 No Content: el logout y el borrado de la watchlist no devuelven nada,
  // e intentar leer su JSON reventaría.
  if (res.status === 204) return undefined as T

  // Si la respuesta no es JSON (un error del proxy, una página de error del
  // hosting), json() lanza. Mejor un mensaje claro que un SyntaxError.
  let datos: unknown
  try {
    datos = await res.json()
  } catch {
    throw new ApiError('El servidor devolvió una respuesta inesperada', res.status)
  }

  if (!res.ok) {
    // La API siempre manda { error: "..." } con un texto pensado para leerse.
    const mensaje =
      typeof datos === 'object' && datos !== null && 'error' in datos
        ? String((datos as { error: unknown }).error)
        : 'Algo salió mal'
    throw new ApiError(mensaje, res.status)
  }

  return datos as T
}
