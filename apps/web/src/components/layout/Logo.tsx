// La marca. "IA" va en amarillo de marquesina porque es lo que distingue a
// CineIA de cualquier otra app de peliculas.

import { Link } from 'react-router'

export function Logo() {
  return (
    <Link to="/" className="font-titulo text-xl font-extrabold tracking-tight text-proyeccion">
      Cine<span className="text-marquesina">IA</span>
    </Link>
  )
}
