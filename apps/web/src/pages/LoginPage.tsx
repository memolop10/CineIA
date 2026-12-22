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

import { Navigate, useLocation, useNavigate } from 'react-router'
import { AuthPanel } from '../components/auth/AuthPanel'
import { useAuth } from '../hooks/useAuth'

export function LoginPage() {
  const { user } = useAuth()
  const navegar = useNavigate()
  const { state } = useLocation()

  // A dónde iba antes de que el guardia lo desviara aquí. Se valida que sea
  // una ruta de esta app: el estado de navegación lo puede falsear cualquiera,
  // y sin la comprobación esto sería un redirector abierto.
  const destino =
    typeof state === 'object' &&
    state !== null &&
    'volverA' in state &&
    typeof (state as { volverA: unknown }).volverA === 'string' &&
    (state as { volverA: string }).volverA.startsWith('/') &&
    !(state as { volverA: string }).volverA.startsWith('//')
      ? (state as { volverA: string }).volverA
      : '/'

  // Quien ya tiene sesión no pinta nada aquí.
  if (user) return <Navigate to={destino} replace />

  return (
    <div className="mx-auto flex max-w-md flex-col gap-6 py-8">
      <h1 className="font-titulo text-3xl font-extrabold tracking-tight">
        Tu cuenta de Cine<span className="text-marquesina">IA</span>
      </h1>
      <AuthPanel alEntrar={() => navegar(destino, { replace: true })} />
    </div>
  )
}
