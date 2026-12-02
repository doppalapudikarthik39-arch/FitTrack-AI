const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')

export class AuthRequestError extends Error {
  constructor(message, status) {
    super(message)
    this.name = 'AuthRequestError'
    this.status = status
  }
}

async function request(path, options = {}) {
  let response
  try {
    response = await fetch(`${API_BASE}/auth/${path}`, {
      ...options,
      credentials: 'include',
      headers: options.body ? { 'Content-Type': 'application/json', ...options.headers } : options.headers,
    })
  } catch {
    throw new AuthRequestError('Cannot reach FitTrack right now. Check that the backend is running and try again.')
  }

  if (response.status === 204) return null
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) {
    const message = typeof payload.detail === 'string'
      ? payload.detail
      : response.status === 422
        ? 'Check your email and the password requirements.'
        : 'Something went wrong. Please try again.'
    throw new AuthRequestError(message, response.status)
  }
  return payload
}

export function getCurrentUser() {
  return request('me')
}

export function registerAccount(account) {
  return request('register', { method: 'POST', body: JSON.stringify(account) })
}

export function loginAccount(credentials) {
  return request('login', { method: 'POST', body: JSON.stringify(credentials) })
}

export function logoutAccount() {
  return request('logout', { method: 'POST' })
}

export function updateAccount(account) {
  return request('me', { method: 'PUT', body: JSON.stringify(account) })
}

export function deleteAccount() {
  return request('me', { method: 'DELETE' })
}