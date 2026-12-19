// Hueco gris con un brillo que lo recorre, del tamano de lo que va a aparecer.
//
// Por que no un spinner en su lugar: un esqueleto con la forma del contenido
// hace que la pagina no de un salto al llegar los datos, y comunica cuanto
// viene. Un spinner solo dice "espera", sin decir cuanto ni que.

export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      // aria-hidden: es decoracion. Quien usa lector de pantalla ya recibe el
      // aviso por el Spinner o por el texto de estado; oir "imagen, imagen,
      // imagen" no le aporta nada.
      aria-hidden="true"
      className={[
        'rounded-lg bg-palco',
        'animate-pulse',
        className,
      ].join(' ')}
    />
  )
}
