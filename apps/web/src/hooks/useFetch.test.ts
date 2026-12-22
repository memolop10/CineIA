// Tests del hook de lectura de datos.
//
// La parte que merece tests no es "pide y devuelve": es la cancelación. Sin
// ella, al escribir en la búsqueda dos respuestas pueden llegar desordenadas y
// la de "inter" pintarse DESPUÉS de la de "interstellar", dejando en pantalla
// resultados que no corresponden a lo escrito.

import { renderHook, waitFor } from '@testing-library/react'
import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import { useFetch } from './useFetch'

describe('useFetch', () => {
  it('empieza cargando y termina con los datos', async () => {
    const { result } = renderHook(() => useFetch(async () => 'resultado', []))

    expect(result.current.cargando).toBe(true)

    await waitFor(() => expect(result.current.cargando).toBe(false))
    expect(result.current.datos).toBe('resultado')
    expect(result.current.error).toBeNull()
  })

  it('guarda el error sin lanzarlo', async () => {
    const { result } = renderHook(() =>
      useFetch(async () => {
        throw new ApiError('Necesitas iniciar sesión', 401)
      }, []),
    )

    await waitFor(() => expect(result.current.error).not.toBeNull())
    // Las pantallas preguntan por esto para decidir si ofrecer entrar o
    // enseñar un mensaje.
    expect(result.current.error!.necesitaSesion).toBe(true)
  })

  it('vuelve a pedir cuando cambian las dependencias', async () => {
    const pedir = vi.fn(async (_s: AbortSignal) => 'x')
    const { rerender } = renderHook(({ id }) => useFetch(pedir, [id]), {
      initialProps: { id: 1 },
    })

    await waitFor(() => expect(pedir).toHaveBeenCalledTimes(1))
    rerender({ id: 2 })
    await waitFor(() => expect(pedir).toHaveBeenCalledTimes(2))
  })

  it('NO vuelve a pedir si las dependencias no cambian', async () => {
    const pedir = vi.fn(async (_s: AbortSignal) => 'x')
    const { rerender } = renderHook(() => useFetch(pedir, [1]))

    await waitFor(() => expect(pedir).toHaveBeenCalledTimes(1))
    rerender()
    rerender()

    // Si la identidad de la función contara como dependencia, esto sería un
    // bucle infinito de peticiones.
    expect(pedir).toHaveBeenCalledTimes(1)
  })

  it('aborta la petición en vuelo al cambiar de dependencia', async () => {
    const señales: AbortSignal[] = []
    const pedir = vi.fn(async (s: AbortSignal) => {
      señales.push(s)
      return 'x'
    })

    const { rerender } = renderHook(({ q }) => useFetch(pedir, [q]), {
      initialProps: { q: 'inter' },
    })
    await waitFor(() => expect(señales).toHaveLength(1))

    rerender({ q: 'interstellar' })
    await waitFor(() => expect(señales).toHaveLength(2))

    // La primera queda cancelada: es lo que impide que su respuesta pise a la
    // de la búsqueda más reciente.
    expect(señales[0].aborted).toBe(true)
    expect(señales[1].aborted).toBe(false)
  })

  it('una cancelación NO se trata como error', async () => {
    const { result, unmount } = renderHook(() =>
      useFetch(async () => {
        throw new DOMException('cancelada', 'AbortError')
      }, []),
    )

    await waitFor(() => expect(result.current.error).toBeNull())
    // Cancelar a propósito es lo normal (el debounce lo hace todo el rato);
    // pintarlo como fallo asustaría sin motivo.
    expect(result.current.error).toBeNull()
    unmount()
  })

  it('recargar vuelve a pedir lo mismo', async () => {
    const pedir = vi.fn(async (_s: AbortSignal) => 'x')
    const { result } = renderHook(() => useFetch(pedir, []))

    await waitFor(() => expect(pedir).toHaveBeenCalledTimes(1))

    // Es lo que usa Mi lista tras cambiar una película de estado: sin esto, la
    // lista en pantalla se queda vieja hasta recargar la página.
    await act(async () => result.current.recargar())

    await waitFor(() => expect(pedir).toHaveBeenCalledTimes(2))
  })
})
