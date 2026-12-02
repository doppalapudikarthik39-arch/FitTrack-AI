import { useState } from 'react'
import { Activity, ArrowRight, Eye, EyeOff, ShieldCheck } from 'lucide-react'
import { loginAccount, registerAccount } from './auth-client.js'

export default function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState('login')
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const isRegister = mode === 'register'

  const changeMode = (nextMode) => {
    setMode(nextMode)
    setError('')
  }

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const user = isRegister
        ? await registerAccount({ display_name: displayName, email, password })
        : await loginAccount({ email, password })
      onAuthenticated(user)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-layout" aria-labelledby="auth-heading">
        <div className="auth-brand-lockup">
          <span className="auth-brand-mark"><Activity size={19} strokeWidth={2.7} /></span>
          <span>fittrack<span>AI</span></span>
        </div>

        <div className="auth-form-heading">
          <p className="auth-eyebrow">{isRegister ? 'GET STARTED' : 'WELCOME BACK'}</p>
          <h1 id="auth-heading">{isRegister ? 'Create your account' : 'Sign in'}</h1>
          <p>{isRegister ? 'Create an account to start tracking your progress.' : 'Sign in to continue to your personal fitness dashboard.'}</p>
        </div>

        {error && <div className="auth-error" role="alert">{error}</div>}

        <form className="auth-form" onSubmit={submit}>
          {isRegister && <label className="auth-field"><span>NAME</span><input autoComplete="name" maxLength={80} minLength={1} name="displayName" onChange={(event) => setDisplayName(event.target.value)} placeholder="Your name" required value={displayName} /></label>}
          <label className="auth-field"><span>EMAIL</span><input autoComplete="email" maxLength={254} name="email" onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" required type="email" value={email} /></label>
          <label className="auth-field"><span>PASSWORD</span><span className="auth-password-wrap"><input autoComplete={isRegister ? 'new-password' : 'current-password'} maxLength={128} minLength={isRegister ? 12 : 1} name="password" onChange={(event) => setPassword(event.target.value)} placeholder={isRegister ? 'At least 12 characters' : 'Enter your password'} required type={showPassword ? 'text' : 'password'} value={password} /><button aria-label={showPassword ? 'Hide password' : 'Show password'} className="auth-password-toggle" onClick={() => setShowPassword((visible) => !visible)} type="button">{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></span>{isRegister && <small className="auth-field-hint">Use at least 12 characters.</small>}</label>
          {!isRegister && <button className="auth-forgot" type="button" onClick={() => setError('Password reset is not available yet. Contact the app administrator for help.')}>Forgot password?</button>}
          <button className="auth-submit" disabled={submitting} type="submit">{submitting ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in'}{!submitting && <ArrowRight size={16} />}</button>
        </form>

        <div className="auth-mode-switch">{isRegister ? 'Already have an account?' : 'New to FitTrack?'} <button onClick={() => changeMode(isRegister ? 'login' : 'register')} type="button">{isRegister ? 'Sign in' : 'Create an account'}</button></div>
        <div className="auth-session-note"><ShieldCheck size={14} /><span>Your account session is protected.</span></div>
      </section>
    </main>
  )
}