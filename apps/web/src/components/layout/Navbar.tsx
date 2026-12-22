// Barra superior.
//
// Lo que se ve cambia según haya sesión o no, y eso NO es un detalle estético:
// "Mi lista" lleva a una ruta privada. Enseñársela a quien no ha entrado solo
// sirve para que reciba un 401.

import { NavLink, useNavigate } from 'react-router'
import { Logo } from './Logo'
import { Button } from '../ui/Button'
import { useAuth } from '../../hooks/useAuth'

type Props = {
  onOpenAuth?: () => void
}

// NavLink sabe si su ruta es la activa y pasa isActive a la función de clase.
// Así no hay que comparar la URL a mano en cada enlace.
const enlace = ({ isActive }: { isActive: boolean }) =>
  [
    'text-sm transition hover:text-proyeccion',
    isActive ? 'text-proyeccion' : 'text-tenue',
  ].join(' ')

export function Navbar({ onOpenAuth }: Props) {
  const { user, cargando, cerrarSesion } = useAuth()
  const navegar = useNavigate()

  async function salir() {
    // Se navega ANTES de cerrar la sesión, y el orden importa.
    //
    // Al revés, estando en /mi-lista o /historial, al vaciar el usuario el
    // guardia de ruta reacciona primero y manda a /entrar. El resultado es que
    // pulsar "Salir" te deja mirando un formulario de inicio de sesión, que es
    // justo lo contrario de lo que acabas de pedir.
    //
    // replace para que el botón de atrás no devuelva a la página privada.
    navegar('/', { replace: true })
    await cerrarSesion()
  }

  return (
    <header className="border-b border-linea">
      <nav className="mx-auto flex max-w-5xl items-center justify-between gap-6 px-5 py-4">
        <Logo />

        <div className="flex items-center gap-5">
          <NavLink to="/" className={enlace} end>
            Recomiéndame
          </NavLink>
          <NavLink to="/buscar" className={enlace}>
            Buscar
          </NavLink>

          {/* Mientras no se sabe si hay sesión no se pinta ni "Entrar" ni el
              nombre: cualquiera de los dos sería un parpadeo medio segundo
              después, y eso delata que la app no sabe quién eres. */}
          {cargando ? null : user ? (
            <>
              <NavLink to="/mi-lista" className={enlace}>
                Mi lista
              </NavLink>
              <NavLink to="/historial" className={enlace}>
                Historial
              </NavLink>
              {/* Si no puso nombre al registrarse, se usa lo que hay antes de
                  la arroba: mejor que enseñarle su correo entero en la barra. */}
              <Button variant="plano" size="sm" onClick={salir}>
                Salir ({user.displayName ?? user.email.split('@')[0]})
              </Button>
            </>
          ) : (
            <Button variant="contorno" size="sm" onClick={onOpenAuth}>
              Entrar
            </Button>
          )}
        </div>
      </nav>
    </header>
  )
}
