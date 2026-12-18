// Punto de entrada de la API: lo unico que hace es poner la app a escuchar.
//
// La aplicacion en si (middleware y rutas) vive en app.ts. Estan separados
// para que los tests puedan importar la app y lanzarle peticiones en memoria
// con Supertest, sin abrir ningun puerto ni dejar un proceso colgado.

import 'dotenv/config'
import { app } from './app.js'

// El hosting de produccion asigna el puerto por la variable PORT; en local no
// existe, asi que cae al 3000. El ?? solo sustituye null/undefined.
const port = Number(process.env.PORT ?? 3000)

app.listen(port, () => {
  console.log(`[cineia-api] escuchando en http://localhost:${port}`)
})
