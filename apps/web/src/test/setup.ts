// Preparación común de todos los tests del front.

import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

afterEach(() => {
  // Desmonta lo que montó el test. Sin esto, el componente del test anterior
  // sigue en el documento y las consultas encuentran DOS botones "Guardar",
  // fallando con un error que no señala la causa real.
  cleanup()
  // Los mocks vuelven a su estado inicial: un mockResolvedValueOnce que sobra
  // de un test anterior cambiaría el resultado del siguiente.
  vi.clearAllMocks()
})
