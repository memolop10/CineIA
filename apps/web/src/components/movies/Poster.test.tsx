// Tests del cartel.
//
// Existen por un fallo real: dos carteles con la ruta mal quedaron como huecos
// negros en pantalla, sin un solo error en consola que lo delatara. El
// componente solo cubría posterUrl a null, no la imagen que existe pero no
// carga.

import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Poster } from './Poster'

describe('Poster', () => {
  it('pinta la imagen cuando hay ruta', () => {
    render(<Poster src="https://image.tmdb.org/t/p/w500/abc.jpg" title="Matrix" />)

    const img = screen.getByRole('img', { name: 'Matrix' })
    expect(img).toHaveAttribute('src', 'https://image.tmdb.org/t/p/w500/abc.jpg')
  })

  it('usa el sustituto si no hay ruta', () => {
    render(<Poster src={null} title="Primer" />)

    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    // El título escrito: no disimula que falta la imagen, pero tampoco parece
    // que la app esté rota.
    expect(screen.getByText('Primer')).toBeInTheDocument()
  })

  it('EL FALLO QUE YA PASO: cae al sustituto si la imagen no carga', () => {
    render(<Poster src="https://image.tmdb.org/t/p/w500/ruta-vieja.jpg" title="Duna" />)

    // La imagen existe en el DOM, pero el navegador no la consigue.
    fireEvent.error(screen.getByRole('img', { name: 'Duna' }))

    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(screen.getByText('Duna')).toBeInTheDocument()
  })

  it('el texto alternativo es el título a secas', () => {
    render(<Poster src="https://x/y.jpg" title="Matrix" />)

    // Sin "cartel de" ni "imagen de": el lector de pantalla ya anuncia que es
    // una imagen, repetirlo es ruido.
    expect(screen.getByRole('img')).toHaveAttribute('alt', 'Matrix')
  })

  it('carga diferida, para no pedir veinte carteles de golpe', () => {
    render(<Poster src="https://x/y.jpg" title="Matrix" />)
    expect(screen.getByRole('img')).toHaveAttribute('loading', 'lazy')
  })
})
