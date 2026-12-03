// Stats → Overview → Daily form: Readiness, ML Body Twin, Vitals, Daily Check-In,
// Habits, Joint/Pain Map, and Learned Insights. Pure local-first & privacy-preserving.
import { useEffect, useMemo, useState } from 'react'
import { t, tn } from '../lib/i18n.js'
import { fmtNum, todayISO } from '../lib/format.js'
import { MOBILE, nativePlatform } from '../lib/mobile.js'
import { loadHealth, onHealthChange, syncNutrition } from '../lib/health-sync.js'
import { vitalsSummary } from '../lib/vitals.js'
import { FORM_KEYS, formDays, formOf, formScore, offerCheckin, withForm } from '../lib/daily-form.js'
import { useStore } from '../store/useStore.js'
import { Button } from './ui.jsx'
import { formInsights, insightProgress, workoutPerformance } from '../lib/form-insights.js'
import { displayScale } from '../lib/effort.js'
import { computeReadiness } from '../lib/readiness.js'
import { habitsOf, withHabits, habitStreak } from '../lib/day-habits.js'
import { painOf, withPain } from '../lib/pain-log.js'
import { MEAL_TYPES, searchFoodOnline, mealsOf, withMealItem, removeMealItem, dailyMacroTotals } from '../lib/meal-log.js'
import { timeOfDayPerformance, learnedPreferences, adherenceAndDrift } from '../lib/habit-engine.js'
import {
  extractFeatures,
  predictSessionStrength,
  fitBodyModelFromHistory,
  learnedFeatureDrivers,
  banisterSimulation,
  detectBiometricAnomaly,
  predictSkipRisk,
  estimateDynamicTDEE,
  exerciseRoiAndAcwr,
} from '../lib/ml-body-model.js'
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

const DRIVER_LABEL = {
  sleep: () => t('Sleep quality'),
  energy: () => t('Daily energy'),
  sore: () => t('Soreness'),
  stress: () => t('Stress load'),
  hrvZ: () => t('HRV baseline'),
  rhrZ: () => t('Resting HR'),
  hydrationL: () => t('Hydration'),
  proteinG: () => t('Protein intake'),
  fatigue: () => t('Muscle fatigue'),
  gapDays: () => t('Rest days'),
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

function Vital({ label, value, unit, usual }) {
  return <div className="dfc-vital">
    <span className="dfc-vital-k">{label}</span>
    <b>{value}{unit && <i> {unit}</i>}</b>
    <span className="dfc-vital-s">{usual || '\u00a0'}</span>
  </div>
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
  const [platform, setPlatform] = useState(null)
  const [expanded, setExpanded] = useState(true)
  const [mealType, setMealType] = useState('lunch')
  const [foodQuery, setFoodQuery] = useState('')
  const [foodResults, setFoodResults] = useState([])
  const [searchingFood, setSearchingFood] = useState(false)
  useEffect(() => {
    if (!MOBILE) return
    let gone = false
    loadHealth().then(f => { if (!gone) setH(f) }).catch(() => {})
    nativePlatform().then(p => { if (!gone) setPlatform(p) }).catch(() => {})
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

  const showFull = !offer && (days.length > 0 || !!anyVital || Object.keys(habitsOf(S, today) || {}).length > 0 || painOf(S, today).length > 0 || S.dailyForm === true)
  const readiness = useMemo(() => (showFull ? computeReadiness(S, { vitals }) : null), [showFull, S, vitals])
  const tod = useMemo(() => (needPerf && showFull ? timeOfDayPerformance(S, perf) : null), [needPerf, showFull, S, perf])
  const prefs = useMemo(() => (needPerf && showFull ? learnedPreferences(S) : null), [needPerf, showFull, S])
  const drift = useMemo(() => (needPerf && showFull ? adherenceAndDrift(S) : null), [needPerf, showFull, S])
  const mlModel = useMemo(() => (showFull ? (S.mlModel?.n >= 1 ? S.mlModel : (needPerf && S.workouts?.length >= 3 ? fitBodyModelFromHistory(S, { vitals, perf }) : null)) : null), [showFull, needPerf, S, vitals, perf])
  const mlPredPct = useMemo(() => {
    if (!mlModel || mlModel.n < 3) return null
    const pred = predictSessionStrength(mlModel, extractFeatures(S, today, { vitals }))
    return Math.round((pred - 1) * 100)
  }, [mlModel, S, today, vitals])
  const mlDrivers = useMemo(() => (mlModel ? learnedFeatureDrivers(mlModel) : []), [mlModel])
  const banister = useMemo(() => (showFull && S.workouts?.length >= 3 ? banisterSimulation(S) : null), [showFull, S])
  const anomaly = useMemo(() => (showFull ? detectBiometricAnomaly(S, { vitals }) : { status: 'normal', flags: [] }), [showFull, S, vitals])
  const skipRisk = useMemo(() => (showFull && S.workouts?.length >= 3 ? predictSkipRisk(S) : null), [showFull, S])
  const tdee = useMemo(() => (showFull ? estimateDynamicTDEE(S) : null), [showFull, S])
  const roiAcwr = useMemo(() => (showFull && S.workouts?.length >= 3 ? exerciseRoiAndAcwr(S) : null), [showFull, S])

  const todayForm = formOf(S, today) || {}
  const todayHabits = habitsOf(S, today) || {}
  const todayPain = painOf(S, today)
  const todayMeals = mealsOf(S, today)
  const hasHabitsOrPain = Object.keys(todayHabits).length > 0 || todayPain.length > 0 || todayMeals.length > 0

  if (!days.length && !anyVital && !hasHabitsOrPain && S.dailyForm !== true && !offer) return null

  const setOn = v => useStore.getState().update(s => { s.dailyForm = v })
  if (offer && !days.length && !anyVital && !hasHabitsOrPain) return <div className="card dform-card" data-daily-form="offer">
    <CardHead icon="moon" tint="var(--indigo)" eyebrow={t('Daily form')} title={t('Check in before workouts?')}
      sub={t('Four taps on sleep, energy, soreness and stress. On a rough day openGym offers to go lighter, and after a few weeks you see what your good days have in common.')} />
    <div className="card-head-indent row" style={{ gap: 8, marginTop: 10 }}>
      <Button size="sm" variant="tinted" icon="check" onClick={() => setOn(true)}>{t('Turn it on')}</Button>
      <Button size="sm" variant="ghost" onClick={() => setOn(false)}>{t('Not for me')}</Button>
    </div>
  </div>

  const setFormKey = (key, val) => useStore.getState().update(s => {
    const cur = formOf(s, today) || {}
    s.dayForm = withForm(s.dayForm, today, { ...cur, [key]: cur[key] === val ? null : val })
  })
  const toggleHabit = key => useStore.getState().update(s => {
    const cur = habitsOf(s, today) || {}
    s.dayHabits = withHabits(s.dayHabits, today, { ...cur, [key]: !cur[key] })
  })
  const bumpHabitNum = (key, delta, max) => useStore.getState().update(s => {
    const cur = habitsOf(s, today) || {}
    const next = Math.max(0, Math.min(max, (Number(cur[key]) || 0) + delta))
    s.dayHabits = withHabits(s.dayHabits, today, { ...cur, [key]: next })
  })
  const cyclePain = area => useStore.getState().update(s => {
    const cur = painOf(s, today)
    const found = cur.find(p => p.area === area)
    let next
    if (!found) next = [...cur, { area, severity: 5, kind: 'sore' }]
    else if (found.severity < 8) next = cur.map(p => (p.area === area ? { ...p, severity: 8, kind: 'sharp' } : p))
    else next = cur.filter(p => p.area !== area)
    s.painLog = withPain(s.painLog, today, next)
  })
  const runFoodSearch = async e => {
    e?.preventDefault?.()
    if (!foodQuery.trim()) return
    setSearchingFood(true)
    const res = await searchFoodOnline(foodQuery.trim())
    setFoodResults(res)
    setSearchingFood(false)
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
  const title = score != null
    ? (score >= 3.5 ? t('Today looks like a good one') : score > 2.5 ? t('Today is a middling sort of day') : t('Today is a take-it-easy day'))
    : t('How your days and your workouts line up')
  const sub = recent.length ? tn('{0} check-in in the last two weeks', '{0} check-ins in the last two weeks', recent.length) : null

  const shown = insights.filter(x => !x.flat).slice(0, 3)
  const flatOnes = insights.filter(x => x.flat)
  const progress = !insights.length ? insightProgress(S, { vitals, perf }) : null
  const hm = m => { const hh = Math.floor(m / 60), mm = Math.round(m % 60); return mm ? t('{0} h {1} min', fmtNum(hh), fmtNum(mm)) : t('{0} h', fmtNum(hh)) }
  const usual = (u, f) => (u ? t('Usually {0}', f(u)) : null)

  const creatineStreak = habitStreak(S, 'creatine', today)
  const HABIT_CHIPS = [
    ['creatine', creatineStreak > 1 ? t('Creatine ({0}d)', fmtNum(creatineStreak)) : t('Creatine')],
    ['electrolytes', t('Electrolytes')],
    ['sauna', t('Sauna')],
    ['coldPlunge', t('Cold plunge')],
    ['stretching', t('Stretching')],
    ['walk', t('Walk')],
  ]
  const PAIN_CHIPS = [
    ['shoulder_L', t('L Shoulder')],
    ['shoulder_R', t('R Shoulder')],
    ['elbow_L', t('L Elbow')],
    ['lower_back', t('Lower back')],
    ['knee_L', t('L Knee')],
    ['knee_R', t('R Knee')],
  ]
  const bandLabel = readiness?.band === 'peak' ? t('Peak') : readiness?.band === 'normal' ? t('Normal') : readiness?.band === 'caution' ? t('Caution') : t('Recover')

  return <div className="card dform-card" data-daily-form>
    <CardHead icon="moon" tint="var(--indigo)" eyebrow={t('Daily form & ML Twin')} title={title} sub={sub}
      right={<Button size="sm" variant="ghost" onClick={() => setExpanded(e => !e)}>{expanded ? t('Less') : t('More')}</Button>} />

    <div className="dfc-hero">
      <div className="dfc-hero-item">
        <span className="dfc-hero-k">{t('Readiness')}</span>
        <span className="dfc-hero-v">{fmtNum(readiness?.score ?? 72)} · {bandLabel}</span>
      </div>
      <div className="dfc-hero-item">
        <span className="dfc-hero-k">{t('ML Forecast')}</span>
        <span className="dfc-hero-v">{mlPredPct != null ? `${signed(mlPredPct)}%` : t('Learning')}</span>
      </div>
      <div className="dfc-hero-item">
        <span className="dfc-hero-k">{t('Form / Taper')}</span>
        <span className="dfc-hero-v">{banister ? (banister.peakInDays > 0 ? t('Peak {0}d', fmtNum(banister.peakInDays)) : t('Ready')) : '—'}</span>
      </div>
    </div>

    {anomaly.status !== 'normal' && <div className="dfc-sec" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <span className={anomaly.status === 'alert' ? 'dfc-badge-alert' : 'dfc-badge-warn'}>
        {anomaly.status === 'alert' ? t('Recovery alert: strain/illness signal') : t('Watch: elevated strain markers')}
      </span>
      <span className="small muted">{anomaly.flags.join(' · ')}</span>
    </div>}

    {anyVital && <>
      <div className="dfc-vitals">
        {vs.sleep && <Vital label={t('Sleep')} value={hm(vs.sleep.v)} usual={usual(vs.sleep.usual, hm)} />}
        {vs.rhr && <Vital label={t('Resting heart rate')} value={fmtNum(vs.rhr.v)} unit="bpm" usual={usual(vs.rhr.usual, v => fmtNum(v))} />}
        {vs.hrv && <Vital label={vitals.hrvKind === 'sdnn' ? t('HRV (SDNN)') : t('HRV (RMSSD)')} value={fmtNum(vs.hrv.v)} unit="ms" usual={usual(vs.hrv.usual, v => fmtNum(v))} />}
        {vs.steps && <Vital label={vs.steps.d === today ? t('Steps today') : t('Steps')} value={fmtNum(vs.steps.v)} usual={usual(vs.steps.usual, v => fmtNum(v))} />}
      </div>
      <div className="small dim dfc-src">{platform === 'ios' ? t('From Apple Health, read-only, on this phone only.') : t('From Health Connect, read-only, on this phone only.')}</div>
    </>}

    {expanded && <>
      <div className="dfc-sec">
        <div className="dfc-sec-head">
          <span>{t('Quick check-in')}</span>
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
          <span>{t('Daily habits & fuel')}</span>
          <span>{tdee ? t('TDEE ~{0} kcal', fmtNum(tdee.tdee)) : ''}</span>
        </div>
        <div className="dfc-chips">
          <Button size="sm" variant={todayHabits.hydrationL > 0 ? 'tinted' : 'ghost'} onClick={() => bumpHabitNum('hydrationL', 0.5, 10)}>
            {t('Water {0}L', fmtNum(todayHabits.hydrationL || 0))}
          </Button>
          <Button size="sm" variant={todayHabits.proteinG > 0 ? 'tinted' : 'ghost'} onClick={() => bumpHabitNum('proteinG', 25, 400)}>
            {t('Protein {0}g', fmtNum(todayHabits.proteinG || 0))}
          </Button>
          <Button size="sm" variant={todayHabits.kcal > 0 ? 'tinted' : 'ghost'} onClick={() => bumpHabitNum('kcal', 300, 8000)}>
            {t('{0} kcal', fmtNum(todayHabits.kcal || 0))}
          </Button>
          {HABIT_CHIPS.map(([k, label]) => (
            <Button key={k} size="sm" variant={todayHabits[k] ? 'tinted' : 'ghost'} onClick={() => toggleHabit(k)}>{label}</Button>
          ))}
        </div>
      </div>

      <div className="dfc-sec">
        <div className="dfc-sec-head">
          <span>{t('Meals & nutrition')}</span>
          <span>{todayMeals.length > 0 ? `${fmtNum(dailyMacroTotals(todayMeals).kcal)} kcal · ${fmtNum(dailyMacroTotals(todayMeals).proteinG)}g P` : t('Online lookup')}</span>
        </div>
        <div className="dfc-chips">
          {MEAL_TYPES.map(mt => (
            <Button key={mt} size="sm" variant={mealType === mt ? 'tinted' : 'ghost'} onClick={() => setMealType(mt)}>
              {t(mt.charAt(0).toUpperCase() + mt.slice(1))}
            </Button>
          ))}
        </div>
        <form className="dfc-meal-form" onSubmit={runFoodSearch}>
          <input
            type="text"
            className="dfc-meal-input"
            value={foodQuery}
            onChange={e => setFoodQuery(e.target.value)}
            placeholder={t('e.g. 200g chicken breast, 2 boiled eggs')}
          />
          <Button size="sm" variant="tinted" type="submit" disabled={searchingFood}>
            {searchingFood ? t('...') : t('Search')}
          </Button>
        </form>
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

      <div className="dfc-sec">
        <div className="dfc-sec-head">
          <span>{t('Joint & soreness map')}</span>
          <span>{t('Tap: sore → sharp → clear')}</span>
        </div>
        <div className="dfc-chips">
          {PAIN_CHIPS.map(([area, label]) => {
            const p = todayPain.find(x => x.area === area)
            return <Button key={area} size="sm" variant={p ? 'tinted' : 'ghost'} onClick={() => cyclePain(area)}>
              {p ? `${label} (${fmtNum(p.severity)})` : label}
            </Button>
          })}
        </div>
      </div>
    </>}

    {(mlDrivers.length > 0 || tod?.peakWindow || prefs?.rpeBias || drift?.drifting || skipRisk?.suggestExpress || roiAcwr?.acwrSpikes?.length > 0 || roiAcwr?.topRoi?.length > 0) && (
      <div className="dfc-ins">
        {mlDrivers.length > 0 && <div className="dfc-in">
          <div className="dfc-in-m">
            <span className="dfc-in-t">{t('ML Body Twin ({0} sessions learned)', fmtNum(mlModel.n))}</span>
            <span className="dfc-in-s">
              {mlDrivers.map(d => `${(DRIVER_LABEL[d.key]?.() || d.key)} ${d.weight > 0 ? '+' : '−'}${fmtNum(Math.round(Math.abs(d.weight) * 100))}%`).join(' · ')}
            </span>
          </div>
        </div>}
        {skipRisk?.suggestExpress && <div className="dfc-in">
          <div className="dfc-in-m">
            <span className="dfc-in-t">{t('Skip risk elevated ({0}%)', fmtNum(Math.round(skipRisk.probability * 100)))}</span>
            <span className="dfc-in-s">{t('Try an Express 25-min session to keep momentum')}</span>
          </div>
        </div>}
        {roiAcwr?.acwrSpikes?.length > 0 && <div className="dfc-in">
          <div className="dfc-in-m">
            <span className="dfc-in-t">{t('Workload spike: {0} ({1}x)', roiAcwr.acwrSpikes[0].muscle, fmtNum(roiAcwr.acwrSpikes[0].acwr))}</span>
            <span className="dfc-in-s">{t('{0} sets this week vs {1} avg', fmtNum(roiAcwr.acwrSpikes[0].acuteSets), fmtNum(roiAcwr.acwrSpikes[0].chronicAvg))}</span>
          </div>
        </div>}
        {tod?.peakWindow && <div className="dfc-in">
          <div className="dfc-in-m">
            <span className="dfc-in-t">{t('Peak training window: {0}', tod.peakWindow)}</span>
            {tod.strengthSpreadPct != null && <span className="dfc-in-s">{t('+{0}% strength vs off-peak sessions', fmtNum(tod.strengthSpreadPct))}</span>}
          </div>
        </div>}
        {prefs?.rpeBias && <div className="dfc-in">
          <div className="dfc-in-m">
            <span className="dfc-in-t">{prefs.rpeBias.note === 'tends_to_overestimate_rir' ? t('RIR tends to read slightly optimistic') : t('Effort ratings are well calibrated')}</span>
            <span className="dfc-in-s">{t('Based on {0} consecutive working sets', fmtNum(prefs.rpeBias.pairs))}</span>
          </div>
        </div>}
        {drift?.drifting && <div className="dfc-in">
          <div className="dfc-in-m">
            <span className="dfc-in-t">{t('Session gap longer than usual ({0}d vs {1}d)', fmtNum(drift.currentGapDays), fmtNum(drift.usualGapDays))}</span>
            <span className="dfc-in-s">{t('An express session today keeps momentum')}</span>
          </div>
        </div>}
      </div>
    )}

    {shown.length > 0 && <div className="dfc-ins" data-insights>
      {shown.map(x => { const w = insightWords(x, S); return <div className="dfc-in" key={x.factor + x.metric}>
        <div className="dfc-in-m"><span className="dfc-in-t">{w.title}</span><span className="dfc-in-s">{w.sub}</span></div>
        <span className={'dfc-in-v' + (x.diff > 0 ? ' up' : ' down')}>{w.value}</span>
      </div> })}
    </div>}
    {!shown.length && flatOnes.length > 0 && <div className="small muted dfc-note">{t('So far your good and rough days end in about the same workouts. Nice and steady.')}</div>}
    {progress && <div className="small muted dfc-note">{t('Insights show up once there is enough to compare: {0} of {1} workouts so far.', fmtNum(Math.min(progress.have, progress.need)), fmtNum(progress.need))}</div>}
    {insights.length > 0 && <div className="small dim dfc-note">{t('Patterns, not proof. Sleep is rarely the only thing that changed that day.')}</div>}
  </div>
}

function isoBack(iso, n) {
  const d = new Date(iso + 'T12:00:00')
  d.setDate(d.getDate() - n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
