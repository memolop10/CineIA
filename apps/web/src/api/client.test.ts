// Tests del cliente de API.
//
// Es la pieza que, si se rompe, lo rompe todo en silencio: sin
// credentials: 'include' el navegador no manda la cookie de sesión y TODAS las
// rutas privadas responden 401, aunque la persona haya entrado correctamente.
// No da error en consola, simplemente nada funciona.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api } from './client'

const fetchFalso = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchFalso)
})
afterEach(() => {
  vi.unstubAllGlobals()
})

function responder(body: unknown, status = 200) {
  fetchFalso.mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  })
}

describe('la cookie de sesión', () => {
  it('SIEMPRE manda las credenciales', async () => {
    responder({ ok: true })
    await api('/auth/me')

    // El test más importante del archivo.
    expect(fetchFalso).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ credentials: 'include' }),
    )
  })
})

describe('la URL', () => {
  it('es relativa, sin dominio', async () => {
    responder({})
    await api('/movies/popular')

    // Relativa a propósito: así el navegador ve un único origen. En desarrollo
    // lo resuelve el proxy de Vite y en producción el rewrite de Netlify, sin
    // CORS y sin que la cookie sea de terceros.
    expect(fetchFalso).toHaveBeenCalledWith('/api/movies/popular', expect.anything())
  })
})

describe('respuestas', () => {
  it('devuelve el JSON', async () => {
    responder({ id: 603, title: 'Matrix' })
    expect(await api('/movies/603')).toEqual({ id: 603, title: 'Matrix' })
  })

  it('no intenta leer el cuerpo de un 204', async () => {
    fetchFalso.mockResolvedValue({
      ok: true,
      status: 204,
      // Si se llamara, reventaría: un 204 no tiene cuerpo.
      json: async () => {
        throw new Error('no debería leerse')
      },
    })

    await expect(api('/auth/logout', { method: 'POST' })).resolves.toBeUndefined()
  })

  it('explica una respuesta que no es JSON', async () => {
    fetchFalso.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => {
        throw new SyntaxError('Unexpected token <')
      },
    })

    // Pasa cuando responde el proxy o una página de error del hosting. Un
    // mensaje claro es mejor que un SyntaxError sin contexto.
    await expect(api('/movies/603')).rejects.toThrow(/respuesta inesperada/i)
  })
})

describe('errores', () => {
  it('usa el mensaje que manda la API', async () => {
    responder({ error: 'Ese email ya tiene una cuenta' }, 409)

    await expect(api('/auth/register', { method: 'POST' })).rejects.toThrow(
      'Ese email ya tiene una cuenta',
    )
  })

  it('marca el 401 como "necesita sesión"', async () => {
    responder({ error: 'Necesitas iniciar sesión' }, 401)

    // Las pantallas usan esto para ofrecer entrar en vez de enseñar un error.
    await expect(api('/watchlist')).rejects.toMatchObject({ necesitaSesion: true })
  })

  it('marca el 429 como "límite alcanzado"', async () => {
    responder({ error: 'Límite de recomendaciones alcanzado' }, 429)

    // Y esto para ofrecer crear cuenta: el 429 no es un fallo, es el límite
    // funcionando, y para quien no tiene cuenta hay una salida concreta.
    await expect(api('/recommendations', { method: 'POST' })).rejects.toMatchObject({
      limiteAlcanzado: true,
    })
  })

  it('aguanta un error sin campo error', async () => {
    responder({ algo: 'raro' }, 500)

    await expect(api('/movies/603')).rejects.toThrow('Algo salió mal')
  })

  it('traduce un fallo de red', async () => {
    fetchFalso.mockRejectedValue(new TypeError('Failed to fetch'))

    await expect(api('/movies/603')).rejects.toThrow(/no se pudo conectar/i)
  })

  it('deja pasar la cancelación sin convertirla en ApiError', async () => {
    fetchFalso.mockRejectedValue(new DOMException('cancelada', 'AbortError'))

    // El debounce de la búsqueda cancela constantemente. Si esto se envolviera
    // en ApiError, useFetch no sabría distinguirlo de un fallo real y pintaría
    // un error en cada tecla.
    await expect(api('/movies/search?q=x')).rejects.not.toBeInstanceOf(ApiError)
  })
})

describe('el cuerpo', () => {
  it('va como JSON con su cabecera', async () => {
    responder({})
    await api('/auth/login', { method: 'POST', body: { email: 'a@b.com' } })

    expect(fetchFalso).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'a@b.com' }),
      }),
    )
  })

  it('un GET no manda cabecera de tipo', async () => {
    responder({})
    await api('/movies/popular')

    expect(fetchFalso).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ headers: undefined }),
    )
  })
})
