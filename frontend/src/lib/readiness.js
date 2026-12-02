// Continuous Readiness Score & Granular Target Autoregulation (lib/readiness.js).
// Fuses daily-form check-ins, 28-day vitals baselines (HRV z-score, RHR, sleep),
// muscle fatigue from recovery.js, and active joint/muscle pain from pain-log.js.

import { formOf, formScore } from './daily-form.js'
import { vitalsBaseline } from './vitals.js'
import { fatigueOf } from './recovery.js'
import { EXIDX } from './exercises.js'
import { musclesOf } from './muscles.js'
import { activePainAreas, painWarningForExercise } from './pain-log.js'

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

/**
 * Compute a continuous 0-100 readiness score and granular training recommendation.
 * Returns { score, band, drivers, recommendation, painAreas }.
 */
export function computeReadiness(S, { vitals = null, routine = null, now = Date.now() } = {}) {
  const today = new Date(now).toISOString().slice(0, 10)
  let score = 72
  const drivers = []

  // 1. Subjective daily check-in (1-5 scale centered at 3.2)
  const form = formOf(S, today)
  const fScore = formScore(form)
  if (fScore != null) {
    const delta = (fScore - 3.2) * 12
    score += delta
    if (fScore <= 2.3) drivers.push('rough_checkin')
    else if (fScore >= 4.2) drivers.push('great_checkin')
  }

  // 2. Vitals vs 28-day rolling baseline
  const base = vitals ? vitalsBaseline(vitals, today) : null
  if (base?.hrv?.z != null) {
    score += clamp(base.hrv.z * 8, -18, 12)
    if (base.hrv.z <= -1.2) drivers.push('hrv_low')
    else if (base.hrv.z >= 1.0) drivers.push('hrv_high')
  }
  if (base?.rhr?.z != null && base.rhr.z >= 1.2) {
    score -= clamp((base.rhr.z - 0.8) * 6, 0, 12)
    drivers.push('rhr_elevated')
  }
  if (base?.sleepMin?.latest != null) {
    const hrs = base.sleepMin.latest / 60
    if (hrs < 6) {
      score -= (6 - hrs) * 7
      drivers.push('sleep_debt')
    } else if (hrs >= 7.5) {
      score += 4
    }
  }

  // 3. Muscle fatigue for the planned routine's target muscles
  if (routine?.entries?.length && Array.isArray(S?.workouts)) {
    const fatigue = fatigueOf(S.workouts, now, { autoCalibrate: true })
    const targetMuscles = new Set()
    for (const en of routine.entries) {
      const ex = EXIDX[en?.id]
      if (!ex) continue
      for (const [slug, w] of Object.entries(musclesOf(ex) || {})) {
        if (w >= 0.5) targetMuscles.add(slug)
      }
    }
    if (targetMuscles.size) {
      const vals = [...targetMuscles].map(m => fatigue[m] || 0)
      const maxF = Math.max(...vals)
      if (maxF > 0.5) {
        score -= (maxF - 0.4) * 25
        drivers.push('muscle_fatigued')
      }
    }
  }

  // 4. Active joint/muscle pain penalty
  const painAreas = activePainAreas(S, now, { windowDays: 7, minSeverity: 5 })
  if (painAreas.some(p => p.kind === 'sharp' || p.severity >= 7)) {
    score -= 10
    drivers.push('active_pain')
  }

  score = Math.round(clamp(score, 5, 100))
  const band = score >= 80 ? 'peak' : score >= 60 ? 'normal' : score >= 40 ? 'caution' : 'recover'
  const recommendation =
    score >= 85 && !painAreas.length
      ? 'push'
      : score >= 60
        ? 'as_planned'
        : score >= 45
          ? 'cap_rir'
          : 'deload_session'

  return { score, band, drivers, recommendation, painAreas }
}

/**
 * Apply readiness + exercise-specific pain warnings to a planned target without mutating it.
 */
export function autoregulateTarget(target, readiness, { S = null, exId = null, now = Date.now() } = {}) {
  if (!target || typeof target !== 'object') return null
  const out = { ...target }
  const muscles = exId && EXIDX[exId] ? Object.keys(musclesOf(EXIDX[exId]) || {}) : []
  const pain = S && exId ? painWarningForExercise(S, exId, muscles, now) : null
  if (pain) {
    out.painWarning = pain
    out.rirCap = 3
    if (Number(out.weight) > 0) out.weight = Math.round(Number(out.weight) * 0.85 * 2) / 2
    return out
  }

  if (!readiness) return out
  if (readiness.recommendation === 'push') {
    if (Number(out.reps) > 0) out.reps = Number(out.reps) + 1
  } else if (readiness.recommendation === 'cap_rir') {
    out.rirCap = 2
  } else if (readiness.recommendation === 'deload_session') {
    out.rirCap = 3
    if (Number(out.weight) > 0) out.weight = Math.round(Number(out.weight) * 0.9 * 2) / 2
    if (Number(out.sets) > 2) out.sets = Number(out.sets) - 1
  }
  return out
}
