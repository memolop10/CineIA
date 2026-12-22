// Tests del formulario de cuenta.
//
// Lo importante aquí no es que el formulario envíe: es que sea UNO solo para
// entrar y registrarse, que arrastre el id de la recomendación para no
// perderla, y que al terminar ejecute lo que estaba pendiente.

import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { AuthPanel } from './AuthPanel'
import { ApiError } from '../../api/client'
import { AuthContext } from '../../context/authContext'
import type { Auth } from '../../context/authContext'

function montar(props: Parameters<typeof AuthPanel>[0] = {}, auth: Partial<Auth> = {}) {
  const contexto: Auth = {
    user: null,
    cargando: false,
    registrarse: vi.fn(),
    iniciarSesion: vi.fn(),
    cerrarSesion: vi.fn(),
    ...auth,
  }
  render(
    <AuthContext value={contexto}>
      <AuthPanel {...props} />
    </AuthContext>,
  )
  return contexto
}

async function rellenar(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/correo/i), 'ana@test.com')
  await user.type(screen.getByLabelText(/contraseña/i), 'contrasena-larga-123')
}

describe('un solo formulario para dos cosas', () => {
  it('empieza en registro', () => {
    montar()
    expect(screen.getByRole('button', { name: /crear cuenta/i })).toBeInTheDocument()
  })

  it('alterna a entrar sin cambiar de pantalla', async () => {
    const user = userEvent.setup()
    montar()

    await user.click(screen.getByRole('button', { name: /^entrar$/i }))

    // Los mismos dos campos, otro botón. Mantener dos formularios idénticos
    // sería duplicar el trabajo y los sitios donde meter un fallo.
    expect(screen.getByRole('button', { name: /^entrar$/i })).toBeInTheDocument()
    expect(screen.getByLabelText(/correo/i)).toBeInTheDocument()
  })

  it('registra con lo escrito', async () => {
    const user = userEvent.setup()
    const ctx = montar()

    await rellenar(user)
    await user.click(screen.getByRole('button', { name: /crear cuenta/i }))

    await waitFor(() =>
      expect(ctx.registrarse).toHaveBeenCalledWith({
        email: 'ana@test.com',
        password: 'contrasena-larga-123',
        claimRecommendationId: undefined,
      }),
    )
  })
})

describe('reclamar la recomendación anónima', () => {
  it('manda el id al registrarse', async () => {
    const user = userEvent.setup()
    const ctx = montar({ reclamar: 'rec123' })

    await rellenar(user)
    await user.click(screen.getByRole('button', { name: /crear cuenta/i }))

    // Sin esto, quien pide una recomendación sin cuenta y luego se registra la
    // pierde: se guarda con userId null y el historial solo enseña las suyas.
    await waitFor(() =>
      expect(ctx.registrarse).toHaveBeenCalledWith(
        expect.objectContaining({ claimRecommendationId: 'rec123' }),
      ),
    )
  })
})

describe('el motivo', () => {
  it('nombra la acción concreta que trajo aquí', () => {
    montar({ motivo: 'guardar Matrix en tu lista' })

    expect(screen.getByText(/guardar Matrix en tu lista/i)).toBeInTheDocument()
  })

  it('el botón dice lo que va a pasar', () => {
    montar({ motivo: 'guardar Matrix en tu lista' })

    // "Crear cuenta y guardar" promete que la película se guardará sola.
    expect(
      screen.getByRole('button', { name: /crear cuenta y guardar/i }),
    ).toBeInTheDocument()
  })
})

describe('después de entrar', () => {
  it('ejecuta la acción que estaba pendiente', async () => {
    const user = userEvent.setup()
    const alEntrar = vi.fn()
    montar({ alEntrar })

    await rellenar(user)
    await user.click(screen.getByRole('button', { name: /crear cuenta/i }))

    // Es lo que hace que la película se guarde sola. Sin esto, la persona
    // crearía la cuenta y se quedaría mirando la misma pantalla.
    await waitFor(() => expect(alEntrar).toHaveBeenCalled())
  })

  it('NO la ejecuta si el registro falló', async () => {
    const user = userEvent.setup()
    const alEntrar = vi.fn()
    montar(
      { alEntrar },
      { registrarse: vi.fn().mockRejectedValue(new ApiError('Ese email ya tiene una cuenta', 409)) },
    )

    await rellenar(user)
    await user.click(screen.getByRole('button', { name: /crear cuenta/i }))

    await screen.findByRole('alert')
    expect(alEntrar).not.toHaveBeenCalled()
  })
})

describe('errores', () => {
  it('enseña el mensaje de la API tal cual', async () => {
    const user = userEvent.setup()
    montar(
      {},
      { registrarse: vi.fn().mockRejectedValue(new ApiError('Ese email ya tiene una cuenta', 409)) },
    )

    await rellenar(user)
    await user.click(screen.getByRole('button', { name: /crear cuenta/i }))

    // Los mensajes de la API están escritos para leerse: inventar otros aquí
    // sería trabajo de más y dos textos que mantener sincronizados.
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Ese email ya tiene una cuenta',
    )
  })

  it('limpia el error al cambiar de modo', async () => {
    const user = userEvent.setup()
    montar(
      {},
      { registrarse: vi.fn().mockRejectedValue(new ApiError('Ese email ya tiene una cuenta', 409)) },
    )

    await rellenar(user)
    await user.click(screen.getByRole('button', { name: /crear cuenta/i }))
    await screen.findByRole('alert')

    await user.click(screen.getByRole('button', { name: /^entrar$/i }))

    // «Ese email ya tiene una cuenta» es justo el motivo por el que alguien
    // pasa a «Entrar»: dejarlo ahí sería acusarle de algo ya resuelto.
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('el gestor de contraseñas', () => {
  it('pide una nueva al registrarse y la guardada al entrar', async () => {
    const user = userEvent.setup()
    montar()

    expect(screen.getByLabelText(/contraseña/i)).toHaveAttribute(
      'autocomplete',
      'new-password',
    )

    await user.click(screen.getByRole('button', { name: /^entrar$/i }))

    // Sin esto el navegador no ofrece rellenar, la gente escribe la contraseña
    // a mano y acaba usando una más débil.
    expect(screen.getByLabelText(/contraseña/i)).toHaveAttribute(
      'autocomplete',
      'current-password',
    )
  })
})
