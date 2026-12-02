const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')

export class ProfileRequestError extends Error {
  constructor(message, status) {
    super(message)
    this.name = 'ProfileRequestError'
    this.status = status
  }
}

async function requestProfile(path, options = {}) {
  let response
  try {
    response = await fetch(`${API_BASE}/profile${path}`, {
      ...options,
      credentials: 'include',
      headers: options.body ? { 'Content-Type': 'application/json', ...options.headers } : options.headers,
    })
  } catch {
    throw new ProfileRequestError('Cannot reach FitTrack. Check that the backend is running and try again.')
  }

  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    const detail = payload?.detail
    const invalidFields = Array.isArray(detail)
      ? [...new Set(detail
        .map((issue) => issue.loc?.at(-1))
        .filter((field) => typeof field === 'string'))]
      : []
    const message = typeof detail === 'string'
      ? detail
      : response.status === 422
        ? invalidFields.length
          ? `Please check ${invalidFields.map((field) => field.replaceAll('_', ' ')).join(', ')} and try again.`
          : 'Check each profile field and try again.'
        : 'Could not load or save your profile. Please try again.'
    throw new ProfileRequestError(message, response.status)
  }
  return payload
}

export function getProfile() {
  return requestProfile('')
}

export function saveProfile(profile) {
  return requestProfile('', { method: 'PUT', body: JSON.stringify(profile) })
}
