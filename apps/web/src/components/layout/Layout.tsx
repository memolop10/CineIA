// Marco común de todas las páginas: barra arriba, contenido en medio, pie.
//
// <Outlet /> es donde React Router mete la página que toque según la URL. Al
// estar aquí, la barra no se vuelve a montar al navegar: no parpadea ni pierde
// su estado.

import { useState } from 'react'
import { Outlet } from 'react-router'
import { Navbar } from './Navbar'
import { AuthModal } from '../auth/AuthModal'

export function Layout() {
  // Estado puramente visual: si el modal de cuenta está abierto.
  const [authAbierto, setAuthAbierto] = useState(false)

  return (
    <div className="flex min-h-dvh flex-col">
      <Navbar onOpenAuth={() => setAuthAbierto(true)} />

      {/* <main> y no <div>: los lectores de pantalla ofrecen un atajo para
          saltar directamente al contenido principal, y lo encuentran por esta
          etiqueta. */}
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-8">
        <Outlet />
      </main>

      <footer className="border-t border-linea">
        <div className="mx-auto max-w-5xl px-5 py-6 text-xs text-apagado">
          {/* Atribución a TMDB: no es cortesía, la exigen sus condiciones de
              uso a cualquiera que use su API. */}
          Datos de películas por TMDB. Este producto usa la API de TMDB pero no
          está avalado ni certificado por TMDB.
        </div>
      </footer>

      <AuthModal open={authAbierto} onClose={() => setAuthAbierto(false)} />
    </div>
  )
}
