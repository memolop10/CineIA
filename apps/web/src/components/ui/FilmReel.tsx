// Carrete de película girando. Es el indicador de carga de toda la app.
//
// Por qué un carrete y no una ruedecita genérica: la espera de la IA son entre
// 7 y 17 segundos, que es muchísimo mirando una pantalla. Si hay que tener a
// alguien esperando, al menos que lo que mire tenga que ver con lo que está
// pidiendo.
//
// Y por qué GIRA en vez de llenarse o contar hacia atrás: no sabemos cuánto va
// a tardar. Una barra de progreso o una cuenta atrás prometerían un final que
// no podemos calcular, y quedarse clavada al 90% es peor que no tener barra.
// Un giro sin fin dice "sigo trabajando" sin mentir sobre cuánto queda.

type Props = {
  /** Tamaño en píxeles. 24 para dentro de un botón, 64+ para una pantalla. */
  size?: number
  className?: string
}

export function FilmReel({ size = 48, className = '' }: Props) {
  return (
    <span
      // role + aria-label: sin esto, quien use un lector de pantalla no recibe
      // ninguna señal de que algo está pasando. Solo silencio.
      role="status"
      aria-label="Cargando"
      className={`inline-block ${className}`}
      style={{ width: size, height: size }}
    >
      <svg
        viewBox="0 0 100 100"
        width={size}
        height={size}
        // El SVG es decorativo: el anuncio accesible ya lo da el span de fuera.
        aria-hidden="true"
        // La animacion esta en index.css. La regla global de
        // prefers-reduced-motion la frena para quien lo haya pedido.
        className="carrete"
      >
        {/* Aro exterior del carrete */}
        <circle
          cx="50"
          cy="50"
          r="44"
          fill="none"
          stroke="currentColor"
          strokeWidth="5"
          opacity="0.9"
        />

        {/* Los seis huecos por los que se ve la película enrollada. Son lo que
            hace que el giro se note: un círculo liso girando parece quieto. */}
        {[0, 60, 120, 180, 240, 300].map((grados) => {
          const rad = (grados * Math.PI) / 180
          return (
            <circle
              key={grados}
              cx={50 + Math.cos(rad) * 27}
              cy={50 + Math.sin(rad) * 27}
              r="9"
              fill="currentColor"
              opacity="0.9"
            />
          )
        })}

        {/* Eje central */}
        <circle cx="50" cy="50" r="7" fill="currentColor" />
      </svg>
    </span>
  )
}
