// Minimal Daily Form: Readiness, Quick Check-in (Sleep, Energy, Soreness, Stress),
// and Meals & Nutrition (online macro search + Health Connect NutritionRecord sync).
import { useEffect, useMemo, useState } from 'react'
import { t, tn } from '../lib/i18n.js'
import { fmtNum, todayISO } from '../lib/format.js'
import { MOBILE } from '../lib/mobile.js'
import { loadHealth, onHealthChange, syncNutrition } from '../lib/health-sync.js'
import { vitalsSummary } from '../lib/vitals.js'
import { FORM_KEYS, formDays, formOf, formScore, offerCheckin, withForm } from '../lib/daily-form.js'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { Button } from './ui.jsx'
import { formInsights, workoutPerformance } from '../lib/form-insights.js'
import { displayScale } from '../lib/effort.js'
import { computeReadiness } from '../lib/readiness.js'
import { habitsOf, withHabits } from '../lib/day-habits.js'
import {
  MEAL_TYPES,
  INDIAN_COMBOS,
  computeNutritionCoach,
  lookupFoodByBarcode,
  parseNutritionLabel,
  searchFoodOnline,
  mealsOf,
  withMealItem,
  removeMealItem,
  dailyMacroTotals,
} from '../lib/meal-log.js'
import { stepsForDay, stepCaloriesBurned, workoutCaloriesBurned, weightKgOf } from '../lib/steps.js'
import CardHead from './CardHead.jsx'

const FACTOR_LABEL = {
  sleepHours: () => t('After 7 hours of sleep or more'),
  sleep: () => t('When you rate your sleep 4 or 5'),
  energy: () => t('When your energy is 4 or 5'),
  sore: () => t('When soreness is 1 or 2'),
  stress: () => t('When stress is 1 or 2'),
  form: () => t('On your good-form days'),
}
const METRIC_LABEL = { strength: () => t('Estimated strength'), volume: () => t('Volume'), effort: () => t('Reps in reserve') }
const SURE = { chance: () => t('Could easily be chance'), maybe: () => t('Leaning that way'), consistent: () => t('Pretty consistent so far') }

const FORM_LABEL = {
  sleep: () => t('Sleep'),
  energy: () => t('Energy'),
  sore: () => t('Soreness'),
  stress: () => t('Stress'),
}

const signed = (n, digits = 0) => (n > 0 ? '+' : n < 0 ? '−' : '±') + fmtNum(Math.abs(Math.round(n * 10 ** digits) / 10 ** digits))

/** The words of one insight row: { title, value, sub }. */
export function insightWords(x, S) {
  const value = x.flat ? t('About the same')
    : x.metric === 'effort'
      ? (displayScale(S) === 'rpe' ? t('{0} RPE', signed(-x.diff, 1)) : t('{0} RIR', signed(x.diff, 1)))
      : signed(x.diff) + ' %'
  const sub = [METRIC_LABEL[x.metric](), t('{0} vs {1} workouts', fmtNum(x.good.n), fmtNum(x.other.n)), SURE[x.confidence]()].join(' · ')
  return { title: FACTOR_LABEL[x.factor](), value, sub }
}

let perfCache = null
export function cachedPerformance(S) {
  const key = [S.workouts, S.unit, S.oneRmFormula, S.volumeWarmups, S.volumeBodyweight, S.bodyweight]
  if (perfCache && perfCache.key.every((k, i) => k === key[i])) return perfCache.perf
  const perf = workoutPerformance(S)
  perfCache = { key, perf }
  return perf
}

export default function DailyFormCard({ S }) {
  const [h, setH] = useState(null)
  const [expanded, setExpanded] = useState(true)
  const [mealType, setMealType] = useState('lunch')
  const [foodQuery, setFoodQuery] = useState('')
  const [foodResults, setFoodResults] = useState([])
  const [searchingFood, setSearchingFood] = useState(false)
  const [pendingBarcode, setPendingBarcode] = useState(null) // { code, name, grams, kcal, proteinG, carbsG, fatG, labelText }
  const [showCombos, setShowCombos] = useState(false)

  useEffect(() => {
    if (!MOBILE) return
    let gone = false
    loadHealth().then(f => { if (!gone) setH(f) }).catch(() => {})
    const off = onHealthChange(f => { if (!gone) setH(f) })
    return () => { gone = true; off() }
  }, [])

  const vitals = h?.readVitals ? h.vitals : null
  const today = todayISO()
  const days = formDays(S)
  const vs = vitals ? vitalsSummary(vitals, today) : null
  const anyVital = vs && Object.values(vs).some(Boolean)
  const offer = offerCheckin(S)
  const needPerf = days.length > 0 || !!anyVital || S.dailyForm === true
  const perf = useMemo(() => (needPerf ? cachedPerformance(S) : []), [needPerf, S.workouts, S.unit, S.oneRmFormula, S.volumeWarmups, S.volumeBodyweight, S.bodyweight]) // eslint-disable-line react-hooks/exhaustive-deps
  const insights = useMemo(() => (needPerf ? formInsights(S, { vitals, perf }) : []), [needPerf, perf, S.dayForm, vitals]) // eslint-disable-line react-hooks/exhaustive-deps

  const showFull = !offer && (days.length > 0 || !!anyVital || mealsOf(S, today).length > 0 || S.dailyForm === true)
  const readiness = useMemo(() => (showFull ? computeReadiness(S, { vitals }) : null), [showFull, S, vitals])

  const todayForm = formOf(S, today) || {}
  const todayMeals = mealsOf(S, today)
  const hasMeals = todayMeals.length > 0

  if (!days.length && !anyVital && !hasMeals && S.dailyForm !== true && !offer) return null

  const setOn = v => useStore.getState().update(s => { s.dailyForm = v })
  if (offer && !days.length && !anyVital && !hasMeals) return <div className="card dform-card" data-daily-form="offer">
    <CardHead icon="moon" tint="var(--indigo)" eyebrow={t('Daily form')} title={t('Check in before workouts?')}
      sub={t('Quick check-in on sleep, energy, soreness, stress, and daily meals.')} />
    <div className="card-head-indent row" style={{ gap: 8, marginTop: 10 }}>
      <Button size="sm" variant="tinted" icon="check" onClick={() => setOn(true)}>{t('Turn it on')}</Button>
      <Button size="sm" variant="ghost" onClick={() => setOn(false)}>{t('Not for me')}</Button>
    </div>
  </div>

  const setFormKey = (key, val) => useStore.getState().update(s => {
    const cur = formOf(s, today) || {}
    s.dayForm = withForm(s.dayForm, today, { ...cur, [key]: cur[key] === val ? null : val })
  })

  const runFoodSearch = async e => {
    e?.preventDefault?.()
    if (!foodQuery.trim()) return
    setSearchingFood(true)
    const res = await searchFoodOnline(foodQuery.trim(), { customBarcodes: S.customBarcodes })
    setFoodResults(res)
    setSearchingFood(false)
    if (!res.length && /^\d{8,14}$/.test(foodQuery.trim())) {
      setPendingBarcode({ code: foodQuery.trim(), name: '', grams: 100, kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, labelText: '' })
    }
  }

  const scanFoodBarcode = async () => {
    try {
      const { scanCode } = await import('../lib/scan.js')
      const code = await scanCode()
      if (!code?.value) return
      setSearchingFood(true)
      const res = await lookupFoodByBarcode(code.value, { customBarcodes: S.customBarcodes })
      setSearchingFood(false)
      if (res.length) {
        setFoodResults(res)
        setFoodQuery(code.value)
        setPendingBarcode(null)
      } else {
        setPendingBarcode({ code: code.value, name: '', grams: 100, kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, labelText: '' })
        useUI.getState().toast(t('Barcode {0} not found — save it once to remember offline', code.value))
      }
    } catch (err) {
      setSearchingFood(false)
      useUI.getState().toast(err?.message === 'Scanning is only available in the app'
        ? t('Barcode camera scan works in the Android/iOS app (or type the barcode)')
        : t('Barcode scan cancelled'))
    }
  }

  const saveCustomBarcode = e => {
    e?.preventDefault?.()
    if (!pendingBarcode?.code || !pendingBarcode.name.trim()) return
    const g = Math.max(1, Number(pendingBarcode.grams) || 100)
    const factor = 100 / g
    const per100 = {
      name: pendingBarcode.name.trim().slice(0, 80),
      kcal: Math.round((Number(pendingBarcode.kcal) || 0) * factor),
      proteinG: Math.round((Number(pendingBarcode.proteinG) || 0) * factor * 10) / 10,
      carbsG: Math.round((Number(pendingBarcode.carbsG) || 0) * factor * 10) / 10,
      fatG: Math.round((Number(pendingBarcode.fatG) || 0) * factor * 10) / 10,
      fibreG: 0,
      defaultG: g,
    }
    useStore.getState().update(s => {
      s.customBarcodes = { ...(s.customBarcodes || {}), [pendingBarcode.code]: per100 }
    })
    addMeal({
      name: per100.name,
      grams: g,
      kcal: Math.round(Number(pendingBarcode.kcal) || 0),
      proteinG: Number(pendingBarcode.proteinG) || 0,
      carbsG: Number(pendingBarcode.carbsG) || 0,
      fatG: Number(pendingBarcode.fatG) || 0,
      fibreG: 0,
      source: 'custom-barcode',
    })
    setPendingBarcode(null)
    useUI.getState().toast(t('Saved {0} to offline barcode memory', per100.name))
  }

  const saveTodaysCombo = () => {
    const curItems = todayMeals.filter(m => m.mealType === mealType)
    const src = curItems.length ? curItems : todayMeals
    if (!src.length) return
    const tot = dailyMacroTotals(src)
    const grams = src.reduce((s, m) => s + (Number(m.grams) || 100), 0)
    const name = src.map(m => m.name).slice(0, 2).join(' + ').slice(0, 50)
    const combo = { id: `c_${Date.now()}`, name, mealType, grams, ...tot }
    useStore.getState().update(s => {
      s.mealCombos = [combo, ...(Array.isArray(s.mealCombos) ? s.mealCombos : [])].slice(0, 12)
    })
    useUI.getState().toast(t('Saved combo: {0}', name))
  }

  const addMeal = food => {
    const item = { ...food, mealType, id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, at: Date.now() }
    useStore.getState().update(s => {
      s.mealLog = withMealItem(s.mealLog, today, item)
      const totals = dailyMacroTotals(mealsOf(s, today))
      s.dayHabits = withHabits(s.dayHabits, today, { ...(habitsOf(s, today) || {}), kcal: totals.kcal, proteinG: totals.proteinG, carbsG: totals.carbsG, fatG: totals.fatG })
    })
    syncNutrition(item).catch(() => {})
    setFoodResults([])
    setFoodQuery('')
  }

  const delMeal = itemId => useStore.getState().update(s => {
    s.mealLog = removeMealItem(s.mealLog, today, itemId)
    const totals = dailyMacroTotals(mealsOf(s, today))
    s.dayHabits = withHabits(s.dayHabits, today, { ...(habitsOf(s, today) || {}), kcal: totals.kcal, proteinG: totals.proteinG, carbsG: totals.carbsG, fatG: totals.fatG })
  })

  const recent = days.filter(d => d.d > isoBack(today, 14))
  const todays = days.find(d => d.d === today)
  const score = todays ? formScore(todays) : null
  const bandLabel = readiness?.band === 'peak' ? t('Peak') : readiness?.band === 'normal' ? t('Normal') : readiness?.band === 'caution' ? t('Caution') : t('Recover')
  const title = score != null
    ? (score >= 3.5 ? t('Ready to train') : score > 2.5 ? t('Steady day') : t('Take it easy today'))
    : t('Daily check-in & meals')
  const sub = recent.length ? tn('{0} check-in in 14d', '{0} check-ins in 14d', recent.length) : null
  const totals = dailyMacroTotals(todayMeals)
  const bwKg = weightKgOf(S)
  const todaySteps = stepsForDay(S, vitals, today)
  const burnKcal = stepCaloriesBurned(todaySteps, bwKg) + workoutCaloriesBurned(S, today, bwKg)
  const coach = computeNutritionCoach(S, totals, burnKcal)
  const allCombos = [...(Array.isArray(S.mealCombos) ? S.mealCombos : []), ...INDIAN_COMBOS]
  const shown = insights.filter(x => !x.flat).slice(0, 2)

  return <div className="card dform-card" data-daily-form>
    <CardHead
      icon="moon"
      tint="var(--indigo)"
      eyebrow={`${t('Daily form')} · ${fmtNum(readiness?.score ?? 72)}/100 ${bandLabel}`}
      title={title}
      sub={sub}
      right={<Button size="sm" variant="ghost" onClick={() => setExpanded(e => !e)}>{expanded ? t('Hide') : t('Open')}</Button>}
    />

    {expanded && <>
      <div className="dfc-sec">
        <div className="dfc-sec-head">
          <span>{t('Check-in')}</span>
          <span>{score != null ? `${fmtNum(score)}/5` : t('Tap 1–5')}</span>
        </div>
        <div className="dfc-mini-grid">
          {FORM_KEYS.map(k => (
            <div className="dfc-mini-row" key={k}>
              <div className="small muted" style={{ marginBottom: 4 }}>{FORM_LABEL[k]()}</div>
              <div className="dfc-scale">
                {[1, 2, 3, 4, 5].map(v => (
                  <button key={v} type="button" className={'dfc-pip' + (todayForm[k] === v ? ' on' : '')} onClick={() => setFormKey(k, v)}>
                    {fmtNum(v)}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="dfc-sec">
        <div className="dfc-sec-head">
          <span>{t('Meals & nutrition')}</span>
          <span>{todayMeals.length > 0 ? `${fmtNum(totals.kcal)} kcal · ${fmtNum(totals.proteinG)}g P` : t('Online lookup')}</span>
        </div>
        <div className="dfc-chips">
          {MEAL_TYPES.map(mt => (
            <Button key={mt} size="sm" variant={mealType === mt ? 'tinted' : 'ghost'} onClick={() => setMealType(mt)}>
              {t(mt.charAt(0).toUpperCase() + mt.slice(1))}
            </Button>
          ))}
          <Button size="sm" variant={showCombos ? 'tinted' : 'ghost'} onClick={() => setShowCombos(v => !v)}>
            {t('Combos')}
          </Button>
        </div>

        {/* Protein Target Coach & Calorie Balance */}
        <div className="dfc-coach" style={{ marginTop: 6, marginBottom: 8, padding: '8px 10px', borderRadius: 10, background: 'var(--surface-2)', border: '1px solid var(--sep)' }}>
          <div className="row between small">
            <span><strong>{t('Protein')}:</strong> {fmtNum(totals.proteinG)}g / {fmtNum(coach.proteinTarget)}g</span>
            <span className="muted">{t('Net')}: {coach.netKcal >= 0 ? `+${fmtNum(coach.netKcal)}` : fmtNum(coach.netKcal)} kcal</span>
          </div>
          <div className="pbar step-pbar" style={{ marginTop: 5, marginBottom: coach.suggestions.length ? 6 : 0 }}>
            <i style={{ '--p': coach.proteinPct }} />
          </div>
          {coach.suggestions.length > 0 && (
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              <span className="small muted">{t('Boost protein:')}</span>
              {coach.suggestions.map(sw => (
                <button key={sw.name} type="button" className="chip" onClick={() => addMeal(sw)}>
                  + {sw.name} ({fmtNum(sw.proteinG)}g P)
                </button>
              ))}
            </div>
          )}
        </div>

        {showCombos && (
          <div className="dfc-meal-list" style={{ marginBottom: 8 }}>
            <div className="row between" style={{ marginBottom: 4 }}>
              <span className="small muted">{t('1-Tap Indian Meal Combos')}</span>
              {todayMeals.length > 0 && <Button size="sm" variant="ghost" onClick={saveTodaysCombo}>+ {t('Save current')}</Button>}
            </div>
            {allCombos.map(c => (
              <div className="dfc-meal-row" key={c.id}>
                <div className="dfc-meal-meta">
                  <span className="dfc-meal-name">{c.name}</span>
                  <span className="dfc-meal-macros">{fmtNum(c.kcal)} kcal · P {fmtNum(c.proteinG)}g · C {fmtNum(c.carbsG)}g · F {fmtNum(c.fatG)}g</span>
                </div>
                <Button size="sm" variant="tinted" onClick={() => addMeal(c)}>+ {t('Log')}</Button>
              </div>
            ))}
          </div>
        )}

        <form className="dfc-meal-form" onSubmit={runFoodSearch}>
          <input
            type="text"
            className="dfc-meal-input"
            value={foodQuery}
            onChange={e => setFoodQuery(e.target.value)}
            placeholder={t('e.g. 200g paneer, daal bhat, or barcode')}
          />
          <Button size="sm" variant="tinted" type="submit" disabled={searchingFood}>
            {searchingFood ? t('...') : t('Search')}
          </Button>
          <Button size="sm" variant="ghost" icon="qr" type="button" onClick={scanFoodBarcode} disabled={searchingFood} aria-label={t('Scan barcode')} />
        </form>

        {pendingBarcode && (
          <form onSubmit={saveCustomBarcode} style={{ marginTop: 8, padding: 10, borderRadius: 10, background: 'var(--surface-2)', border: '1px solid var(--acc)' }}>
            <div className="row between" style={{ marginBottom: 6 }}>
              <strong className="small">{t('Save Barcode')} ({pendingBarcode.code})</strong>
              <Button size="sm" variant="ghost" type="button" onClick={() => setPendingBarcode(null)}>×</Button>
            </div>
            <textarea
              rows={2}
              className="dfc-meal-input"
              style={{ width: '100%', marginBottom: 6 }}
              placeholder={t('Optional: paste label text e.g. "Calories 220 Protein 12g Carbs 24g Fat 8g"')}
              value={pendingBarcode.labelText}
              onChange={e => {
                const txt = e.target.value
                const parsed = parseNutritionLabel(txt)
                setPendingBarcode(p => ({ ...p, labelText: txt, ...parsed }))
              }}
            />
            <div className="row" style={{ gap: 6, marginBottom: 6 }}>
              <input className="dfc-meal-input" style={{ flex: 2 }} placeholder={t('Snack name')} value={pendingBarcode.name} onChange={e => setPendingBarcode(p => ({ ...p, name: e.target.value }))} required />
              <input className="dfc-meal-input" style={{ flex: 1 }} type="number" placeholder="g" value={pendingBarcode.grams} onChange={e => setPendingBarcode(p => ({ ...p, grams: e.target.value }))} />
            </div>
            <div className="row" style={{ gap: 6, marginBottom: 6 }}>
              <input className="dfc-meal-input" type="number" placeholder="kcal" value={pendingBarcode.kcal} onChange={e => setPendingBarcode(p => ({ ...p, kcal: e.target.value }))} />
              <input className="dfc-meal-input" type="number" placeholder="P(g)" value={pendingBarcode.proteinG} onChange={e => setPendingBarcode(p => ({ ...p, proteinG: e.target.value }))} />
              <input className="dfc-meal-input" type="number" placeholder="C(g)" value={pendingBarcode.carbsG} onChange={e => setPendingBarcode(p => ({ ...p, carbsG: e.target.value }))} />
              <input className="dfc-meal-input" type="number" placeholder="F(g)" value={pendingBarcode.fatG} onChange={e => setPendingBarcode(p => ({ ...p, fatG: e.target.value }))} />
            </div>
            <Button size="sm" variant="primary" type="submit" style={{ width: '100%' }}>{t('Save & Log Offline')}</Button>
          </form>
        )}
        {foodResults.length > 0 && <div className="dfc-meal-list">
          {foodResults.map((f, idx) => (
            <div className="dfc-meal-row" key={`${f.name}-${idx}`}>
              <div className="dfc-meal-meta">
                <span className="dfc-meal-name">{f.name} ({fmtNum(f.grams)}g)</span>
                <span className="dfc-meal-macros">{fmtNum(f.kcal)} kcal · P {fmtNum(f.proteinG)}g · C {fmtNum(f.carbsG)}g · F {fmtNum(f.fatG)}g</span>
              </div>
              <Button size="sm" variant="tinted" onClick={() => addMeal(f)}>+ {t('Add')}</Button>
            </div>
          ))}
        </div>}
        {todayMeals.length > 0 && <div className="dfc-meal-list">
          {todayMeals.map(m => (
            <div className="dfc-meal-row" key={m.id}>
              <div className="dfc-meal-meta">
                <span className="dfc-meal-name">[{m.mealType}] {m.name}</span>
                <span className="dfc-meal-macros">{fmtNum(m.kcal)} kcal · P {fmtNum(m.proteinG)}g · C {fmtNum(m.carbsG)}g · F {fmtNum(m.fatG)}g</span>
              </div>
              <Button size="sm" variant="ghost" onClick={() => delMeal(m.id)}>×</Button>
            </div>
          ))}
        </div>}
      </div>

      {shown.length > 0 && <div className="dfc-ins" data-insights>
        {shown.map(x => { const w = insightWords(x, S); return <div className="dfc-in" key={x.factor + x.metric}>
          <div className="dfc-in-m"><span className="dfc-in-t">{w.title}</span><span className="dfc-in-s">{w.sub}</span></div>
          <span className={'dfc-in-v' + (x.diff > 0 ? ' up' : ' down')}>{w.value}</span>
        </div> })}
      </div>}
    </>}
  </div>
}

function isoBack(iso, n) {
  const d = new Date(iso + 'T12:00:00')
  d.setDate(d.getDate() - n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
