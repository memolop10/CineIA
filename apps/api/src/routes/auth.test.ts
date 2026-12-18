// Tests de autenticacion.
//
// Son tests de INTEGRACION: usan Postgres de verdad (la base peliculas_test) y
// bcrypt de verdad. No se mockea ninguno de los dos a proposito, porque los
// fallos que importan aqui estan justo en esa frontera: un select que se deja
// passwordHash, una restriccion @unique que no existe en la tabla, un hash que
// no verifica. Mockear la base de datos probaria el mock, no la API.

import request from 'supertest'
import { beforeEach, describe, expect, it } from 'vitest'
import { app } from '../app.js'
import { prisma } from '../prisma.js'

const CREDENCIALES = { email: 'ana@test.com', password: 'contrasena-larga-123' }

// Saca la cookie de sesion de una respuesta, o undefined si no la trae.
function cookieDe(res: request.Response): string | undefined {
  const cookies = res.headers['set-cookie'] as unknown as string[] | undefined
  return cookies?.find((c) => c.startsWith('cineia_session='))
}

describe('POST /api/auth/register', () => {
  it('crea el usuario y abre sesion', async () => {
    const res = await request(app).post('/api/auth/register').send(CREDENCIALES)

    expect(res.status).toBe(201)
    expect(res.body.email).toBe('ana@test.com')
    // Se inicia sesion al registrarse: pedir el formulario otra vez justo
    // despues de crear la cuenta es friccion sin ganancia.
    expect(cookieDe(res)).toBeDefined()
  })

  it('NUNCA devuelve el hash de la contrasena', async () => {
    const res = await request(app).post('/api/auth/register').send(CREDENCIALES)

    // Se comprueba sobre el JSON crudo, no sobre una propiedad concreta: asi
    // se detecta tambien si el hash apareciera anidado en cualquier otro sitio.
    expect(JSON.stringify(res.body)).not.toContain('$2b$')
    expect(res.body).not.toHaveProperty('passwordHash')
  })

  it('guarda la contrasena hasheada, nunca en claro', async () => {
    await request(app).post('/api/auth/register').send(CREDENCIALES)

    const user = await prisma.user.findUnique({ where: { email: CREDENCIALES.email } })
    expect(user!.passwordHash).not.toBe(CREDENCIALES.password)
    // $2b$12$ es la firma de bcrypt: algoritmo 2b, coste 12.
    expect(user!.passwordHash).toMatch(/^\$2b\$12\$/)
  })

  it('normaliza el email a minusculas', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ ...CREDENCIALES, email: 'ANA@Test.COM' })

    // Postgres distingue mayusculas: sin normalizar, "ANA@Test.COM" y
    // "ana@test.com" serian dos cuentas distintas.
    const user = await prisma.user.findUnique({ where: { email: 'ana@test.com' } })
    expect(user).not.toBeNull()
  })

  it('rechaza un email ya registrado con 409', async () => {
    await request(app).post('/api/auth/register').send(CREDENCIALES)
    const res = await request(app).post('/api/auth/register').send(CREDENCIALES)

    expect(res.status).toBe(409)
  })

  it('rechaza el mismo email aunque cambie de mayusculas', async () => {
    await request(app).post('/api/auth/register').send(CREDENCIALES)
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...CREDENCIALES, email: 'Ana@TEST.com' })

    expect(res.status).toBe(409)
  })

  it.each([
    ['contrasena corta', { email: 'x@y.com', password: 'corta' }],
    ['email invalido', { email: 'no-es-un-email', password: 'contrasena-larga-123' }],
    ['sin contrasena', { email: 'x@y.com' }],
    ['sin email', { password: 'contrasena-larga-123' }],
  ])('rechaza con 400: %s', async (_caso, body) => {
    const res = await request(app).post('/api/auth/register').send(body)
    expect(res.status).toBe(400)
  })

  it('rechaza contrasenas de mas de 72 bytes', async () => {
    // bcrypt ignora todo lo que pase de 72 bytes. Si no se rechazara, dos
    // contrasenas distintas que compartan los primeros 72 valdrian igual, en
    // silencio.
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'x@y.com', password: 'a'.repeat(73) })

    expect(res.status).toBe(400)
  })

  it('cuenta los bytes y no los caracteres al medir la contrasena', async () => {
    // 40 enes con virgulilla ocupan 80 BYTES en UTF-8, aunque sean 40
    // caracteres. Medir con .length dejaria pasar esta y bcrypt la truncaria.
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'x@y.com', password: 'ñ'.repeat(40) })

    expect(res.status).toBe(400)
  })
})

describe('POST /api/auth/login', () => {
  beforeEach(async () => {
    await request(app).post('/api/auth/register').send(CREDENCIALES)
  })

  it('entra con las credenciales correctas', async () => {
    const res = await request(app).post('/api/auth/login').send(CREDENCIALES)

    expect(res.status).toBe(200)
    expect(cookieDe(res)).toBeDefined()
  })

  it('entra aunque el email venga en mayusculas', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ ...CREDENCIALES, email: 'ANA@TEST.COM' })

    expect(res.status).toBe(200)
  })

  it('no distingue entre contrasena mala y email inexistente', async () => {
    const malaContrasena = await request(app)
      .post('/api/auth/login')
      .send({ ...CREDENCIALES, password: 'la-equivocada-123' })

    const noExiste = await request(app)
      .post('/api/auth/login')
      .send({ email: 'fantasma@test.com', password: 'la-equivocada-123' })

    // Este es el test mas importante del archivo. Si las dos respuestas
    // difirieran en algo (codigo, mensaje, un espacio), el login se convertiria
    // en un detector de que emails tienen cuenta en CineIA.
    expect(malaContrasena.status).toBe(401)
    expect(noExiste.status).toBe(401)
    expect(malaContrasena.body).toEqual(noExiste.body)
  })

  it('no devuelve cookie si las credenciales fallan', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ ...CREDENCIALES, password: 'la-equivocada-123' })

    expect(cookieDe(res)).toBeUndefined()
  })
})

describe('GET /api/auth/me', () => {
  it('devuelve el usuario con sesion valida', async () => {
    const registro = await request(app).post('/api/auth/register').send(CREDENCIALES)

    const res = await request(app).get('/api/auth/me').set('Cookie', cookieDe(registro)!)

    expect(res.status).toBe(200)
    expect(res.body.email).toBe('ana@test.com')
    expect(res.body).not.toHaveProperty('passwordHash')
  })

  it.each([
    ['sin cookie', undefined],
    ['con un token que no es un JWT', 'cineia_session=esto-no-es-un-jwt'],
    [
      'con un JWT firmado por otro',
      'cineia_session=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJjdWFscXVpZXJhIn0.firma-inventada',
    ],
  ])('responde 401 %s', async (_caso, cookie) => {
    const req = request(app).get('/api/auth/me')
    if (cookie) req.set('Cookie', cookie)

    expect((await req).status).toBe(401)
  })

  it('rechaza un token con la firma alterada', async () => {
    const registro = await request(app).post('/api/auth/register').send(CREDENCIALES)

    // Hay que sacar SOLO el valor del token. La cabecera Set-Cookie trae
    // ademas Path, HttpOnly, SameSite y Max-Age; tocar su ultimo caracter
    // cambiaria un atributo y dejaria la firma intacta, que es justo el error
    // que tenia este test la primera vez (el token seguia siendo valido y
    // devolvia 200).
    const token = cookieDe(registro)!.split(';')[0].replace('cineia_session=', '')
    const alterado = token.slice(0, -1) + (token.at(-1) === 'X' ? 'Y' : 'X')

    const res = await request(app)
      .get('/api/auth/me')
      .set('Cookie', `cineia_session=${alterado}`)

    expect(res.status).toBe(401)
  })

  it('rechaza la sesion de un usuario ya borrado', async () => {
    const registro = await request(app).post('/api/auth/register').send(CREDENCIALES)
    await prisma.user.deleteMany()

    // El token sigue teniendo firma valida y sin caducar, pero su usuario ya no
    // existe. Sin esta comprobacion, /me reventaria al leer propiedades de null.
    const res = await request(app).get('/api/auth/me').set('Cookie', cookieDe(registro)!)

    expect(res.status).toBe(401)
  })
})

describe('POST /api/auth/logout', () => {
  it('invalida la cookie del navegador', async () => {
    const registro = await request(app).post('/api/auth/register').send(CREDENCIALES)
    const cookie = cookieDe(registro)!

    const logout = await request(app).post('/api/auth/logout').set('Cookie', cookie)
    expect(logout.status).toBe(204)

    // La cookie de borrado llega con valor vacio: eso es lo que hace que el
    // navegador la descarte.
    expect(cookieDe(logout)).toMatch(/cineia_session=;/)
  })
})

describe('la cookie de sesion', () => {
  it('es httpOnly y de ambito lax', async () => {
    const res = await request(app).post('/api/auth/register').send(CREDENCIALES)
    const cookie = cookieDe(res)!

    // httpOnly es la proteccion central del diseno: el JavaScript de la pagina
    // no puede leer la cookie, asi que un XSS no puede robar la sesion.
    expect(cookie).toContain('HttpOnly')
    // SameSite=Lax es la defensa basica contra CSRF.
    expect(cookie).toMatch(/SameSite=Lax/i)
  })
})
