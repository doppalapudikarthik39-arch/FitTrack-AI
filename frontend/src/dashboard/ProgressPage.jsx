import { useEffect, useState } from 'react'
import { Activity, ArrowDownRight, ArrowUpRight, Award, CalendarDays, CheckCircle2, Dumbbell, TrendingUp, Weight } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { getProgressSummary, saveWeightEntry } from '../auth/progress-client.js'

function SectionHeading({ title, detail, action }) {
  return <div className="section-heading"><div><h2>{title}</h2>{detail && <span>{detail}</span>}</div>{action}</div>
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return <div className="chart-tooltip"><span>{label}</span>{payload.map((item) => <strong key={item.dataKey} style={{ color: item.color }}>{item.name}: {item.value}</strong>)}</div>
}

function ProgressPage() {
  const [progress, setProgress] = useState(null)
  const [period, setPeriod] = useState('8 weeks')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [weightValue, setWeightValue] = useState('')
  const [weightDate, setWeightDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [weightSaving, setWeightSaving] = useState(false)
  const [weightMessage, setWeightMessage] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    getProgressSummary()
      .then((payload) => { if (active) setProgress(payload) })
      .catch((requestError) => { if (active) setError(requestError.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [retry])

  const submitWeight = async (event) => {
    event.preventDefault()
    const weight = Number(weightValue)
    if (!Number.isFinite(weight) || weight < 25 || weight > 400) {
      setWeightMessage('Enter a weight from 25 to 400 kg.')
      return
    }
    setWeightSaving(true)
    setWeightMessage('')
    try {
      await saveWeightEntry({
        weight_kg: weight,
        recorded_at: `${weightDate}T12:00:00`,
      })
      setWeightValue('')
      setWeightMessage('Weight entry saved.')
      setRetry((value) => value + 1)
    } catch (requestError) {
      setWeightMessage(requestError.message)
    } finally {
      setWeightSaving(false)
    }
  }

  if (loading) return <div className="page-content"><section className="panel profile-loading">Loading your progress metrics…</section></div>
  if (error || !progress) return <div className="page-content"><section className="panel planner-empty" role="alert"><div><h2>Progress data unavailable</h2><p>{error || 'Your account progress could not be loaded.'}</p><button className="button button-secondary" onClick={() => setRetry((value) => value + 1)}>Retry</button></div></section></div>

  const history = (progress.history || []).map((entry) => ({
    recordedAt: new Date(entry.recorded_at),
    label: new Date(entry.recorded_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    weight: Number(entry.weight_kg),
  }))
  const cutoff = new Date()
  cutoff.setDate(cutoff.getDate() - (period === '8 weeks' ? 56 : 28))
  const filteredHistory = history.filter((entry) => entry.recordedAt >= cutoff)
  const weeklySessions = progress.weekly_sessions || []
  const consistencyData = weeklySessions.map((item) => ({
    day: new Date(`${item.date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 1),
    sessions: Number(item.sessions || 0),
  }))
  const currentWeight = progress.current_weight_kg != null && Number.isFinite(Number(progress.current_weight_kg)) ? Number(progress.current_weight_kg) : null
  const weightChange = history.length >= 2 && Number.isFinite(progress.weight_change_kg) ? progress.weight_change_kg : null
  const completedSessions = weeklySessions.reduce((total, item) => total + Number(item.sessions || 0), 0)
  const goalSessions = Number(progress.workout_goal || 0)

  return (
    <div className="page-content progress-tracking-page">
      <PageHeading
        title="Progress"
        description="Your actual weigh-ins and completed training sessions."
        action={<div className="segmented-control period-control"><button className={period === '8 weeks' ? 'selected' : ''} onClick={() => setPeriod('8 weeks')}>8 weeks</button><button className={period === '4 weeks' ? 'selected' : ''} onClick={() => setPeriod('4 weeks')}>4 weeks</button></div>}
      />
      <form className="progress-weight-form panel" onSubmit={submitWeight}>
        <div>
          <span className="mini-overline">WEIGH-IN</span>
          <strong>Record your weight</strong>
        </div>
        <label>
          <span>DATE</span>
          <input type="date" value={weightDate} max={new Date().toISOString().slice(0, 10)} onChange={(event) => setWeightDate(event.target.value)} required />
        </label>
        <label>
          <span>WEIGHT</span>
          <div className="unit-input"><input type="number" min="25" max="400" step="0.1" value={weightValue} onChange={(event) => setWeightValue(event.target.value)} placeholder="kg" required /><b>kg</b></div>
        </label>
        <button className="button button-primary" type="submit" disabled={weightSaving}>{weightSaving ? 'Saving…' : 'Save weigh-in'}</button>
        {weightMessage && <small className="weight-form-message">{weightMessage}</small>}
      </form>
      <div className="progress-highlight-grid">
        <div className="panel progress-highlight"><span className="progress-icon lime"><Weight size={17} /></span><small>WEIGHT CHANGE</small><strong>{weightChange === null ? '--' : `${weightChange >= 0 ? '+' : ''}${weightChange.toFixed(1)}`} <i>{weightChange === null ? '' : 'kg'}</i></strong><span className="progress-hint">{weightChange === null ? 'Log two weigh-ins to compare' : <><ArrowDownRight size={14} /> Between recorded entries</>}</span><div className="highlight-watermark"><Weight size={76} /></div></div>
        <div className="panel progress-highlight"><span className="progress-icon violet"><Dumbbell size={17} /></span><small>WORKOUT CONSISTENCY</small><strong>{completedSessions} <i>/ {goalSessions || '--'} sessions</i></strong><span className="progress-hint"><ArrowUpRight size={14} /> Completed in the last 7 days</span><div className="highlight-watermark"><Activity size={76} /></div></div>
        <div className="panel progress-highlight"><span className="progress-icon cyan"><TrendingUp size={17} /></span><small>CURRENT WEIGHT</small><strong>{currentWeight === null ? '--' : currentWeight.toFixed(1)} <i>{currentWeight === null ? '' : 'kg'}</i></strong><span className="progress-hint">{history.length ? 'Latest recorded weigh-in' : currentWeight === null ? 'No profile weight available' : 'Saved profile weight'}</span><div className="highlight-watermark"><TrendingUp size={76} /></div></div>
      </div>
      <div className="progress-chart-grid">
        <section className="panel progress-weight-panel">
          <SectionHeading title="Weight trend" detail="Recorded history · kg" action={<span className="text-button"><CalendarDays size={14} /> Last {period}</span>} />
          {filteredHistory.length ? <div className="chart-wrap progress-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={filteredHistory} margin={{ top: 16, right: 10, left: -18, bottom: 0 }}><CartesianGrid vertical={false} stroke="#252b2d" strokeDasharray="3 4" /><XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#778181', fontSize: 10 }} dy={10} /><YAxis domain={[Math.min(...filteredHistory.map((item) => item.weight)) - 2, Math.max(...filteredHistory.map((item) => item.weight)) + 2]} axisLine={false} tickLine={false} tick={{ fill: '#778181', fontSize: 10 }} /><Tooltip content={<ChartTooltip />} /><Line dataKey="weight" name="Weight" type="monotone" stroke="#f28a35" strokeWidth={2.5} dot={{ fill: '#f28a35', stroke: '#171b1c', strokeWidth: 3, r: 4 }} activeDot={{ r: 6 }} /></LineChart></ResponsiveContainer></div> : <div className="nutrition-empty-state">No weigh-ins recorded for this period.</div>}
        </section>
        <section className="panel progress-workout-panel">
          <SectionHeading title="Workout consistency" detail="Last 7 days" />
          {consistencyData.length ? <div className="chart-wrap consistency-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={consistencyData} margin={{ top: 10, right: 0, left: -24, bottom: 0 }}><CartesianGrid vertical={false} stroke="#252b2d" strokeDasharray="3 4" /><XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#778181', fontSize: 10 }} dy={8} /><YAxis hide domain={[0, 1.4]} /><Tooltip content={<ChartTooltip />} cursor={{ fill: '#202020' }} /><Bar dataKey="sessions" name="Sessions" fill="#f28a35" radius={[4, 4, 0, 0]} maxBarSize={24} /></BarChart></ResponsiveContainer></div> : <div className="nutrition-empty-state">No workout history available.</div>}
          <div className="consistency-caption"><span><i /> Completed</span><b>{completedSessions} / {goalSessions || '--'} goal</b></div>
        </section>
      </div>
      <section className="panel progress-table-panel">
        <SectionHeading title="Milestones" detail="From saved account records" />
        <div className="milestone-row"><span className="milestone-icon lime"><Award size={16} /></span><div><b>{completedSessions} sessions in the last 7 days</b><small>Workout history · {new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</small></div><span className="milestone-state"><CheckCircle2 size={14} /> {completedSessions ? 'Recorded' : 'No sessions'}</span></div>
        <div className="milestone-row"><span className="milestone-icon violet"><TrendingUp size={16} /></span><div><b>{currentWeight === null ? 'No current weight available' : `${currentWeight.toFixed(1)} kg current weight`}</b><small>{weightChange === null ? 'Trend · add another weigh-in to compare' : `Trend · ${weightChange >= 0 ? 'upward' : 'downward'} change`}</small></div><span className="milestone-state"><CheckCircle2 size={14} /> {currentWeight === null ? 'Pending' : 'Updated'}</span></div>
      </section>
    </div>
  )
}

function PageHeading({ title, description, action }) {
  return <div className="page-heading"><div><p className="eyebrow">YOUR PERFORMANCE</p><h1>{title}</h1><p className="page-description">{description}</p></div>{action && <div className="heading-action">{action}</div>}</div>
}

export default ProgressPage
