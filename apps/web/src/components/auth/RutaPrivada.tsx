// Guardia de las rutas que exigen cuenta: /mi-lista e /historial.
//
// Es una red, no la seguridad. La seguridad de verdad está en el servidor: el
// middleware requireAuth responde 401 pase lo que pase aquí. Esto solo evita
// que alguien sin sesión llegue a una pantalla que no puede funcionar y reciba
// un error en vez de una explicación.

import { Navigate, useLocation } from 'react-router'
import type { ReactNode } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { FilmReel } from '../ui/FilmReel'

export function RutaPrivada({ children }: { children: ReactNode }) {
  const { user, cargando } = useAuth()
  const { pathname } = useLocation()

  // MIENTRAS NO SE SABE, NO SE DECIDE.
  //
  // Sin esto, el primer render ocurre antes de que llegue la respuesta de
  // /auth/me, user todavía es null, y a quien SÍ tiene sesión se le echaría de
  // su propia lista.
  if (cargando) {
    return (
      <div className="flex justify-center py-20">
        <FilmReel size={40} className="text-marquesina" />
      </div>
    )
  }

  if (!user) {
    // Se recuerda a dónde iba, para poder devolverlo ahí después de entrar.
    // replace: esta URL no debe quedar en el historial, o el botón de atrás
    // traería de vuelta a una pantalla que sigue sin poder abrirse.
    return <Navigate to="/entrar" state={{ volverA: pathname }} replace />
  }

  return <>{children}</>
}
