import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  // El mismo plugin que en desarrollo: sin él, los archivos .tsx con JSX no se
  // transforman y los tests fallan al leer la primera etiqueta.
  plugins: [react()],
  test: {
    // jsdom simula un navegador dentro de Node: document, window, eventos.
    // Sin esto, render() no tendría dónde pintar.
    environment: 'jsdom',

    // Deja usar describe/it/expect sin importarlos en cada archivo, y es lo
    // que espera jest-dom para engancharse.
    globals: true,

    setupFiles: ['./src/test/setup.ts'],

    // El dist no se mira: ahí acaban los .js compilados y se ejecutarían por
    // duplicado. (Pasó de verdad en el backend: 182 tests en vez de 91.)
    exclude: ['**/node_modules/**', '**/dist/**'],
  },
})
