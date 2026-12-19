// Boton. Tres variantes y dos tamanos, nada mas.
//
// Mantener el catalogo corto es intencionado: en cuanto hay seis variantes,
// nadie sabe cual toca y cada pantalla inventa la suya. Si hace falta una
// cuarta, que sea porque existe un caso real que las tres no cubren.

import type { ButtonHTMLAttributes, ReactNode } from 'react'

type Variant = 'marquesina' | 'contorno' | 'plano'
type Size = 'sm' | 'md'

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant
  size?: Size
  children: ReactNode
}

const variantes: Record<Variant, string> = {
  // La accion principal de cada pantalla. Solo deberia haber UNA visible a la
  // vez: si hay dos amarillas, ninguna destaca.
  marquesina:
    'bg-marquesina text-sala font-bold hover:brightness-110 ' +
    'disabled:bg-marquesina-apagada disabled:text-tenue',
  // Acciones secundarias.
  contorno:
    'border border-linea text-proyeccion hover:border-proyeccion ' +
    'disabled:text-apagado disabled:border-linea',
  // Para lo que debe pasar desapercibido: cancelar, cerrar, volver.
  plano: 'text-tenue hover:text-proyeccion disabled:text-apagado',
}

const tamanos: Record<Size, string> = {
  sm: 'text-xs px-3 py-1.5',
  md: 'text-sm px-4 py-2',
}

export function Button({
  variant = 'contorno',
  size = 'md',
  className = '',
  children,
  ...props
}: Props) {
  return (
    <button
      // type="button" por defecto: el de HTML es "submit", y un boton dentro de
      // un formulario que no deberia enviarlo lo envia igual. Es un fallo
      // clasico y silencioso.
      type="button"
      className={[
        'rounded-full whitespace-nowrap transition',
        'disabled:cursor-not-allowed',
        variantes[variant],
        tamanos[size],
        className,
      ].join(' ')}
      {...props}
    >
      {children}
    </button>
  )
}
