import { useEffect, useMemo, useState } from 'react'
import { Activity, CalendarDays, Check, Dumbbell, Flame, Info, Pause, Play, Plus, StopCircle, Timer, TrendingUp } from 'lucide-react'
import { completeWorkoutSession, getWorkoutPlans, getWorkoutSessions, startWorkoutSession } from '../auth/workout-client.js'

function SectionHeading({ title, detail, action }) {
  return <div className="section-heading"><div><h2>{title}</h2>{detail && <span>{detail}</span>}</div>{action}</div>
}

export default function WorkoutTrackingPage({ onNavigate, onToast, initialPlanId = null, initialDayIndex = null }) {
  const [plans, setPlans] = useState([])
  const [sessions, setSessions] = useState([])
  const [planId, setPlanId] = useState('')
  const [dayIndex, setDayIndex] = useState('')
  const [activeSession, setActiveSession] = useState(null)
  const [setsByExercise, setSetsByExercise] = useState({})
  const [exerciseId, setExerciseId] = useState('')
  const [expandedSession, setExpandedSession] = useState(null)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [running, setRunning] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [restTimer, setRestTimer] = useState(0)
  const [resting, setResting] = useState(false)
  const [restSeconds, setRestSeconds] = useState(0)
  const [restRunning, setRestRunning] = useState(false)

  useEffect(() => {
    let mounted = true
    Promise.all([getWorkoutPlans(), getWorkoutSessions()])
      .then(([savedPlans, savedSessions]) => {
        if (!mounted) return
        setPlans(savedPlans)
        setSessions(savedSessions)
        const preferredPlan = savedPlans.find((plan) => plan.id === Number(initialPlanId))
        const selectedPlan = preferredPlan || savedPlans[0]
        if (selectedPlan) {
          setPlanId(String(selectedPlan.id))
          const preferredDay = selectedPlan.days.find((day) => day.day_index === Number(initialDayIndex))
          setDayIndex(String(preferredDay?.day_index ?? selectedPlan.days[0]?.day_index ?? ''))
        }
        const unfinished = savedSessions.find((session) => !session.completed_at)
        if (unfinished) {
          setActiveSession(unfinished)
          setExerciseId(unfinished.exercises[0]?.exercise_id || '')
          setElapsedSeconds(Math.max(0, Math.floor((Date.now() - new Date(unfinished.started_at).getTime()) / 1000)))
          setSetsByExercise(Object.fromEntries(unfinished.exercises.map((item) => [
            item.exercise_id,
            item.sets.length
              ? item.sets.map((set) => ({ reps: String(set.reps), weight_kg: String(set.weight_kg), complete: set.completed }))
              : [{ reps: '', weight_kg: '', complete: false }],
          ])))
        }
      })
      .catch((requestError) => { if (mounted) setError(requestError.message) })
      .finally(() => { if (mounted) setLoading(false) })
    return () => { mounted = false }
  }, [initialDayIndex, initialPlanId])

  useEffect(() => {
    if (!running) return undefined
    const timer = window.setInterval(() => setElapsedSeconds((value) => value + 1), 1000)
    return () => window.clearInterval(timer)
  }, [running])

  useEffect(() => {
    if (!resting) return undefined
    const timer = window.setInterval(() => setRestTimer((value) => value + 1), 1000)
    return () => window.clearInterval(timer)
  }, [resting])

  useEffect(() => {
    if (!restRunning) return undefined
    const timer = window.setInterval(() => {
      setRestSeconds((value) => {
        if (value <= 1) {
          setRestRunning(false)
          return 0
        }
        return value - 1
      })
    }, 1000)
    return () => window.clearInterval(timer)
  }, [restRunning])

  const selectedPlan = plans.find((plan) => String(plan.id) === planId)
  const selectedDay = selectedPlan?.days.find((day) => String(day.day_index) === dayIndex)
  const activeExercise = activeSession?.exercises.find((item) => item.exercise_id === exerciseId)
  const currentSets = activeExercise ? setsByExercise[exerciseId] || [] : []
  const isComplete = Boolean(activeSession?.completed_at)
  const visibleSets = isComplete ? activeExercise?.sets || [] : currentSets
  const liveVolume = useMemo(() => Object.values(setsByExercise).flat()
    .filter((set) => set.complete && set.reps !== '' && set.weight_kg !== '')
    .reduce((sum, set) => sum + Number(set.reps) * Number(set.weight_kg), 0), [setsByExercise])
  const clock = `${String(Math.floor(elapsedSeconds / 60)).padStart(2, '0')}:${String(elapsedSeconds % 60).padStart(2, '0')}`
  const completedCount = sessions.filter((session) => session.completed_at).length
  const isExerciseComplete = (item) => {
    const sets = isComplete ? item.sets : setsByExercise[item.exercise_id] || []
    return sets.some((set) => (set.completed || set.complete) && set.reps !== '' && set.weight_kg !== '')
  }
  const completedExerciseCount = activeSession?.exercises.filter(isExerciseComplete).length || 0

  const toggleExerciseCompletion = (item) => {
    if (!running || isComplete) return
    const currentSets = setsByExercise[item.exercise_id] || []
    const complete = isExerciseComplete(item)
    if (!complete && !currentSets.some((set) => set.reps !== '' && set.weight_kg !== '')) {
      setError(`Enter and complete at least one set for ${item.exercise.name} first.`)
      return
    }
    setError('')
    setSetsByExercise((current) => ({
      ...current,
      [item.exercise_id]: currentSets.map((set) => ({
        ...set,
        complete: complete ? false : set.reps !== '' && set.weight_kg !== '',
      })),
    }))
  }

  const start = async () => {
    if (!selectedPlan || !selectedDay) return
    setBusy(true)
    setError('')
    try {
      const created = await startWorkoutSession({ plan_id: selectedPlan.id, day_index: selectedDay.day_index })
      const nextSets = Object.fromEntries(created.exercises.map((item) => {
        const prescription = selectedDay.exercises.find((entry) => entry.exercise.id === item.exercise_id)
        return [item.exercise_id, Array.from({ length: prescription?.sets || 1 }, () => ({ reps: '', weight_kg: '', complete: false }))]
      }))
      setActiveSession(created)
      setSetsByExercise(nextSets)
      setExerciseId(created.exercises[0]?.exercise_id || '')
      setElapsedSeconds(0)
      setRunning(true)
      setSessions((current) => [created, ...current])
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const addSet = () => {
    if (!activeExercise || isComplete) return
    setSetsByExercise((current) => ({
      ...current,
      [exerciseId]: [...(current[exerciseId] || []), { reps: '', weight_kg: '', complete: false }],
    }))
  }

  const updateSet = (index, key, value) => {
    if (!activeExercise || isComplete) return
    setSetsByExercise((current) => ({
      ...current,
      [exerciseId]: current[exerciseId].map((set, setIndex) => setIndex === index ? { ...set, [key]: value } : set),
    }))
    if (key === 'complete' && value === true) {
      const prescription = selectedDay?.exercises.find((entry) => entry.exercise.id === exerciseId)
      const seconds = prescription?.rest_seconds || 60
      setRestSeconds(seconds)
      setRestRunning(seconds > 0)
    }
  }

  const finish = async () => {
    if (!activeSession || isComplete) return
    const exercises = activeSession.exercises.map((item) => ({
      exercise_id: item.exercise_id,
      sets: (setsByExercise[item.exercise_id] || [])
        .filter((set) => set.complete && set.reps !== '' && set.weight_kg !== '')
        .map((set) => ({ reps: Number(set.reps), weight_kg: Number(set.weight_kg) })),
    })).filter((item) => item.sets.length)
    if (!exercises.length) {
      setError('Complete at least one set before saving this workout.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const completed = await completeWorkoutSession(activeSession.id, { duration_seconds: Math.max(elapsedSeconds, 1), exercises })
      setActiveSession(completed)
      setRunning(false)
      setSessions((current) => [completed, ...current.filter((session) => session.id !== completed.id)])
      onToast('Workout saved to your history')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page-content workout-tracker-page">
      <div className="page-heading">
        <div><p className="eyebrow">YOUR PERFORMANCE</p><h1>Workout tracking</h1><p className="page-description">Log sets and review saved workout sessions.</p></div>
        <span className={`tracking-status ${running ? 'tracking-live' : ''}`}><i />{running ? 'SESSION IN PROGRESS' : isComplete ? 'SESSION SAVED' : 'READY WHEN YOU ARE'}</span>
      </div>
      {error && <div className="profile-feedback profile-feedback-error" role="alert">{error}</div>}
      {loading ? <section className="panel profile-loading">Loading your plans and workout history…</section> : <>
        <div className="tracking-top-grid">
          <section className="workout-live-card">
            <div className="live-card-top"><span className="session-badge"><Dumbbell size={14} /> {activeSession?.title || selectedDay?.focus || 'WORKOUT'} · ACCOUNT SESSION</span></div>
            <div className="live-timer-label">SESSION DURATION</div><div className="live-timer">{clock}<span>{running ? 'RUNNING' : isComplete ? 'COMPLETE' : activeSession ? 'PAUSED' : 'READY'}</span></div>
            <div className="live-session-meta"><span><CalendarDays size={14} /> {activeSession ? new Date(activeSession.started_at).toLocaleDateString() : 'Not started'}</span><span><Activity size={14} /> {activeSession?.exercises.length || selectedDay?.exercises.length || 0} exercises</span></div>
            {!activeSession && <div className="tracking-plan-select">
              <label><span>PLAN</span><select value={planId} onChange={(event) => { const nextId = event.target.value; setPlanId(nextId); const plan = plans.find((item) => String(item.id) === nextId); setDayIndex(String(plan?.days[0]?.day_index ?? '')) }}><option value="">Choose a saved plan</option>{plans.map((plan) => <option value={plan.id} key={plan.id}>{plan.title}</option>)}</select></label>
              <label><span>SESSION</span><select value={dayIndex} onChange={(event) => setDayIndex(event.target.value)} disabled={!selectedPlan}><option value="">Choose a workout day</option>{selectedPlan?.days.map((day) => <option value={day.day_index} key={day.id}>{day.focus}</option>)}</select></label>
            </div>}
            <div className="live-card-actions">{running ? <button className="button button-secondary" onClick={() => setRunning(false)}><Pause size={15} fill="currentColor" /> Pause</button> : activeSession && !isComplete ? <button className="button button-secondary" onClick={() => setRunning(true)}><Play size={15} fill="currentColor" /> Resume workout</button> : !isComplete && <button className="button button-primary" onClick={start} disabled={busy || !selectedDay}><Play size={15} fill="currentColor" /> {busy ? 'Starting…' : 'Start workout'}</button>}{running && <button className="button button-primary" onClick={finish} disabled={busy}><StopCircle size={16} /> {busy ? 'Saving…' : 'Finish & save'}</button>}</div>
            {!plans.length && <button className="text-button tracking-plan-link" onClick={() => onNavigate('planner')}>Generate a workout plan first <span aria-hidden="true">→</span></button>}
            <div className="live-card-grid" />
          </section>
          <section className="panel session-stats"><SectionHeading title="Session stats" detail={activeSession ? 'Saved account record' : 'Actual records only'} /><div className="session-stat-row"><span className="session-stat-icon lime"><Dumbbell size={16} /></span><div><small>Exercises</small><b>{activeSession?.exercises.length || selectedDay?.exercises.length || 0} <i>selected</i></b></div></div><div className="session-stat-row"><span className="session-stat-icon violet"><TrendingUp size={16} /></span><div><small>Volume lifted</small><b>{Math.round(activeSession?.volume_kg ?? liveVolume).toLocaleString()} <i>kg</i></b></div></div><div className="session-stat-row"><span className="session-stat-icon cyan"><Flame size={16} /></span><div><small>Completed sessions</small><b>{completedCount} <i>saved</i></b></div></div><div className="session-note"><Info size={14} /> Volume is completed reps multiplied by recorded load.</div></section>
        </div>
        <div className="tracking-bottom-grid">
          <section className="panel set-tracker">
            <SectionHeading title={activeExercise?.exercise.name || 'Select a workout'} detail={activeExercise?.exercise.primary_muscles.join(' · ') || 'Start a saved plan to record sets'} action={activeSession && !isComplete && <label className="exercise-selector"><span>EXERCISE</span><select aria-label="Current exercise" value={exerciseId} onChange={(event) => setExerciseId(event.target.value)}>{activeSession.exercises.map((item) => <option value={item.exercise_id} key={item.exercise_id}>{item.exercise.name}</option>)}</select></label>} />
            {activeSession && <div className="tracking-exercise-progress"><div><span>Exercise completion</span><b>{completedExerciseCount} / {activeSession.exercises.length}</b></div><div className="target-progress"><span style={{ width: `${activeSession.exercises.length ? completedExerciseCount / activeSession.exercises.length * 100 : 0}%` }} /></div><div className="tracking-exercise-checklist">{activeSession.exercises.map((item) => { const complete = isExerciseComplete(item); return <button type="button" className={complete ? 'complete' : ''} key={item.exercise_id} disabled={!running || isComplete} aria-checked={complete} role="checkbox" onClick={() => toggleExerciseCompletion(item)}><span>{complete && <Check size={12} />}</span>{item.exercise.name}</button> })}</div></div>}
            <div className="set-table"><div className="set-table-head"><span>SET</span><span>PREVIOUS</span><span>KG</span><span>REPS</span><span>DONE</span></div>{visibleSets.map((set, index) => <div className={`set-table-row ${set.completed || set.complete ? 'set-complete' : ''}`} key={set.id || `${exerciseId}-${index}`}><b className="set-number">{String(index + 1).padStart(2, '0')}</b><span className="set-previous">{set.previous ? `${set.previous.weight_kg} kg × ${set.previous.reps}` : '—'}</span><label><input aria-label={`Set ${index + 1} weight in kilograms`} type="number" min="0" max="500" step="0.5" disabled={!running} value={set.weight_kg} onChange={(event) => updateSet(index, 'weight_kg', event.target.value)} /></label><label><input aria-label={`Set ${index + 1} repetitions`} type="number" min="1" max="100" step="1" disabled={!running} value={set.reps} onChange={(event) => updateSet(index, 'reps', event.target.value)} /></label><button className={`set-check ${set.completed || set.complete ? 'set-check-done' : ''}`} disabled={!running} onClick={() => updateSet(index, 'complete', !set.complete)} aria-label={set.complete ? 'Mark set incomplete' : 'Mark set complete'}>{(set.complete || set.completed) && <Check size={15} />}</button></div>)}</div>
            {running && restSeconds > 0 && <div className="rest-timer"><Timer size={16} /><div><small>REST TIMER</small><strong>{String(Math.floor(restSeconds / 60)).padStart(2, '0')}:{String(restSeconds % 60).padStart(2, '0')}</strong></div><button className="text-button" onClick={() => setRestRunning((running) => !running)}>{restRunning ? 'Pause' : 'Resume'}</button><button className="text-button" onClick={() => { setRestSeconds(0); setRestRunning(false) }}>Skip</button></div>}{running && <button className="add-set-button" onClick={addSet}><Plus size={15} /> Add set</button>}{!activeSession && <p className="tracking-empty-hint">Workout entries are saved only after starting a plan-based session.</p>}
          </section>
          <section className="panel strength-panel"><SectionHeading title="Recent workout history" detail={`${sessions.length} saved sessions`} /><div className="session-history-list">{sessions.length ? sessions.slice(0, 5).map((session) => <button className="session-history-row" key={session.id} onClick={() => setExpandedSession((current) => current === session.id ? null : session.id)}><span className="activity-avatar lime"><Dumbbell size={14} /></span><span className="session-history-copy"><b>{session.title}</b><small>{new Date(session.started_at).toLocaleDateString()} · {session.completed_at ? `${Math.floor((session.duration_seconds || 0) / 60)} min` : 'In progress'}</small>{expandedSession === session.id && <small>{session.exercises.map((item) => `${item.exercise.name}: ${item.sets.length} sets`).join(' · ')}</small>}</span><strong>{Math.round(session.volume_kg).toLocaleString()} <small>kg</small></strong></button>) : <div className="session-history-empty">No workouts saved yet.</div>}</div></section>
        </div>
      </>}
    </div>
  )
}