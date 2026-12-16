// Comprueba /api/health sin depender de curl (que en PowerShell es otro comando).
const url = process.env.HEALTH_URL ?? 'http://localhost:3000/api/health'

try {
  const res = await fetch(url)
  const body = await res.text()
  console.log(`HTTP ${res.status}  ${body}`)
  process.exit(res.ok ? 0 : 1)
} catch (err) {
  console.log(`Sin respuesta en ${url} -> ${err.message}`)
  console.log('¿Has arrancado la API con "npm run dev:api"?')
  process.exit(1)
}
