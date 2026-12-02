// Mesocycle & Periodization Autopilot (lib/mesocycle.js).
// Manages multi-week block periodization (Accumulation -> Intensification -> Deload)
// and automatically recommends deloads or progression policy pivots on sustained stalls.

import { fatigueOf } from './recovery.js'
import { computeReadiness } from './readiness.js'

const DAY = 86400000

/**
 * Compute phase targets for a 1-based week inside a mesocycle block (default 4 weeks).
 */
export function mesocyclePhaseOf(weekNumber = 1, blockWeeks = 4) {
  const len = Math.max(3, Math.min(8, Math.round(blockWeeks)))
  const w = ((Math.max(1, Math.round(weekNumber)) - 1) % len) + 1
  if (w === len) {
    return { week: w, phase: 'deload', targetRir: 4, volumeMultiplier: 0.6, intensityMultiplier: 0.9 }
  }
  if (w === len - 1) {
    return { week: w, phase: 'peak', targetRir: 1, volumeMultiplier: 0.9, intensityMultiplier: 1.025 }
  }
  if (w >= Math.ceil(len / 2)) {
    return { week: w, phase: 'intensification', targetRir: 2, volumeMultiplier: 1.0, intensityMultiplier: 1.0 }
  }
  return { week: w, phase: 'accumulation', targetRir: 3, volumeMultiplier: 1.05, intensityMultiplier: 0.975 }
}

/**
 * Count exercises with >= 2 consecutive non-progressing sessions in the last 28 days.
 */
export function countStalledExercises(workouts = [], now = Date.now()) {
  const from = new Date(now - 28 * DAY).toISOString().slice(0, 10)
  const byEx = new Map()
  for (const w of workouts || []) {
    const d = typeof w?.d === 'string' ? w.d.slice(0, 10) : ''
    if (!d || d < from) continue
    for (const en of w?.entries || []) {
      if (!en?.id) continue
      let top = 0
      for (const s of en.sets || []) {
        if (s?.done && !s?.warmup) {
          const score = (Number(s.w) || 0) * (1 + (Number(s.r ?? s.reps) || 0) / 30)
          if (score > top) top = score
        }
      }
      if (top > 0) {
        const list = byEx.get(en.id) || []
        list.push(top)
        byEx.set(en.id, list)
      }
    }
  }

  let stalled = 0
  for (const scores of byEx.values()) {
    if (scores.length < 3) continue
    const last3 = scores.slice(-3)
    if (last3[1] <= last3[0] && last3[2] <= last3[1]) stalled++
  }
  return stalled
}

/**
 * Evaluate whether to continue the mesocycle, trigger an early deload, or pivot progression policy.
 */
export function evaluateMesocycleAutopilot(S, { vitals = null, now = Date.now(), weekNumber = 1, currentPolicy = 'linear' } = {}) {
  const phase = mesocyclePhaseOf(weekNumber)
  const fatigue = fatigueOf(S?.workouts || [], now, { autoCalibrate: true })
  const vals = Object.values(fatigue)
  const highFatigueCount = vals.filter(v => v >= 0.65).length
  const readiness = computeReadiness(S, { vitals, now })
  const stalledCount = countStalledExercises(S?.workouts || [], now)

  if (phase.phase === 'deload' || highFatigueCount >= 4 || (readiness.score < 45 && stalledCount >= 1)) {
    return {
      action: 'deload',
      reason: phase.phase === 'deload' ? 'scheduled_block_deload' : 'systemic_fatigue',
      phase: { ...phase, phase: 'deload', volumeMultiplier: 0.6, intensityMultiplier: 0.9, targetRir: 4 },
      stalledCount,
      readinessScore: readiness.score,
    }
  }

  if (stalledCount >= 2 && currentPolicy === 'linear') {
    return {
      action: 'pivot_policy',
      reason: 'linear_plateau',
      suggestedPolicy: 'double',
      phase,
      stalledCount,
      readinessScore: readiness.score,
    }
  }

  return {
    action: 'continue',
    reason: 'on_track',
    phase,
    stalledCount,
    readinessScore: readiness.score,
  }
}
