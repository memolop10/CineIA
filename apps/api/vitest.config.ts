import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // Node, no navegador: aqui se prueba una API.
    environment: 'node',

    // Nunca mirar dentro de dist. Es el cinturon por si algun dia vuelve a
    // colarse un .test compilado ahi: ejecutarlo duplicaria la tanda entera.
    exclude: ['**/node_modules/**', '**/dist/**'],

    // Prepara el esquema de la base de test una sola vez.
    globalSetup: ['./src/test/globalSetup.ts'],
    // Apunta la conexion a la base de test y limpia las tablas antes de cada
    // prueba. Se ejecuta en cada archivo.
    setupFiles: ['./src/test/setup.ts'],

    // UN SOLO PROCESO, EN SERIE.
    //
    // Por defecto Vitest lanza varios archivos en paralelo, y aqui eso romperia
    // todo: todos comparten la MISMA base de datos, asi que el beforeEach de un
    // archivo borraria las filas que otro acaba de crear, de forma
    // impredecible. Los fallos saldrian distintos en cada ejecucion.
    //
    // La alternativa seria una base por proceso. Para este tamano de proyecto
    // no compensa: la tanda entera tarda segundos.
    // fileParallelism basta para esto. En Vitest 5 las antiguas poolOptions
    // dejaron de existir (avisaba con un DEPRECATED al ejecutar).
    fileParallelism: false,
    maxWorkers: 1,

    // Las llamadas reales a TMDB en los tests que no las mockean necesitan
    // margen; el de Vitest (5s) se queda corto con la red de por medio.
    testTimeout: 20000,
  },
})
