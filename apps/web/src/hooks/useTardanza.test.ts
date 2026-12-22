// Tests del aviso de tardanza.
//
// Lo que importa aquí es lo que NO hace. Un aviso que sale en cada carga se
// convierte en ruido que nadie lee, y además mentiría: lo normal es que la
// respuesta llegue en milisegundos.

import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useTardanza } from './useTardanza'

// Reloj falso: esperar tres segundos de verdad en cada test haría la tanda
// absurdamente lenta.
beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('useTardanza', () => {
  it('no avisa nada más empezar', () => {
    const { result } = renderHook(() => useTardanza(true))
    expect(result.current).toBe(false)
  })

  it('NO avisa si la respuesta llega antes del umbral', () => {
    const { result, rerender } = renderHook(({ c }) => useTardanza(c), {
      initialProps: { c: true },
    })

    // Dos segundos: tarda, pero dentro de lo normal.
    act(() => void vi.advanceTimersByTime(2000))
    rerender({ c: false })
    act(() => void vi.advanceTimersByTime(5000))

    // El caso más importante del archivo: el 99% de las visitas pasan por
    // aquí y no deben ver absolutamente nada.
    expect(result.current).toBe(false)
  })

  it('avisa al pasar el umbral', () => {
    const { result } = renderHook(() => useTardanza(true))

    act(() => void vi.advanceTimersByTime(3000))

    expect(result.current).toBe(true)
  })

  it('deja de avisar cuando llegan los datos', () => {
    const { result, rerender } = renderHook(({ c }) => useTardanza(c), {
      initialProps: { c: true },
    })

    act(() => void vi.advanceTimersByTime(3000))
    expect(result.current).toBe(true)

    rerender({ c: false })

    // Si no se apagara, el aviso se quedaría en pantalla junto a los datos
    // que ya llegaron, contradiciéndolos.
    expect(result.current).toBe(false)
  })

  it('no avisa si nunca estuvo cargando', () => {
    const { result } = renderHook(() => useTardanza(false))

    act(() => void vi.advanceTimersByTime(10000))

    expect(result.current).toBe(false)
  })

  it('admite otro umbral', () => {
    const { result } = renderHook(() => useTardanza(true, 500))

    act(() => void vi.advanceTimersByTime(499))
    expect(result.current).toBe(false)

    act(() => void vi.advanceTimersByTime(1))
    expect(result.current).toBe(true)
  })
})
