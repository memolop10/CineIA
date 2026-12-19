// 404.
//
// Dice qué pasó y ofrece la salida más útil, que aquí no es "volver al inicio"
// sino lo que la persona venía a hacer.

import { Link } from 'react-router'
import { Button } from '../components/ui/Button'

export function NotFoundPage() {
  return (
    <div className="flex flex-col items-start gap-4 py-16">
      <p className="font-dato text-sm text-marquesina">404</p>
      <h1 className="font-titulo text-3xl font-extrabold tracking-tight">
        Esta página no existe
      </h1>
      <p className="max-w-prose text-tenue">
        Puede que el enlace esté mal o que la película que buscabas ya no esté en
        TMDB.
      </p>
      <Link to="/">
        <Button variant="marquesina">Pedir una recomendación</Button>
      </Link>
    </div>
  )
}
