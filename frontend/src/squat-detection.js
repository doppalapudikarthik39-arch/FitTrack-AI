export const SQUAT_THRESHOLDS = {
  beginDescent: 155,
  bottom: 105,
  beginAscent: 120,
  standing: 165,
  minimumRepDurationMs: 350,
  maximumRepDurationMs: 8000,
  minimumRepIntervalMs: 800,
}

export function calculateJointAngle(hip, knee, ankle) {
  if (!hip || !knee || !ankle) return null
  const vectors = [
    { x: hip.x - knee.x, y: hip.y - knee.y },
    { x: ankle.x - knee.x, y: ankle.y - knee.y },
  ]
  const [upper, lower] = vectors
  const magnitude = Math.hypot(upper.x, upper.y) * Math.hypot(lower.x, lower.y)
  if (!magnitude) return null
  const cosine = (upper.x * lower.x + upper.y * lower.y) / magnitude
  return Math.acos(Math.max(-1, Math.min(1, cosine))) * (180 / Math.PI)
}

export function createSquatTracker() {
  return {
    stage: 'standing',
    reps: 0,
    bottomAt: null,
    lastRepAt: Number.NEGATIVE_INFINITY,
  }
}

export function updateSquatTracker(state, kneeAngle, timestamp) {
  if (!Number.isFinite(kneeAngle) || kneeAngle < 0 || kneeAngle > 180 || !Number.isFinite(timestamp)) {
    return state
  }

  const next = { ...state }
  switch (state.stage) {
    case 'standing':
      if (kneeAngle <= SQUAT_THRESHOLDS.beginDescent) next.stage = 'descending'
      break
    case 'descending':
      if (kneeAngle <= SQUAT_THRESHOLDS.bottom) {
        next.stage = 'bottom'
        next.bottomAt = timestamp
      } else if (kneeAngle >= SQUAT_THRESHOLDS.standing) {
        next.stage = 'standing'
        next.bottomAt = null
      }
      break
    case 'bottom':
      if (kneeAngle >= SQUAT_THRESHOLDS.beginAscent) next.stage = 'ascending'
      break
    case 'ascending':
      if (kneeAngle <= SQUAT_THRESHOLDS.bottom) {
        next.stage = 'bottom'
      } else if (kneeAngle >= SQUAT_THRESHOLDS.standing) {
        const duration = timestamp - state.bottomAt
        const interval = timestamp - state.lastRepAt
        if (
          duration >= SQUAT_THRESHOLDS.minimumRepDurationMs &&
          duration <= SQUAT_THRESHOLDS.maximumRepDurationMs &&
          interval >= SQUAT_THRESHOLDS.minimumRepIntervalMs
        ) {
          next.reps += 1
          next.lastRepAt = timestamp
        }
        next.stage = 'standing'
        next.bottomAt = null
      }
      break
    default:
      next.stage = 'standing'
      next.bottomAt = null
  }
  if (
    next.stage === state.stage &&
    next.reps === state.reps &&
    next.bottomAt === state.bottomAt &&
    next.lastRepAt === state.lastRepAt
  ) {
    return state
  }
  return next
}
