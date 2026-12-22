// Tests del debounce.
//
// Lo que resuelve: escribir "interstellar" sin él son doce peticiones a TMDB,
// once de ellas obsoletas antes de llegar.

import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useDebounce } from './useDebounce'

// Reloj falso: esperar 350 ms de verdad en cada test haría la tanda lenta y,
// peor, dependiente de la velocidad de la máquina.
beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('useDebounce', () => {
  it('devuelve el valor inicial al instante', () => {
    const { result } = renderHook(() => useDebounce('matrix'))
    expect(result.current).toBe('matrix')
  })

  it('no cambia hasta que pasa el tiempo', () => {
    const { result, rerender } = renderHook(({ v }) => useDebounce(v), {
      initialProps: { v: 'm' },
    })

    rerender({ v: 'matrix' })
    expect(result.current).toBe('m')

    act(() => void vi.advanceTimersByTime(350))
    expect(result.current).toBe('matrix')
  })

  it('cada tecla reinicia la espera', () => {
    const { result, rerender } = renderHook(({ v }) => useDebounce(v), {
      initialProps: { v: 'i' },
    })

    // Escribiendo "inter" letra a letra, 200 ms entre cada una.
    for (const v of ['in', 'int', 'inte', 'inter']) {
      rerender({ v })
      act(() => void vi.advanceTimersByTime(200))
    }

    // Han pasado 800 ms en total, pero ninguna espera llegó a cumplirse
    // entera: solo sobrevive el último temporizador. Esto es exactamente lo
    // que convierte doce peticiones en una.
    expect(result.current).toBe('i')

    act(() => void vi.advanceTimersByTime(350))
    expect(result.current).toBe('inter')
  })
})
