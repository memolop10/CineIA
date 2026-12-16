// Comprueba que las claves de API del .env funcionan de verdad, haciendo una
// llamada real y barata a cada servicio.
//
// Uso:  npm run check:keys
//
// El .env no se lee aqui: lo carga el propio script de npm con la opcion nativa
// de Node --env-file-if-exists=apps/api/.env, asi que este archivo solo consulta
// process.env. Un unico mecanismo de carga, sin dotenv de por medio.
//
// Merece la pena tenerlo: una clave mal copiada (un espacio de mas, el token
// equivocado de TMDB) falla con errores confusos cuando ya estas escribiendo
// logica de negocio. Mejor descubrirlo aqui, en dos segundos.

const results = []

function report(service, ok, detail) {
  results.push(ok)
  console.log(`${ok ? '  OK  ' : ' FALLO'}  ${service.padEnd(8)}  ${detail}`)
}

// --- TMDB --------------------------------------------------------------------
// /authentication solo valida las credenciales: no gasta cuota util ni devuelve
// datos. Es el equivalente al "SELECT 1" del health check.
async function checkTmdb() {
  const token = process.env.TMDB_ACCESS_TOKEN?.trim()
  if (!token) {
    return report('TMDB', false, 'falta TMDB_ACCESS_TOKEN en apps/api/.env')
  }
  // Pista util: el token v4 es un JWT, asi que empieza por "eyJ". Si el valor es
  // corto, te has copiado la "API Key (v3 auth)" en lugar del Read Access Token.
  if (!token.startsWith('eyJ')) {
    return report('TMDB', false,
      'parece la API Key v3 (corta). Hace falta el "API Read Access Token"')
  }
  try {
    const res = await fetch('https://api.themoviedb.org/3/authentication', {
      headers: { Authorization: `Bearer ${token}`, accept: 'application/json' },
    })
    if (res.status === 401) return report('TMDB', false, 'token rechazado (401)')
    if (!res.ok) return report('TMDB', false, `respuesta inesperada (${res.status})`)
    report('TMDB', true, 'token valido')
  } catch (err) {
    report('TMDB', false, `sin conexion: ${err.message}`)
  }
}

// --- Gemini ------------------------------------------------------------------
// Listar modelos no consume cuota de generacion y, de paso, te dice que modelos
// tienes disponibles con esa clave.
async function checkGemini() {
  const key = process.env.GEMINI_API_KEY?.trim()
  if (!key) {
    return report('Gemini', false, 'falta GEMINI_API_KEY en apps/api/.env')
  }
  try {
    const res = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models',
      { headers: { 'x-goog-api-key': key } },
    )
    if (res.status === 400 || res.status === 403) {
      return report('Gemini', false, `clave rechazada (${res.status})`)
    }
    if (!res.ok) return report('Gemini', false, `respuesta inesperada (${res.status})`)
    const data = await res.json()
    const total = data.models?.length ?? 0
    report('Gemini', true, `clave valida, ${total} modelos disponibles`)
  } catch (err) {
    report('Gemini', false, `sin conexion: ${err.message}`)
  }
}

console.log('\nComprobando claves de API...\n')
await Promise.all([checkTmdb(), checkGemini()])
console.log('')

// Codigo de salida 1 si algo fallo, para poder usarlo en CI mas adelante.
process.exit(results.every(Boolean) ? 0 : 1)
