import { useEffect, useState } from 'react'
import { CalendarDays, Info, Pencil, Plus, Search, Trash2, Utensils, X } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { addFoodLog, clearFoodLogs, deleteFoodLog, getFoodLogs, getNutritionSummary, searchFoods, updateFoodLog } from '../auth/nutrition-client.js'
import { getRecentDateKeys, summarizeVerifiedNutritionEntries } from '../dashboard/dashboard-data.js'

function todayValue() {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function SectionHeading({ title, detail, action }) {
  return <div className="section-heading"><div><h2>{title}</h2>{detail && <span>{detail}</span>}</div>{action}</div>
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return <div className="chart-tooltip"><span>{label}</span>{payload.map((item) => <strong key={item.dataKey} style={{ color: item.color }}>{item.name}: {Math.round(item.value).toLocaleString()} kcal</strong>)}</div>
}

function NutritionPage({ onToast }) {
  const [date, setDate] = useState(todayValue)
  const [source, setSource] = useState('indian_foods')
  const [query, setQuery] = useState('')
  const [foods, setFoods] = useState([])
  const [selectedFood, setSelectedFood] = useState(null)
  const [quantity, setQuantity] = useState('100')
  const [mealType, setMealType] = useState('lunch')
  const [logs, setLogs] = useState([])
  const [summary, setSummary] = useState(null)
  const [weeklySummaries, setWeeklySummaries] = useState([])
  const [editingEntry, setEditingEntry] = useState(null)
  const [loading, setLoading] = useState(true)
  const [searching, setSearching] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let mounted = true
    setLoading(true)
    const dates = getRecentDateKeys(7, new Date(`${date}T12:00:00`))
    Promise.all([
      getFoodLogs(date),
      Promise.all(dates.map((day) => getNutritionSummary(day))),
    ])
      .then(([entries, dailySummaries]) => {
        if (!mounted) return
        const dailySummary = dailySummaries.find((item) => item.date === date)
        setLogs(entries)
        setSummary(dailySummary)
        setWeeklySummaries(dailySummaries)
        setError('')
      })
      .catch((requestError) => { if (mounted) setError(requestError.message) })
      .finally(() => { if (mounted) setLoading(false) })
    return () => { mounted = false }
  }, [date])

  useEffect(() => {
    let mounted = true
    const timer = window.setTimeout(() => {
      setSearching(true)
      searchFoods(query, source)
        .then((items) => {
          if (!mounted) return
          setFoods(items)
          setSelectedFood((current) => items.find((item) => item.id === current?.id) || null)
          setError('')
        })
        .catch((requestError) => {
          if (!mounted) return
          setFoods([])
          setSelectedFood(null)
          setError(requestError.message)
        })
        .finally(() => { if (mounted) setSearching(false) })
    }, 220)
    return () => { mounted = false; window.clearTimeout(timer) }
  }, [query, source])

  const refreshDaily = async () => {
    const dates = getRecentDateKeys(7, new Date(`${date}T12:00:00`))
    const [entries, dailySummaries] = await Promise.all([
      getFoodLogs(date),
      Promise.all(dates.map((day) => getNutritionSummary(day))),
    ])
    setLogs(entries)
    setWeeklySummaries(dailySummaries)
    const dailySummary = dailySummaries.find((item) => item.date === date)
    setSummary(dailySummary)
  }

  const saveEntry = async (event) => {
    event.preventDefault()
    if (!selectedFood || Number(quantity) <= 0) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await addFoodLog({ food_item_id: selectedFood.id, quantity_g: Number(quantity), meal_type: mealType })
      await refreshDaily()
      setNotice(`${selectedFood.name} added to your food log.`)
      onToast('Food log saved')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSaving(false)
    }
  }

  const removeEntry = async (id) => {
    setError('')
    try {
      await deleteFoodLog(id)
      await refreshDaily()
      setNotice('Food log entry removed.')
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const saveEditedEntry = async () => {
    if (!editingEntry || Number(editingEntry.quantity_g) <= 0) return
    setError('')
    try {
      await updateFoodLog(editingEntry.id, {
        quantity_g: Number(editingEntry.quantity_g),
        meal_type: editingEntry.meal_type,
      })
      await refreshDaily()
      setEditingEntry(null)
      setNotice('Food log entry updated.')
      onToast('Food log updated')
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const clearDay = async () => {
    if (!window.confirm(`Remove all ${logs.length} food log entries for ${date}?`)) return
    setError('')
    try {
      await clearFoodLogs(date)
      await refreshDaily()
      setNotice('Food log entries removed.')
      onToast('Food log cleared')
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const nutrients = selectedFood?.nutrient_data || {}
  const nutritionNotice = !summary?.entries?.length
    ? 'No food has been logged for this date.'
    : summary.calculated
      ? 'Verified nutrients are scaled to the quantities you logged.'
      : summary.unavailable_reason || 'Some food entries do not have verifiable nutrient values.'
  const weeklyData = weeklySummaries.map((dailySummary) => {
    const nutrition = summarizeVerifiedNutritionEntries(dailySummary.entries || [])
    return {
      day: new Date(`${dailySummary.date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short' }),
      calories: nutrition.hasVerifiedData ? nutrition.totals.calories_kcal : null,
      hasLogs: nutrition.hasLogs,
    }
  })
  const hasVerifiedWeeklyIntake = weeklyData.some((day) => day.calories !== null)

  return (
    <div className="page-content nutrition-tracker-page">
      <div className="page-heading"><div><p className="eyebrow">NUTRITION LOG</p><h1>Nutrition</h1><p className="page-description">Search the supplied food catalog and log what you ate.</p></div><label className="nutrition-date-picker"><CalendarDays size={15} /><input type="date" value={date} onChange={(event) => setDate(event.target.value)} aria-label="Nutrition date" /></label></div>
      {error && <div className="profile-feedback profile-feedback-error" role="alert">{error}</div>}
      {notice && <div className="profile-feedback profile-feedback-success">{notice}</div>}
      <div className="nutrition-summary-grid">
        <section className="panel nutrition-calorie-card">
          <div className="nutrition-kicker"><span className="metric-icon orange"><Utensils size={17} /></span><span>DAILY NUTRIENTS</span><span className="nutrition-today">{date}</span></div>
          <div className="basis-warning"><Info size={15} /><span>{nutritionNotice}</span></div>
          <div className="unavailable-macros">{[['Calories', 'calories_kcal', 'kcal'], ['Protein', 'protein_g', 'g'], ['Carbohydrates', 'carbohydrates_g', 'g'], ['Fat', 'fats_g', 'g']].map(([label, key, unit]) => { const value = summary?.calculated ? summary.totals?.[key] : null; return <div key={key}><span>{label}</span><b>{value ?? 'Unavailable'}{value != null && ` ${unit}`}</b></div> })}</div>
        </section>
        <section className="panel nutrition-macro-card"><SectionHeading title="Food log" detail={`${logs.length} entries for selected date`} /><div className="nutrition-log-summary"><strong>{logs.length}</strong><span>items logged</span><small>{logs.reduce((sum, item) => sum + item.quantity_g, 0).toLocaleString()} g logged</small></div></section>
      </div>
      <section className="panel nutrition-trend-panel">
        <SectionHeading title="Calorie history" detail="Verified daily intake · last 7 days" action={<span className="nutrition-today">{new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>} />
        {hasVerifiedWeeklyIntake ? (
          <div className="chart-wrap nutrition-chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyData} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#dfe4ec" strokeDasharray="3 4" />
                <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#78839a', fontSize: 11 }} dy={8} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#78839a', fontSize: 10 }} />
                <Tooltip content={<ChartTooltip />} cursor={{ fill: '#edf1f8' }} />
                <Bar dataKey="calories" name="Calories" fill="#6c8cff" radius={[6, 6, 0, 0]} maxBarSize={34} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : <div className="nutrition-empty-state">{weeklyData.some((day) => day.hasLogs) ? 'Logged foods do not have verified calorie values yet.' : 'No verified nutrition totals for this week.'}</div>}
      </section>
      <div className="nutrition-main-grid">
        <section className="panel food-log-panel">
          <SectionHeading title="Food log" detail={new Date(`${date}T12:00:00`).toLocaleDateString()} action={<div className="nutrition-log-actions">{loading && <span className="plan-preview-tag">LOADING</span>}{logs.length > 0 && <button className="text-button" onClick={clearDay}>Clear day</button>}</div>} />
          <div className="meal-list">{['breakfast', 'lunch', 'dinner', 'snack'].map((meal) => { const entries = logs.filter((entry) => entry.meal_type === meal); return <div className="meal-group" key={meal}><div className="meal-heading"><b>{meal[0].toUpperCase() + meal.slice(1)}</b><span>{entries.length ? `${entries.length} ${entries.length === 1 ? 'item' : 'items'}` : 'No items yet'}</span></div>{entries.map((entry) => { const editing = editingEntry?.id === entry.id; return <div className="food-log-row" key={entry.id}><span className="food-dot"><Utensils size={15} /></span>{editing ? <div className="nutrition-food-edit"><b>{entry.food.name}</b><div><input aria-label="Edit quantity in grams" type="number" min="0.1" max="5000" step="0.1" value={editingEntry.quantity_g} onChange={(event) => setEditingEntry((current) => ({ ...current, quantity_g: event.target.value }))} /><select aria-label="Edit meal" value={editingEntry.meal_type} onChange={(event) => setEditingEntry((current) => ({ ...current, meal_type: event.target.value }))}><option value="breakfast">Breakfast</option><option value="lunch">Lunch</option><option value="dinner">Dinner</option><option value="snack">Snack</option></select><button className="text-button" type="button" onClick={saveEditedEntry}>Save</button><button className="icon-button" type="button" aria-label="Cancel edit" onClick={() => setEditingEntry(null)}><X size={14} /></button></div></div> : <><div className="food-log-copy"><b>{entry.food.name}</b><span>{entry.quantity_g} g · {entry.food.basis_description}</span></div>{entry.calculated_nutrients ? <strong>{Math.round(entry.calculated_nutrients.calories_kcal)} <small>kcal</small></strong> : <strong>Unavailable <small>nutrients</small></strong>}<button className="icon-button subtle-button" type="button" title="Edit food" aria-label={`Edit ${entry.food.name}`} onClick={() => setEditingEntry({ id: entry.id, quantity_g: String(entry.quantity_g), meal_type: entry.meal_type })}><Pencil size={14} /></button><button className="icon-button subtle-button remove-food" type="button" title="Remove food" aria-label={`Remove ${entry.food.name}`} onClick={() => removeEntry(entry.id)}><Trash2 size={14} /></button></>}</div> })}</div> })}{!loading && logs.length === 0 && <div className="nutrition-empty-state">No foods logged for this date.</div>}</div>
        </section>
        <section className="panel add-food-panel">
          <SectionHeading title="Add food" detail="Indian food dataset" />
          <form onSubmit={saveEntry}>
            <label className="form-label" htmlFor="nutrition-search">FOOD ITEM</label>
            <div className="food-search-box"><Search size={16} /><input id="nutrition-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search Indian foods" autoComplete="off" />{searching && <span className="search-loading">Searching</span>}</div>
            <div className="nutrition-source-line"><span>Indian food catalog</span><small>Unverified food bases are not scaled into nutrient totals.</small></div>
            <div className="food-search-results nutrition-results">{foods.length ? foods.map((food) => <button type="button" className={selectedFood?.id === food.id ? 'food-result-selected' : ''} key={food.id} onClick={() => setSelectedFood(food)}><span>{food.name}</span><small>{food.basis_description}</small></button>) : !searching && <div className="no-search-results">{query ? 'No matching foods found.' : 'No catalog rows available.'}</div>}</div>
            {selectedFood && <div className="food-source-values"><b>{selectedFood.name}</b><span>{selectedFood.basis_description}</span><small>Source-reported values (not scaled): {Object.entries(nutrients).filter(([, value]) => value != null).slice(0, 4).map(([key, value]) => `${key.replaceAll('_', ' ')} ${value}`).join(' · ') || 'unavailable'}</small></div>}
            <div className="form-fields-row">
              <label><span className="form-label">QUANTITY</span><div className="unit-input"><input type="number" min="0.1" max="5000" step="0.1" value={quantity} onChange={(event) => setQuantity(event.target.value)} required /><span>g</span></div></label>
              <label><span className="form-label">MEAL</span><select value={mealType} onChange={(event) => setMealType(event.target.value)}><option value="breakfast">Breakfast</option><option value="lunch">Lunch</option><option value="dinner">Dinner</option><option value="snack">Snack</option></select></label>
            </div>
            <button className="button button-primary add-food-submit" type="submit" disabled={saving || !selectedFood}><Plus size={15} /> {saving ? 'Saving…' : 'Add to food log'}</button>
          </form>
          <div className="nutrition-data-note"><Info size={14} /><p>Daily totals include verified per-100 g nutrient values scaled to your logged quantity. Entries without a confirmed basis remain visible but are excluded from totals.</p></div>
        </section>
      </div>
    </div>
  )
}

export default NutritionPage
