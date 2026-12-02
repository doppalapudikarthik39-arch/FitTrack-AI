import { useEffect, useState } from 'react'
import { Activity, ArrowRight, Bell, CalendarDays, Check, Dumbbell, Flame, HeartPulse, Info, Play, Target, Weight } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { getNutritionSummary } from '../auth/nutrition-client.js'
import { getProfile } from '../auth/profile-client.js'
import { getProgressSummary } from '../auth/progress-client.js'
import { getWorkoutPlans } from '../auth/workout-client.js'
import {
  calculateBmi,
  getLatestWeight,
  getLocalDateKey,
  getRecentDateKeys,
  summarizeVerifiedNutritionEntries,
} from './dashboard-data.js'

const NUTRIENT_SERIES = [
  { key: 'calories_kcal', label: 'Calories', unit: 'kcal', color: '#b9f269', axis: 'calories' },
  { key: 'protein_g', label: 'Protein', unit: 'g', color: '#5be1d2', axis: 'macros' },
  { key: 'carbohydrates_g', label: 'Carbs', unit: 'g', color: '#a08bf6', axis: 'macros' },
  { key: 'fats_g', label: 'Fat', unit: 'g', color: '#f1ae72', axis: 'macros' },
]

function SectionHeading({ title, detail, action }) {
  return <div className="section-heading"><div><h2>{title}</h2>{detail && <span>{detail}</span>}</div>{action}</div>
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return <div className="chart-tooltip"><span>{label}</span>{payload.map((item) => <strong key={item.dataKey} style={{ color: item.color }}>{item.name}: {item.value}</strong>)}</div>
}

function ProgressRing({ value }) {
  const size = 74
  const stroke = 6
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  return <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="progress-ring"><circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#2c3233" strokeWidth={stroke} /><circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--lime)" strokeWidth={stroke} strokeDasharray={circumference} strokeDashoffset={circumference * (1 - Math.min(value, 100) / 100)} strokeLinecap="round" transform={`rotate(-90 ${size / 2} ${size / 2})`} /><text x="50%" y="50%" dominantBaseline="central" textAnchor="middle">{value}%</text></svg>
}

function MetricCard({ icon: Icon, label, value, unit, detail, color }) {
  return (
    <article className="metric-card">
      <div className="metric-top"><span className={`metric-icon ${color}`}><Icon size={17} /></span></div>
      <p className="metric-label">{label}</p>
      <div className="metric-value-row"><strong>{value}</strong>{unit && <span>{unit}</span>}</div>
      <div className="metric-bottom"><small>{detail}</small></div>
    </article>
  )
}

function formatNutrient(value, key) {
  if (key === 'calories_kcal') return Math.round(value).toLocaleString()
  return Number(value).toLocaleString(undefined, { maximumFractionDigits: 1 })
}

function DashboardPage({ onNavigate, displayName, user }) {
  const [snapshot, setSnapshot] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    let active = true
    const dates = getRecentDateKeys(7)
    setLoading(true)
    setError('')
    Promise.all([
      getProfile(),
      getProgressSummary(),
      Promise.all(dates.map((date) => getNutritionSummary(date, new Date().getTimezoneOffset()))),
      getWorkoutPlans(),
    ])
      .then(([profile, progress, summaries, plans]) => {
        if (!active) return
        setSnapshot({ profile, progress, summaries, plans })
      })
      .catch((requestError) => { if (active) setError(requestError.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [user.id, retry])

  if (loading) {
    return <div className="page-content dashboard-page"><section className="panel profile-loading">Loading your account dashboard…</section></div>
  }

  if (error || !snapshot) {
    return <div className="page-content dashboard-page"><section className="panel planner-empty" role="alert"><span className="recovery-icon"><Info size={17} /></span><div><h2>Dashboard data unavailable</h2><p>{error || 'Your account data could not be loaded.'}</p><button className="button button-secondary" onClick={() => setRetry((value) => value + 1)}>Retry</button></div></section></div>
  }

  const { profile, progress, summaries, plans = [] } = snapshot
  const currentWeight = getLatestWeight(profile, progress)
  const bmi = calculateBmi(currentWeight, profile?.height_cm)
  const todayKey = getLocalDateKey()
  const todaySummary = summaries.find((summary) => summary.date === todayKey) || summaries.at(-1)
  const todayNutrition = summarizeVerifiedNutritionEntries(todaySummary?.entries || [])
  const chartData = summaries.map((summary) => {
    const nutrition = summarizeVerifiedNutritionEntries(summary.entries || [])
    const date = new Date(`${summary.date}T12:00:00`)
    return {
      day: date.toLocaleDateString(undefined, { weekday: 'short' }),
      date: summary.date,
      entries: summary.entries?.length || 0,
      ...Object.fromEntries(NUTRIENT_SERIES.map(({ key }) => [key, nutrition.hasVerifiedData ? nutrition.totals[key] : null])),
      hasVerifiedData: nutrition.hasVerifiedData,
      unverifiedEntryCount: nutrition.unverifiedEntryCount,
    }
  })
  const loggedDays = chartData.filter((day) => day.hasVerifiedData).length
  const chartHasLogs = chartData.some((day) => day.entries > 0)
  const historyExists = (progress.history || []).length > 0
  const weeklySessions = progress.weekly_sessions || []
  const completedSessions = weeklySessions.reduce((total, day) => total + Number(day.sessions || 0), 0)
  const workoutGoal = Number(profile?.workouts_per_week || 0)
  const consistency = workoutGoal ? Math.min(100, Math.round((completedSessions / workoutGoal) * 100)) : 0
  const recentSessions = weeklySessions.filter((day) => Number(day.sessions) > 0).slice().reverse()
  const profileGoal = profile?.fitness_goal?.replaceAll('_', ' ')

  const todayIndex = (new Date().getDay() + 6) % 7
  const selectedPlan = plans[0] || null
  const todayPlan = selectedPlan?.days?.find((day) => day.day_index === todayIndex) || null
  const todayMuscles = todayPlan?.exercises
    ?.flatMap((item) => item.exercise?.primary_muscles || [])
    ?.filter((muscle, index, muscles) => muscles.indexOf(muscle) === index)
    ?.slice(0, 3)
    ?.join(' · ') || 'Rest or recovery day'

  return (
    <div className="page-content dashboard-page">
      <div className="welcome-row">
        <div><p className="eyebrow"><span className="sunrise">✦</span> {new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).toUpperCase()}</p><h1>Good morning, {displayName}<span className="welcome-period">.</span></h1><p className="welcome-subtitle">Your latest account data, all in one place.</p></div>
        <button className="button button-primary" onClick={() => onNavigate('tracking')}><Play size={16} fill="currentColor" /> Start a workout</button>
      </div>

      <div className="metric-grid">
        <MetricCard icon={Weight} label="Current weight" value={currentWeight === null ? '--' : currentWeight.toFixed(1)} unit={currentWeight === null ? '' : 'kg'} detail={historyExists ? 'Latest recorded weight' : profile ? 'Saved profile weight' : 'Save your profile to add weight'} color="lime" />
        <MetricCard icon={HeartPulse} label="Body mass index" value={bmi === null ? '--' : bmi.toFixed(1)} unit={bmi === null ? '' : 'BMI'} detail={bmi === null ? 'Height and weight are required' : `Calculated from ${profile.height_cm} cm and current weight`} color="cyan" />
        <MetricCard icon={Flame} label="Calories today" value={todayNutrition.hasVerifiedData ? formatNutrient(todayNutrition.totals.calories_kcal, 'calories_kcal') : '--'} unit={todayNutrition.hasVerifiedData ? 'kcal' : ''} detail={todayNutrition.hasVerifiedData ? 'Verified logged foods' : todayNutrition.hasLogs ? 'No verified nutrition values' : 'No food logged today'} color="orange" />
        <MetricCard icon={Target} label="Protein today" value={todayNutrition.hasVerifiedData ? formatNutrient(todayNutrition.totals.protein_g, 'protein_g') : '--'} unit={todayNutrition.hasVerifiedData ? 'g' : ''} detail={todayNutrition.hasVerifiedData ? 'Verified logged foods' : todayNutrition.hasLogs ? 'No verified nutrition values' : 'No food logged today'} color="violet" />
      </div>

      <div className="dashboard-grid dashboard-grid-main">
        <section className="panel nutrition-chart-panel">
          <SectionHeading title="Nutrition overview" detail="Verified intake · last 7 days" />
          <div className="chart-legend">{NUTRIENT_SERIES.map((series) => <span key={series.key}><i className="legend-square" style={{ background: series.color }} /> {series.label} <b>{series.unit}</b></span>)}</div>
          {loggedDays ? (
            <div className="chart-wrap chart-wrap-tall">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 4, left: -18, bottom: 0 }} barGap={2}>
                  <CartesianGrid vertical={false} stroke="#262c2e" strokeDasharray="3 4" />
                  <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#858e8f', fontSize: 11 }} dy={10} />
                  <YAxis yAxisId="calories" axisLine={false} tickLine={false} tick={{ fill: '#657071', fontSize: 10 }} />
                  <YAxis yAxisId="macros" orientation="right" hide domain={[0, 'dataMax + 10']} />
                  <Tooltip content={<ChartTooltip />} cursor={{ fill: '#202627' }} />
                  {NUTRIENT_SERIES.map((series) => <Bar key={series.key} yAxisId={series.axis} dataKey={series.key} name={series.label} fill={series.color} radius={[3, 3, 0, 0]} maxBarSize={12} />)}
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="nutrition-empty-state">{chartHasLogs ? 'Logged foods do not have verified nutrient values yet.' : 'No foods logged in the last 7 days.'}</div>
          )}
          {chartData.some((day) => day.unverifiedEntryCount > 0) && <div className="chart-footnote"><Info size={13} /> Unverified food entries are excluded from totals.</div>}
        </section>

        <section className="panel weekly-panel">
          <SectionHeading title="Workout consistency" detail="Last 7 days" action={<button className="icon-button subtle-button" aria-label="Open progress" onClick={() => onNavigate('progress')}><ArrowRight size={16} /></button>} />
          <div className="week-summary"><div><strong>{profile ? `${completedSessions}` : '--'}{profile && <span>/{workoutGoal}</span>}</strong><small>{profile ? 'completed sessions' : 'Save a profile for a goal'}</small></div><div className="week-ring"><ProgressRing value={consistency} /><span>WEEKLY<br />GOAL</span></div></div>
          <div className="week-days">{weeklySessions.map((day) => { const date = new Date(`${day.date}T12:00:00`); const isToday = day.date === todayKey; const done = Number(day.sessions) > 0; return <div key={day.date} className={`week-day ${done ? 'week-day-done' : ''} ${isToday ? 'week-day-today' : ''}`} title={`${day.date}: ${done ? 'Workout completed' : 'No workout recorded'}`}><span>{date.toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 1)}</span><i>{done ? <Check size={13} /> : isToday ? <span className="day-today-dot" /> : null}</i></div> })}</div>
          <div className="weekly-divider" />
          <div className="next-session"><span className="session-art"><Dumbbell size={18} /></span><div><small>PROFILE GOAL</small><b>{profile ? `${workoutGoal} workouts per week` : 'Not set'}</b></div><button className="round-arrow" aria-label="Open profile" onClick={() => onNavigate('profile')}><ArrowRight size={16} /></button></div>
        </section>
      </div>

      <div className="dashboard-grid dashboard-grid-bottom">
        <section className="panel activity-panel">
          <SectionHeading title="Recent activity" detail="Completed workouts · last 7 days" action={<button className="text-button" onClick={() => onNavigate('progress')}>Progress <ArrowRight size={14} /></button>} />
          <div className="activity-list">{recentSessions.length ? recentSessions.map((day) => <div className="activity-row" key={day.date}><div className="activity-avatar lime"><Activity size={14} /></div><div className="activity-copy"><b>Workout completed</b><span>{new Date(`${day.date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}</span></div><div className="activity-detail"><span>Account session</span><b>{day.sessions} session{day.sessions === 1 ? '' : 's'}</b></div></div>) : <div className="nutrition-empty-state">No completed workouts in the last 7 days.</div>}</div>
        </section>
        <section className="insight-panel">
          <div className="insight-heading"><span className="insight-spark"><CalendarDays size={16} /></span><span>PROFILE SNAPSHOT</span><span className="insight-preview">{profile ? 'SAVED' : 'NEEDED'}</span></div>
          {profile ? <><h2>{profile.age} years · {profile.height_cm} cm</h2><p>{currentWeight === null ? 'Current weight is unavailable.' : `Current weight ${currentWeight.toFixed(1)} kg · BMI ${bmi?.toFixed(1) ?? 'unavailable'}.`} Your fitness focus is {profileGoal || 'not set'} at {profile.experience_level} level.</p><div className="insight-bottom"><span><span className="insight-dot" /> {workoutGoal} workouts / week</span><button onClick={() => onNavigate('profile')}>View profile <ArrowRight size={14} /></button></div></> : <><h2>Complete your profile.</h2><p>Save your height, weight, training goal, experience, and weekly frequency to personalize your account dashboard.</p><div className="insight-bottom"><span><span className="insight-dot" /> No profile saved</span><button onClick={() => onNavigate('profile')}>Add profile <ArrowRight size={14} /></button></div></>}
          <div className="insight-lines" />
        </section>
      </div>
      <div className="dashboard-footer"><span>ACCOUNT DATA · VERIFIED NUTRIENTS ONLY</span><button onClick={() => setRetry((value) => value + 1)}>Refresh dashboard <ArrowRight size={13} /></button></div>

      <div className="dashboard-reference-mobile">
        <header className="dashboard-reference-header">
          <button className="dashboard-reference-avatar" onClick={() => onNavigate('profile')} aria-label="Open profile">
            {displayName.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}
          </button>
          <button className="dashboard-reference-user" onClick={() => onNavigate('profile')}>
            <strong>Hi {displayName}<span>👋</span></strong>
            <small>Stay consistent!</small>
          </button>
          <button className="dashboard-reference-bell" onClick={() => onNavigate('recommendations')} aria-label="Open recommendations"><Bell size={16} /></button>
        </header>

        <button className="dashboard-reference-weekly" onClick={() => onNavigate('progress')}>
          <div className="dashboard-reference-weekly-label">
            <span className="dashboard-reference-weekly-icon"><CalendarDays size={18} /></span>
            <span><small>Weekly Goal</small><b>{completedSessions} / {workoutGoal || 0} workouts!</b></span>
          </div>
          <strong>{consistency}%</strong>
          <span className="dashboard-reference-progress"><i style={{ width: `${consistency}%` }} /></span>
        </button>

        <div className="dashboard-reference-metrics">
          <button onClick={() => onNavigate('progress')}><span><Weight size={16} /></span><b>Weight</b><strong>{currentWeight === null ? '--' : currentWeight.toFixed(1)} <small>{currentWeight === null ? '' : 'kg'}</small></strong></button>
          <button onClick={() => onNavigate('profile')}><span className="violet"><HeartPulse size={16} /></span><b>BMI</b><strong>{bmi === null ? '--' : bmi.toFixed(1)}</strong></button>
          <button onClick={() => onNavigate('nutrition')}><span className="orange"><Flame size={16} /></span><b>Calories</b><strong>{todayNutrition.hasVerifiedData ? Math.round(todayNutrition.totals.calories_kcal).toLocaleString() : '--'} <small>{todayNutrition.hasVerifiedData ? `/2200 kcal` : ''}</small></strong></button>
          <button onClick={() => onNavigate('nutrition')}><span className="violet"><Target size={16} /></span><b>Protein</b><strong>{todayNutrition.hasVerifiedData ? Math.round(todayNutrition.totals.protein_g) : '--'} <small>{todayNutrition.hasVerifiedData ? `/140 g` : ''}</small></strong></button>
        </div>

        <button className="dashboard-reference-today" onClick={() => onNavigate(todayPlan ? 'tracking' : 'planner')}>
          <span className="dashboard-reference-today-icon"><Dumbbell size={18} /></span>
          <span><strong>{todayPlan?.focus || "Today's Plan"}</strong><small>{todayMuscles}</small></span>
          <ArrowRight size={17} />
        </button>
      </div>

      <div className="premium-mobile-daily">
        <section className="premium-daily-card">
          <div>
            <span>DAILY CHALLENGE</span>
            <h2>{profile ? 'Build today’s consistency' : 'Plan your first workout'}</h2>
            <p>{profile ? `${completedSessions}/${workoutGoal || 0} workouts complete this week` : 'Save your profile to personalize training'}</p>
          </div>
          <button aria-label="Open today’s workout" onClick={() => onNavigate(todayPlan ? 'tracking' : 'planner')}><Play size={18} fill="currentColor" /></button>
        </section>
        <div className="premium-date-strip">
          {weeklySessions.map((day) => {
            const date = new Date(`${day.date}T12:00:00`)
            const done = Number(day.sessions) > 0
            return <button key={day.date} className={day.date === todayKey ? 'active' : done ? 'done' : ''} onClick={() => onNavigate(done ? 'progress' : 'tracking')}><small>{date.toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 2)}</small><b>{date.getDate()}</b>{done && <i />}</button>
          })}
        </div>
      </div>
    </div>
  )
}

export default DashboardPage
