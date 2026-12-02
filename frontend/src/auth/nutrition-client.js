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
    throw new Error(typeof detail === 'string' ? detail : 'Could not load nutrition data. Please try again.')
  }
  return payload
}

export function searchFoods(search, source) {
  const query = new URLSearchParams({ search, source, limit: '50' })
  return request(`/nutrition/foods?${query}`)
}

export function getFoodLogs(date, timezoneOffsetMinutes = new Date().getTimezoneOffset()) {
  const query = new URLSearchParams({ date, timezone_offset_minutes: String(timezoneOffsetMinutes) })
  return request(`/nutrition/logs?${query}`)
}

export function getNutritionSummary(date, timezoneOffsetMinutes = new Date().getTimezoneOffset()) {
  const query = new URLSearchParams({ date, timezone_offset_minutes: String(timezoneOffsetMinutes) })
  return request(`/nutrition/summary?${query}`)
}

export function addFoodLog(entry) {
  return request('/nutrition/logs', { method: 'POST', body: JSON.stringify(entry) })
}

export function updateFoodLog(id, entry) {
  return request(`/nutrition/logs/${id}`, { method: 'PUT', body: JSON.stringify(entry) })
}

export function deleteFoodLog(id) {
  return request(`/nutrition/logs/${id}`, { method: 'DELETE' })
}

export function clearFoodLogs(date, timezoneOffsetMinutes = new Date().getTimezoneOffset()) {
  const query = new URLSearchParams({ date, timezone_offset_minutes: String(timezoneOffsetMinutes) })
  return request(`/nutrition/logs?${query}`, { method: 'DELETE' })
}
