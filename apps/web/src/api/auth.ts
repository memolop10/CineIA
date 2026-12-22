// Las llamadas de autenticación.

import { api } from './client'
import type { User } from '../types'

export type Credenciales = {
  email: string
  password: string
  /**
   * Id de la recomendación que se acaba de pedir sin cuenta.
   *
   * El backend se la asigna al usuario, para que no desaparezca al
   * registrarse. Sin esto, quien pide una recomendación y luego se registra
   * la pierde: se guarda con userId null y el historial solo enseña las que
   * tienen dueño.
   */
  claimRecommendationId?: string
}

export function registrar(datos: Credenciales) {
  return api<User>('/auth/register', { method: 'POST', body: datos })
}

export function entrar(datos: Credenciales) {
  return api<User>('/auth/login', { method: 'POST', body: datos })
}

export function salir() {
  return api<void>('/auth/logout', { method: 'POST' })
}

/**
 * Quién tiene la sesión abierta.
 *
 * Hace falta preguntárselo al servidor porque la cookie es httpOnly: el
 * JavaScript de la página NO puede leerla. Es el precio de que un XSS no
 * pueda robarla, y vale la pena.
 */
export function quienSoy() {
  return api<User>('/auth/me')
}
