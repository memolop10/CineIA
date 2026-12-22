// Acceso al contexto de sesion.

import { use } from 'react'
import { AuthContext } from '../context/authContext'
import type { Auth } from '../context/authContext'

export function useAuth(): Auth {
  const ctx = use(AuthContext)
  if (!ctx) {
    // Pasa si alguien usa el hook fuera del proveedor. El error explica que
    // falta, en vez de reventar mas adelante con "cannot read property of
    // null" en un sitio que no tiene nada que ver.
    throw new Error('useAuth debe usarse dentro de <AuthProvider>')
  }
  return ctx
}
