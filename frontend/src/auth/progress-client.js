const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')

async function request(path, options = {}) {
  let response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      credentials: 'include',
      headers: options.body ? { 'Content-Type': 'application/json', ...options.headers } : options.headers,
    })
  } catch {
    throw new Error('Cannot reach FitTrack. Check that the backend is running and try again.')
  }

  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    const detail = payload?.detail
    throw new Error(typeof detail === 'string' ? detail : 'Could not load progress data. Please try again.')
  }

  return payload
}

export function getProgressSummary() {
  return request('/progress')
}

export function saveWeightEntry(entry) {
  return request('/progress/weights', {
    method: 'POST',
    body: JSON.stringify(entry),
  })
}

export function getRecommendations() {
  return request('/recommendations')
}
