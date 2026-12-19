// Indicador de carga: un anillo amarillo al que le falta un cuarto.
//
// El aria-label importa mas de lo que parece. Sin el, quien use un lector de
// pantalla no recibe ninguna senal de que algo esta pasando: solo silencio.

export function Spinner({ className = '' }: { className?: string }) {
  return (
    <span
      role="status"
      aria-label="Cargando"
      className={[
        'inline-block rounded-full border-2',
        'border-marquesina border-r-transparent',
        'animate-spin',
        className,
      ].join(' ')}
    />
  )
}
