// Behavioral & Pattern Learning Engine (lib/habit-engine.js):
// Learns personal time-of-day performance curves, 24h-72h lagged lifestyle/sleep correlations,
// rest-time & RPE calibration preferences, adherence drift, and builds a compact summary
// for the AI Coach. Pure & local-first.

import { workoutDay } from './history.js'
import { isWarmupRow, hasCompletedWork } from './workout-model.js'
import { rirOf } from './effort.js'
import { formOf } from './daily-form.js'
import { habitsOf } from './day-habits.js'
import { sleepHoursOn } from './vitals.js'
import { workoutPerformance } from './form-insights.js'

const DAY = 86400000
const mean = xs => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)
const median = xs => {
  if (!xs.length) return null
  const s = [...xs].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
const r2 = v => (v == null ? null : Math.round(v * 100) / 100)
const shiftIso = (iso, deltaDays) =>
  new Date(Date.parse(iso + 'T12:00:00Z') + deltaDays * DAY).toISOString().slice(0, 10)

/** Time-of-day bucket from epoch ms (local hours). */
export function timeBucketOf(ms) {
  const n = Number(ms)
  if (!(n > 0)) return null
  const h = new Date(n).getHours()
  if (h >= 5 && h < 11) return 'morning'
  if (h >= 11 && h < 17) return 'afternoon'
  if (h >= 17 && h < 22) return 'evening'
  return 'night'
}

function sessionCompletion(w) {
  let total = 0
  let done = 0
  for (const e of w?.entries || []) {
    for (const s of e?.sets || []) {
      if (isWarmupRow(s)) continue
      total++
      if (hasCompletedWork(s)) done++
    }
  }
  return total > 0 ? done / total : null
}

/**
 * Group workout strength, completion rate, and effort by time-of-day bucket.
 * Returns { buckets: { morning, afternoon, evening, night }, peakWindow, strengthSpreadPct }.
 */
export function timeOfDayPerformance(S, perf = workoutPerformance(S)) {
  const byId = new Map((perf || []).map(p => [p.id, p]))
  const buckets = {
    morning: { n: 0, strengths: [], completions: [], efforts: [] },
    afternoon: { n: 0, strengths: [], completions: [], efforts: [] },
    evening: { n: 0, strengths: [], completions: [], efforts: [] },
    night: { n: 0, strengths: [], completions: [], efforts: [] },
  }

  for (const w of S?.workouts || []) {
    const b = timeBucketOf(w?.start)
    if (!b) continue
    const rec = buckets[b]
    rec.n++
    const p = byId.get(w.id)
    if (p?.strength != null) rec.strengths.push(p.strength)
    if (p?.effort != null) rec.efforts.push(p.effort)
    const comp = sessionCompletion(w)
    if (comp != null) rec.completions.push(comp)
  }

  const summary = {}
  let best = null
  let worst = null
  for (const [k, rec] of Object.entries(buckets)) {
    if (!rec.n) continue
    const avgStrength = rec.strengths.length ? mean(rec.strengths) : null
    const avgComp = rec.completions.length ? mean(rec.completions) : null
    const avgEffort = rec.efforts.length ? mean(rec.efforts) : null
    summary[k] = {
      n: rec.n,
      strength: r2(avgStrength),
      completionRate: r2(avgComp),
      effort: r2(avgEffort),
    }
    if (rec.n >= 3 && avgStrength != null) {
      if (!best || avgStrength > best.strength) best = { window: k, strength: avgStrength }
      if (!worst || avgStrength < worst.strength) worst = { window: k, strength: avgStrength }
    }
  }

  const strengthSpreadPct =
    best && worst && worst.strength > 0 && best.window !== worst.window
      ? Math.round(((best.strength - worst.strength) / worst.strength) * 1000) / 10
      : null

  return {
    buckets: summary,
    peakWindow: best ? best.window : null,
    strengthSpreadPct,
  }
}

function pearson(xs, ys) {
  const n = xs.length
  if (n < 5) return null
  const mx = mean(xs)
  const my = mean(ys)
  let num = 0, dx = 0, dy = 0
  for (let i = 0; i < n; i++) {
    const a = xs[i] - mx
    const b = ys[i] - my
    num += a * b
    dx += a * a
    dy += b * b
  }
  const den = Math.sqrt(dx * dy)
  return den > 1e-9 ? Math.round((num / den) * 100) / 100 : null
}

/**
 * Compute correlations between 2-day/3-day rolling averages of lifestyle factors
 * (sleepHours, stress, hydrationL, proteinG, kcal) and workout strength/effort.
 */
export function laggedCorrelations(S, { vitals = null, perf = workoutPerformance(S), windowDays = 2 } = {}) {
  const factors = {
    sleepHours: d => sleepHoursOn(vitals, d),
    stress: d => formOf(S, d)?.stress ?? null,
    hydrationL: d => habitsOf(S, d)?.hydrationL ?? null,
    proteinG: d => habitsOf(S, d)?.proteinG ?? null,
    kcal: d => habitsOf(S, d)?.kcal ?? null,
  }

  const out = []
  for (const [factor, getter] of Object.entries(factors)) {
    for (const metric of ['strength', 'effort']) {
      const xs = []
      const ys = []
      for (const p of perf || []) {
        if (p[metric] == null || !p.d) continue
        const vals = []
        for (let lag = 0; lag < windowDays; lag++) {
          const v = getter(shiftIso(p.d, -lag))
          if (v != null) vals.push(v)
        }
        if (!vals.length) continue
        xs.push(mean(vals))
        ys.push(p[metric])
      }
      const r = pearson(xs, ys)
      if (r != null && Math.abs(r) >= 0.25) {
        out.push({ factor, metric, windowDays, r, n: xs.length })
      }
    }
  }
  return out.sort((a, b) => Math.abs(b.r) - Math.abs(a.r))
}

/**
 * Learn actual rest times per exercise (from set timestamps), frequent skips/aversions,
 * and RPE/RIR calibration bias from consecutive same-weight sets.
 */
export function learnedPreferences(S) {
  const restByEx = new Map()
  const exSeen = new Map()
  const exSkipped = new Map()
  let rpeOvershoots = 0
  let rpePairs = 0

  for (const w of S?.workouts || []) {
    for (const e of w?.entries || []) {
      if (!e?.id) continue
      exSeen.set(e.id, (exSeen.get(e.id) || 0) + 1)
      const workSets = (e.sets || []).filter(s => s && !isWarmupRow(s))
      const doneSets = workSets.filter(hasCompletedWork)
      if (workSets.length > 0 && doneSets.length === 0) {
        exSkipped.set(e.id, (exSkipped.get(e.id) || 0) + 1)
      }

      const times = doneSets.map(s => Number(s.doneAt || s._ts)).filter(t => t > 0).sort((a, b) => a - b)
      for (let i = 1; i < times.length; i++) {
        const sec = Math.round((times[i] - times[i - 1]) / 1000)
        if (sec >= 20 && sec <= 600) {
          if (!restByEx.has(e.id)) restByEx.set(e.id, [])
          restByEx.get(e.id).push(sec)
        }
      }

      for (let i = 0; i + 1 < doneSets.length; i++) {
        const a = doneSets[i]
        const b = doneSets[i + 1]
        const rirA = rirOf(a)
        const wa = Number(a.w), wb = Number(b.w)
        const ra = Number(a.r ?? a.reps), rb = Number(b.r ?? b.reps)
        if (rirA != null && wa > 0 && wa === wb && ra >= 4 && rb >= 1) {
          rpePairs++
          // Claimed >= 2 reps in reserve, yet reps dropped by >= 25% at the same weight
          if (rirA >= 2 && rb <= ra * 0.75) rpeOvershoots++
        }
      }
    }
  }

  const preferredRest = {}
  for (const [id, secs] of restByEx) {
    if (secs.length >= 3) preferredRest[id] = Math.round(median(secs))
  }

  const lowAdherenceExercises = []
  for (const [id, seen] of exSeen) {
    const skipped = exSkipped.get(id) || 0
    if (seen >= 3 && skipped / seen >= 0.4) {
      lowAdherenceExercises.push({ id, seen, skipped, skipRate: Math.round((skipped / seen) * 100) })
    }
  }

  const rpeBias =
    rpePairs >= 5
      ? {
          pairs: rpePairs,
          overshootRate: Math.round((rpeOvershoots / rpePairs) * 100),
          note: rpeOvershoots / rpePairs >= 0.35 ? 'tends_to_overestimate_rir' : 'calibrated',
        }
      : null

  return {
    preferredRest,
    lowAdherenceExercises: lowAdherenceExercises.sort((a, b) => b.skipRate - a.skipRate).slice(0, 8),
    rpeBias,
  }
}

/**
 * Detect adherence drift: current gap vs. usual inter-session interval, and weekdays
 * with recurring low completion.
 */
export function adherenceAndDrift(S, now = Date.now()) {
  const days = [...new Set((S?.workouts || []).map(workoutDay).filter(Boolean))].sort()
  if (days.length < 4) return { usualGapDays: null, currentGapDays: null, drifting: false, expressRecommended: false }

  const gaps = []
  for (let i = 1; i < days.length; i++) {
    const g = Math.round((Date.parse(days[i] + 'T12:00:00Z') - Date.parse(days[i - 1] + 'T12:00:00Z')) / DAY)
    if (g >= 1 && g <= 21) gaps.push(g)
  }
  const usualGapDays = gaps.length ? Math.round(median(gaps) * 10) / 10 : null
  const today = new Date(now).toISOString().slice(0, 10)
  const currentGapDays = Math.max(0, Math.round((Date.parse(today + 'T12:00:00Z') - Date.parse(days.at(-1) + 'T12:00:00Z')) / DAY))
  const drifting = usualGapDays != null && currentGapDays > Math.max(2, usualGapDays * 1.6)
  const fToday = formOf(S, today)
  const expressRecommended = drifting || (fToday?.sleep != null && fToday.sleep <= 2)

  return { usualGapDays, currentGapDays, drifting, expressRecommended }
}

/**
 * Compact, bounded "Lifter Profile & Habit Summary" for the AI Coach context.
 */
export function habitSummaryForCoach(S, { vitals = null, now = Date.now() } = {}) {
  const perf = workoutPerformance(S)
  const tod = timeOfDayPerformance(S, perf)
  const corr = laggedCorrelations(S, { vitals, perf, windowDays: 2 }).slice(0, 4)
  const prefs = learnedPreferences(S)
  const drift = adherenceAndDrift(S, now)

  const out = {}
  if (tod.peakWindow) out.peakWindow = tod.peakWindow
  if (tod.strengthSpreadPct != null) out.strengthSpreadPct = tod.strengthSpreadPct
  if (corr.length) out.correlations = corr
  if (prefs.lowAdherenceExercises.length) out.oftenSkipped = prefs.lowAdherenceExercises.map(e => e.id).slice(0, 5)
  if (prefs.rpeBias) out.rpeBias = prefs.rpeBias.note
  if (drift.usualGapDays != null) out.cadence = { usualGapDays: drift.usualGapDays, currentGapDays: drift.currentGapDays, drifting: drift.drifting }
  return Object.keys(out).length ? out : null
}
