import { useEffect, useRef, useState } from 'react'
import {
  Activity, ArrowDownRight, ArrowRight, ArrowUpRight, Award, BarChart3, Bell,
  Bookmark, CalendarDays, Camera, Check, CheckCircle2, ChevronDown, ChevronRight,
  Dumbbell, Flame, HeartPulse, Home, Info,
  LayoutDashboard, LogOut, Menu, MoreHorizontal, Pause, Play, Plus, Search,
  Settings, ShieldCheck, Sparkles, StopCircle, Target, TrendingUp, Utensils,
  Video, Weight, X,
} from 'lucide-react'
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import {
  PREVIEW_FOOD_LOGS, PREVIEW_FOODS, PREVIEW_MONTH, PREVIEW_PROFILE,
  PREVIEW_PROGRESS, PREVIEW_RECOMMENDATIONS, PREVIEW_WEEK, PREVIEW_WEIGHT_HISTORY,
} from './data/preview-data.js'
import AuthGate from './auth/AuthGate.jsx'
import { addFoodLog, clearFoodLogs, deleteFoodLog, getNutritionSummary, searchFoods, updateFoodLog } from './auth/nutrition-client.js'
import { getProfile, saveProfile } from './auth/profile-client.js'
import { getProgressSummary, getRecommendations, saveWeightEntry } from './auth/progress-client.js'
import { generateWorkoutPlan, getWorkoutPlans } from './auth/workout-client.js'
import DashboardPage from './dashboard/DashboardPage.jsx'
import ProgressPage from './dashboard/ProgressPage.jsx'
import NutritionTrackerPage from './nutrition/NutritionPage.jsx'
import { calculateBmi, getLatestWeight } from './dashboard/dashboard-data.js'
import SquatDetectionPage from './workouts/SquatDetectionPage.jsx'
import WorkoutPlannerPage from './workouts/WorkoutPlannerPage.jsx'
import WorkoutTrackingPage from './workouts/WorkoutTrackingPage.jsx'
import { updateAccount } from './auth/auth-client.js'

const NAV_ITEMS = [
  { section: 'WORKSPACE', items: [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'profile', label: 'My profile', icon: Home },
    { id: 'planner', label: 'Workout planner', icon: CalendarDays },
    { id: 'tracking', label: 'Workout tracking', icon: Dumbbell },
    { id: 'nutrition', label: 'Nutrition', icon: Utensils },
  ] },
  { section: 'INSIGHTS', items: [
    { id: 'progress', label: 'Progress', icon: BarChart3 },
    { id: 'recommendations', label: 'AI recommendations', icon: Sparkles },
    { id: 'squat', label: 'Live squat detection', icon: Video },
  ] },
]

const PAGE_META = {
  dashboard: ['Dashboard', 'Your training, nutrition and recovery at a glance.'],
  profile: ['My profile', 'Your goals and training preferences.'],
  planner: ['Workout planner', 'A training week built around your focus.'],
  tracking: ['Workout tracking', 'Log the work. See the strength add up.'],
  nutrition: ['Nutrition', 'A clearer view of what is on your plate.'],
  progress: ['Progress', 'The trend matters more than a single day.'],
  recommendations: ['AI recommendations', 'Patterns from your preview activity.'],
  squat: ['Live squat detection', 'Camera preview and analysis workspace.'],
  settings: ['Settings', 'Manage your FitTrack preferences.'],
}

function calculatePreviewIntake(logs) {
  return logs.reduce((sum, entry) => {
    const food = PREVIEW_FOODS.find((item) => item.id === entry.foodId)
    if (!food) return sum
    const factor = entry.grams / food.serving
    return { calories: sum.calories + food.calories * factor, protein: sum.protein + food.protein * factor, carbs: sum.carbs + food.carbs * factor, fats: sum.fats + food.fats * factor }
  }, { calories: 0, protein: 0, carbs: 0, fats: 0 })
}

function getAccountName(user) {
  return user.display_name?.trim() || user.email.split('@')[0]
}

function getAccountInitials(user) {
  return getAccountName(user).split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return <div className="chart-tooltip"><span>{label}</span>{payload.map((item) => <strong key={item.dataKey} style={{ color: item.color }}>{item.name}: {item.value}</strong>)}</div>
}

function PreviewBanner({ user }) {
  return (
    <div className="preview-banner account-status-banner">
      <span className="preview-dot" />
      <span><strong>Signed in as {user.email}</strong><i>Your account data is synced and private.</i></span>
      <span className="preview-banner-tag">ACCOUNT</span>
    </div>
  )
}

function Sidebar({ activePage, onNavigate, mobileOpen, onClose, onToast, user, onLogout }) {
  return (
    <>
      {mobileOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={onClose} />}
      <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
        <div className="brand-row">
          <div className="brand-mark"><Activity size={20} strokeWidth={2.7} /></div>
          <div className="brand-name">fittrack<span>AI</span><small>PERSONAL PERFORMANCE</small></div>
          <button className="icon-button sidebar-close" aria-label="Close menu" onClick={onClose}><X size={18} /></button>
        </div>

        <button className="workspace-switcher" onClick={() => onToast('Personal workspace selected')}>
          <span className="workspace-avatar">{getAccountInitials(user)}</span>
          <span className="workspace-copy"><b>Personal space</b><small>Signed-in account</small></span>
          <ChevronDown size={15} />
        </button>

        <nav className="side-nav" aria-label="Main navigation">
          {NAV_ITEMS.map((group) => (
            <div className="nav-group" key={group.section}>
              <p className="nav-label">{group.section}</p>
              {group.items.map(({ id, label, icon: Icon }) => (
                <button key={id} className={`nav-item ${activePage === id ? 'nav-item-active' : ''}`} onClick={() => onNavigate(id)}>
                  <Icon size={17} strokeWidth={1.8} /><span>{label}</span>
                  {id === 'squat' && <span className="live-dot" />}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="coach-card">
            <div className="coach-icon"><Sparkles size={16} /></div>
            <p>Your next step</p>
            <strong>Build a routine that sticks.</strong>
            <button onClick={() => onNavigate('recommendations')}>See your insights <ArrowRight size={14} /></button>
            <span className="coach-spark coach-spark-one" /><span className="coach-spark coach-spark-two" />
          </div>
          <button className={`nav-item ${activePage === 'settings' ? 'nav-item-active' : ''}`} onClick={() => onNavigate('settings')}><Settings size={17} /><span>Settings</span></button>
          <div className="sidebar-account">
            <div className="account-avatar">{getAccountInitials(user)}</div>
            <div className="account-copy"><b>{getAccountName(user)}</b><small>{user.email}</small></div>
            <button className="icon-button account-logout" aria-label="Logout" title="Logout" onClick={() => { void onLogout().catch(() => onToast('Could not reach the server. You are still signed in.')) }}><LogOut size={16} /></button>
          </div>
        </div>
      </aside>
    </>
  )
}

function Topbar({ page, onMenu, onSearch, onNavigate, toast, user }) {
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  return (
    <header className="topbar">
      <button className="icon-button mobile-menu" onClick={onMenu} aria-label="Open navigation"><Menu size={20} /></button>
      <div className="breadcrumb"><span>FitTrack</span><ChevronRight size={14} /><b>{PAGE_META[page][0]}</b></div>
      <div className="topbar-actions">
        <span className="today-label"><span className="today-mark" /> {new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).toUpperCase()}</span>
        <button className="icon-button search-trigger" onClick={onSearch} aria-label="Search"><Search size={18} /></button>
        <div className="notification-wrap">
          <button className={`icon-button ${notificationsOpen ? 'icon-button-selected' : ''}`} onClick={() => setNotificationsOpen((value) => !value)} aria-label="Notifications"><Bell size={18} /><span className="notification-dot" /></button>
          {notificationsOpen && <div className="notification-popover"><div className="popover-heading"><b>Notifications</b><span>ACCOUNT</span></div><p><Sparkles size={15} /> Your weekly training summary is ready.</p><p><CheckCircle2 size={15} /> Four sessions completed this week.</p></div>}
        </div>
        <button className="topbar-avatar" onClick={() => onNavigate('profile')} aria-label="Open profile">{getAccountInitials(user)}</button>
      </div>
      {toast && <div className="toast-message"><Check size={14} />{toast}</div>}
    </header>
  )
}

function PageHeading({ eyebrow = 'YOUR PERFORMANCE', title, description, action }) {
  return (
    <div className="page-heading">
      <div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p className="page-description">{description}</p></div>
      {action && <div className="heading-action">{action}</div>}
    </div>
  )
}

function SectionHeading({ title, detail, action }) {
  return <div className="section-heading"><div><h2>{title}</h2>{detail && <span>{detail}</span>}</div>{action}</div>
}

function ProgressRing({ value, size = 58, stroke = 5, color = 'var(--lime)' }) {
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  return <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="progress-ring"><circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#2c3233" strokeWidth={stroke} /><circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={color} strokeWidth={stroke} strokeDasharray={circumference} strokeDashoffset={circumference * (1 - Math.min(value, 100) / 100)} strokeLinecap="round" transform={`rotate(-90 ${size / 2} ${size / 2})`} /><text x="50%" y="50%" dominantBaseline="central" textAnchor="middle">{value}%</text></svg>
}

function MetricCard({ icon: Icon, label, value, unit, delta, trend = 'up', color, progress, target, onToast }) {
  return (
    <article className="metric-card">
      <div className="metric-top"><span className={`metric-icon ${color}`}><Icon size={17} /></span><button className="icon-button subtle-button" aria-label={`${label} details`} title="Preview metric" onClick={() => onToast(`${label} is an illustrative preview value.`)}><MoreHorizontal size={17} /></button></div>
      <p className="metric-label">{label}</p>
      <div className="metric-value-row"><strong>{value}</strong><span>{unit}</span></div>
      <div className="metric-bottom">
        {progress !== undefined ? <><div className="metric-progress"><span style={{ width: `${progress}%`, background: `var(--${color})` }} /></div><small>{target}</small></> : <><span className={`metric-delta ${trend}`}><ArrowUpRight size={13} />{delta}</span><small>vs. last week</small></>}
      </div>
    </article>
  )
}

function DashboardPreviewPage({ onNavigate, range, setRange, onToast, displayName }) {
  const intake = calculatePreviewIntake(PREVIEW_FOOD_LOGS)
  const calorieEaten = Math.round(intake.calories)
  const proteinEaten = Math.round(intake.protein)
  return (
    <div className="page-content dashboard-page">
      <div className="welcome-row">
        <div><p className="eyebrow"><span className="sunrise">✦</span> MONDAY, JULY 27, 2026</p><h1>Good morning, {displayName}<span className="welcome-period">.</span></h1><p className="welcome-subtitle">Small, steady wins make a strong week.</p></div>
        <button className="button button-primary" onClick={() => onNavigate('tracking')}><Play size={16} fill="currentColor" /> Start a workout</button>
      </div>

      <div className="metric-grid">
        <MetricCard icon={Weight} label="Current weight" value={PREVIEW_PROFILE.weightKg} unit="kg" delta="0.6 kg" trend="down" color="lime" onToast={onToast} />
        <MetricCard icon={HeartPulse} label="Body mass index" value={PREVIEW_PROFILE.bmi} unit="BMI" delta="0.3" trend="down" color="cyan" onToast={onToast} />
        <MetricCard icon={Flame} label="Calories today" value={calorieEaten.toLocaleString()} unit="kcal" color="orange" progress={Math.round(calorieEaten / PREVIEW_PROFILE.calorieTarget * 100)} target={`of ${PREVIEW_PROFILE.calorieTarget.toLocaleString()} kcal target`} onToast={onToast} />
        <MetricCard icon={Target} label="Protein today" value={proteinEaten} unit="g" color="violet" progress={Math.round(proteinEaten / PREVIEW_PROFILE.proteinTarget * 100)} target={`of ${PREVIEW_PROFILE.proteinTarget} g target`} onToast={onToast} />
      </div>

      <div className="dashboard-grid dashboard-grid-main">
        <section className="panel nutrition-chart-panel">
          <SectionHeading title="Nutrition overview" detail="Your daily intake, at a glance" action={<div className="segmented-control"><button className={range === 'Week' ? 'selected' : ''} onClick={() => setRange('Week')}>Week</button><button className={range === 'Month' ? 'selected' : ''} onClick={() => setRange('Month')}>Month</button></div>} />
          <div className="chart-legend"><span><i className="legend-square legend-calories" /> Calories <b>kcal</b></span><span><i className="legend-square legend-protein" /> Protein <b>g</b></span></div>
          <div className="chart-wrap chart-wrap-tall">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={range === 'Week' ? PREVIEW_WEEK : PREVIEW_MONTH} margin={{ top: 10, right: 4, left: -18, bottom: 0 }} barGap={5}>
                <CartesianGrid vertical={false} stroke="#262c2e" strokeDasharray="3 4" />
                <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#858e8f', fontSize: 11 }} dy={10} />
                <YAxis yAxisId="calories" axisLine={false} tickLine={false} tick={{ fill: '#657071', fontSize: 10 }} ticks={[0, 600, 1200, 1800, 2400]} />
                <YAxis yAxisId="protein" orientation="right" hide domain={[0, 200]} />
                <Tooltip content={<ChartTooltip />} cursor={{ fill: '#202627' }} />
                <Bar yAxisId="calories" dataKey="calories" name="Calories" fill="#b9f269" radius={[4, 4, 0, 0]} maxBarSize={18} />
                <Bar yAxisId="protein" dataKey="protein" name="Protein" fill="#a08bf6" radius={[4, 4, 0, 0]} maxBarSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="chart-footnote"><Info size={13} /> Sunday is still ahead. Values shown are preview fixtures.</div>
        </section>

        <section className="panel weekly-panel">
          <SectionHeading title="This week" detail="Your consistency is adding up" action={<button className="icon-button subtle-button" aria-label="Weekly summary" onClick={() => onNavigate('progress')}><MoreHorizontal size={18} /></button>} />
          <div className="week-summary"><div><strong>4<span>/5</span></strong><small>workouts complete</small></div><div className="week-ring"><ProgressRing value={80} size={74} stroke={6} /><span>WEEKLY<br />GOAL</span></div></div>
          <div className="week-days">
            {PREVIEW_WEEK.map((day) => <div key={day.day} className={`week-day ${day.workout ? 'week-day-done' : ''} ${day.day === 'Sun' ? 'week-day-today' : ''}`}><span>{day.day.slice(0, 1)}</span><i>{day.workout ? <Check size={13} /> : day.day === 'Sun' ? <span className="day-today-dot" /> : null}</i></div>)}
          </div>
          <div className="weekly-divider" />
          <div className="next-session"><span className="session-art"><Dumbbell size={18} /></span><div><small>NEXT UP · TUESDAY</small><b>Lower body strength</b></div><button className="round-arrow" aria-label="Open workout planner" onClick={() => onNavigate('planner')}><ArrowRight size={16} /></button></div>
        </section>
      </div>

      <div className="dashboard-grid dashboard-grid-bottom">
        <section className="panel activity-panel">
          <SectionHeading title="Recent activity" detail="Your last few sessions" action={<button className="text-button" onClick={() => onNavigate('tracking')}>View all <ArrowRight size={14} /></button>} />
          <div className="activity-list">
            <ActivityRow initials="UP" title="Upper body strength" date="Today · 8:42 AM" detail="6 exercises · 42 min" metric="4,820 kg" tone="lime" />
            <ActivityRow initials="CR" title="Easy recovery ride" date="Saturday · 10:15 AM" detail="Cycling · 32 min" metric="8.4 km" tone="cyan" />
            <ActivityRow initials="LB" title="Lower body strength" date="Thursday · 6:20 PM" detail="5 exercises · 48 min" metric="6,240 kg" tone="violet" />
          </div>
        </section>
        <section className="insight-panel">
          <div className="insight-heading"><span className="insight-spark"><Sparkles size={17} /></span><span>FITTRACK INSIGHT</span><span className="insight-preview">PREVIEW</span></div>
          <h2>Strong week, steady pace.</h2>
          <p>You’ve completed four workouts so far. A little more recovery between hard sessions can help keep that momentum feeling good.</p>
          <div className="insight-bottom"><span><span className="insight-dot" /> Based on preview activity</span><button onClick={() => onNavigate('recommendations')}>Explore insights <ArrowRight size={14} /></button></div>
          <div className="insight-lines" />
        </section>
      </div>
      <div className="dashboard-footer"><span>PREVIEW VALUES · NOT CONNECTED TO A USER ACCOUNT</span><button onClick={() => onNavigate('profile')}>Update profile <ArrowRight size={13} /></button></div>
    </div>
  )
}

function ActivityRow({ initials, title, date, detail, metric, tone }) {
  return <div className="activity-row"><div className={`activity-avatar ${tone}`}>{initials}</div><div className="activity-copy"><b>{title}</b><span>{date}</span></div><div className="activity-detail"><span>{detail}</span><b>{metric}</b></div><ChevronRight size={16} className="activity-chevron" /></div>
}

function PlannerPreviewPage({ onToast, onNavigate }) {
  const [plans, setPlans] = useState([])
  const [selectedPlanId, setSelectedPlanId] = useState(null)
  const [selectedDay, setSelectedDay] = useState(0)
  const [expandedExercise, setExpandedExercise] = useState(null)
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState('')
  const [profileReady, setProfileReady] = useState(true)

  useEffect(() => {
    let active = true
    getWorkoutPlans()
      .then((savedPlans) => {
        if (!active) return
        setPlans(savedPlans)
        if (savedPlans.length) setSelectedPlanId(savedPlans[0].id)
      })
      .catch((requestError) => { if (active) setError(requestError.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const selectedPlan = plans.find((plan) => plan.id === selectedPlanId) || null
  const activeDay = selectedPlan?.days.find((day) => day.day_index === selectedDay) || selectedPlan?.days[0]
  const weekStart = new Date()
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7))
  const schedule = (selectedPlan?.days || []).map((day) => {
    const date = new Date(weekStart)
    date.setDate(weekStart.getDate() + day.day_index)
    return {
      ...day,
      shortDay: date.toLocaleDateString(undefined, { weekday: 'short' }).toUpperCase(),
      dateLabel: date.toLocaleDateString(undefined, { day: '2-digit' }),
    }
  })
  const goalLabel = selectedPlan?.fitness_goal.replaceAll('_', ' ')

  const createPlan = async () => {
    setGenerating(true)
    setError('')
    setProfileReady(true)
    try {
      const newPlan = await generateWorkoutPlan()
      setPlans((current) => [newPlan, ...current])
      setSelectedPlanId(newPlan.id)
      setSelectedDay(0)
      onToast('Workout plan saved to your account')
    } catch (requestError) {
      setError(requestError.message)
      if (requestError.message.toLowerCase().includes('profile')) setProfileReady(false)
    } finally {
      setGenerating(false)
    }
  }

  return (
    <div className="page-content">
      <PageHeading title="Workout planner" description="A weekly plan generated from your saved profile and the exercise catalog." action={<button className="button button-primary" onClick={createPlan} disabled={generating}><Sparkles size={15} /> {generating ? 'Generating…' : 'Generate plan'}</button>} />
      {error && <div className="profile-feedback profile-feedback-error" role="alert">{error}{!profileReady && <button className="text-button" onClick={() => onNavigate('profile')}>Complete profile <ArrowRight size={13} /></button>}</div>}
      {loading ? <section className="panel profile-loading">Loading your saved plans…</section> : plans.length === 0 ? (
        <section className="panel planner-empty"><span className="recovery-icon"><Dumbbell size={17} /></span><div><h2>No workout plan saved</h2><p>Generate a plan from your saved profile and the local exercise catalog.</p><small>Plans use your saved profile; no plan is created until you choose Generate plan.</small></div></section>
      ) : selectedPlan && (
        <>
          <div className="planner-toolbar panel"><div className="week-picker"><span className="week-picker-chevron" aria-hidden="true"><ChevronRight size={16} /></span><b>This week</b><span className="plan-preview-tag"><span /> SAVED PLAN</span></div><div className="planner-focus"><span>PROFILE GOAL</span><span className="planner-goal-label">{goalLabel}</span><select aria-label="Saved workout plan" value={selectedPlanId} onChange={(event) => { setSelectedPlanId(Number(event.target.value)); setSelectedDay(0) }}>{plans.map((plan) => <option value={plan.id} key={plan.id}>{plan.title} · {new Date(plan.created_at).toLocaleDateString()}</option>)}</select></div></div>
          <section className="panel planner-week-panel"><SectionHeading title="Your training week" detail={`${selectedPlan.days.length} scheduled sessions · ${7 - selectedPlan.days.length} recovery days`} action={<span className="plan-preview-tag"><span /> FROM YOUR PROFILE</span>} />
            <div className="week-plan-grid">{schedule.map((day) => <button key={day.id} onClick={() => { setSelectedDay(day.day_index); setExpandedExercise(null) }} className={`week-plan-day ${selectedDay === day.day_index ? 'week-plan-selected' : ''}`}><span className="plan-day-name">{day.shortDay}</span><b className="plan-date">{day.dateLabel}</b><span className="plan-day-status"><Dumbbell size={13} /></span><strong>{day.focus}</strong><small>{day.exercises.length} exercises</small></button>)}</div>
          </section>
          <div className="planner-detail-grid">
            <section className="panel selected-workout-panel"><SectionHeading title={activeDay?.focus || 'Workout'} detail={`${activeDay?.exercises.length || 0} exercises · Saved ${new Date(selectedPlan.created_at).toLocaleDateString()}`} action={<span className="level-pill lime">{selectedPlan.experience_level}</span>} />
              <div className="exercise-plan-list">{activeDay?.exercises.map((item) => <div className="exercise-plan-item" key={item.position}><div className="exercise-plan-row"><span className="exercise-index">{String(item.position + 1).padStart(2, '0')}</span><div className="exercise-main"><b>{item.exercise.name}</b><span>{item.exercise.primary_muscles.join(' · ') || 'Target muscles not listed'}</span></div><div className="exercise-prescription"><b>{item.sets} × {item.reps_min}–{item.reps_max}</b><span>Rest {item.rest_seconds} sec</span></div><button className="icon-button subtle-button" aria-label={`${expandedExercise === item.position ? 'Hide' : 'Show'} instructions for ${item.exercise.name}`} aria-expanded={expandedExercise === item.position} onClick={() => setExpandedExercise((current) => current === item.position ? null : item.position)}><Info size={16} /></button></div>{expandedExercise === item.position && <ol className="exercise-instructions">{item.exercise.instructions.map((instruction, index) => <li key={`${item.exercise.id}-${index}`}>{instruction}</li>)}</ol>}</div>)}</div>
              <div className="planner-card-footer"><span><Info size={14} /> Starting-set guidance only; adjust for comfort and ability.</span><button className="button button-secondary" onClick={() => onNavigate('tracking')}><Play size={14} fill="currentColor" /> Start this workout</button></div>
            </section>
            <aside className="planner-side-column"><div className="panel plan-summary"><div className="mini-overline"><Target size={14} /> WEEKLY PLAN</div><div className="target-number">{selectedPlan.days.length}<span> / 7</span></div><p>scheduled workout days</p><div className="target-progress"><span style={{ width: `${Math.min(selectedPlan.days.length / 7 * 100, 100)}%` }} /></div><div className="target-details"><span>{7 - selectedPlan.days.length} recovery days</span><b>{selectedPlan.workouts_per_week} days/week goal</b></div><button className="text-button" onClick={createPlan} disabled={generating}>Regenerate from profile <ArrowRight size={13} /></button></div><div className="panel recovery-card"><div className="recovery-icon"><HeartPulse size={17} /></div><span className="mini-overline">PROFILE CONTEXT</span><h3>{selectedPlan.profile_snapshot.age} years · {selectedPlan.profile_snapshot.height_cm} cm</h3><p>Plan saved with your current weight ({selectedPlan.profile_snapshot.weight_kg} kg) and profile details.</p><div className="recovery-days"><span>{selectedPlan.fitness_goal.replaceAll('_', ' ').toUpperCase()}</span></div></div></aside>
          </div>
        </>
      )}
    </div>
  )
}

function TrackingPage({ onToast }) {
  const [running, setRunning] = useState(false)
  const [started, setStarted] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [sets, setSets] = useState([
    { id: 1, reps: 8, weight: 60, complete: true },
    { id: 2, reps: 8, weight: 60, complete: true },
    { id: 3, reps: 7, weight: 60, complete: false },
  ])
  useEffect(() => {
    if (!running) return undefined
    const timer = window.setInterval(() => setElapsed((time) => time + 1), 1000)
    return () => window.clearInterval(timer)
  }, [running])
  const timer = `${String(Math.floor(elapsed / 60)).padStart(2, '0')}:${String(elapsed % 60).padStart(2, '0')}`
  const addSet = () => setSets((current) => [...current, { id: Date.now(), reps: 8, weight: 60, complete: false }])
  const finish = () => { setRunning(false); setStarted(false); setElapsed(0); onToast('Session saved to this preview') }
  return (
    <div className="page-content">
      <PageHeading title="Workout tracking" description="Stay present with the set you are doing." action={<span className={`tracking-status ${running ? 'tracking-live' : ''}`}><i />{running ? 'SESSION IN PROGRESS' : 'READY WHEN YOU ARE'}</span>} />
      <div className="tracking-top-grid"><section className="workout-live-card"><div className="live-card-top"><span className="session-badge"><Dumbbell size={14} /> LOWER BODY · PREVIEW</span><span className="icon-button" aria-hidden="true"><MoreHorizontal size={18} /></span></div><div className="live-timer-label">SESSION DURATION</div><div className="live-timer">{timer}<span>{running ? 'RUNNING' : started ? 'PAUSED' : 'READY'}</span></div><div className="live-session-meta"><span><CalendarDays size={14} /> Monday, July 27</span><span><Activity size={14} /> {sets.length} working sets</span></div><div className="live-card-actions">{running ? <button className="button button-secondary" onClick={() => setRunning(false)}><Pause size={15} fill="currentColor" /> Pause</button> : <button className="button button-primary" onClick={() => { setStarted(true); setRunning(true) }}><Play size={15} fill="currentColor" /> {started ? 'Resume workout' : 'Start workout'}</button>}<button className="button button-quiet" onClick={finish}><StopCircle size={16} /> Finish</button></div><div className="live-card-grid" /></section><section className="panel session-stats"><SectionHeading title="Session stats" detail="This workout" /><div className="session-stat-row"><span className="session-stat-icon lime"><Dumbbell size={16} /></span><div><small>Exercises</small><b>4 <i>planned</i></b></div></div><div className="session-stat-row"><span className="session-stat-icon violet"><TrendingUp size={16} /></span><div><small>Volume lifted</small><b>1,440 <i>kg</i></b></div></div><div className="session-stat-row"><span className="session-stat-icon cyan"><Flame size={16} /></span><div><small>Estimated effort</small><b>Moderate <i>preview</i></b></div></div><div className="session-note"><Info size={14} /> Session stats are illustrative until tracking is connected.</div></section></div>
      <div className="tracking-bottom-grid"><section className="panel set-tracker"><SectionHeading title="Barbell back squat" detail="Quads · Glutes · Compound" action={<button className="text-button" onClick={() => onToast('Exercise selection is available in the connected planner')}>Change exercise <ChevronDown size={14} /></button>} /><div className="set-table"><div className="set-table-head"><span>SET</span><span>PREVIOUS</span><span>KG</span><span>REPS</span><span>DONE</span></div>{sets.map((set, index) => <div className={`set-table-row ${set.complete ? 'set-complete' : ''}`} key={set.id}><b className="set-number">{String(index + 1).padStart(2, '0')}</b><span className="set-previous">{index < 2 ? '55 kg × 8' : '—'}</span><label><input aria-label={`Set ${index + 1} weight in kilograms`} type="number" value={set.weight} onChange={(event) => setSets((current) => current.map((item) => item.id === set.id ? { ...item, weight: Number(event.target.value) } : item))} /></label><label><input aria-label={`Set ${index + 1} repetitions`} type="number" value={set.reps} onChange={(event) => setSets((current) => current.map((item) => item.id === set.id ? { ...item, reps: Number(event.target.value) } : item))} /></label><button className={`set-check ${set.complete ? 'set-check-done' : ''}`} onClick={() => setSets((current) => current.map((item) => item.id === set.id ? { ...item, complete: !item.complete } : item))} aria-label={set.complete ? 'Mark set incomplete' : 'Mark set complete'}>{set.complete && <Check size={15} />}</button></div>)}</div><button className="add-set-button" onClick={addSet}><Plus size={15} /> Add set</button></section>
      <section className="panel strength-panel"><SectionHeading title="Strength trend" detail="Barbell back squat" action={<span className="icon-button subtle-button" aria-hidden="true"><MoreHorizontal size={18} /></span>} /><div className="strength-highlight"><strong>60 <span>kg</span></strong><span className="strength-up"><ArrowUpRight size={14} /> +5 kg</span><small>working weight</small></div><div className="chart-wrap chart-wrap-small"><ResponsiveContainer width="100%" height="100%"><AreaChart data={PREVIEW_PROGRESS} margin={{ top: 8, right: 0, bottom: 0, left: -24 }}><defs><linearGradient id="volumeGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#b9f269" stopOpacity={0.25} /><stop offset="100%" stopColor="#b9f269" stopOpacity={0} /></linearGradient></defs><CartesianGrid vertical={false} stroke="#252b2d" strokeDasharray="3 4" /><XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#778181', fontSize: 9 }} /><YAxis hide /><Tooltip content={<ChartTooltip />} /><Area dataKey="volume" name="Volume" type="monotone" stroke="#b9f269" fill="url(#volumeGradient)" strokeWidth={2} /></AreaChart></ResponsiveContainer></div><div className="strength-chart-caption"><span>6-week volume trend</span><span>PREVIEW</span></div></section></div>
    </div>
  )
}

function NutritionPage({ onToast }) {
  const [logs, setLogs] = useState([])
  const [foodOptions, setFoodOptions] = useState([])
  const [query, setQuery] = useState('')
  const [selectedFood, setSelectedFood] = useState('')
  const [grams, setGrams] = useState(100)
  const [meal, setMeal] = useState('Snack')
  const [showResults, setShowResults] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [editingLog, setEditingLog] = useState(null)

  const today = new Date().toISOString().slice(0, 10)
  const totals = logs.reduce((sum, entry) => {
    const nutrients = entry.calculated_nutrients || {}
    return {
      calories: sum.calories + (nutrients.calories_kcal || 0),
      protein: sum.protein + (nutrients.protein_g || 0),
      carbs: sum.carbs + (nutrients.carbohydrates_g || 0),
      fats: sum.fats + (nutrients.fats_g || 0),
    }
  }, { calories: 0, protein: 0, carbs: 0, fats: 0 })

  const loadSummary = async () => {
    try {
      const summary = await getNutritionSummary(today)
      setLogs(summary.entries || [])
      if (!summary.entries || summary.entries.length === 0) {
        setSelectedFood('')
      }
    } catch (requestError) {
      onToast(requestError.message)
    }
  }

  const loadFoods = async (term = '') => {
    try {
      const foods = await searchFoods(term, 'indian_foods')
      setFoodOptions(foods)
      if (foods.length && !selectedFood) {
        setSelectedFood(String(foods[0].id))
      }
    } catch (requestError) {
      onToast(requestError.message)
    }
  }

  useEffect(() => {
    let active = true
    const fetchData = async () => {
      setLoading(true)
      try {
        await Promise.all([loadSummary(), loadFoods()])
      } finally {
        if (active) setLoading(false)
      }
    }
    void fetchData()
    return () => { active = false }
  }, [])

  const filteredFoods = foodOptions.filter((food) => food.name.toLowerCase().includes(query.toLowerCase()))

  const addFood = async (event) => {
    event.preventDefault()
    const food = foodOptions.find((item) => String(item.id) === String(selectedFood))
    if (!food || Number(grams) <= 0) return
    setSaving(true)
    try {
      await addFoodLog({ food_item_id: food.id, quantity_g: Number(grams), meal_type: meal.toLowerCase() })
      setQuery('')
      setShowResults(false)
      await loadSummary()
      onToast(`${food.name} added to your food log`)
    } catch (requestError) {
      onToast(requestError.message)
    } finally {
      setSaving(false)
    }
  }

  const removeFood = async (id) => {
    try {
      await deleteFoodLog(id)
      await loadSummary()
      onToast('Food entry removed')
    } catch (requestError) {
      onToast(requestError.message)
    }
  }

  const updateFood = async (id, grams, meal) => {
    try {
      await updateFoodLog(id, { quantity_g: grams, meal_type: meal.toLowerCase() })
      await loadSummary()
      onToast('Food entry updated')
    } catch (requestError) {
      onToast(requestError.message)
    }
  }

  const clearLog = async () => {
    try {
      await clearFoodLogs(today)
      setLogs([])
      onToast('Food log cleared')
    } catch (requestError) {
      onToast(requestError.message)
    }
  }

  if (loading) {
    return <div className="page-content"><section className="panel profile-loading">Loading your nutrition data…</section></div>
  }

  return (
    <div className="page-content">
      <PageHeading title="Nutrition" description="A practical check-in on the fuel for your day." action={<button className="button button-secondary" onClick={() => onToast('Nutrition data is synced to your account')}><MoreHorizontal size={16} /> More</button>} />
      <div className="nutrition-summary-grid"><div className="panel nutrition-calorie-card"><div className="nutrition-kicker"><span className="metric-icon orange"><Flame size={17} /></span><span>CALORIES</span><span className="nutrition-today">TODAY</span></div><div className="calorie-main"><strong>{Math.round(totals.calories).toLocaleString()}</strong><span>kcal consumed</span></div><div className="calorie-track"><span style={{ width: `${Math.min(totals.calories / PREVIEW_PROFILE.calorieTarget * 100, 100)}%` }} /></div><div className="calorie-target-row"><span>Remaining <b>{Math.max(0, Math.round(PREVIEW_PROFILE.calorieTarget - totals.calories)).toLocaleString()} kcal</b></span><span>Target <b>{PREVIEW_PROFILE.calorieTarget.toLocaleString()}</b></span></div></div><div className="panel nutrition-macro-card"><SectionHeading title="Macros" detail="Today's intake" /><div className="macro-list"><MacroBar label="Protein" value={totals.protein} target={PREVIEW_PROFILE.proteinTarget} unit="g" color="lime" /><MacroBar label="Carbs" value={totals.carbs} target={250} unit="g" color="violet" /><MacroBar label="Fat" value={totals.fats} target={75} unit="g" color="cyan" /></div></div></div>
      <div className="nutrition-main-grid"><section className="panel food-log-panel"><SectionHeading title="Food log" detail={new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })} action={<button className="text-button" onClick={clearLog}>Clear day</button>} />{editingLog && <div className="nutrition-inline-editor"><div><b>Edit logged food</b><span>Quantity and meal</span></div><input aria-label="Edit quantity in grams" type="number" min="1" max="5000" value={editingLog.quantity_g} onChange={(event) => setEditingLog((current) => ({ ...current, quantity_g: Number(event.target.value) }))} /><select aria-label="Edit meal" value={editingLog.meal_type} onChange={(event) => setEditingLog((current) => ({ ...current, meal_type: event.target.value }))}><option value="breakfast">Breakfast</option><option value="lunch">Lunch</option><option value="snack">Snack</option><option value="dinner">Dinner</option></select><button className="button button-primary" onClick={() => { if (editingLog.quantity_g > 0) void updateFood(editingLog.id, editingLog.quantity_g, editingLog.meal_type).finally(() => setEditingLog(null)) }}>Save</button><button className="icon-button" aria-label="Cancel edit" onClick={() => setEditingLog(null)}><X size={14} /></button></div>}<div className="meal-list">{['Breakfast', 'Lunch', 'Snack', 'Dinner'].map((mealName) => { const entries = logs.filter((entry) => entry.meal_type === mealName.toLowerCase()); return <div className="meal-group" key={mealName}><div className="meal-heading"><b>{mealName}</b><span>{entries.length ? `${entries.length} ${entries.length === 1 ? 'item' : 'items'}` : 'No items yet'}</span></div>{entries.map((entry) => { const kcals = Math.round((entry.calculated_nutrients?.calories_kcal || 0)); const editing = editingLog?.id === entry.id; return <div className={`food-log-row ${editing ? 'food-log-row-editing' : ''}`} key={entry.id}><span className="food-dot"><Utensils size={15} /></span>{editing ? <div className="food-log-edit"><b>{entry.food.name}</b><div><input aria-label="Quantity in grams" type="number" min="1" max="5000" value={editingLog.quantity_g} onChange={(event) => setEditingLog((current) => ({ ...current, quantity_g: Number(event.target.value) }))} /><select aria-label="Meal type" value={editingLog.meal_type} onChange={(event) => setEditingLog((current) => ({ ...current, meal_type: event.target.value }))}><option value="breakfast">Breakfast</option><option value="lunch">Lunch</option><option value="snack">Snack</option><option value="dinner">Dinner</option></select><button className="text-button" onClick={() => { if (editingLog.quantity_g > 0) void updateFood(entry.id, editingLog.quantity_g, editingLog.meal_type).finally(() => setEditingLog(null)) }}>Save</button><button className="icon-button" aria-label="Cancel editing" onClick={() => setEditingLog(null)}><X size={14} /></button></div></div> : <><div className="food-log-copy"><b>{entry.food.name}</b><span>{entry.quantity_g} g · {mealName}</span></div><strong>{kcals} <small>kcal</small></strong><button className="icon-button subtle-button" title="Edit food" aria-label={`Edit ${entry.food.name}`} onClick={() => setEditingLog({ id: entry.id, quantity_g: entry.quantity_g, meal_type: entry.meal_type })}><Settings size={15} /></button></>}<button className="icon-button subtle-button remove-food" title="Remove food" aria-label={`Remove ${entry.food.name}`} onClick={() => void removeFood(entry.id)}><X size={15} /></button></div> })}</div> })}</div></section>
      <section className="panel add-food-panel"><SectionHeading title="Add food" detail="Search your food catalog" /><form onSubmit={(event) => void addFood(event)}><label className="form-label" htmlFor="food-search">FOOD ITEM</label><div className="food-search-box"><Search size={16} /><input id="food-search" value={query} onChange={(event) => { setQuery(event.target.value); setShowResults(true); void loadFoods(event.target.value) }} onFocus={() => setShowResults(true)} placeholder="Search foods" autoComplete="off" />{query && <button className="icon-button" type="button" aria-label="Clear search" onClick={() => setQuery('')}><X size={14} /></button>}</div>{showResults && <div className="food-search-results">{filteredFoods.length ? filteredFoods.map((food) => <button type="button" key={food.id} onClick={() => { setSelectedFood(String(food.id)); setQuery(food.name); setShowResults(false) }}><span>{food.name}</span><small>{food.nutrient_data?.calories_kcal ?? '—'} kcal / 100 g</small></button>) : <div className="no-search-results">No foods match this query.</div>}</div>}<div className="form-fields-row"><label><span className="form-label">QUANTITY</span><div className="unit-input"><input type="number" min="1" value={grams} onChange={(event) => setGrams(event.target.value)} /><span>g</span></div></label><label><span className="form-label">MEAL</span><select value={meal} onChange={(event) => setMeal(event.target.value)}><option>Breakfast</option><option>Lunch</option><option>Snack</option><option>Dinner</option></select></label></div><button className="button button-primary add-food-submit" type="submit" disabled={saving}><Plus size={15} /> {saving ? 'Saving…' : 'Add to food log'}</button></form><div className="nutrition-data-note"><Info size={14} /><p>Nutrition totals are calculated from your logged foods and the verified database values for each item.</p></div></section></div>
    </div>
  )
}

function MacroBar({ label, value, target, unit, color }) {
  const ratio = Math.min(value / target * 100, 100)
  return <div className="macro-row"><div className="macro-label"><span>{label}</span><b>{Math.round(value)}<i> / {target} {unit}</i></b></div><div className="macro-track"><span className={color} style={{ width: `${ratio}%` }} /></div></div>
}

function ProgressPreviewPage() {
  const [progress, setProgress] = useState(null)
  const [period, setPeriod] = useState('8 weeks')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    getProgressSummary()
      .then((payload) => { if (active) setProgress(payload) })
      .catch(() => { if (active) setProgress(null) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const history = (progress?.history || PREVIEW_WEIGHT_HISTORY).map((entry) => ({
    label: new Date(entry.recorded_at || entry.label).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    weight: Number(entry.weight_kg ?? entry.weight),
  }))
  const filteredHistory = period === '8 weeks' ? history : history.slice(-4)
  const consistencyData = (progress?.weekly_sessions || PREVIEW_WEEK.map((day) => ({ date: day.date || day.day, sessions: day.workout ? 1 : 0 }))).map((item) => ({
    day: item.date ? new Date(item.date).toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 1) : item.day,
    sessions: Number(item.sessions || 0),
  }))

  const currentWeight = progress?.current_weight_kg ?? PREVIEW_PROFILE.weightKg
  const weightChange = progress?.weight_change_kg ?? -2.7
  const completedSessions = progress?.completed_sessions ?? 4
  const goalSessions = progress?.workout_goal || 5

  return (
    <div className="page-content">
      <PageHeading title="Progress" description="Look for the patterns that keep you moving forward." action={<div className="segmented-control period-control"><button className={period === '8 weeks' ? 'selected' : ''} onClick={() => setPeriod('8 weeks')}>8 weeks</button><button className={period === '4 weeks' ? 'selected' : ''} onClick={() => setPeriod('4 weeks')}>4 weeks</button></div>} />
      {loading ? <section className="panel profile-loading">Loading your progress metrics…</section> : <>
        <div className="progress-highlight-grid"><div className="panel progress-highlight"><span className="progress-icon lime"><Weight size={17} /></span><small>WEIGHT CHANGE</small><strong>{weightChange >= 0 ? '+' : ''}{weightChange.toFixed(1)} <i>kg</i></strong><span className="progress-hint"><ArrowDownRight size={14} /> since first logged entry</span><div className="highlight-watermark"><Weight size={76} /></div></div><div className="panel progress-highlight"><span className="progress-icon violet"><Dumbbell size={17} /></span><small>WORKOUT CONSISTENCY</small><strong>{completedSessions} <i>/ {goalSessions} sessions</i></strong><span className="progress-hint"><ArrowUpRight size={14} /> your current pace</span><div className="highlight-watermark"><Activity size={76} /></div></div><div className="panel progress-highlight"><span className="progress-icon cyan"><TrendingUp size={17} /></span><small>CURRENT WEIGHT</small><strong>{Number(currentWeight).toFixed(1)} <i>kg</i></strong><span className="progress-hint"><ArrowUpRight size={14} /> tracked from your profile</span><div className="highlight-watermark"><TrendingUp size={76} /></div></div></div>
        <div className="progress-chart-grid"><section className="panel progress-weight-panel"><SectionHeading title="Weight trend" detail="Account history · kg" action={<span className="text-button"><CalendarDays size={14} /> Last {period}</span>} /><div className="chart-wrap progress-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={filteredHistory} margin={{ top: 16, right: 10, left: -18, bottom: 0 }}><CartesianGrid vertical={false} stroke="#252b2d" strokeDasharray="3 4" /><XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#778181', fontSize: 10 }} dy={10} /><YAxis domain={[Math.min(...filteredHistory.map((item) => item.weight)) - 2, Math.max(...filteredHistory.map((item) => item.weight)) + 2]} axisLine={false} tickLine={false} tick={{ fill: '#778181', fontSize: 10 }} /><Tooltip content={<ChartTooltip />} /><Line dataKey="weight" name="Weight" type="monotone" stroke="#b9f269" strokeWidth={2.5} dot={{ fill: '#b9f269', stroke: '#171b1c', strokeWidth: 3, r: 4 }} activeDot={{ r: 6 }} /></LineChart></ResponsiveContainer></div></section><section className="panel progress-workout-panel"><SectionHeading title="Workout consistency" detail="This week" /><div className="chart-wrap consistency-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={consistencyData} margin={{ top: 10, right: 0, left: -24, bottom: 0 }}><CartesianGrid vertical={false} stroke="#252b2d" strokeDasharray="3 4" /><XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#778181', fontSize: 10 }} dy={8} /><YAxis hide domain={[0, 1.4]} /><Tooltip content={<ChartTooltip />} cursor={{ fill: '#202627' }} /><Bar dataKey="sessions" name="Sessions" fill="#5be1d2" radius={[4, 4, 0, 0]} maxBarSize={24} /></BarChart></ResponsiveContainer></div><div className="consistency-caption"><span><i /> Completed</span><b>{completedSessions} / {goalSessions} goal</b></div></section></div>
        <section className="panel progress-table-panel"><SectionHeading title="Milestones" detail="Recent progress" /><div className="milestone-row"><span className="milestone-icon lime"><Award size={16} /></span><div><b>{completedSessions} sessions logged this cycle</b><small>Consistency · {new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</small></div><span className="milestone-state"><CheckCircle2 size={14} /> {completedSessions >= 1 ? 'Reached' : 'Pending'}</span></div><div className="milestone-row"><span className="milestone-icon violet"><TrendingUp size={16} /></span><div><b>{currentWeight.toFixed(1)} kg current weight</b><small>Trend · {weightChange >= 0 ? 'upward' : 'downward'} change</small></div><span className="milestone-state"><CheckCircle2 size={14} /> Updated</span></div></section>
      </>}</div>
  )
}

function RecommendationsPage({ onToast }) {
  const [recommendations, setRecommendations] = useState([])
  const [saved, setSaved] = useState([])
  const [loading, setLoading] = useState(true)
  const iconMap = { recovery: HeartPulse, nutrition: Utensils, consistency: Activity, tracking: Target }

  const loadRecommendations = async () => {
    setLoading(true)
    try {
      const payload = await getRecommendations()
      setRecommendations(payload)
    } catch (requestError) {
      onToast(requestError.message)
      setRecommendations([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadRecommendations()
  }, [])

  return (
    <div className="page-content">
      <PageHeading title="AI recommendations" description="A few useful nudges, grounded in your account data." action={<button className="button button-secondary" onClick={() => void loadRecommendations()}><Sparkles size={15} /> Refresh insights</button>} />
      {loading ? <section className="panel profile-loading">Loading your recommendations…</section> : (
        <>
          <div className="recommendation-intro"><div className="recommendation-orbit"><span className="orbit-core"><Sparkles size={21} /></span><i /><i /><i /></div><div><p className="eyebrow">YOUR WEEKLY READOUT</p><h2>Progress is a practice.</h2><p>These insights are generated from your saved profile, recent workouts, and logged nutrition.</p></div><span className="recommendation-preview-pill"><span /> ACCOUNT INSIGHTS</span></div>
          <div className="recommendation-grid">{recommendations.length ? recommendations.map((item, index) => { const Icon = iconMap[item.category] || Sparkles; const isSaved = saved.includes(item.id); return <article className="panel recommendation-card recommendation-lime" key={item.id ?? index}><div className="recommendation-card-top"><span className="recommendation-icon"><Icon size={18} /></span><span className="recommendation-category">{item.category}</span><button className={`icon-button ${isSaved ? 'saved-bookmark' : ''}`} aria-label={isSaved ? 'Remove saved recommendation' : 'Save recommendation'} onClick={() => setSaved((current) => isSaved ? current.filter((id) => id !== item.id) : [...current, item.id])}><Bookmark size={17} fill={isSaved ? 'currentColor' : 'none'} /></button></div><span className="recommendation-number">0{index + 1}</span><h3>{item.title}</h3><p>{item.body}</p><div className="recommendation-card-bottom"><span><span className="source-dot" /> Live account data</span><button onClick={() => onToast(isSaved ? 'Recommendation is saved' : 'Recommendation opened')}>{isSaved ? 'Saved' : 'View insight'} <ArrowRight size={14} /></button></div></article> }) : <article className="panel recommendation-card recommendation-lime"><h3>No recommendations yet</h3><p>Save a profile and start logging training or nutrition to generate your first set of coach-style suggestions.</p></article>}</div>
          <div className="recommendation-disclaimer"><ShieldCheck size={16} /><span>Wellness suggestions are informational and not medical advice. Recommendations are generated from your account data only.</span></div>
        </>
      )}
    </div>
  )
}

function SquatPagePreview() {
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const [cameraState, setCameraState] = useState('idle')
  const [cameraError, setCameraError] = useState('')
  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
    setCameraState('idle')
  }
  const startCamera = async () => {
    setCameraError('')
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera access is unavailable in this browser or page context. Open this page on localhost or HTTPS and try again.')
      setCameraState('error')
      return
    }
    try {
      setCameraState('requesting')
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } } })
      streamRef.current = stream
      if (videoRef.current) videoRef.current.srcObject = stream
      setCameraState('active')
    } catch (error) {
      setCameraState('error')
      setCameraError(error.name === 'NotAllowedError' ? 'Camera permission was denied. Allow camera access in your browser settings, then try again.' : error.name === 'NotFoundError' ? 'No camera was found. Connect a camera and try again.' : 'The camera could not be started. Check browser permissions and try again.')
    }
  }
  useEffect(() => () => streamRef.current?.getTracks().forEach((track) => track.stop()), [])
  return (
    <div className="page-content">
      <PageHeading title="Live squat detection" description="A camera workspace for guided movement analysis." action={<span className="camera-phase-pill"><span /> PHASE 1 · CAMERA PREVIEW</span>} />
      <div className="squat-layout"><section className="squat-stage-panel"><div className="camera-stage"><video ref={videoRef} className={cameraState === 'active' ? 'camera-video camera-video-active' : 'camera-video'} autoPlay muted playsInline /><div className={`camera-placeholder ${cameraState === 'active' ? 'camera-placeholder-hidden' : ''}`}><div className="camera-frame-icon"><Camera size={25} /></div><span className="camera-stage-title">{cameraState === 'requesting' ? 'Connecting to camera…' : cameraState === 'error' ? 'Camera unavailable' : 'Your camera preview'}</span><span className="camera-stage-subtitle">{cameraState === 'error' ? cameraError : 'Your video stays in this browser during preview.'}</span>{cameraState === 'error' && <button className="button button-secondary camera-retry" onClick={startCamera}>Try again</button>}</div><div className="camera-corner camera-corner-tl" /><div className="camera-corner camera-corner-tr" /><div className="camera-corner camera-corner-bl" /><div className="camera-corner camera-corner-br" /><div className={`camera-state-chip ${cameraState === 'active' ? 'camera-state-active' : ''}`}><span />{cameraState === 'active' ? 'CAMERA LIVE' : 'CAMERA OFF'}</div><div className="camera-stage-meta"><span><ShieldCheck size={13} /> Local preview only</span><span>16:9</span></div></div><div className="camera-controls"><div className="camera-start-copy"><span className={`camera-status-icon ${cameraState === 'active' ? 'is-active' : ''}`}><Video size={17} /></span><div><b>{cameraState === 'active' ? 'Camera is on' : 'Start your camera'}</b><small>{cameraState === 'active' ? 'Analysis is not connected in Phase 1.' : 'Permission is requested only after you start.'}</small></div></div>{cameraState === 'active' ? <button className="button button-danger" onClick={stopCamera}><StopCircle size={16} /> Stop camera</button> : <button className="button button-primary" onClick={startCamera} disabled={cameraState === 'requesting'}><Play size={15} fill="currentColor" /> {cameraState === 'requesting' ? 'Connecting…' : 'Start camera'}</button>}</div></section>
      <aside className="squat-side"><section className="panel rep-counter-panel"><span className="mini-overline"><Activity size={14} /> REP COUNTER</span><strong>—<small>reps</small></strong><p>Pose analysis will be added in Phase 8.</p><div className="rep-counter-footer"><span><i /> WAITING FOR ANALYSIS</span><Info size={15} /></div></section><section className="panel movement-panel"><SectionHeading title="Movement phases" detail="Detection states" /><div className="movement-phase-list"><div><span className="phase-marker phase-standing"><Check size={12} /></span><b>Standing</b><small>Start position</small><span className="phase-idle">IDLE</span></div><div><span className="phase-marker">02</span><b>Descending</b><small>Lowering phase</small></div><div><span className="phase-marker">03</span><b>Bottom</b><small>Depth position</small></div><div><span className="phase-marker">04</span><b>Ascending</b><small>Return phase</small></div></div></section><section className="pose-note"><Info size={16} /><div><b>Movement guidance is not medical advice.</b><p>Camera preview does not yet detect landmarks, calculate angles, count repetitions, or assess posture.</p></div></section></aside></div>
    </div>
  )
}

const FITNESS_GOALS = [
  { value: 'muscle_gain', label: 'Muscle gain' },
  { value: 'fat_loss', label: 'Fat loss' },
  { value: 'maintenance', label: 'Weight maintenance' },
  { value: 'general_fitness', label: 'General fitness' },
]

const EXPERIENCE_LEVELS = [
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'expert', label: 'Expert' },
]

const AVAILABLE_EQUIPMENT = [
  { value: 'body only', label: 'Body weight' },
  { value: 'barbell', label: 'Barbell' },
  { value: 'dumbbell', label: 'Dumbbells' },
  { value: 'cable', label: 'Cable' },
  { value: 'machine', label: 'Machines' },
  { value: 'kettlebells', label: 'Kettlebells' },
  { value: 'bands', label: 'Resistance bands' },
  { value: 'medicine ball', label: 'Medicine ball' },
  { value: 'exercise ball', label: 'Exercise ball' },
  { value: 'foam roll', label: 'Foam roller' },
  { value: 'e-z curl bar', label: 'EZ curl bar' },
]

function profileToForm(profile, user) {
  if (!profile) return { display_name: user?.display_name || '', age: '', height_cm: '', weight_kg: '', fitness_goal: '', experience_level: '', workouts_per_week: '', available_equipment: [] }
  return {
    display_name: user?.display_name || '',
    age: String(profile.age),
    height_cm: String(profile.height_cm),
    weight_kg: String(profile.weight_kg),
    fitness_goal: profile.fitness_goal,
    experience_level: profile.experience_level,
    workouts_per_week: String(profile.workouts_per_week),
    available_equipment: profile.available_equipment || [],
  }
}

function ProfilePage({ onToast, onUserUpdated, user }) {
  const [profile, setProfile] = useState(null)
  const [progress, setProgress] = useState(null)
  const [form, setForm] = useState(() => profileToForm(null, user))
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    Promise.allSettled([getProfile(), getProgressSummary()])
      .then(([profileResult, progressResult]) => {
        if (!active) return
        if (profileResult.status === 'rejected') {
          setError(profileResult.reason.message)
          return
        }
        const result = profileResult.value
        setProfile(result)
        setForm(profileToForm(result, user))
        setEditing(result === null)
        if (progressResult.status === 'fulfilled') {
          setProgress(progressResult.value)
          setError('')
        } else {
          setProgress(null)
          setError(progressResult.reason.message)
        }
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [user.id])

  const updateField = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }))
  }

  const toggleEquipment = (equipment) => {
    setForm((current) => ({
      ...current,
      available_equipment: current.available_equipment.includes(equipment)
        ? current.available_equipment.filter((item) => item !== equipment)
        : [...current.available_equipment, equipment],
    }))
  }

  const cancelEditing = () => {
    setForm(profileToForm(profile, user))
    setEditing(false)
    setError('')
  }

  const submitProfile = async (event) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const updatedUser = await updateAccount({ display_name: form.display_name.trim() })
      const saved = await saveProfile({
        age: Number(form.age),
        height_cm: Number(form.height_cm),
        weight_kg: Number(form.weight_kg),
        fitness_goal: form.fitness_goal,
        experience_level: form.experience_level,
        workouts_per_week: Number(form.workouts_per_week),
        available_equipment: form.available_equipment,
      })
      setProfile(saved)
      setForm(profileToForm(saved, updatedUser))
      onUserUpdated?.(updatedUser)
      try {
        setProgress(await getProgressSummary())
      } catch (progressError) {
        setError(`Profile saved, but weight history could not be refreshed: ${progressError.message}`)
      }
      setEditing(false)
      onToast('Profile saved')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSaving(false)
    }
  }

  const currentWeight = getLatestWeight(profile, progress)
  const bmiWeight = editing ? form.weight_kg : currentWeight ?? profile?.weight_kg
  const bmiHeight = editing ? form.height_cm : profile?.height_cm
  const bmi = calculateBmi(bmiWeight, bmiHeight)
  const goalLabel = FITNESS_GOALS.find((goal) => goal.value === profile?.fitness_goal)?.label
  const experienceLabel = EXPERIENCE_LEVELS.find((level) => level.value === profile?.experience_level)?.label

  return (
    <div className="page-content">
      <PageHeading
        title="My profile"
        description="Your measurements and training preferences."
        action={profile && !editing && <button className="button button-secondary" onClick={() => { setEditing(true) }}>Edit profile <Settings size={15} /></button>}
      />
      {error && <div className="profile-feedback profile-feedback-error" role="alert">{error}</div>}
      <section className="panel profile-hero">
        <div className="profile-avatar-large">{getAccountInitials(user)}</div>
        <div className="profile-hero-copy"><span className="eyebrow">YOUR ACCOUNT</span><h2>{user.display_name}</h2><p>{user.email}</p></div>
        <span className="profile-member-pill"><span /> {loading ? 'LOADING PROFILE' : profile ? 'PROFILE SAVED' : 'PROFILE NEEDED'}</span>
      </section>

      {loading ? <section className="panel profile-loading">Loading your profile…</section> : editing ? (

        <form className="profile-details-grid" onSubmit={submitProfile}>
          <section className="panel profile-info-panel">
            <SectionHeading title="Personal details" detail="Your current measurements" />
            <label className="profile-input"><span>DISPLAY NAME</span><div><input name="display_name" type="text" maxLength={80} required value={form.display_name} onChange={updateField} /></div></label>
            <label className="profile-input"><span>AGE</span><div><input name="age" type="number" min="13" max="120" step="1" required value={form.age} onChange={updateField} /><small>years</small></div></label>
            <label className="profile-input"><span>HEIGHT</span><div><input name="height_cm" type="number" min="100" max="250" step="0.1" required value={form.height_cm} onChange={updateField} /><small>cm</small></div></label>
            <label className="profile-input"><span>WEIGHT</span><div><input name="weight_kg" type="number" min="25" max="400" step="0.1" required value={form.weight_kg} onChange={updateField} /><small>kg</small></div></label>
            <ProfileRow icon={HeartPulse} label="Calculated BMI" value={bmi === null ? 'Enter valid height and weight' : bmi.toFixed(1)} />
          </section>
          <section className="panel profile-info-panel">
            <SectionHeading title="Training preferences" detail="Used to personalize your fitness experience" />
            <label className="profile-input"><span>FITNESS GOAL</span><select name="fitness_goal" required value={form.fitness_goal} onChange={updateField}><option value="">Choose a fitness goal</option>{FITNESS_GOALS.map((goal) => <option value={goal.value} key={goal.value}>{goal.label}</option>)}</select></label>
            <label className="profile-input"><span>EXPERIENCE LEVEL</span><select name="experience_level" required value={form.experience_level} onChange={updateField}><option value="">Choose a level</option>{EXPERIENCE_LEVELS.map((level) => <option value={level.value} key={level.value}>{level.label}</option>)}</select></label>
            <label className="profile-input"><span>WORKOUT FREQUENCY</span><select name="workouts_per_week" required value={form.workouts_per_week} onChange={updateField}><option value="">Choose days per week</option>{[1, 2, 3, 4, 5, 6, 7].map((days) => <option value={days} key={days}>{days} {days === 1 ? 'day' : 'days'} per week</option>)}</select></label>
            <fieldset className="profile-equipment-field"><legend>AVAILABLE EQUIPMENT</legend><div className="profile-equipment-options">{AVAILABLE_EQUIPMENT.map((item) => <label key={item.value}><input type="checkbox" checked={form.available_equipment.includes(item.value)} onChange={() => toggleEquipment(item.value)} /><span>{item.label}</span></label>)}</div><small>Leave blank if you have no equipment preference.</small></fieldset>
          </section>
          <div className="profile-form-actions"><span>Changes are saved to your account.</span><div>{profile && <button className="button button-quiet" type="button" onClick={cancelEditing}>Cancel</button>}<button className="button button-primary" type="submit" disabled={saving}>{saving ? 'Saving…' : profile ? 'Save changes' : 'Save profile'}</button></div></div>
        </form>
      ) : profile ? (

        <div className="profile-details-grid">
          <section className="panel profile-info-panel"><SectionHeading title="Personal details" detail="Saved to your account" /><ProfileRow icon={CalendarDays} label="Age" value={`${profile.age} years`} /><ProfileRow icon={Weight} label="Height" value={`${profile.height_cm} cm`} /><ProfileRow icon={Activity} label="Current weight" value={currentWeight === null ? 'Unavailable' : `${currentWeight} kg`} /><ProfileRow icon={HeartPulse} label="Body mass index" value={bmi === null ? 'Unavailable' : bmi.toFixed(1)} /></section>
          <section className="panel profile-info-panel"><SectionHeading title="Training preferences" detail="Your current focus" /><ProfileRow icon={Target} label="Fitness goal" value={goalLabel} /><ProfileRow icon={Dumbbell} label="Experience" value={experienceLabel} /><ProfileRow icon={CalendarDays} label="Workout frequency" value={`${profile.workouts_per_week} days / week`} /><ProfileRow icon={Dumbbell} label="Available equipment" value={profile.available_equipment?.length ? profile.available_equipment.join(', ') : 'Not specified'} /></section>
        </div>
      ) : <section className="panel profile-empty"><span className="profile-row-icon"><Info size={16} /></span><div><b>No profile saved yet</b><p>Enter your measurements and training preferences above, then save them to your account.</p></div></section>}
    </div>
  )
}

function ProfileRow({ icon: Icon, label, value }) {
  return <div className="profile-row"><span className="profile-row-icon"><Icon size={16} /></span><span>{label}</span><b>{value}</b></div>
}

function SettingsPage({ onToast }) {
  const [preferences, setPreferences] = useState(() => {
    try { return { weekly: true, nutrition: true, reminders: false, ...JSON.parse(localStorage.getItem('fittrack-settings') || '{}') } } catch { return { weekly: true, nutrition: true, reminders: false } }
  })
  const toggle = (key) => setPreferences((current) => {
    const next = { ...current, [key]: !current[key] }
    localStorage.setItem('fittrack-settings', JSON.stringify(next))
    return next
  })
  return (
    <div className="page-content"><PageHeading title="Settings" description="Controls for your FitTrack account and device preferences." /><div className="settings-layout"><section className="panel settings-panel"><SectionHeading title="Notifications" detail="Device preferences" /><SettingToggle title="Weekly progress summary" detail="A short review of your training week." value={preferences.weekly} onChange={() => toggle('weekly')} /><SettingToggle title="Nutrition check-ins" detail="Reminders to log meals during your day." value={preferences.nutrition} onChange={() => toggle('nutrition')} /><SettingToggle title="Workout reminders" detail="A nudge before a planned session." value={preferences.reminders} onChange={() => toggle('reminders')} /></section><section className="panel settings-panel"><SectionHeading title="Privacy & data" detail="Account controls" /><div className="privacy-callout"><ShieldCheck size={18} /><div><b>Account data stays private</b><p>Fitness, nutrition, workout, and profile records are scoped to your signed-in account. Interface preferences are saved on this device.</p></div></div><button className="settings-action-row" onClick={() => onToast('Account export is not enabled on this build')}><span><b>Export my data</b><small>Request your account data export.</small></span><ArrowRight size={16} /></button><button className="settings-action-row" onClick={() => onToast('No saved account data to delete')}><span><b>Delete account data</b><small>No account is connected in this preview.</small></span><ArrowRight size={16} /></button></section></div></div>
  )
}

function SettingToggle({ title, detail, value, onChange }) {
  return <div className="setting-row"><div><b>{title}</b><small>{detail}</small></div><button className={`toggle-switch ${value ? 'toggle-on' : ''}`} role="switch" aria-checked={value} onClick={onChange}><span /></button></div>
}

function GlobalSearch({ open, onClose, onNavigate }) {
  const [query, setQuery] = useState('')
  const inputRef = useRef(null)
  const pages = Object.entries(PAGE_META).map(([id, [label, description]]) => ({ id, label, description }))
  const matches = pages.filter((page) => page.label.toLowerCase().includes(query.toLowerCase()))
  useEffect(() => { if (open) { setQuery(''); window.setTimeout(() => inputRef.current?.focus(), 0) } }, [open])
  useEffect(() => {
    const listener = (event) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [onClose])
  if (!open) return null
  return <div className="search-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><div className="search-dialog"><div className="search-dialog-input"><Search size={19} /><input ref={inputRef} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search FitTrack" /><kbd>ESC</kbd><button className="icon-button" onClick={onClose} aria-label="Close search"><X size={17} /></button></div><div className="search-results"><span className="search-results-label">PAGES</span>{matches.map((page) => <button key={page.id} onClick={() => { onNavigate(page.id); onClose() }}><span className="search-page-icon"><ArrowRight size={15} /></span><span><b>{page.label}</b><small>{page.description}</small></span><kbd>↵</kbd></button>)}{matches.length === 0 && <p className="search-empty">No pages match “{query}”.</p>}</div><div className="search-dialog-footer"><span><kbd>↑</kbd><kbd>↓</kbd> to navigate</span><span><kbd>↵</kbd> to open</span></div></div></div>
}

function AuthenticatedApp({ user, onLogout }) {
  const [accountUser, setAccountUser] = useState(user)
  const [page, setPage] = useState('dashboard')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [range, setRange] = useState('Week')
  const [toast, setToast] = useState('')
  const [trackingSelection, setTrackingSelection] = useState(null)
  useEffect(() => { setMobileOpen(false) }, [page])
  useEffect(() => {
    if (!toast) return undefined
    const timer = window.setTimeout(() => setToast(''), 2800)
    return () => window.clearTimeout(timer)
  }, [toast])
  useEffect(() => {
    const listener = (event) => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); setSearchOpen(true) } }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])
  const navigate = (id) => { setPage(id); setToast('') }
  const startWorkoutFromPlan = (planId, dayIndex) => {
    setTrackingSelection({ planId, dayIndex })
    setPage('tracking')
    setToast('')
  }
  const displayName = getAccountName(accountUser)
  const renderPage = () => {
    if (page === 'dashboard') return <DashboardPage onNavigate={navigate} displayName={displayName} user={accountUser} />
    if (page === 'planner') return <WorkoutPlannerPage onToast={setToast} onNavigate={navigate} onStartWorkout={startWorkoutFromPlan} user={accountUser} />
    if (page === 'tracking') return <WorkoutTrackingPage onToast={setToast} onNavigate={navigate} initialPlanId={trackingSelection?.planId} initialDayIndex={trackingSelection?.dayIndex} />
    if (page === 'nutrition') return <NutritionTrackerPage onToast={setToast} />
    if (page === 'progress') return <ProgressPage />
    if (page === 'recommendations') return <RecommendationsPage onToast={setToast} />
    if (page === 'squat') return <SquatDetectionPage />
    if (page === 'profile') return <ProfilePage onToast={setToast} onUserUpdated={setAccountUser} user={accountUser} />
    return <SettingsPage onToast={setToast} />
  }
  return (
    <div className="app-shell" data-page={page}>
      <Sidebar activePage={page} onNavigate={navigate} mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} onToast={setToast} user={accountUser} onLogout={onLogout} />
      <div className="app-main"><Topbar page={page} onMenu={() => setMobileOpen(true)} onSearch={() => setSearchOpen(true)} onNavigate={navigate} toast={toast} user={accountUser} /><PreviewBanner user={accountUser} /><main key={page} className="page-transition">{renderPage()}</main><footer className="app-footer"><span>FITTRACK AI <i>·</i> PERSONAL PERFORMANCE</span></footer></div>
      <GlobalSearch open={searchOpen} onClose={() => setSearchOpen(false)} onNavigate={navigate} />
      <MobileBottomNav activePage={page} onNavigate={navigate} />
    </div>
  )
}

function MobileBottomNav({ activePage, onNavigate }) {
  const items = [
    { id: 'dashboard', label: 'Home', icon: Home },
    { id: 'planner', label: 'Workout', icon: Dumbbell },
    { id: 'nutrition', label: 'Nutrition', icon: Utensils },
    { id: 'progress', label: 'Progress', icon: BarChart3 },
    { id: 'profile', label: 'Profile', icon: ShieldCheck },
  ]
  return (
    <nav className="mobile-bottom-nav" aria-label="Primary navigation">
      {items.map(({ id, label, icon: Icon }) => (
        <button key={id} className={activePage === id ? 'active' : ''} onClick={() => onNavigate(id)}>
          <Icon size={18} /><span>{label}</span>
        </button>
      ))}
    </nav>
  )
}

function App() {
  return <AuthGate>{({ user, onLogout }) => <AuthenticatedApp user={user} onLogout={onLogout} />}</AuthGate>
}

export default App