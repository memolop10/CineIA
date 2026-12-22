// Tests del botón de guardar.
//
// Es el componente con más lógica del front: tres estados, un menú, el momento
// del registro incrustado y la acción que queda pendiente hasta que hay
// sesión. También es donde ya apareció un fallo real: guardaba siempre como
// "quiero verla", dejando dos pestañas de Mi lista inalcanzables.
//
// La API va mockeada entera. Lo que se prueba es NUESTRO comportamiento, no
// que el servidor funcione: eso ya lo cubren los 104 tests del backend.

import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { SaveButton } from './SaveButton'
import { AuthContext } from '../../context/authContext'
import type { Auth } from '../../context/authContext'
import type { User } from '../../types'

vi.mock('../../api/watchlist', () => ({
  guardarPelicula: vi.fn(),
  quitarPelicula: vi.fn(),
}))

const { guardarPelicula, quitarPelicula } = await import('../../api/watchlist')

const ANA: User = { id: 'u1', email: 'ana@test.com', displayName: null }

// Envuelve el componente con una sesión fingida. Se usa el contexto directo en
// lugar del AuthProvider real para no tener que mockear además /auth/me: lo
// que se prueba aquí es el botón, no cómo se obtiene la sesión.
function conSesion(children: ReactNode, user: User | null = ANA) {
  const auth: Auth = {
    user,
    cargando: false,
    registrarse: vi.fn(),
    iniciarSesion: vi.fn(),
    cerrarSesion: vi.fn(),
  }
  return render(<AuthContext value={auth}>{children}</AuthContext>)
}

describe('sin guardar todavía', () => {
  it('ofrece los tres estados', async () => {
    const user = userEvent.setup()
    conSesion(<SaveButton tmdbId={603} titulo="Matrix" />)

    await user.click(screen.getByRole('button', { name: 'Guardar' }))

    // EL TEST QUE JUSTIFICA EL ARREGLO. La primera versión solo guardaba como
    // "quiero verla", así que «Ya vistas» y «Favoritas» no se podían alcanzar.
    expect(screen.getByRole('menuitem', { name: /quiero verla/i })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /ya la vi/i })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /favorita/i })).toBeInTheDocument()
  })

  it('guarda como FAVORITE al elegir favorita', async () => {
    const user = userEvent.setup()
    conSesion(<SaveButton tmdbId={603} titulo="Matrix" />)

    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    await user.click(screen.getByRole('menuitem', { name: /favorita/i }))

    expect(guardarPelicula).toHaveBeenCalledWith(603, 'FAVORITE')
  })

  it('tras guardar, el botón enseña el estado', async () => {
    const user = userEvent.setup()
    conSesion(<SaveButton tmdbId={603} titulo="Matrix" />)

    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    await user.click(screen.getByRole('menuitem', { name: /ya la vi/i }))

    // Si siguiera diciendo "Guardar", no habría forma de saber que funcionó.
    expect(await screen.findByRole('button', { name: /ya la vi/i })).toBeInTheDocument()
  })

  it('no ofrece quitar si no está guardada', async () => {
    const user = userEvent.setup()
    conSesion(<SaveButton tmdbId={603} titulo="Matrix" />)

    await user.click(screen.getByRole('button', { name: 'Guardar' }))

    expect(screen.queryByRole('menuitem', { name: /quitar/i })).not.toBeInTheDocument()
  })
})

describe('ya guardada', () => {
  it('enseña el estado actual sin tocar nada', () => {
    conSesion(<SaveButton tmdbId={603} titulo="Matrix" estadoActual="FAVORITE" />)

    expect(screen.getByRole('button', { name: /favorita/i })).toBeInTheDocument()
  })

  it('permite cambiar de estado', async () => {
    const user = userEvent.setup()
    conSesion(<SaveButton tmdbId={603} titulo="Matrix" estadoActual="PENDING" />)

    await user.click(screen.getByRole('button', { name: /quiero verla/i }))
    await user.click(screen.getByRole('menuitem', { name: /favorita/i }))

    // El PUT es un upsert: mandar otro estado lo cambia sin duplicar la fila.
    expect(guardarPelicula).toHaveBeenCalledWith(603, 'FAVORITE')
  })

  it('permite quitarla de la lista', async () => {
    const user = userEvent.setup()
    conSesion(<SaveButton tmdbId={603} titulo="Matrix" estadoActual="PENDING" />)

    await user.click(screen.getByRole('button', { name: /quiero verla/i }))
    await user.click(screen.getByRole('menuitem', { name: /quitar/i }))

    expect(quitarPelicula).toHaveBeenCalledWith(603)
    expect(await screen.findByRole('button', { name: 'Guardar' })).toBeInTheDocument()
  })

  it('avisa a quien lo usa cuando algo cambia', async () => {
    const user = userEvent.setup()
    const alCambiar = vi.fn()
    conSesion(<SaveButton tmdbId={603} titulo="Matrix" alCambiar={alCambiar} />)

    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    await user.click(screen.getByRole('menuitem', { name: /favorita/i }))

    // Es lo que hace que Mi lista se relea: sin esto, mover una película de
    // pestaña la dejaría en la vieja hasta recargar la página.
    await waitFor(() => expect(alCambiar).toHaveBeenCalled())
  })
})

describe('sin sesión', () => {
  it('ofrece crear cuenta en vez de intentar guardar', async () => {
    const user = userEvent.setup()
    conSesion(<SaveButton tmdbId={603} titulo="Matrix" />, null)

    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    await user.click(screen.getByRole('menuitem', { name: /favorita/i }))

    // No se gasta una petición que ya sabemos que daría 401.
    expect(guardarPelicula).not.toHaveBeenCalled()
    // Y el formulario nombra la película: "para guardar Matrix" es una
    // explicación; "inicia sesión para continuar" es un peaje.
    expect(screen.getByText(/guardar Matrix en tu lista/i)).toBeInTheDocument()
  })

  it('el formulario aparece INCRUSTADO, sin navegar a otro sitio', async () => {
    const user = userEvent.setup()
    conSesion(<SaveButton tmdbId={603} titulo="Matrix" />, null)

    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    await user.click(screen.getByRole('menuitem', { name: /quiero verla/i }))

    // El botón original sigue ahí: no se ha reemplazado la pantalla.
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeInTheDocument()
    expect(screen.getByLabelText(/correo/i)).toBeInTheDocument()
  })
})

describe('el menú', () => {
  it('se cierra con Escape', async () => {
    const user = userEvent.setup()
    conSesion(<SaveButton tmdbId={603} titulo="Matrix" />)

    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(screen.getByRole('menu')).toBeInTheDocument()

    await user.keyboard('{Escape}')

    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('se cierra al pulsar fuera', async () => {
    const user = userEvent.setup()
    conSesion(
      <div>
        <SaveButton tmdbId={603} titulo="Matrix" />
        <p>fuera del menú</p>
      </div>,
    )

    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    await user.click(screen.getByText('fuera del menú'))

    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('declara que abre un menú y si está abierto', async () => {
    const user = userEvent.setup()
    conSesion(<SaveButton tmdbId={603} titulo="Matrix" />)
    const boton = screen.getByRole('button', { name: 'Guardar' })

    // Sin aria-expanded, quien usa un lector de pantalla no sabe si al pulsar
    // se abrió algo o no pasó nada.
    expect(boton).toHaveAttribute('aria-expanded', 'false')
    await user.click(boton)
    expect(boton).toHaveAttribute('aria-expanded', 'true')
  })
})
