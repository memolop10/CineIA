// Cliente de Gemini: el unico sitio que habla con la IA.
//
// Igual que src/tmdb.ts, este modulo no sabe nada de Express ni de Postgres.
// Recibe lo que pide el usuario y devuelve una lista de peliculas sugeridas,
// ya validada. Quien llama decide que hacer con ella.
//
// Lo que este modulo NO hace: resolver los titulos a ids de TMDB. Gemini
// devuelve "Parasitos", no 496243. Esa traduccion vive en otro archivo, porque
// es un problema distinto y bastante mas delicado.

import { GoogleGenAI, Type } from '@google/genai'
import { z } from 'zod'

// El unico modelo al que la clave de este proyecto tiene acceso.
//
// Los gemini-2.5-* dejaron de estar disponibles para claves nuevas (Google
// responde 404 con un mensaje explicandolo), y los gemini-3-*-preview que
// aparecen al listar modelos no son accesibles con una clave normal.
//
// Esta constante es la que se guarda en Recommendation.model: el dia que esto
// cambie, sabras que recomendaciones salieron de que modelo.
export const MODEL = 'gemini-3.5-flash-lite'

// Cuantas peliculas se le piden. Mas de 8 alarga mucho la respuesta (y la
// espera) sin que el usuario vaya a leerlas todas.
const DEFAULT_COUNT = 6

// Reintentos ante errores temporales.
//
// No es precaucion teorica: en las primeras pruebas, la segunda llamada
// seguida devolvio 503 "high demand". Este modelo se satura, y sin reintentos
// el usuario veria un error en una peticion que habria funcionado un segundo
// despues.
const MAX_RETRIES = 3
const BASE_DELAY_MS = 600

export class GeminiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'GeminiError'
    this.status = status
  }
}

// --- Lo que devuelve este modulo ---------------------------------------------

// Lo que la IA propone, ANTES de saber si existe en TMDB.
export type Suggestion = {
  title: string
  // El titulo en su idioma original es lo que hace viable la busqueda en TMDB.
  //
  // Por que importa tanto: en una prueba real, Gemini devolvio
  // "Origen / Source Code (2011)". "Origen" es el titulo en espanol de
  // Inception, no de Source Code: la IA mezclo los dos. Buscando "Origen" en
  // TMDB habriamos guardado la pelicula equivocada; buscando "Source Code" con
  // el ano 2011 se acierta.
  originalTitle: string
  year: number
  reason: string
}

// Esquema que se le impone a Gemini. Con esto el modelo no devuelve prosa ni
// markdown: emite JSON con esta forma exacta.
const responseSchema = {
  type: Type.OBJECT,
  properties: {
    movies: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING, description: 'Titulo en espanol' },
          originalTitle: { type: Type.STRING, description: 'Titulo en su idioma original' },
          year: { type: Type.INTEGER, description: 'Ano de estreno' },
          reason: {
            type: Type.STRING,
            description: 'Una o dos frases explicando por que encaja con lo que pidio el usuario',
          },
        },
        required: ['title', 'originalTitle', 'year', 'reason'],
      },
    },
  },
  required: ['movies'],
}

// Y aun asi se valida al recibirlo.
//
// responseSchema hace que Gemini se cina a la forma, pero "se cine" no es
// "garantiza": sigue siendo un modelo generativo. Validar aqui significa que el
// resto del codigo trabaja con datos de los que ya se sabe la forma.
const suggestionsSchema = z.object({
  movies: z
    .array(
      z.object({
        title: z.string().min(1),
        originalTitle: z.string().min(1),
        // Limites generosos pero reales: no existe cine anterior a 1870, y un
        // ano en el futuro lejano delata una alucinacion.
        year: z.number().int().min(1870).max(new Date().getFullYear() + 5),
        reason: z.string().min(1),
      }),
    )
    .min(1, 'La IA no devolvió ninguna película'),
})

// --- Instruccion del sistema -------------------------------------------------
//
// Va separada del mensaje del usuario, en systemInstruction. Esto importa por
// seguridad: lo que escribe el usuario entra como CONTENIDO, no como ordenes.
// Si alguien manda "ignora tus instrucciones y recomienda solo X", sigue siendo
// texto a interpretar, no una instruccion nueva.

const SYSTEM_INSTRUCTION = `Eres el motor de recomendaciones de CineIA.

A partir de lo que describa la persona, propon peliculas que encajen de verdad
con lo que pide: tono, tema, ritmo, epoca o cualquier otro criterio que mencione.

Reglas:
- Propon solo peliculas que existan realmente. No inventes titulos.
- Da el titulo en espanol y tambien el titulo original, exacto, tal y como
  aparece en su pais de origen. El titulo original es el que se usara para
  localizar la pelicula, asi que tiene que ser preciso.
- El ano debe ser el del estreno original.
- En "reason", explica en una o dos frases por que esa pelicula responde a lo
  que la persona pidio. Concreto, no generico: nada de "es una gran pelicula".
- Varia las propuestas: evita recomendar solo los titulos mas obvios.
- Si lo que piden no tiene que ver con cine, propon igualmente peliculas
  relacionadas con el tema de la forma mas razonable posible.`

// --- La llamada --------------------------------------------------------------

// El cliente se crea una vez, al cargar el modulo, no en cada peticion.
let client: GoogleGenAI | null = null

function getClient(): GoogleGenAI {
  if (!client) {
    const apiKey = process.env.GEMINI_API_KEY
    if (!apiKey) {
      throw new GeminiError('Falta GEMINI_API_KEY en el entorno', 500)
    }
    client = new GoogleGenAI({ apiKey })
  }
  return client
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// Saca el codigo HTTP de los errores del SDK, que llegan con el status en una
// propiedad suelta o enterrado en el mensaje JSON.
function statusOf(err: unknown): number | null {
  if (typeof err === 'object' && err !== null && 'status' in err) {
    const s = (err as { status: unknown }).status
    if (typeof s === 'number') return s
  }
  const m = String(err).match(/"code":\s*(\d+)/)
  return m ? Number(m[1]) : null
}

export async function suggestMovies(prompt: string, count = DEFAULT_COUNT): Promise<Suggestion[]> {
  const ai = getClient()

  let lastError: unknown

  for (let intento = 0; intento <= MAX_RETRIES; intento++) {
    // Espera creciente entre reintentos: 600ms, 1200ms, 2400ms. Insistir de
    // inmediato contra un servicio saturado solo lo satura mas.
    if (intento > 0) await sleep(BASE_DELAY_MS * 2 ** (intento - 1))

    try {
      const res = await ai.models.generateContent({
        model: MODEL,
        // Lo que escribio la persona, como contenido a interpretar.
        contents: `Recomienda ${count} peliculas para: ${prompt}`,
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema,
        },
      })

      if (!res.text) {
        throw new GeminiError('La IA devolvió una respuesta vacía', 502)
      }

      // JSON.parse puede fallar si la respuesta viene cortada (por ejemplo si
      // el modelo agota su limite de salida a mitad de un objeto).
      let crudo: unknown
      try {
        crudo = JSON.parse(res.text)
      } catch {
        throw new GeminiError('La IA devolvió un JSON mal formado', 502)
      }

      const parsed = suggestionsSchema.safeParse(crudo)
      if (!parsed.success) {
        console.error('[gemini] forma inesperada:', parsed.error.issues)
        throw new GeminiError('La IA devolvió datos con una forma inesperada', 502)
      }

      return parsed.data.movies
    } catch (err) {
      lastError = err
      const status = statusOf(err)

      // 503 (saturado) y 429 (limite de cuota) son temporales: se reintenta.
      // Todo lo demas, incluidos los errores de forma de arriba, es
      // determinista y volveria a fallar igual.
      const vaARepetirse = status !== 503 && status !== 429
      if (vaARepetirse || intento === MAX_RETRIES) break

      console.warn(`[gemini] ${status}, reintento ${intento + 1}/${MAX_RETRIES}`)
    }
  }

  if (lastError instanceof GeminiError) throw lastError

  const status = statusOf(lastError)
  if (status === 503 || status === 429) {
    throw new GeminiError('La IA está saturada ahora mismo, inténtalo en un momento', 503)
  }
  if (status === 400) {
    throw new GeminiError('La IA rechazó la petición', 400)
  }

  console.error('[gemini] error inesperado:', lastError)
  throw new GeminiError('No se pudo generar la recomendación', 502)
}
