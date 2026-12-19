// Barra superior.
//
// Lo que se ve cambia segun haya sesion o no, y eso NO es un detalle estetico:
// "Mi lista" lleva a una ruta privada. Ensenarsela a quien no ha entrado solo
// sirve para que reciba un 401.
//
// De momento el estado de sesion llega por prop. Cuando exista el contexto de
// autenticacion, saldra de ahi y esta firma no cambiara.

import { NavLink } from 'react-router'
import { Logo } from './Logo'
import { Button } from '../ui/Button'
import type { User } from '../../types'

type Props = {
  user?: User | null
  onOpenAuth?: () => void
}

// NavLink sabe si su ruta es la activa y pasa isActive a la funcion de clase.
// Asi no hay que comparar la URL a mano en cada enlace.
const enlace = ({ isActive }: { isActive: boolean }) =>
  [
    'text-sm transition hover:text-proyeccion',
    isActive ? 'text-proyeccion' : 'text-tenue',
  ].join(' ')

export function Navbar({ user, onOpenAuth }: Props) {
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

          {user ? (
            <>
              <NavLink to="/mi-lista" className={enlace}>
                Mi lista
              </NavLink>
              <NavLink to="/historial" className={enlace}>
                Historial
              </NavLink>
              {/* Si no puso nombre al registrarse, se usa lo que hay antes de
                  la arroba: mejor que ensenarle su correo entero en la barra. */}
              <Button variant="contorno" size="sm">
                {user.displayName ?? user.email.split('@')[0]}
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
