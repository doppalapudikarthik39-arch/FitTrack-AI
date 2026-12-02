import { useState } from 'react'
import { Activity, ArrowRight, Eye, EyeOff, ShieldCheck } from 'lucide-react'
import { loginAccount, registerAccount } from './auth-client.js'

export default function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState('login')
  const [showWelcome, setShowWelcome] = useState(() => sessionStorage.getItem('fittrack-welcome-seen') !== 'true')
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

  const handleWelcomeContinue = () => {
    sessionStorage.setItem('fittrack-welcome-seen', 'true')
    setShowWelcome(false)
  }

  return (
    <main className="auth-page">
      <div className="auth-atmosphere" aria-hidden="true"><span /><span /><span /></div>
      <section className={`auth-layout ${showWelcome ? 'auth-layout-welcome' : !isRegister ? 'auth-layout-login' : ''}`}>
        <div className="auth-brand-panel">
          <div className="auth-brand-lockup">
            <span className="auth-brand-mark"><Activity size={21} strokeWidth={2.7} /></span>
            <span>fittrack<span>AI</span></span>
          </div>
          <div className="auth-brand-message">
            <span className="auth-eyebrow"><i /> YOUR PERSONAL PERFORMANCE SPACE</span>
            <h1>Make progress<br />feel <em>personal.</em></h1>
            <p>A thoughtful place for your training, nutrition, and the small wins that add up.</p>
          </div>
          <div className="auth-brand-footer"><span><ShieldCheck size={14} /> Private by design</span><span>FITTRACK AI <i>·</i> 2026</span></div>
          <div className="auth-brand-orbit" aria-hidden="true"><i /><i /><i /></div>
        </div>

        <div className="auth-form-panel">
          {showWelcome ? (
            <div className="auth-welcome-screen">
              <img
                className="auth-welcome-reference"
                src="/01_welcome.png"
                alt="FitTrack-AI welcome screen"
                draggable="false"
              />
              <button className="auth-welcome-continue" onClick={handleWelcomeContinue} type="button" aria-label="Get Started">
                Get Started
              </button>
            </div>
          ) : !isRegister ? (
            <div className="auth-login-composite">
              <img className="auth-login-reference" src="/02_login.png" alt="FitTrack-AI login screen" draggable="false" />
              <form className="auth-login-form" onSubmit={submit}>
                <label className="auth-login-email" aria-label="Email address">
                  <input autoComplete="email" maxLength={254} name="email" onChange={(event) => setEmail(event.target.value)} placeholder="" required type="email" value={email} />
                </label>
                <label className="auth-login-password" aria-label="Password">
                  <input autoComplete="current-password" maxLength={128} name="password" onChange={(event) => setPassword(event.target.value)} placeholder="" required type={showPassword ? 'text' : 'password'} value={password} />
                </label>
                <button className="auth-login-eye" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((visible) => !visible)} type="button" />
                <button className="auth-login-forgot" type="button" onClick={() => setError('Password reset requires email delivery, which is not configured in this build. Contact the app administrator.')}>Forgot password?</button>
                <button className="auth-login-submit" disabled={submitting} type="submit" aria-label={submitting ? 'Logging in' : 'Login'}>{submitting ? '' : ''}</button>
                <button className="auth-login-google" type="button" onClick={() => setError('Google login is not configured in this build.') } aria-label="Continue with Google" />
                <button className="auth-login-apple" type="button" onClick={() => setError('Apple login is not configured in this build.') } aria-label="Continue with Apple" />
                <button className="auth-login-signup" type="button" onClick={() => changeMode('register')} aria-label="Sign Up" />
              </form>
              {error && <div className="auth-login-error" role="alert">{error}</div>}
            </div>
          ) : (
            <>
              <div className="auth-form-heading">
                <p className="auth-eyebrow">{isRegister ? 'A FRESH START' : 'WELCOME BACK'}</p>
                <h2>{isRegister ? 'Create your account' : 'Sign in to FitTrack'}</h2>
                <p>{isRegister ? 'Start with an account. Your fitness profile comes next.' : 'Pick up where your next good session begins.'}</p>
              </div>

              {error && <div className="auth-error" role="alert">{error}</div>}

              <form className="auth-form" onSubmit={submit}>
                {isRegister && <label className="auth-field"><span>YOUR NAME</span><input autoComplete="name" maxLength={80} minLength={1} name="displayName" onChange={(event) => setDisplayName(event.target.value)} placeholder="Name you go by" required value={displayName} /></label>}
                <label className="auth-field"><span>EMAIL ADDRESS</span><input autoComplete="email" maxLength={254} name="email" onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" required type="email" value={email} /></label>
                <label className="auth-field"><span>PASSWORD</span><span className="auth-password-wrap"><input autoComplete={isRegister ? 'new-password' : 'current-password'} maxLength={128} minLength={isRegister ? 12 : 1} name="password" onChange={(event) => setPassword(event.target.value)} placeholder={isRegister ? 'At least 12 characters' : 'Enter your password'} required type={showPassword ? 'text' : 'password'} value={password} /><button aria-label={showPassword ? 'Hide password' : 'Show password'} className="auth-password-toggle" onClick={() => setShowPassword((visible) => !visible)} type="button">{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></span>{isRegister && <small className="auth-field-hint">Use at least 12 characters.</small>}</label>
                <button className="auth-submit" disabled={submitting} type="submit">{submitting ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in'}{!submitting && <ArrowRight size={16} />}</button>
              </form>

              <div className="auth-mode-switch">{isRegister ? 'Already have an account?' : 'New to FitTrack?'} <button onClick={() => changeMode(isRegister ? 'login' : 'register')} type="button">{isRegister ? 'Sign in' : 'Create an account'}</button></div>
              <div className="auth-session-note"><ShieldCheck size={14} /><span>Your session is protected with a secure, HttpOnly cookie.</span></div>
            </>
          )}
        </div>
      </section>
      <footer className="auth-mobile-footer">FITTRACK AI <i>·</i> PERSONAL PERFORMANCE</footer>
    </main>
  )
}