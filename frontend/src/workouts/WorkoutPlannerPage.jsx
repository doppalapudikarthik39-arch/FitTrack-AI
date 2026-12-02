import { useEffect, useMemo, useState } from 'react'
import {
  Activity, ArrowRight, BarChart3, CalendarDays, Check, ChevronLeft, ChevronRight,
  Clock3, Dumbbell, Flame, Info, Plus, RotateCw, Save, Settings2, Sparkles,
  Target, Trash2, TrendingUp, Weight, X,
} from 'lucide-react'
import {
  deleteWorkoutPlan,
  generateWorkoutPlan,
  getWorkoutPlans,
  getWorkoutSessions,
  searchExercises,
  updateWorkoutPlan,
} from '../auth/workout-client.js'
import { getProfile } from '../auth/profile-client.js'

const MUSCLE_GROUPS = [
  { key: 'chest', label: 'Chest', color: '#f16c68' },
  { key: 'back', label: 'Back', color: '#54c8d0' },
  { key: 'shoulders', label: 'Shoulders', color: '#f0a343' },
  { key: 'biceps', label: 'Biceps', color: '#a18af4' },
  { key: 'triceps', label: 'Triceps', color: '#78cf72' },
  { key: 'legs', label: 'Legs', color: '#e5c742' },
  { key: 'abs', label: 'Abs', color: '#5d9ff0' },
]

function muscleKey(muscle) {
  const value = muscle.toLowerCase()
  if (/chest|pectoral/.test(value)) return 'chest'
  if (/back|lat|trapezius|erector/.test(value)) return 'back'
  if (/shoulder|deltoid/.test(value)) return 'shoulders'
  if (/biceps|brachialis|forearm/.test(value)) return 'biceps'
  if (/triceps/.test(value)) return 'triceps'
  if (/quad|hamstring|glute|calf|calves|leg|thigh/.test(value)) return 'legs'
  if (/abdom|oblique|core/.test(value)) return 'abs'
  return null
}

function SectionHeading({ title, detail, action }) {
  return <div className="section-heading"><div><h2>{title}</h2>{detail && <span>{detail}</span>}</div>{action}</div>
}

function SummaryCard({ icon: Icon, label, value, detail, tone }) {
  return <article className="planner-summary-card"><span className={`planner-summary-icon ${tone}`}><Icon size={17} /></span><div><small>{label}</small><strong>{value}</strong><span>{detail}</span></div></article>
}

function PlanDayCard({ day, date, isToday, selected, onClick }) {
  return (
    <button className={`planner-day-card ${selected ? 'planner-day-selected' : ''} ${isToday ? 'planner-day-today' : ''} ${day ? 'planner-day-training' : 'planner-day-rest'}`} onClick={onClick}>
      <span className="planner-day-name">{date.toLocaleDateString(undefined, { weekday: 'short' })}</span>
      <b className="planner-day-date">{date.getDate()}</b>
      <span className="planner-day-status">{day ? <Dumbbell size={15} /> : 'REST'}</span>
      <strong>{day?.focus || 'Recovery'}</strong>
      <small>{day ? `${day.exercises.length} exercises` : 'Rest and recover'}</small>
    </button>
  )
}

function CalendarView({ plan, selectedDay, todayIndex, onSelectDay }) {
  const [month, setMonth] = useState(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), 1)
  })
  const start = new Date(month.getFullYear(), month.getMonth(), 1)
  const offset = (start.getDay() + 6) % 7
  const firstCell = new Date(start)
  firstCell.setDate(start.getDate() - offset)
  const dates = Array.from({ length: 42 }, (_, index) => {
    const date = new Date(firstCell)
    date.setDate(firstCell.getDate() + index)
    return date
  })
  const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

  return (
    <div className="planner-calendar">
      <div className="planner-calendar-head"><button className="icon-button" aria-label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft size={17} /></button><b>{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</b><button className="icon-button" aria-label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight size={17} /></button></div>
      <div className="planner-calendar-grid">{dayNames.map((day) => <span className="planner-calendar-weekday" key={day}>{day}</span>)}{dates.map((date) => {
        const dayIndex = (date.getDay() + 6) % 7
        const day = plan?.days.find((item) => item.day_index === dayIndex)
        const sameMonth = date.getMonth() === month.getMonth()
        const today = date.toDateString() === new Date().toDateString()
        return <button key={date.toISOString()} disabled={!sameMonth} className={`planner-calendar-date ${sameMonth ? '' : 'outside-month'} ${today ? 'is-today' : ''} ${selectedDay === dayIndex && sameMonth ? 'is-selected' : ''} ${day ? 'has-workout' : ''}`} onClick={() => onSelectDay(dayIndex)}><b>{date.getDate()}</b>{sameMonth && <small>{day ? day.focus : 'Recovery'}</small>}</button>
      })}</div>
      <div className="planner-calendar-legend"><span><i className="calendar-dot workout" /> Scheduled</span><span><i className="calendar-dot recovery" /> Recovery day</span></div>
      <span className="sr-only">Today is weekday {todayIndex + 1} of the schedule</span>
    </div>
  )
}

function MuscleFocus({ exercises }) {
  const [side, setSide] = useState('front')
  const trained = new Set(exercises.flatMap((item) => [
    ...(item.exercise.primary_muscles || []),
    ...(item.exercise.secondary_muscles || []),
  ]).map(muscleKey).filter(Boolean))
  const shownGroups = side === 'front' ? ['chest', 'shoulders', 'biceps', 'triceps', 'legs', 'abs'] : ['back', 'shoulders', 'biceps', 'triceps', 'legs']

  return (
    <section className="panel planner-muscle-panel">
      <SectionHeading title="Muscle focus" detail={exercises.length ? 'Mapped from exercise catalog' : 'Rest day'} action={<div className="segmented-control planner-side-toggle"><button className={side === 'front' ? 'selected' : ''} onClick={() => setSide('front')}>Front</button><button className={side === 'back' ? 'selected' : ''} onClick={() => setSide('back')}>Back</button></div>} />
      <div className={`muscle-silhouette ${side}`} aria-label={`${side} muscle focus visualization`}>
        <span className="silhouette-head" />
        <span className={`silhouette-zone shoulders ${trained.has('shoulders') ? 'active' : ''}`} />
        <span className={`silhouette-zone arms-left ${trained.has('biceps') || trained.has('triceps') ? 'active' : ''}`} />
        <span className={`silhouette-zone arms-right ${trained.has('biceps') || trained.has('triceps') ? 'active' : ''}`} />
        <span className={`silhouette-zone torso ${trained.has(side === 'front' ? 'chest' : 'back') ? 'active' : ''}`} />
        <span className={`silhouette-zone abs ${trained.has('abs') ? 'active' : ''}`} />
        <span className={`silhouette-zone leg-left ${trained.has('legs') ? 'active' : ''}`} />
        <span className={`silhouette-zone leg-right ${trained.has('legs') ? 'active' : ''}`} />
      </div>
      <div className="muscle-legend">{MUSCLE_GROUPS.filter((group) => shownGroups.includes(group.key)).map((group) => <span key={group.key} className={trained.has(group.key) ? 'muscle-trained' : ''}><i style={{ '--muscle-color': group.color }} />{group.label}</span>)}</div>
      {!trained.size && <p className="planner-small-note">Muscle groups will appear when a training day is selected.</p>}
    </section>
  )
}

function editPayload(plan) {
  return {
    title: plan.title,
    days: plan.days.map((day) => ({
      day_index: day.day_index,
      focus: day.focus,
      exercises: day.exercises.map((item) => ({
        exercise_id: item.exercise.id,
        sets: item.sets,
        reps_min: item.reps_min,
        reps_max: item.reps_max,
        rest_seconds: item.rest_seconds,
      })),
    })),
  }
}

function estimateWorkout(exercises, weightKg) {
  const sets = exercises.reduce((total, item) => total + item.sets, 0)
  const repSeconds = exercises.reduce((total, item) => total + item.sets * ((item.reps_min + item.reps_max) / 2) * 3, 0)
  const restSeconds = exercises.reduce((total, item) => total + Math.max(0, item.sets - 1) * item.rest_seconds, 0)
  const durationMinutes = Math.round((repSeconds + restSeconds + exercises.length * 120) / 60)
  const calories = Number.isFinite(Number(weightKg)) && Number(weightKg) > 0
    ? Math.round(5 * Number(weightKg) * durationMinutes / 60)
    : null
  return { sets, durationMinutes, calories }
}

function buildPlanTip(profile, sessions, plan, selectedDay, recentSessions) {
  if (!profile) return { title: 'Save your profile to personalize training.', body: 'Workout plans use your saved goal, experience level, weekly frequency, and available equipment.' }
  if (!profile.available_equipment?.length) return { title: 'Add equipment preferences to your profile.', body: 'Plan generation can filter exercises to the equipment you have available.' }
  const latest = recentSessions[0]
  if (latest && Date.now() - new Date(latest.completed_at).getTime() < 36 * 60 * 60 * 1000) {
    return { title: 'Leave room for recovery after your last session.', body: `Your latest completed session was ${new Date(latest.completed_at).toLocaleDateString()}. Choose a scheduled recovery day if you still feel fatigued.` }
  }
  const comparable = sessions.filter((session) => session.completed_at && session.title === selectedDay?.focus && session.volume_kg > 0)
    .sort((first, second) => new Date(second.completed_at) - new Date(first.completed_at))
  if (comparable.length > 1) {
    const difference = Math.round(comparable[0].volume_kg - comparable[1].volume_kg)
    return { title: 'Use your previous session as a reference.', body: `Your last ${selectedDay.focus} session recorded ${Math.round(comparable[0].volume_kg).toLocaleString()} kg volume (${difference >= 0 ? '+' : ''}${difference} kg versus the prior recorded session). Repeat clean reps before increasing load.` }
  }
  if (recentSessions.length < profile.workouts_per_week) {
    return { title: 'Keep the weekly target manageable.', body: `${recentSessions.length} of ${profile.workouts_per_week} planned sessions are completed in the last 7 days. Schedule the next workout after a recovery day.` }
  }
  return { title: `${plan?.fitness_goal.replaceAll('_', ' ') || 'Training'} plan is ready.`, body: `This schedule uses your ${profile.experience_level} level, ${profile.workouts_per_week}-day goal, and saved equipment preferences. Progress gradually and take the listed recovery days.` }
}

function WorkoutPlannerPage({ onToast, onNavigate, onStartWorkout, user }) {
  const [plans, setPlans] = useState([])
  const [profile, setProfile] = useState(null)
  const [sessions, setSessions] = useState([])
  const [selectedPlanId, setSelectedPlanId] = useState(null)
  const [selectedDay, setSelectedDay] = useState((new Date().getDay() + 6) % 7)
  const [view, setView] = useState('week')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(null)
  const [catalog, setCatalog] = useState([])
  const [catalogError, setCatalogError] = useState('')
  const [catalogLoading, setCatalogLoading] = useState(false)
  const [mobileTab, setMobileTab] = useState('plan')

  useEffect(() => {
    let active = true
    setLoading(true)
    Promise.all([getWorkoutPlans(), getProfile(), getWorkoutSessions()])
      .then(([savedPlans, savedProfile, savedSessions]) => {
        if (!active) return
        setPlans(savedPlans)
        setProfile(savedProfile)
        setSessions(savedSessions)
        if (savedPlans.length) {
          setSelectedPlanId((current) => savedPlans.some((plan) => plan.id === current) ? current : savedPlans[0].id)
          const today = (new Date().getDay() + 6) % 7
          const firstPlan = savedPlans[0]
          setSelectedDay(firstPlan.days.some((day) => day.day_index === today) ? today : firstPlan.days[0]?.day_index ?? 0)
        }
        setError('')
      })
      .catch((requestError) => { if (active) setError(requestError.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [user.id, retry])

  const selectedPlan = plans.find((plan) => plan.id === selectedPlanId) || null
  const activeDay = selectedPlan?.days.find((day) => day.day_index === selectedDay) || null
  const activeExercises = activeDay?.exercises || []
  const scheduledDays = selectedPlan?.days.length || 0
  const recoveryDays = 7 - scheduledDays
  const weeklyDates = Array.from({ length: 7 }, (_, index) => {
    const today = new Date()
    const monday = new Date(today)
    monday.setDate(today.getDate() - ((today.getDay() + 6) % 7))
    monday.setHours(12, 0, 0, 0)
    monday.setDate(monday.getDate() + index)
    return monday
  })
  const todayIndex = (new Date().getDay() + 6) % 7
  const rangeStart = new Date()
  rangeStart.setHours(0, 0, 0, 0)
  rangeStart.setDate(rangeStart.getDate() - 6)
  const recentSessions = sessions.filter((session) => session.completed_at && new Date(session.completed_at) >= rangeStart)
    .sort((first, second) => new Date(second.completed_at) - new Date(first.completed_at))
  const completedThisWeek = sessions.filter((session) => session.completed_at && new Date(session.completed_at) >= rangeStart).length
  const completion = scheduledDays ? Math.min(100, Math.round(completedThisWeek / scheduledDays * 100)) : 0
  const estimated = estimateWorkout(activeExercises, profile?.weight_kg)
  const previousDaySession = sessions.find((session) => session.plan_id === selectedPlan?.id && session.title === activeDay?.focus && session.completed_at)
  const completedExerciseIds = new Set(previousDaySession?.exercises.filter((item) => item.sets.length).map((item) => item.exercise_id) || [])
  const trainedMuscles = new Set(activeExercises.flatMap((item) => [...item.exercise.primary_muscles, ...item.exercise.secondary_muscles]).map(muscleKey).filter(Boolean))
  const equipmentLabel = profile?.available_equipment?.length ? profile.available_equipment.join(' · ') : 'Not specified'
  const goalLabel = profile?.fitness_goal?.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()) || 'Not set'
  const tip = buildPlanTip(profile, sessions, selectedPlan, activeDay, recentSessions)
  const completedVolume = sessions.filter((session) => session.completed_at && new Date(session.completed_at) >= rangeStart)
    .reduce((total, session) => total + Number(session.volume_kg || 0), 0)

  const startEdit = async () => {
    if (!selectedPlan) return
    setCatalogLoading(true)
    setCatalogError('')
    try {
      const exercises = await searchExercises('', 100)
      setCatalog(exercises)
      setDraft(editPayload(selectedPlan))
      setEditing(true)
    } catch (requestError) {
      setCatalogError(requestError.message)
    } finally {
      setCatalogLoading(false)
    }
  }

  const saveEdit = async () => {
    if (!selectedPlan || !draft) return
    setBusy(true)
    setError('')
    try {
      const updated = await updateWorkoutPlan(selectedPlan.id, draft)
      setPlans((current) => current.map((plan) => plan.id === updated.id ? updated : plan))
      setDraft(null)
      setEditing(false)
      onToast('Plan changes saved')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const addDay = () => {
    if (!draft || draft.days.length >= 7 || !catalog.length) return
    const used = new Set(draft.days.map((day) => day.day_index))
    const dayIndex = Array.from({ length: 7 }, (_, index) => index).find((index) => !used.has(index))
    const candidate = catalog.find((exercise) => !draft.days.some((day) => day.exercises.some((item) => item.exercise_id === exercise.id))) || catalog[0]
    setDraft((current) => ({ ...current, days: [...current.days, { day_index: dayIndex, focus: 'Full body', exercises: [{ exercise_id: candidate.id, sets: 3, reps_min: 8, reps_max: 12, rest_seconds: 90 }] }] }))
  }

  const updateDay = (dayIndex, field, value) => setDraft((current) => ({ ...current, days: current.days.map((day) => day.day_index === dayIndex ? { ...day, [field]: value } : day) }))
  const updateExercise = (dayIndex, position, field, value) => setDraft((current) => ({
    ...current,
    days: current.days.map((day) => day.day_index !== dayIndex ? day : {
      ...day,
      exercises: day.exercises.map((item, index) => index !== position ? item : { ...item, [field]: field === 'exercise_id' ? value : Number(value) }),
    }),
  }))
  const addExercise = (dayIndex) => setDraft((current) => ({ ...current, days: current.days.map((day) => {
    if (day.day_index !== dayIndex) return day
    const exercise = catalog.find((entry) => !day.exercises.some((item) => item.exercise_id === entry.id))
    if (!exercise) return day
    return { ...day, exercises: [...day.exercises, { exercise_id: exercise.id, sets: 3, reps_min: 8, reps_max: 12, rest_seconds: 90 }] }
  }) }))
  const removeExercise = (dayIndex, position) => setDraft((current) => ({ ...current, days: current.days.map((day) => day.day_index === dayIndex ? { ...day, exercises: day.exercises.filter((_, index) => index !== position) } : day) }))
  const removeDay = (dayIndex) => setDraft((current) => ({ ...current, days: current.days.filter((day) => day.day_index !== dayIndex) }))

  const generatePlan = async (replaceCurrent = false) => {
    if (!profile) {
      setError('Save your profile before generating a plan.')
      onNavigate('profile')
      return
    }
    if (replaceCurrent && !window.confirm('Replace this saved plan with a newly generated plan? Completed workout history will be kept.')) return
    setBusy(true)
    setError('')
    try {
      const generated = await generateWorkoutPlan()
      let nextPlans = [generated, ...plans]
      if (replaceCurrent && selectedPlan) {
        await deleteWorkoutPlan(selectedPlan.id)
        nextPlans = nextPlans.filter((plan) => plan.id !== selectedPlan.id)
      }
      setPlans(nextPlans)
      setSelectedPlanId(generated.id)
      const today = (new Date().getDay() + 6) % 7
      setSelectedDay(generated.days.some((day) => day.day_index === today) ? today : generated.days[0]?.day_index ?? 0)
      onToast(replaceCurrent ? 'Plan replaced; workout history preserved' : 'New plan saved to your history')
    } catch (requestError) {
      setError(requestError.message)
      if (requestError.message.toLowerCase().includes('profile')) onNavigate('profile')
      try {
        setPlans(await getWorkoutPlans())
      } catch {
        setPlans((current) => current)
      }
    } finally {
      setBusy(false)
    }
  }

  const removeSelectedPlan = async () => {
    if (!selectedPlan || !window.confirm(`Delete “${selectedPlan.title}”? Completed workout sessions will remain in your history.`)) return
    setBusy(true)
    setError('')
    try {
      await deleteWorkoutPlan(selectedPlan.id)
      const remaining = plans.filter((plan) => plan.id !== selectedPlan.id)
      setPlans(remaining)
      setSelectedPlanId(remaining[0]?.id ?? null)
      setSelectedDay(remaining[0]?.days[0]?.day_index ?? 0)
      onToast('Plan deleted; workout history preserved')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const planOverview = () => document.getElementById('planner-overview')?.scrollIntoView({ behavior: 'smooth', block: 'center' })

  if (loading) return <div className="page-content"><section className="panel profile-loading">Loading your profile, plans, and workout history…</section></div>

  return (
    <div className="page-content workout-planner-page">
      <div className="planner-reference-mobile">
        <header className="planner-reference-status"><b>9:41</b><span><i /><i /><i /></span></header>
        <h1>Workout Planner</h1>
        <nav className="planner-reference-tabs" aria-label="Planner sections">
          <button className={mobileTab === 'plan' ? 'active' : ''} onClick={() => setMobileTab('plan')}>Plan</button>
          <button className={mobileTab === 'schedule' ? 'active' : ''} onClick={() => setMobileTab('schedule')}>Schedule</button>
          <button className={mobileTab === 'history' ? 'active' : ''} onClick={() => setMobileTab('history')}>History</button>
        </nav>

        {mobileTab === 'plan' && selectedPlan && (
          <>
            <section className="planner-reference-overview">
              <div><b>{scheduledDays} - Day Split</b><small>{goalLabel.replace(/\b\w/g, (letter) => letter.toUpperCase())}</small></div>
              <span className="planner-reference-overview-art"><Dumbbell size={62} strokeWidth={1.2} /></span>
              <p><span><CalendarDays size={12} /> {scheduledDays} Training Days</span><span><Activity size={12} /> {recoveryDays} Recovery Day</span></p>
              <div className="planner-reference-actions"><button onClick={() => void startEdit()}>Edit Plan</button><button onClick={() => void generatePlan(false)} disabled={busy}><Sparkles size={13} /> Regenerate (AI)</button></div>
            </section>
            <section className="planner-reference-split">
              <h2>Weekly Split</h2>
              {weeklyDates.map((date, index) => {
                const day = selectedPlan.days.find((item) => item.day_index === index)
                const muscles = day?.exercises.flatMap((item) => item.exercise.primary_muscles).filter((muscle, position, muscles) => muscles.indexOf(muscle) === position).slice(0, 3).join(' · ')
                return <button key={date.toISOString()} onClick={() => day && onStartWorkout(selectedPlan.id, day.day_index)}><b>{date.toLocaleDateString(undefined, { weekday: 'short' })}</b><span>{day ? muscles || day.focus : 'Recovery'}</span><ChevronRight size={15} /></button>
              })}
            </section>
          </>
        )}

        {mobileTab === 'plan' && !selectedPlan && <section className="planner-reference-empty"><Dumbbell size={24} /><b>No workout plan saved</b><p>Generate a profile-led plan to start your week.</p><button onClick={() => void generatePlan(false)} disabled={!profile || busy}>Generate plan</button></section>}

        {mobileTab === 'schedule' && <section className="planner-reference-schedule"><h2>Weekly Schedule</h2>{weeklyDates.map((date, index) => { const day = selectedPlan?.days.find((item) => item.day_index === index); return <button key={date.toISOString()} onClick={() => day && onStartWorkout(selectedPlan.id, day.day_index)}><span>{date.toLocaleDateString(undefined, { weekday: 'short' })}</span><b>{day?.focus || 'Recovery'}</b><small>{day ? `${day.exercises.length} exercises` : 'Rest and recover'}</small><ChevronRight size={15} /></button> })}</section>}

        {mobileTab === 'history' && <section className="planner-reference-history"><h2>Plan History</h2>{plans.length ? plans.map((plan) => <button key={plan.id} onClick={() => { setSelectedPlanId(plan.id); setSelectedDay(plan.days[0]?.day_index ?? 0); setMobileTab('plan') }}><span><b>{plan.title}</b><small>{new Date(plan.created_at).toLocaleDateString()} · {plan.fitness_goal.replaceAll('_', ' ')}</small></span><ChevronRight size={15} /></button>) : <p>No saved plans yet.</p>}</section>}
      </div>

      <div className="page-heading">
        <div><p className="eyebrow">YOUR PERFORMANCE</p><h1>Workout planner</h1><p className="page-description">A profile-led training plan, grounded in your saved exercise and session data.</p></div>
        <div className="planner-header-actions"><button className="button button-secondary" onClick={() => setRetry((value) => value + 1)}><RotateCw size={14} /> Refresh</button><button className="button button-primary" onClick={() => void generatePlan(false)} disabled={busy}><Sparkles size={15} /> {busy ? 'Working…' : selectedPlan ? 'Generate another' : 'Generate plan'}</button></div>
      </div>
      {error && <div className="profile-feedback profile-feedback-error" role="alert">{error}</div>}
      {catalogError && <div className="profile-feedback profile-feedback-error" role="alert">{catalogError}</div>}

      <section className="planner-profile-summary" aria-label="Saved training profile">
        <SummaryCard icon={Target} label="Fitness goal" value={goalLabel} detail="Saved profile" tone="lime" />
        <SummaryCard icon={Activity} label="Experience" value={profile?.experience_level ? profile.experience_level[0].toUpperCase() + profile.experience_level.slice(1) : 'Not set'} detail="Saved profile" tone="green" />
        <SummaryCard icon={CalendarDays} label="Training frequency" value={profile ? `${profile.workouts_per_week} days / week` : 'Not set'} detail="Weekly target" tone="violet" />
        <SummaryCard icon={Dumbbell} label="Available equipment" value={equipmentLabel} detail={profile?.available_equipment?.length ? 'Saved equipment preferences' : 'Not specified in profile'} tone="cyan" />
      </section>

      {!profile && <section className="panel planner-empty"><span className="recovery-icon"><Info size={17} /></span><div><h2>Complete your profile first</h2><p>Workout generation needs a saved goal, experience level, and training frequency.</p><button className="button button-secondary" onClick={() => onNavigate('profile')}>Open profile <ArrowRight size={14} /></button></div></section>}

      <div className="planner-hero-grid">
        <section className="planner-overview-card" id="planner-overview">
          <div className="planner-overview-art"><Dumbbell size={112} strokeWidth={1} /></div>
          <span className="planner-overline"><Sparkles size={14} /> YOUR SAVED PLAN</span>
          {selectedPlan ? <>
            <h2>{scheduledDays}-Day <span>Split</span></h2>
            <span className="planner-goal-tag">{goalLabel} · {selectedPlan.experience_level}</span>
            <p>{scheduledDays} training days and {recoveryDays} recovery days. Exercises come from the saved plan and local catalog; update your equipment preferences in Profile to filter future plans.</p>
            <div className="planner-overview-meta"><span><Dumbbell size={14} /> {selectedPlan.days.reduce((total, day) => total + day.exercises.length, 0)} planned exercises</span><span><CalendarDays size={14} /> {new Date(selectedPlan.created_at).toLocaleDateString()}</span></div>
            <div className="planner-overview-actions"><button className="button button-primary" onClick={() => onStartWorkout(selectedPlan.id, activeDay?.day_index ?? selectedDay)} disabled={!activeDay}><Dumbbell size={15} /> Start Today’s Workout</button><button className="button button-secondary" onClick={planOverview}>Plan Overview</button></div>
          </> : <>
            <h2>Build your <span>first split</span></h2>
            <p>Generate a plan from your saved profile and eligible exercises in the local catalog. No plan is created until you choose Generate plan.</p>
            <div className="planner-overview-actions"><button className="button button-primary" onClick={() => void generatePlan(false)} disabled={busy || !profile}><Sparkles size={15} /> Generate plan</button><button className="button button-secondary" onClick={() => onNavigate('profile')}>Review profile</button></div>
          </>}
        </section>

        <section className="panel planner-schedule-panel" id="planner-schedule">
          <SectionHeading title="Weekly schedule" detail={selectedPlan ? `${scheduledDays} workouts · ${recoveryDays} recovery days` : 'Generate a plan to fill your week'} action={<div className="segmented-control planner-view-toggle"><button className={view === 'week' ? 'selected' : ''} onClick={() => setView('week')}>Week</button><button className={view === 'calendar' ? 'selected' : ''} onClick={() => setView('calendar')}>Calendar</button></div>} />
          {view === 'week' ? <div className="planner-week-grid">{weeklyDates.map((date, index) => <PlanDayCard key={date.toISOString()} day={selectedPlan?.days.find((item) => item.day_index === index)} date={date} isToday={index === todayIndex} selected={selectedDay === index} onClick={() => setSelectedDay(index)} />)}</div> : <CalendarView plan={selectedPlan} selectedDay={selectedDay} todayIndex={todayIndex} onSelectDay={setSelectedDay} />}
        </section>
      </div>

      <div className="planner-workout-grid">
        <section className="panel planner-today-panel">
          <SectionHeading title={activeDay?.focus || 'Recovery day'} detail={activeDay ? `${activeExercises.length} exercises · ${new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}` : 'No workout scheduled for this day'} action={selectedPlan && <span className="planner-status-pill"><i /> {activeDay ? 'SCHEDULED' : 'RECOVERY'}</span>} />
          {activeDay ? <>
            <div className="planner-today-progress"><div><span>Exercises completed in last saved session</span><b>{completedExerciseIds.size} / {activeExercises.length}</b></div><div className="target-progress"><span style={{ width: `${activeExercises.length ? completedExerciseIds.size / activeExercises.length * 100 : 0}%` }} /></div></div>
            <div className="planner-exercise-list">{activeExercises.map((item) => <article className="planner-exercise-row" key={item.position}>
              <span className={`planner-exercise-illustration ${completedExerciseIds.has(item.exercise.id) ? 'exercise-logged' : ''}`}>{completedExerciseIds.has(item.exercise.id) ? <Check size={18} /> : <Dumbbell size={18} />}</span>
              <div className="planner-exercise-copy"><b>{item.exercise.name}</b><span>{item.exercise.primary_muscles.join(' · ') || 'Muscle target not listed'}</span><div className="planner-muscle-tags">{item.exercise.primary_muscles.slice(0, 2).map((muscle) => <small key={muscle}>{muscle}</small>)}</div></div>
              <div className="planner-prescription"><b>{item.sets} × {item.reps_min}–{item.reps_max}</b><span>Rest {item.rest_seconds}s</span></div>
              <span className={`planner-exercise-check ${completedExerciseIds.has(item.exercise.id) ? 'is-complete' : ''}`} aria-label={completedExerciseIds.has(item.exercise.id) ? 'Completed in saved session' : 'Not completed'}>{completedExerciseIds.has(item.exercise.id) && <Check size={14} />}</span>
            </article>)}</div>
            <div className="planner-today-footer"><span><Info size={14} /> Log set details and completion in Workout Tracker.</span><button className="button button-primary" onClick={() => onStartWorkout(selectedPlan.id, activeDay.day_index)}><Dumbbell size={15} /> Start workout</button></div>
          </> : <div className="planner-rest-state"><span><Activity size={21} /></span><b>Recovery day</b><p>Use this day to rest or choose another scheduled day from the weekly calendar.</p></div>}
        </section>

        <div className="planner-side-stack">
          <MuscleFocus exercises={activeExercises} />
          <section className="panel planner-session-panel">
            <SectionHeading title="Session information" detail="Estimates are not measurements" />
            <div className="planner-session-stat"><span><Clock3 size={15} /> Estimated duration</span><b>{estimated.durationMinutes ? `~${estimated.durationMinutes} min` : '--'}</b></div>
            <div className="planner-session-stat"><span><Flame size={15} /> Estimated burn</span><b>{estimated.calories === null ? 'Unavailable' : `~${estimated.calories} kcal`}</b></div>
            <div className="planner-session-stat"><span><Dumbbell size={15} /> Planned exercises</span><b>{activeExercises.length || 0}</b></div>
            <div className="planner-session-stat"><span><Weight size={15} /> Last saved volume</span><b>{previousDaySession?.volume_kg ? `${Math.round(previousDaySession.volume_kg).toLocaleString()} kg` : 'No record'}</b></div>
            <small className="planner-estimate-note">Duration and calorie burn are estimates based on planned sets, rests, and profile weight.</small>
          </section>
        </div>
      </div>

      <div className="planner-bottom-grid">
        <section className="panel planner-management-panel">
          <SectionHeading title="Plan management" detail={plans.length ? `${plans.length} saved plan${plans.length === 1 ? '' : 's'}` : 'No saved plans'} />
          <div className="planner-management-actions">
            <button onClick={() => void startEdit()} disabled={!selectedPlan || busy || catalogLoading}><Settings2 size={16} /><span><b>Edit plan</b><small>{catalogLoading ? 'Loading exercise catalog…' : 'Days, exercises, sets, reps, and rest'}</small></span><ChevronRight size={15} /></button>
            <button onClick={() => void generatePlan(false)} disabled={!profile || busy}><Sparkles size={16} /><span><b>Generate another plan</b><small>Saves separately and keeps existing plans</small></span><ChevronRight size={15} /></button>
            <button onClick={() => void generatePlan(true)} disabled={!profile || !selectedPlan || busy}><RotateCw size={16} /><span><b>Replace selected plan</b><small>Confirmation required; sessions are kept</small></span><ChevronRight size={15} /></button>
            <button onClick={() => void removeSelectedPlan()} disabled={!selectedPlan || busy} className="planner-delete-action"><Trash2 size={16} /><span><b>Delete selected plan</b><small>Completed workout history remains</small></span><ChevronRight size={15} /></button>
          </div>
          <div className="planner-history-block"><SectionHeading title="Plan history" detail="Select a saved plan" />{plans.length ? plans.map((plan) => <button key={plan.id} className={`planner-history-row ${plan.id === selectedPlanId ? 'selected' : ''}`} onClick={() => { setSelectedPlanId(plan.id); setSelectedDay(plan.days[0]?.day_index ?? 0); setEditing(false) }}><span><b>{plan.title}</b><small>{new Date(plan.created_at).toLocaleDateString()} · {plan.fitness_goal.replaceAll('_', ' ')}</small></span><ArrowRight size={15} /></button>) : <div className="planner-small-note">Generated plans will be saved here.</div>}</div>
        </section>

        <section className="planner-progress-card">
          <div className="planner-insight-heading"><span><BarChart3 size={17} /></span><b>Weekly progress</b></div>
          <div className="planner-progress-numbers"><strong>{completedThisWeek} <small>/ {scheduledDays || '--'} workouts</small></strong><b>{completion}%</b></div>
          <div className="planner-progress-track"><span style={{ width: `${completion}%` }} /></div>
          <div className="planner-progress-meta"><span>{scheduledDays} scheduled from your plan</span><span>{completedVolume ? `${Math.round(completedVolume).toLocaleString()} kg logged volume` : 'No volume records this week'}</span></div>
          <div className="planner-progress-history">{weeklyDates.map((date) => {
            const daySessions = recentSessions.filter((session) => new Date(session.completed_at).toDateString() === date.toDateString())
            return <span key={date.toISOString()} title={`${date.toLocaleDateString()}: ${daySessions.length} completed sessions`} className={daySessions.length ? 'completed' : ''}><i />{date.toLocaleDateString(undefined, { weekday: 'narrow' })}</span>
          })}</div>
        </section>

        <section className="planner-tip-card">
          <div className="planner-insight-heading"><span><Sparkles size={18} /></span><b>Training tip</b><small>PROFILE + HISTORY</small></div>
          <h3>{tip.title}</h3>
          <p>{tip.body}</p>
          <div className="planner-tip-source"><span><span /> {sessions.length ? 'Based on saved workout records' : 'Based on saved profile only'}</span><button onClick={() => onNavigate('progress')}>View progress <ArrowRight size={14} /></button></div>
        </section>
      </div>

      {editing && draft && <div className="planner-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setEditing(false) }}>
        <section className="planner-editor-modal" role="dialog" aria-modal="true" aria-labelledby="plan-editor-title">
          <div className="planner-editor-header"><div><p className="eyebrow">PLAN MANAGEMENT</p><h2 id="plan-editor-title">Edit workout plan</h2></div><button className="icon-button" aria-label="Close plan editor" onClick={() => setEditing(false)} disabled={busy}><X size={18} /></button></div>
          <label className="planner-editor-title">PLAN NAME<input value={draft.title} maxLength={120} onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))} /></label>
          <div className="planner-editor-days">{draft.days.map((day) => <article className="planner-editor-day" key={day.day_index}>
            <header><span>DAY {day.day_index + 1}</span><label>FOCUS<input value={day.focus} maxLength={80} onChange={(event) => updateDay(day.day_index, 'focus', event.target.value)} /></label><button className="icon-button subtle-button" aria-label={`Remove ${day.focus}`} disabled={draft.days.length <= 1} onClick={() => removeDay(day.day_index)}><Trash2 size={15} /></button></header>
            {day.exercises.map((item, position) => {
              const currentExercise = catalog.find((exercise) => exercise.id === item.exercise_id)
              return <div className="planner-editor-exercise" key={`${day.day_index}-${position}`}>
                <label className="editor-exercise-select"><span>EXERCISE</span><select value={item.exercise_id} onChange={(event) => updateExercise(day.day_index, position, 'exercise_id', event.target.value)}><option value={item.exercise_id}>{currentExercise?.name || item.exercise_id.replaceAll('_', ' ')}</option>{catalog.filter((exercise) => exercise.id !== item.exercise_id && !day.exercises.some((other, index) => index !== position && other.exercise_id === exercise.id)).map((exercise) => <option value={exercise.id} key={exercise.id}>{exercise.name}</option>)}</select></label>
                <label><span>SETS</span><input type="number" min="1" max="12" value={item.sets} onChange={(event) => updateExercise(day.day_index, position, 'sets', event.target.value)} /></label>
                <label><span>REPS MIN</span><input type="number" min="1" max="100" value={item.reps_min} onChange={(event) => updateExercise(day.day_index, position, 'reps_min', event.target.value)} /></label>
                <label><span>REPS MAX</span><input type="number" min="1" max="100" value={item.reps_max} onChange={(event) => updateExercise(day.day_index, position, 'reps_max', event.target.value)} /></label>
                <label><span>REST SEC</span><input type="number" min="0" max="900" value={item.rest_seconds} onChange={(event) => updateExercise(day.day_index, position, 'rest_seconds', event.target.value)} /></label>
                <button className="icon-button subtle-button" aria-label={`Remove ${currentExercise?.name || 'exercise'}`} disabled={day.exercises.length <= 1} onClick={() => removeExercise(day.day_index, position)}><Trash2 size={15} /></button>
              </div>
            })}
            <button className="planner-add-exercise" onClick={() => addExercise(day.day_index)} disabled={catalogLoading || !catalog.length}><Plus size={14} /> Add exercise</button>
          </article>)}</div>
          <div className="planner-editor-footer"><button className="button button-quiet" onClick={() => setEditing(false)} disabled={busy}>Cancel</button><button className="button button-secondary" onClick={addDay} disabled={draft.days.length >= 7 || !catalog.length}><Plus size={14} /> Add workout day</button><button className="button button-primary" onClick={() => void saveEdit()} disabled={busy || !draft.title.trim()}><Save size={14} /> {busy ? 'Saving…' : 'Save plan'}</button></div>
        </section>
      </div>}
    </div>
  )
}

export default WorkoutPlannerPage
