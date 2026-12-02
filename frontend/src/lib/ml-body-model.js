// Pure On-Device Self-Training ML Body Twin (lib/ml-body-model.js).
// Zero external hardware or camera: learns solely from logged workouts, dayForm,
// dayHabits, painLog, bodyweight, and phone-synced vitals.

import { workoutDay, sessionVolume } from './history.js'
import { isWarmupRow, hasCompletedWork } from './workout-model.js'
import { formOf } from './daily-form.js'
import { habitsOf } from './day-habits.js'
import { vitalsBaseline } from './vitals.js'
import { fatigueOf } from './recovery.js'
import { workoutPerformance } from './form-insights.js'
import { EXIDX } from './exercises.js'
import { musclesOf } from './muscles.js'

const DAY = 86400000
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
const r2 = v => Math.round(v * 100) / 100
const sigmoid = z => 1 / (1 + Math.exp(-clamp(z, -12, 12)))

export const ML_FEATURE_KEYS = Object.freeze([
  'sleep',
  'energy',
  'sore',
  'stress',
  'hrvZ',
  'rhrZ',
  'hydrationL',
  'proteinG',
  'fatigue',
  'gapDays',
])

export function createDefaultMlModel() {
  return {
    version: 1,
    bias: 1.0,
    weights: Object.fromEntries(ML_FEATURE_KEYS.map(k => [k, 0])),
    n: 0,
    mae: null,
    updatedAt: null,
  }
}

/**
 * Extract a bounded, centered feature vector for a given date `iso`.
 */
export function extractFeatures(S, iso, { vitals = null, now = Date.now() } = {}) {
  const f = formOf(S, iso) || {}
  const h = habitsOf(S, iso) || {}
  const base = vitals ? vitalsBaseline(vitals, iso) : null
  const fatigueMap = Array.isArray(S?.workouts) ? fatigueOf(S.workouts, Date.parse(iso + 'T12:00:00Z') || now) : {}
  const fVals = Object.values(fatigueMap)
  const avgFatigue = fVals.length ? fVals.reduce((a, b) => a + b, 0) / fVals.length : 0

  const days = [...new Set((S?.workouts || []).map(workoutDay).filter(d => d && d < iso))].sort()
  const gapDays = days.length
    ? clamp(Math.round((Date.parse(iso + 'T12:00:00Z') - Date.parse(days.at(-1) + 'T12:00:00Z')) / DAY), 0, 14)
    : 2

  return {
    sleep: f.sleep != null ? (f.sleep - 3) / 2 : 0,
    energy: f.energy != null ? (f.energy - 3) / 2 : 0,
    sore: f.sore != null ? (f.sore - 3) / 2 : 0,
    stress: f.stress != null ? (f.stress - 3) / 2 : 0,
    hrvZ: base?.hrv?.z != null ? clamp(base.hrv.z / 2, -1.5, 1.5) : 0,
    rhrZ: base?.rhr?.z != null ? clamp(base.rhr.z / 2, -1.5, 1.5) : 0,
    hydrationL: h.hydrationL != null ? clamp((h.hydrationL - 2.5) / 2, -1, 1) : 0,
    proteinG: h.proteinG != null ? clamp((h.proteinG - 140) / 80, -1, 1) : 0,
    fatigue: clamp(avgFatigue * 2 - 0.5, -0.5, 1.5),
    gapDays: clamp((gapDays - 2) / 4, -0.5, 2),
  }
}

/** Predict expected normalized strength ratio (1.0 = personal baseline). */
export function predictSessionStrength(model, features) {
  const m = model && typeof model === 'object' ? model : createDefaultMlModel()
  let y = Number.isFinite(m.bias) ? m.bias : 1.0
  for (const k of ML_FEATURE_KEYS) {
    y += (Number(m.weights?.[k]) || 0) * (Number(features?.[k]) || 0)
  }
  return clamp(r2(y), 0.75, 1.25)
}

/**
 * Online SGD update step with L2 ridge regularization.
 */
export function trainBodyModelStep(model, features, actualStrength, { lr = 0.04, l2 = 0.015, now = Date.now() } = {}) {
  if (!Number.isFinite(actualStrength) || actualStrength <= 0.5 || actualStrength >= 1.5) return model
  const m = model && typeof model === 'object'
    ? { ...model, weights: { ...createDefaultMlModel().weights, ...(model.weights || {}) } }
    : createDefaultMlModel()

  const pred = predictSessionStrength(m, features)
  const err = actualStrength - pred
  const nextN = (m.n || 0) + 1
  const nextBias = clamp(m.bias + lr * err, 0.85, 1.15)
  const nextWeights = {}
  for (const k of ML_FEATURE_KEYS) {
    const w = Number(m.weights[k]) || 0
    const x = Number(features?.[k]) || 0
    nextWeights[k] = Math.round(clamp(w + lr * (err * x - l2 * w), -0.35, 0.35) * 10000) / 10000
  }
  const absErr = Math.abs(err)
  const nextMae = m.mae == null ? r2(absErr) : r2(m.mae * 0.85 + absErr * 0.15)
  return { version: 1, bias: Math.round(nextBias * 10000) / 10000, weights: nextWeights, n: nextN, mae: nextMae, updatedAt: now }
}

/**
 * Train/refresh the personal ML model across historical workouts with performance ratios.
 */
export function fitBodyModelFromHistory(S, { vitals = null, now = Date.now(), perf = null } = {}) {
  let model = createDefaultMlModel()
  const rows = Array.isArray(perf) ? perf : workoutPerformance(S)
  for (const p of rows) {
    if (p.strength == null || !p.d) continue
    const feats = extractFeatures(S, p.d, { vitals, now })
    model = trainBodyModelStep(model, feats, p.strength, { now })
  }
  return model
}

/** Return top positive and negative learned feature drivers from `model`. */
export function learnedFeatureDrivers(model) {
  const weights = model?.weights || {}
  return Object.entries(weights)
    .map(([key, weight]) => ({ key, weight: Math.round(weight * 1000) / 1000 }))
    .filter(d => Math.abs(d.weight) >= 0.008)
    .sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight))
    .slice(0, 4)
}

/**
 * Banister Fitness-Fatigue Impulse-Response Model (tau1 = 42d fitness, tau2 = 7d fatigue).
 * Forecasts net readiness over the next 7 rest days to find peak readiness timing.
 */
export function banisterSimulation(S, now = Date.now()) {
  const tauFit = 42
  const tauFat = 7
  const today = new Date(now).toISOString().slice(0, 10)
  const byDay = new Map()

  for (const w of S?.workouts || []) {
    const d = workoutDay(w)
    if (!d || d > today) continue
    let sets = 0
    for (const en of w.entries || []) {
      for (const s of en.sets || []) {
        if (s && !isWarmupRow(s) && hasCompletedWork(s)) sets++
      }
    }
    if (sets > 0) byDay.set(d, (byDay.get(d) || 0) + Math.min(sets, 35) / 15)
  }

  let fitness = 0
  let fatigue = 0
  const decayFit = Math.exp(-1 / tauFit)
  const decayFat = Math.exp(-1 / tauFat)

  for (let i = 60; i >= 0; i--) {
    const d = new Date(now - i * DAY).toISOString().slice(0, 10)
    const load = byDay.get(d) || 0
    fitness = fitness * decayFit + load * 0.6
    fatigue = fatigue * decayFat + load * 1.1
  }

  const netForm = r2(fitness - fatigue)
  let bestDay = 0
  let bestForm = netForm
  let simFit = fitness
  let simFat = fatigue
  for (let d = 1; d <= 7; d++) {
    simFit *= decayFit
    simFat *= decayFat
    const f = simFit - simFat
    if (f > bestForm + 0.05) {
      bestForm = f
      bestDay = d
    }
  }

  return {
    fitness: r2(fitness),
    fatigue: r2(fatigue),
    netForm,
    peakInDays: bestDay,
  }
}

/**
 * Multivariate Overtraining / Illness Anomaly Detector using 28-day vitals + check-in.
 */
export function detectBiometricAnomaly(S, { vitals = null, now = Date.now() } = {}) {
  const today = new Date(now).toISOString().slice(0, 10)
  const base = vitals ? vitalsBaseline(vitals, today) : null
  const form = formOf(S, today)
  const flags = []
  let sq = 0
  let dims = 0

  if (base?.hrv?.z != null) {
    dims++
    if (base.hrv.z < -1.5) flags.push('hrv_drop')
    sq += Math.max(0, -base.hrv.z) ** 2
  }
  if (base?.rhr?.z != null) {
    dims++
    if (base.rhr.z > 1.5) flags.push('rhr_spike')
    sq += Math.max(0, base.rhr.z) ** 2
  }
  if (base?.sleepMin?.z != null) {
    dims++
    if (base.sleepMin.z < -1.5) flags.push('sleep_drop')
    sq += Math.max(0, -base.sleepMin.z) ** 2
  }
  if (form?.stress != null && form.stress >= 4) {
    dims++
    flags.push('high_stress')
    sq += (form.stress - 2.5) ** 2
  }
  if (form?.sore != null && form.sore >= 4) {
    dims++
    flags.push('high_soreness')
    sq += (form.sore - 2.5) ** 2
  }

  const score = dims > 0 ? r2(Math.sqrt(sq / dims)) : 0
  const status = score >= 1.8 || flags.length >= 3 ? 'alert' : score >= 1.1 || flags.length >= 2 ? 'watch' : 'normal'
  return { status, score, flags }
}

/**
 * Logistic Skip-Risk Classifier: predicts probability of skipping or cutting a session short.
 */
export function predictSkipRisk(S, { now = Date.now() } = {}) {
  const today = new Date(now).toISOString().slice(0, 10)
  const form = formOf(S, today)
  const days = [...new Set((S?.workouts || []).map(workoutDay).filter(Boolean))].sort()
  const gapDays = days.length
    ? Math.max(0, Math.round((Date.parse(today + 'T12:00:00Z') - Date.parse(days.at(-1) + 'T12:00:00Z')) / DAY))
    : 0
  const hour = new Date(now).getHours()

  let z = -1.4
  if (form?.sleep != null && form.sleep <= 2) z += 1.1
  if (form?.energy != null && form.energy <= 2) z += 0.9
  if (form?.stress != null && form.stress >= 4) z += 0.8
  if (gapDays >= 4) z += 0.7
  if (hour >= 20) z += 0.6

  const probability = r2(sigmoid(z))
  const risk = probability >= 0.65 ? 'high' : probability >= 0.4 ? 'medium' : 'low'
  return { probability, risk, suggestExpress: probability >= 0.55 }
}

/**
 * Dynamic TDEE Estimator combining logged daily kcal (dayHabits) and bodyweight trend.
 */
export function estimateDynamicTDEE(S, now = Date.now()) {
  const from = new Date(now - 28 * DAY).toISOString().slice(0, 10)
  const kcals = []
  for (const [d, h] of Object.entries(S?.dayHabits || {})) {
    if (d >= from && Number(h?.kcal) > 500) kcals.push(Number(h.kcal))
  }
  const weights = (S?.bodyweight || [])
    .filter(b => b && typeof b.d === 'string' && b.d >= from && Number(b.w) > 20)
    .sort((a, b) => (a.d < b.d ? -1 : 1))

  if (kcals.length < 5 || weights.length < 2) return null
  const avgKcal = Math.round(kcals.reduce((a, b) => a + b, 0) / kcals.length)
  const first = weights[0]
  const last = weights.at(-1)
  const spanDays = Math.max(7, Math.round((Date.parse(last.d + 'T12:00:00Z') - Date.parse(first.d + 'T12:00:00Z')) / DAY))
  const deltaKg = Number(last.w) - Number(first.w)
  const dailySurplus = Math.round((deltaKg * 7700) / spanDays)
  const tdee = Math.max(1000, Math.min(6000, avgKcal - dailySurplus))
  const weeklyRateKg = r2((deltaKg / spanDays) * 7)

  return { tdee, avgKcal, weeklyRateKg, samples: kcals.length }
}

/**
 * Acute:Chronic Workload Ratio (ACWR) per muscle + Exercise ROI ranking.
 */
export function exerciseRoiAndAcwr(S, now = Date.now()) {
  const from28 = new Date(now - 28 * DAY).toISOString().slice(0, 10)
  const from7 = new Date(now - 7 * DAY).toISOString().slice(0, 10)
  const muscleSets7 = new Map()
  const muscleSets28 = new Map()
  const exE1rm = new Map()

  for (const w of S?.workouts || []) {
    const d = workoutDay(w)
    if (!d || d < from28) continue
    for (const en of w.entries || []) {
      if (!en?.id) continue
      const ex = EXIDX[en.id]
      const muscles = ex ? Object.entries(musclesOf(ex) || {}) : []
      let doneSets = 0
      let top = 0
      for (const s of en.sets || []) {
        if (!s || isWarmupRow(s) || !hasCompletedWork(s)) continue
        doneSets++
        const est = (Number(s.w) || 0) * (1 + (Number(s.r ?? s.reps) || 0) / 30)
        if (est > top) top = est
      }
      if (doneSets > 0) {
        for (const [slug, wt] of muscles) {
          if (wt < 0.5) continue
          muscleSets28.set(slug, (muscleSets28.get(slug) || 0) + doneSets)
          if (d >= from7) muscleSets7.set(slug, (muscleSets7.get(slug) || 0) + doneSets)
        }
      }
      if (top > 0) {
        const list = exE1rm.get(en.id) || []
        list.push({ d, top })
        exE1rm.set(en.id, list)
      }
    }
  }

  const acwrSpikes = []
  for (const [slug, s28] of muscleSets28) {
    const chronicWeekly = s28 / 4
    const acute = muscleSets7.get(slug) || 0
    if (chronicWeekly >= 2) {
      const ratio = r2(acute / chronicWeekly)
      if (ratio >= 1.5) acwrSpikes.push({ muscle: slug, acwr: ratio, acuteSets: acute, chronicAvg: r2(chronicWeekly) })
    }
  }

  const topRoi = []
  for (const [id, pts] of exE1rm) {
    if (pts.length < 3) continue
    pts.sort((a, b) => (a.d < b.d ? -1 : 1))
    const first = pts[0].top
    const last = pts.at(-1).top
    if (first > 0) {
      const gainPct = Math.round(((last - first) / first) * 1000) / 10
      if (gainPct > 0) topRoi.push({ id, gainPct, sessions: pts.length })
    }
  }

  return {
    acwrSpikes: acwrSpikes.sort((a, b) => b.acwr - a.acwr).slice(0, 4),
    topRoi: topRoi.sort((a, b) => b.gainPct - a.gainPct).slice(0, 5),
  }
}
