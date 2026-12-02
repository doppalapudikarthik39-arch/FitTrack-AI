import { useEffect, useState } from 'react'
import { Activity, RefreshCw, ShieldCheck } from 'lucide-react'
import AuthScreen from './AuthScreen.jsx'
import { AuthRequestError, getCurrentUser, logoutAccount } from './auth-client.js'
import './auth.css'

function AuthLoading() {
  return <main className="auth-loading"><span className="auth-brand-mark"><Activity size={21} /></span><span>Checking your session…</span></main>
}

function BackendUnavailable({ message, onRetry }) {
  return (
    <main className="auth-loading auth-connection-error">
      <span className="auth-brand-mark"><Activity size={21} /></span>
      <ShieldCheck size={20} />
      <h1>FitTrack is taking a moment.</h1>
      <p>{message}</p>
      <button className="auth-retry" onClick={onRetry}><RefreshCw size={15} /> Try again</button>
    </main>
  )
}

export default function AuthGate({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [connectionError, setConnectionError] = useState('')

  const restoreSession = async () => {
    setLoading(true)
    setConnectionError('')
    try {
      setUser(await getCurrentUser())
    } catch (error) {
      if (error instanceof AuthRequestError && error.status === 401) {
        setUser(null)
      } else {
        setConnectionError(error.message)
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void restoreSession() }, [])

  const handleLogout = async () => {
    await logoutAccount()
    setUser(null)
  }

  if (loading) return <AuthLoading />
  if (connectionError) return <BackendUnavailable message={connectionError} onRetry={restoreSession} />
  if (!user) return <AuthScreen onAuthenticated={setUser} />
  return children({ user, onLogout: handleLogout })
}