// Envoltorio modal del AuthPanel, para cuando lo abre el boton "Entrar" de la
// barra superior.
//
// Cuando la cuenta se pide al intentar guardar una pelicula, el panel va
// INCRUSTADO en la pagina, no aqui: ahi hay un contexto que conviene no perder
// de vista. El modal es para cuando no lo hay.
//
// Usa <dialog> del navegador en lugar de un div con position:fixed. Eso da
// gratis tres cosas que a mano se olvidan casi siempre:
//   - el foco del teclado queda atrapado dentro mientras esta abierto
//   - Escape lo cierra
//   - el resto de la pagina queda inerte para los lectores de pantalla

import { useEffect, useRef } from 'react'
import { AuthPanel } from './AuthPanel'

type Props = {
  open: boolean
  onClose: () => void
}

export function AuthModal({ open, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return

    // showModal() y no show(): la version modal es la que atrapa el foco y
    // apaga el resto de la pagina. show() solo lo muestra flotando.
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      // El navegador dispara "close" tambien al pulsar Escape, asi que avisar
      // aqui cubre los dos caminos sin escuchar teclas a mano.
      onClose={onClose}
      // Cerrar al pulsar FUERA: el clic en el fondo tiene como destino el
      // propio <dialog>, mientras que un clic dentro tiene como destino algo
      // de su contenido. Esa es la diferencia que se comprueba.
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
      className={[
        'm-auto w-[min(26rem,calc(100vw-2rem))] bg-transparent p-0',
        'backdrop:bg-sala/80 backdrop:backdrop-blur-sm',
      ].join(' ')}
      aria-label="Cuenta de CineIA"
    >
      <AuthPanel />
    </dialog>
  )
}
