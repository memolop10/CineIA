// Página de cuenta en su propia ruta.
//
// NO es el camino normal. Lo habitual es el panel incrustado (al guardar una
// película) o el modal (al pulsar "Entrar" en la barra). Esta ruta existe para
// dos casos que la necesitan de verdad:
//
//   - enlaces directos a /entrar, que alguien puede guardar o compartir
//   - la sesión que caduca a los siete días y deja a la persona fuera
//
// Reutiliza el mismo AuthPanel: no hay un tercer formulario que mantener.

import { AuthPanel } from '../components/auth/AuthPanel'

export function LoginPage() {
  return (
    <div className="mx-auto flex max-w-md flex-col gap-6 py-8">
      <h1 className="font-titulo text-3xl font-extrabold tracking-tight">
        Tu cuenta de Cine<span className="text-marquesina">IA</span>
      </h1>
      <AuthPanel />
    </div>
  )
}
