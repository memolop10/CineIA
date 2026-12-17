// Hashear y verificar contrasenas. Es el unico sitio que sabe que usamos bcrypt.
//
// Por que no se guarda la contrasena tal cual: si alguien se lleva tu base de
// datos (una copia de seguridad mal protegida, una inyeccion SQL), se lleva las
// contrasenas de todos tus usuarios. Y como la gente reutiliza contrasenas,
// tambien les habrias abierto su correo y su banco.
//
// Un hash es un viaje de ida: de "perro123" sale siempre el mismo resultado,
// pero del resultado no se puede volver a "perro123". Al iniciar sesion no se
// compara la contrasena: se hashea lo que escribe el usuario y se comparan los
// dos hashes.

import bcrypt from 'bcrypt'

// Cuantas vueltas de calculo da bcrypt. Es el parametro que hace que bcrypt
// sirva para esto y SHA-256 no: SHA-256 esta disenado para ser rapido, y un
// atacante con una GPU prueba miles de millones por segundo. bcrypt esta
// disenado para ser LENTO a proposito.
//
// Cada +1 DUPLICA el tiempo. Medido en esta maquina: coste 12 = ~190ms.
// Ese es el equilibrio: imperceptible al iniciar sesion, pero convierte un
// ataque de fuerza bruta en algo que tarda anos en lugar de minutos.
const COST = 12

// bcrypt solo mira los primeros 72 BYTES de la contrasena e ignora el resto.
// Es una limitacion del algoritmo, no una decision nuestra.
//
// Si no lo controlas, pasa algo peor que un error: dos contrasenas distintas
// que compartan los primeros 72 bytes valen la misma, en silencio. Preferimos
// rechazarla y decirlo.
//
// Son BYTES, no caracteres: una "n" ocupa 1 byte pero una "n con virgulilla"
// ocupa 2, y un emoji hasta 4. Por eso se mide con Buffer.byteLength y no con
// .length, que contaria caracteres y se quedaria corto.
export const MAX_PASSWORD_BYTES = 72

export function passwordTooLong(password: string): boolean {
  return Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES
}

export async function hashPassword(password: string): Promise<string> {
  // Una ultima red de seguridad: si una ruta olvidase validar la longitud,
  // esto falla aqui en vez de guardar una contrasena truncada sin avisar.
  if (passwordTooLong(password)) {
    throw new Error(`La contrasena supera los ${MAX_PASSWORD_BYTES} bytes`)
  }
  // bcrypt genera una "sal" aleatoria y la guarda DENTRO del hash resultante.
  // Por eso la misma contrasena produce un hash distinto cada vez, y por eso no
  // hace falta guardar la sal en otra columna.
  //
  // La sal es lo que impide las "rainbow tables": tablas precalculadas de
  // hashes de contrasenas comunes. Con sal, el atacante tendria que generar una
  // tabla nueva por cada usuario.
  return bcrypt.hash(password, COST)
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  // bcrypt.compare lee el coste y la sal del propio hash y repite el calculo.
  // Gracias a eso, el dia que subamos COST a 13, los hashes viejos siguen
  // verificandose bien: cada uno recuerda con que coste se creo.
  //
  // Importante: compara en tiempo constante, es decir, tarda lo mismo acierte
  // o falle. Una comparacion normal con === sale antes al primer caracter
  // distinto, y esa diferencia de microsegundos basta para ir adivinando el
  // hash byte a byte.
  return bcrypt.compare(password, hash)
}

// Hash de una contrasena imposible, generado al arrancar.
//
// Para que sirve: al iniciar sesion con un email que NO existe, queremos tardar
// lo mismo que con uno que si existe. Si respondieramos al instante en el
// primer caso y en 190ms en el segundo, cualquiera podria averiguar que emails
// tienen cuenta midiendo el tiempo de respuesta.
//
// La ruta de login compara contra esto cuando no encuentra al usuario: gasta
// los mismos 190ms y devuelve el mismo error.
let dummyHash: string | null = null

export async function wastePasswordTime(password: string): Promise<void> {
  dummyHash ??= await bcrypt.hash('contrasena-que-nadie-usara-jamas', COST)
  await bcrypt.compare(password, dummyHash)
}
