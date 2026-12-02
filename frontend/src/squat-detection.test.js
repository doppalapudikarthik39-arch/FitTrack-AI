import test from 'node:test'
import assert from 'node:assert/strict'
import {
  calculateJointAngle,
  createSquatTracker,
  updateSquatTracker,
} from './squat-detection.js'

function runAngles(angles, interval = 500) {
  let tracker = createSquatTracker()
  angles.forEach((angle, index) => {
    tracker = updateSquatTracker(tracker, angle, index * interval)
  })
  return tracker
}

test('calculates a straight and a right-angle knee', () => {
  assert.equal(calculateJointAngle({ x: 0, y: 1 }, { x: 0, y: 0 }, { x: 0, y: -1 }), 180)
  assert.equal(calculateJointAngle({ x: -1, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 1 }), 90)
  assert.equal(calculateJointAngle(null, {}, {}), null)
})

test('counts one complete squat only after reaching depth and standing again', () => {
  const tracker = runAngles([175, 150, 100, 125, 150, 170])
  assert.equal(tracker.reps, 1)
  assert.equal(tracker.stage, 'standing')
})

test('does not count a partial squat or an incomplete return', () => {
  assert.equal(runAngles([175, 150, 130, 170]).reps, 0)
  assert.equal(runAngles([175, 150, 100, 130]).reps, 0)
})

test('does not double count while standing or during depth jitter', () => {
  const tracker = runAngles([175, 150, 100, 125, 100, 125, 170, 175, 175])
  assert.equal(tracker.reps, 1)
})

test('rejects implausibly fast and excessively long repetitions', () => {
  assert.equal(runAngles([175, 150, 100, 125, 170], 50).reps, 0)
  const tracker = createSquatTracker()
  const angles = [175, 150, 100, 125, 170]
  const times = [0, 100, 200, 9000, 9100]
  angles.forEach((angle, index) => {
    Object.assign(tracker, updateSquatTracker(tracker, angle, times[index]))
  })
  assert.equal(tracker.reps, 0)
})

test('enforces a cooldown between otherwise complete repetitions', () => {
  const tracker = createSquatTracker()
  const samples = [
    [175, 0], [150, 100], [100, 200], [125, 700], [170, 1400],
    [150, 1500], [100, 1600], [125, 1700], [170, 2100],
  ]
  samples.forEach(([angle, timestamp]) => {
    Object.assign(tracker, updateSquatTracker(tracker, angle, timestamp))
  })
  assert.equal(tracker.reps, 1)
})

test('ignores invalid angle samples without changing state', () => {
  const tracker = createSquatTracker()
  assert.equal(updateSquatTracker(tracker, Number.NaN, 0), tracker)
  assert.equal(updateSquatTracker(tracker, 181, 0), tracker)
})

test('preserves state identity when an angle does not change the movement stage', () => {
  const tracker = createSquatTracker()
  assert.equal(updateSquatTracker(tracker, 175, 100), tracker)
})
