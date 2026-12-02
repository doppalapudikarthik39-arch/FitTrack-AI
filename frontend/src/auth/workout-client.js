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
    throw new Error(typeof detail === 'string' ? detail : 'Could not load workout data. Please try again.')
  }
  return payload
}

export function getWorkoutPlans() {
  return request('/plans')
}

export function generateWorkoutPlan() {
  return request('/plans/generate', { method: 'POST' })
}

export function searchExercises(search = '', limit = 30) {
  return request(`/exercises?search=${encodeURIComponent(search)}&limit=${limit}`)
}

export function updateWorkoutPlan(planId, plan) {
  return request(`/plans/${planId}`, { method: 'PUT', body: JSON.stringify(plan) })
}

export function deleteWorkoutPlan(planId) {
  return request(`/plans/${planId}`, { method: 'DELETE' })
}

export function getWorkoutSessions() {
  return request('/workouts/sessions')
}

export function startWorkoutSession(session) {
  return request('/workouts/sessions', { method: 'POST', body: JSON.stringify(session) })
}

export function completeWorkoutSession(sessionId, details) {
  return request(`/workouts/sessions/${sessionId}/complete`, {
    method: 'POST',
    body: JSON.stringify(details),
  })
}
