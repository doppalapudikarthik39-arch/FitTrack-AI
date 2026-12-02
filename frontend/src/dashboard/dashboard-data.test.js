import test from 'node:test'
import assert from 'node:assert/strict'
import {
  calculateBmi,
  getLatestWeight,
  getRecentDateKeys,
  summarizeVerifiedNutritionEntries,
} from './dashboard-data.js'

test('calculates BMI from kilograms and centimetres and guards invalid values', () => {
  assert.equal(calculateBmi(63, 175), 20.6)
  assert.equal(calculateBmi('63', '175'), 20.6)
  assert.equal(calculateBmi(0, 175), null)
  assert.equal(calculateBmi(63, Number.NaN), null)
  assert.equal(calculateBmi(undefined, 175), null)
})

test('uses the latest recorded weight before the saved profile weight', () => {
  const profile = { weight_kg: 63 }
  const progress = {
    current_weight_kg: 62,
    history: [
      { id: 2, weight_kg: 61, recorded_at: '2026-10-01T10:00:00Z' },
      { id: 3, weight_kg: 62, recorded_at: '2026-11-01T10:00:00Z' },
    ],
  }
  assert.equal(getLatestWeight(profile, progress), 62)
  assert.equal(getLatestWeight(profile, { history: [] }), 63)
  assert.equal(getLatestWeight(null, { history: [] }), null)
})

test('sums only verified nutrients and reports excluded entries', () => {
  const summary = summarizeVerifiedNutritionEntries([
    { calculated_nutrients: { calories_kcal: 100, protein_g: 10, carbohydrates_g: 20, fats_g: 3 } },
    { calculated_nutrients: null },
    { calculated_nutrients: { calories_kcal: 50, protein_g: 2, carbohydrates_g: 5, fats_g: 1 } },
    { calculated_nutrients: { calories_kcal: null, protein_g: 2, carbohydrates_g: 5, fats_g: 1 } },
  ])
  assert.deepEqual(summary.totals, {
    calories_kcal: 150,
    protein_g: 12,
    carbohydrates_g: 25,
    fats_g: 4,
  })
  assert.equal(summary.hasVerifiedData, true)
  assert.equal(summary.unverifiedEntryCount, 2)
})

test('reports an empty nutrition state instead of manufacturing intake', () => {
  const summary = summarizeVerifiedNutritionEntries([])
  assert.equal(summary.hasLogs, false)
  assert.equal(summary.hasVerifiedData, false)
  assert.deepEqual(Object.values(summary.totals), [0, 0, 0, 0])
})

test('builds recent date keys in chronological order across month boundaries', () => {
  assert.deepEqual(getRecentDateKeys(3, new Date(2026, 10, 1)), [
    '2026-10-30',
    '2026-10-31',
    '2026-11-01',
  ])
})
