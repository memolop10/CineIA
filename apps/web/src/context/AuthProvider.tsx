// Quién tiene la sesión abierta, disponible en toda la app.
//
// Por qué un contexto y no pasarlo por props: la barra superior, el guardia de
// rutas, la ficha de una película y el panel de cuenta necesitan todos saber
// lo mismo. Enhebrarlo por props cruzaría media aplicación para nada.
//
// Por qué no una librería de estado: hay exactamente un dato compartido en
// todo el front. Traer Zustand o Redux para esto sería más código del que
// ahorra.
//
// El objeto de contexto y el hook viven en otros archivos (context/authContext
// y hooks/useAuth) porque Fast Refresh exige que un archivo que exporta
// componentes no exporte nada más.

import { useCallback, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { entrar, quienSoy, registrar, salir } from '../api/auth'
import { ApiError } from '../api/client'
import { AuthContext } from './authContext'
import type { Credenciales } from '../api/auth'
import type { User } from '../types'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [cargando, setCargando] = useState(true)

  // Al arrancar, preguntar al servidor si hay sesión. Hace falta porque la
  // cookie es httpOnly: el JavaScript no puede leerla.
  useEffect(() => {
    let vigente = true

    // La función va dentro del efecto porque useEffect no puede ser async:
    // devolvería una promesa donde React espera la función de limpieza.
    async function comprobarSesion() {
      try {
        const u = await quienSoy()
        if (vigente) setUser(u)
      } catch (err) {
        // Un 401 aquí es lo NORMAL: significa que no hay sesión. No es un
        // error que haya que enseñar ni registrar en consola.
        if (!(err instanceof ApiError && err.necesitaSesion)) {
          console.error('[auth] no se pudo comprobar la sesión:', err)
        }
      } finally {
        // En el finally para que se quite tanto si hay sesión como si no:
        // en los dos casos ya SABEMOS la respuesta, que es lo que mide esta
        // bandera.
        if (vigente) setCargando(false)
      }
    }

    void comprobarSesion()

    // StrictMode monta y desmonta cada componente dos veces en desarrollo.
    // Sin esta bandera, la respuesta del montaje descartado escribiría estado
    // en un componente que ya no existe.
    return () => {
      vigente = false
    }
  }, [])

  // useCallback para que estas funciones no cambien de identidad en cada
  // render: así los efectos que dependan de ellas no se disparan sin motivo.
  const registrarse = useCallback(async (datos: Credenciales) => {
    setUser(await registrar(datos))
  }, [])

  const iniciarSesion = useCallback(async (datos: Credenciales) => {
    setUser(await entrar(datos))
  }, [])

  const cerrarSesion = useCallback(async () => {
    try {
      await salir()
    } finally {
      // Se limpia SIEMPRE, aunque la petición falle. Si el servidor no
      // responde, lo último que queremos es dejar a la persona viendo una app
      // que cree que sigue dentro.
      setUser(null)
    }
  }, [])

  return (
    <AuthContext value={{ user, cargando, registrarse, iniciarSesion, cerrarSesion }}>
      {children}
    </AuthContext>
  )
}
