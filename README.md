# CineIA

### 🎬 [cineiarecomendations.netlify.app](https://cineiarecomendations.netlify.app)

Recomendador de películas. Describes con tus palabras lo que te apetece ver
—«algo como Interstellar pero de menos de dos horas», «comedias españolas de
los 80»— y una IA te propone películas reales, explicando por qué encaja cada
una.

No es un catálogo con filtros. Eso ya existe. Lo que esto hace distinto es
aceptar peticiones que ningún menú de géneros sabría responder.

**No hace falta cuenta para probarlo**: pedir recomendaciones y buscar son
públicos. La cuenta se ofrece solo cuando intentas guardar algo.

> **La primera visita puede tardar hasta un minuto.** La API está en el plan
> gratuito de Render, que apaga el servicio tras 15 minutos sin tráfico y lo
> arranca de nuevo con la siguiente petición. A partir de ahí va rápido.

Proyecto personal de portfolio, con 159 tests y comentado explicando el porqué
de cada decisión. Ver [Estado](#estado).

## Cómo funciona

```
          tú escribes
               │
               ▼
      ┌─────────────────┐
      │  React + Vite   │
      └────────┬────────┘
               │  /api/...  (cookie httpOnly)
               ▼
      ┌─────────────────┐
      │ Express + Node  │────────▶ Gemini ── propone títulos
      │                 │                      │
      │                 │◀─────────────────────┘
      │                 │────────▶ TMDB ── los convierte en películas reales
      └────────┬────────┘
               │
               ▼
        PostgreSQL + Prisma
```

Las claves de TMDB y Gemini **nunca llegan al navegador**: el front solo habla
con nuestra API, y es ella la que consulta los servicios externos.

### La parte interesante

Gemini devuelve «Parásitos (2019)», no el id `496243` que necesita la base de
datos. Traducir lo uno en lo otro es la pieza más delicada del proyecto, y
tiene tres problemas que no se ven hasta que te das de bruces con ellos:

- **La IA se inventa películas.** Se descartan en silencio: devolver cinco
  recomendaciones buenas es mejor que seis con una que no existe.
- **Los títulos traducidos se confunden.** Gemini devolvió una vez
  `Origen / Source Code (2011)`, y «Origen» es el título español de *Inception*,
  no de *Source Code*. Por eso la búsqueda va por título **original**.
- **Elegir mal es peor que no elegir.** Lo que no se puede confirmar en TMDB con
  el título exacto o el año, se descarta.

Está todo en [`apps/api/src/resolveSuggestions.ts`](apps/api/src/resolveSuggestions.ts),
comentado línea a línea.

## Stack

| | |
|---|---|
| Front | React 19, Vite, TypeScript, Tailwind v4, React Router |
| Back | Node 22, Express 5, TypeScript |
| Datos | PostgreSQL 17 (Docker), Prisma 7 |
| Auth | JWT en cookie httpOnly, bcrypt |
| IA | Gemini (`@google/genai`) |
| Películas | TMDB |
| Validación | zod, en el borde de cada ruta |
| Tests | Vitest + Supertest |

## Ponerlo en marcha

Necesitas **Node 22+** y **Docker**. No hace falta instalar PostgreSQL: vive
dentro de un contenedor.

```bash
git clone https://github.com/memolop10/CineIA.git
cd CineIA
npm install
```

### 1. Variables de entorno

```bash
cp apps/api/.env.example apps/api/.env
```

Ese archivo explica qué es cada variable. Resumen de lo que hay que rellenar:

| Variable | De dónde sale |
|---|---|
| `JWT_SECRET` | `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `TMDB_ACCESS_TOKEN` | [themoviedb.org/settings/api](https://www.themoviedb.org/settings/api) — el **API Read Access Token**, el largo que empieza por `eyJ`, no la API Key corta |
| `GEMINI_API_KEY` | [aistudio.google.com/apikey](https://aistudio.google.com/apikey) |

`DATABASE_URL` y `TEST_DATABASE_URL` ya vienen rellenas y coinciden con el
`docker-compose.yml`.

### 2. Base de datos

```bash
npm run db:up        # levanta PostgreSQL en un contenedor
npm run db:migrate   # crea las tablas
npm run db:seed      # datos de ejemplo (opcional)
```

### 3. Comprobar que las claves funcionan

```bash
npm run check:keys
```

Hace una llamada real y barata a TMDB y a Gemini. Una clave mal copiada falla
con errores confusos a mitad de camino; mejor descubrirlo aquí.

### 4. Arrancar

```bash
npm run dev:api   # API en http://localhost:3000
npm run dev:web   # front en http://localhost:5173
```

El front llama a `/api/...` en su propio origen y Vite reenvía al backend. Así
el navegador cree que todo es el mismo sitio: ni CORS ni problemas con la
cookie de sesión.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev:web` / `dev:api` | Desarrollo |
| `npm run build:web` / `build:api` | Compilar |
| `npm test` | Los 159 tests (backend y front) |
| `npm run test:api` / `test:web` | Solo una de las dos partes |
| `npm run check:keys` | Valida TMDB y Gemini contra sus APIs |
| `npm run db:up` / `db:stop` / `db:down` | Contenedor de PostgreSQL |
| `npm run db:studio` | Interfaz web para ver y editar las tablas |
| `npm run db:migrate` | Crea y aplica una migración |
| `npm run db:seed` | Carga datos de ejemplo (idempotente) |
| `npm run db:psql` | Consola de PostgreSQL |

> `npm run db:down -v` **borra los datos para siempre**. `db:stop` y `db:down`
> a secas son seguros: el volumen sobrevive.

## La API

Público = no hace falta cuenta.

| | Ruta | |
|---|---|---|
| `POST` | `/api/auth/register` · `/login` · `/logout` | público |
| `GET` | `/api/auth/me` | privado |
| `GET` | `/api/movies/popular` · `/search?q=` · `/:id` | público |
| `POST` | `/api/recommendations` | **público** |
| `GET` | `/api/recommendations/:id` | según de quién sea |
| `GET` | `/api/recommendations` (historial) | privado |
| `GET` `PUT` `DELETE` | `/api/watchlist` · `/:tmdbId` | privado |
| `GET` | `/api/health` | público |

**Pedir recomendaciones no requiere cuenta.** Es la decisión central del
producto: obligar a registrarse antes de enseñar nada espanta a quien abre la
demo por curiosidad. La cuenta se ofrece en el momento en que intentas guardar
algo, y lo que da es la lista, los favoritos, el historial y un límite más
alto.

### Límites

| | Recomendaciones / 15 min |
|---|---|
| Sin cuenta | 5 |
| Con cuenta | 30 |

Más 10 intentos fallidos de login por IP cada 15 minutos. No es antiabuso
genérico: cada recomendación cuesta una llamada a Gemini (dos o tres si el
modelo está saturado y hay que reintentar) más entre 6 y 12 a TMDB, y las dos
APIs son gratuitas con tope.

## Tests

```bash
npm test
```

**104 del backend**, contra PostgreSQL de verdad en una base separada
(`peliculas_test`) que se vacía antes de cada prueba. **55 del front**, con
Testing Library sobre jsdom.

Qué se mockea y qué no, a propósito:

- **Auth usa bcrypt y Postgres reales.** Los fallos que importan están justo en
  esa frontera: un `select` que se deja `passwordHash`, un `@unique` que no
  existe en la tabla. Mockear la base probaría el mock.
- **TMDB y Gemini van mockeados siempre.** Llamarlos de verdad haría los tests
  lentos, dependientes de que el servicio tenga un buen día, y gastaría cuota
  en cada ejecución.
- **El front se consulta por rol accesible** (`getByRole`, `getByLabelText`), no
  por clase CSS. Así un cambio de maquetación no rompe los tests, y de paso cada
  consulta comprueba que el elemento es alcanzable para un lector de pantalla:
  si no tiene rol ni etiqueta, no se encuentra.

Varias suites existen por fallos que ocurrieron de verdad y no se quiere que
vuelvan: el emparejador de títulos que resolvía *The Matrix (2001)* al
documental *The Matrix Revisited*, el cartel que quedaba en negro cuando la
imagen existía pero no cargaba, y el botón de guardar que dejaba dos pestañas
de Mi lista inalcanzables.

## Decisiones

El código está comentado explicando el **porqué** de cada cosa, no el qué. Las
que cuesta más deducir leyendo:

- **La cookie es httpOnly**, no `localStorage`. Un XSS en el front no puede
  robar la sesión.
- **Login y registro responden lo mismo ante un email inexistente**, y se gasta
  el mismo tiempo en bcrypt. Sin eso, el login sería un detector de quién tiene
  cuenta.
- **Las contraseñas de más de 72 *bytes* se rechazan.** bcrypt ignora el resto
  en silencio, y dos contraseñas que compartan los primeros 72 valdrían igual.
- **La caché de TMDB sirve copias caducadas si TMDB falla.** Una nota de hace
  tres días es mejor que una ficha rota.
- **`MovieCache` no tiene clave foránea a nada.** La caché es desechable;
  vaciarla no debe borrar las listas de nadie.
- **Cada recomendación tiene URL propia** (`/recomendacion/:id`). Sin eso,
  entrar en la ficha de una película y volver atrás repetía la llamada a Gemini
  entera: quince segundos, una fila nueva y un descuento del cupo en cada
  vuelta. Las anónimas las ve cualquiera con el enlace; las de un usuario
  registrado, solo él, y con 404 en vez de 403 para no confirmar que existen.
- **La recomendación anónima se reclama al identificarse.** Quien pide una sin
  cuenta y luego se registra la perdía: se guarda con `userId` null y el
  historial solo enseña las que tienen dueño.
- **Watchlist, vistas y favoritas comparten tabla** con un enum. Tablas
  separadas permitirían que una película estuviera a la vez en pendientes y en
  vistas.

## Estado

| | |
|---|---|
| Backend: 15 endpoints | ✅ |
| Front: 8 páginas, 17 componentes | ✅ |
| 159 tests (104 back + 55 front) | ✅ |
| Desplegado y funcionando | ✅ |

Funciona de punta a punta: pedir una recomendación sin cuenta, guardar una
película, registrarse sin perder lo que estabas haciendo, y encontrarlo después
en tu lista y en tu historial.

### Dónde vive cada pieza

```
Netlify ──rewrite /api/*──▶ Render ──▶ Gemini
  front                      API    ──▶ TMDB
                              │
                              └──────▶ Neon (PostgreSQL)
```

El *rewrite* no es un detalle de configuración: es lo que mantiene viva la
sesión. Sin él, el front en `netlify.app` y la API en `onrender.com` son
dominios distintos, el navegador trata la cookie como de terceros y la bloquea.
No daría error en consola: simplemente todas las rutas privadas responderían
401. Con el rewrite, el navegador solo ve un dominio, y la cookie se guarda bajo
el de Netlify.

### Cabos sueltos

Los dos conscientes, declarados para que no parezcan descuidos:

- `purgeExpired()` está escrita pero no se llama desde ningún sitio. Las
  entradas caducadas de la caché se sobrescriben solas cuando alguien vuelve a
  pedir esa película; las que nadie vuelve a pedir se quedan. Corresponde a una
  tarea programada del hosting, no a un `setInterval` dentro de Express, que se
  duplicaría en cada instancia al escalar.
- `/api/movies/search` no tiene límite de peticiones. El arreglo de verdad —el
  *debounce* del buscador— ya está; un límite en el servidor sería solo la red
  por si eso falla.

## Créditos

Datos de películas por [TMDB](https://www.themoviedb.org/). Este producto usa
la API de TMDB pero no está avalado ni certificado por TMDB.
