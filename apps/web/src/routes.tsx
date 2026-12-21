// Mapa de rutas.
//
// Todas cuelgan de Layout, que aporta la barra y el pie: así no se vuelven a
// montar al navegar y la barra no parpadea.
//
// Cuáles son públicas y cuáles no, según lo acordado:
//   /           pública   pedir recomendaciones es lo primero que hace todo el
//   /buscar     pública   mundo, y un muro ahí espanta a quien abre la demo
//   /pelicula/:id pública
//   /mi-lista   privada
//   /historial  privada
//
// De momento NINGUNA protege nada: el scaffold no tiene sesión. El guardia de
// rutas llega con la capa de autenticación, y su sitio es aquí.

import { createBrowserRouter } from 'react-router'
import { Layout } from './components/layout/Layout'
import { HomePage } from './pages/HomePage'
import { RecommendationPage } from './pages/RecommendationPage'
import { SearchPage } from './pages/SearchPage'
import { MoviePage } from './pages/MoviePage'
import { WatchlistPage } from './pages/WatchlistPage'
import { HistoryPage } from './pages/HistoryPage'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'

export const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <HomePage /> },
      // Dos entradas para la misma página, a propósito:
      //   sin id -> genera una nueva con el prompt del estado de navegación
      //   con id -> lee una ya guardada de la base de datos
      // La segunda es la que hace que volver atrás desde una ficha no repita
      // la llamada a la IA, y que recargar con F5 no pierda los resultados.
      { path: 'recomendacion', element: <RecommendationPage /> },
      { path: 'recomendacion/:id', element: <RecommendationPage /> },
      { path: 'buscar', element: <SearchPage /> },
      { path: 'pelicula/:id', element: <MoviePage /> },
      { path: 'mi-lista', element: <WatchlistPage /> },
      { path: 'historial', element: <HistoryPage /> },
      { path: 'entrar', element: <LoginPage /> },
      // El comodín va al final: React Router prueba en orden y este encaja con
      // todo lo que no haya encajado antes.
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
