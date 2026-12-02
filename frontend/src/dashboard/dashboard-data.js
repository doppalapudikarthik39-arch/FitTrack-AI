const NUTRIENTS = [
  ['calories_kcal', 'calories_kcal'],
  ['protein_g', 'protein_g'],
  ['carbohydrates_g', 'carbohydrates_g'],
  ['fats_g', 'fats_g'],
]

export function calculateBmi(weightKg, heightCm) {
  const weight = Number(weightKg)
  const height = Number(heightCm)
  if (!Number.isFinite(weight) || weight <= 0 || !Number.isFinite(height) || height <= 0) return null
  return Math.round((weight / ((height / 100) ** 2)) * 10) / 10
}

export function getLocalDateKey(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function getRecentDateKeys(count = 7, referenceDate = new Date()) {
  const date = new Date(referenceDate)
  date.setHours(12, 0, 0, 0)
  return Array.from({ length: count }, (_, index) => {
    const offset = count - index - 1
    const entryDate = new Date(date)
    entryDate.setDate(date.getDate() - offset)
    return getLocalDateKey(entryDate)
  })
}

export function summarizeVerifiedNutritionEntries(entries = []) {
  const totals = Object.fromEntries(NUTRIENTS.map(([, key]) => [key, 0]))
  let verifiedEntryCount = 0

  for (const entry of entries) {
    const nutrients = entry.calculated_nutrients
    if (!nutrients || NUTRIENTS.some(([, key]) => nutrients[key] == null || !Number.isFinite(Number(nutrients[key])))) continue
    for (const [, key] of NUTRIENTS) totals[key] += Number(nutrients[key])
    verifiedEntryCount += 1
  }

  for (const [, key] of NUTRIENTS) totals[key] = Math.round(totals[key] * 100) / 100
  return {
    totals,
    hasLogs: entries.length > 0,
    hasVerifiedData: verifiedEntryCount > 0,
    verifiedEntryCount,
    unverifiedEntryCount: entries.length - verifiedEntryCount,
  }
}

export function getLatestWeight(profile, progress) {
  const history = [...(progress?.history || [])].sort((first, second) => {
    const timeDifference = new Date(first.recorded_at).getTime() - new Date(second.recorded_at).getTime()
    return timeDifference || Number(first.id || 0) - Number(second.id || 0)
  })
  const latest = Number(history.at(-1)?.weight_kg)
  if (Number.isFinite(latest) && latest > 0) return latest

  const progressWeight = Number(progress?.current_weight_kg)
  if (Number.isFinite(progressWeight) && progressWeight > 0) return progressWeight

  const profileWeight = Number(profile?.weight_kg)
  return Number.isFinite(profileWeight) && profileWeight > 0 ? profileWeight : null
}
