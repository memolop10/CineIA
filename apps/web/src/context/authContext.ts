// El objeto de contexto, separado del proveedor y del hook.
//
// Vive solo porque Fast Refresh de Vite exige que un archivo que exporta
// componentes NO exporte otras cosas. Si el contexto, el proveedor y el hook
// estuvieran juntos, cada cambio en cualquiera de los tres recargaria la
// pagina entera en vez de refrescar el componente.

import { createContext } from 'react'
import type { Credenciales } from '../api/auth'
import type { User } from '../types'

export type Auth = {
  user: User | null
  /**
   * Cierto hasta que sabemos si hay sesion o no.
   *
   * Es importante distinguirlo de "no hay sesion": mientras la primera
   * consulta viaja, la barra no debe pintar «Entrar» para cambiarlo medio
   * segundo despues por tu nombre. Ese parpadeo delata que la app no sabe
   * quien eres.
   */
  cargando: boolean
  registrarse: (datos: Credenciales) => Promise<void>
  iniciarSesion: (datos: Credenciales) => Promise<void>
  cerrarSesion: () => Promise<void>
}

export const AuthContext = createContext<Auth | null>(null)
