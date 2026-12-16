import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    // Habilita JSX y Fast Refresh (recarga el componente conservando su estado).
    react(),
    // Tailwind 4 se integra como plugin de Vite. Es la diferencia principal con
    // Tailwind 3: ya no hay tailwind.config.js ni postcss.config.js, y la
    // configuracion del tema se escribe en el propio CSS con @theme.
    tailwindcss(),
  ],
  server: {
    // PROXY HACIA LA API
    //
    // El front corre en :5173 y la API en :3000. Para el navegador son dos
    // ORIGENES distintos, y eso trae dos problemas serios:
    //   1. CORS: hay que configurar cabeceras en el backend para cada peticion.
    //   2. Cookies: la cookie httpOnly del login es "de otro sitio", asi que el
    //      navegador puede bloquearla segun la politica SameSite.
    //
    // Con este proxy el front NO llama a localhost:3000. Llama a /api/... en su
    // propio origen (:5173) y Vite reenvia la peticion al backend por detras.
    // El navegador cree que todo es el mismo sitio: ni CORS ni lios de cookies.
    //
    // En produccion el mismo efecto se consigue sirviendo front y API bajo el
    // mismo dominio, asi que el codigo del front no cambia: siempre pide /api/...
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
})
