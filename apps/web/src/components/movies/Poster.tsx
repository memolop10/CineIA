// El cartel de una pelicula.
//
// Tiene que resolver DOS casos distintos, y el segundo es el que se olvida:
//
//   1. posterUrl llega a null. TMDB no tiene cartel para muchas peliculas,
//      sobre todo antiguas o poco conocidas.
//
//   2. posterUrl existe pero la imagen no carga. La ruta quedo obsoleta, la
//      red falla, o el CDN de TMDB tiene un mal momento. Comprobar solo el
//      null no cubre esto, y el resultado es un rectangulo vacio: peor que el
//      sustituto, porque parece que la app esta rota.
//
// (Pasado de verdad al montar el scaffold: dos carteles con la ruta mal
// quedaron como huecos negros, sin un solo error en consola que lo delatara.)
//
// El sustituto es un rectangulo oscuro con el titulo en la tipografia de
// cartel. No disimula que falta la imagen, pero tampoco parece un fallo.

import { useState } from 'react'
import type { ReactNode } from 'react'

type Props = {
  src: string | null
  title: string
  /** Tailwind: ajusta el tamano desde quien lo use. */
  className?: string
  /** Esquina superior, para marcas de estado o posicion. */
  overlay?: ReactNode
}

export function Poster({ src, title, className = '', overlay }: Props) {
  const [fallo, setFallo] = useState(false)

  // key={src} en la imagen reinicia este estado si cambia la pelicula: sin
  // eso, un cartel roto dejaria marcada como rota a la siguiente que ocupara
  // su sitio en la lista.
  const usarSustituto = !src || fallo

  return (
    <div
      className={[
        'relative overflow-hidden rounded-lg border border-linea bg-palco',
        // Proporcion estandar de los carteles de cine. Fijarla evita que la
        // rejilla salte cuando una imagen tarda mas que otra en cargar.
        'aspect-[2/3]',
        className,
      ].join(' ')}
    >
      {usarSustituto ? (
        <div className="flex h-full w-full items-end bg-gradient-to-br from-palco to-sala p-2.5">
          <span className="font-titulo text-sm leading-tight text-tenue">{title}</span>
        </div>
      ) : (
        <img
          key={src}
          src={src}
          // El texto alternativo es el titulo a secas, sin "cartel de" ni
          // "imagen de": el lector de pantalla ya anuncia que es una imagen.
          alt={title}
          // Carga diferida: en una rejilla de veinte carteles, el navegador
          // solo pide los que se ven.
          loading="lazy"
          onError={() => setFallo(true)}
          className="h-full w-full object-cover"
        />
      )}
      {overlay && <div className="absolute top-2 left-2">{overlay}</div>}
    </div>
  )
}
