// Tests del guardia de rutas.
//
// El caso que de verdad importa es el tercero: mientras no se sabe si hay
// sesión, NO se decide. Sin esa espera, a quien sí ha entrado se le echaría de
// su propia lista en el primer render, antes de que llegue /auth/me.

import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { RutaPrivada } from './RutaPrivada'
import { AuthContext } from '../../context/authContext'
import type { Auth } from '../../context/authContext'
import type { User } from '../../types'

const ANA: User = { id: 'u1', email: 'ana@test.com', displayName: null }

function montar(user: User | null, cargando: boolean) {
  const auth: Auth = {
    user,
    cargando,
    registrarse: vi.fn(),
    iniciarSesion: vi.fn(),
    cerrarSesion: vi.fn(),
  }

  return render(
    <AuthContext value={auth}>
      <MemoryRouter initialEntries={['/mi-lista']}>
        <Routes>
          <Route
            path="/mi-lista"
            element={
              <RutaPrivada>
                <p>contenido privado</p>
              </RutaPrivada>
            }
          />
          <Route path="/entrar" element={<p>formulario de cuenta</p>} />
        </Routes>
      </MemoryRouter>
    </AuthContext>,
  )
}

describe('RutaPrivada', () => {
  it('deja pasar con sesión', () => {
    montar(ANA, false)
    expect(screen.getByText('contenido privado')).toBeInTheDocument()
  })

  it('redirige a /entrar sin sesión', () => {
    montar(null, false)
    expect(screen.getByText('formulario de cuenta')).toBeInTheDocument()
    expect(screen.queryByText('contenido privado')).not.toBeInTheDocument()
  })

  it('NO decide mientras no sabe si hay sesión', () => {
    // El test más importante del archivo. Con user null y cargando true, la
    // tentación es redirigir: eso echaría de su lista a quien sí entró.
    montar(null, true)

    expect(screen.queryByText('formulario de cuenta')).not.toBeInTheDocument()
    expect(screen.queryByText('contenido privado')).not.toBeInTheDocument()
    // Lo que se ve mientras tanto es el carrete.
    expect(screen.getByRole('status', { name: /cargando/i })).toBeInTheDocument()
  })
})
