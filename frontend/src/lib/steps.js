import { todayISO, isoOf } from './format.js'
import { lastBW } from './history.js'
import { mealsOf, dailyMacroTotals } from './meal-log.js'

export const DEFAULT_STEP_GOAL = 10000
export const STEP_GOAL_PRESETS = [6000, 8000, 10000, 12000, 15000]
const STRIDE_KM = 0.00076
const KM_TO_MI = 0.621371
const LB_TO_KG = 0.45359237

/** Resolve the athlete's body weight in kg from S.bodyweight, falling back to 75 kg. */
export function weightKgOf(S) {
  if (!Array.isArray(S?.bodyweight) || !S.bodyweight.length) return 75
  const bw = lastBW(S)
  if (!bw || !(bw.w > 0)) return 75
  return S?.unit === 'lb' ? bw.w * LB_TO_KG : bw.w
}

/**
 * Resolve steps for a given ISO date, taking the higher of Health Connect vitals
 * and manual/stored stepLog entries so neither overwrites the other.
 */
export function stepsForDay(S, vitals, iso = todayISO()) {
  const manual = Math.max(0, Math.round(Number(S?.stepLog?.[iso]?.steps) || 0))
  const hc = Math.max(0, Math.round(Number(vitals?.days?.[iso]?.steps) || 0))
  return Math.max(manual, hc)
}

/** Estimate active calories burned from steps, scaled by body weight (kg). */
export function stepCaloriesBurned(steps, weightKg = 75) {
  const n = Math.max(0, Number(steps) || 0)
  const w = Math.max(35, Math.min(220, Number(weightKg) || 75))
  return Math.round(n * 0.04 * (w / 70))
}

/** Estimate distance from steps in km or mi. */
export function stepDistance(steps, unit = 'kg') {
  const km = Math.max(0, Number(steps) || 0) * STRIDE_KM
  const value = unit === 'lb' ? km * KM_TO_MI : km
  return {
    value: Math.round(value * 100) / 100,
    unit: unit === 'lb' ? 'mi' : 'km',
  }
}

/** Estimate active minutes from steps (~100 steps/min brisk pace). */
export function stepActiveMinutes(steps) {
  return Math.round(Math.max(0, Number(steps) || 0) / 100)
}

/** Estimate calories burned from today's logged strength/cardio workouts. */
export function workoutCaloriesBurned(S, iso = todayISO(), weightKg = 75) {
  const workouts = (S?.workouts || []).filter(w => w?.d === iso)
  if (!workouts.length) return 0
  const scale = Math.max(35, Math.min(220, Number(weightKg) || 75)) / 70
  let total = 0
  for (const w of workouts) {
    const durMin = w.start && w.end && w.end > w.start ? Math.min(180, (w.end - w.start) / 60000) : 0
    if (durMin >= 5) {
      total += durMin * 5.2 * scale
    } else {
      let sets = 0
      for (const ex of w.ex || w.entries || []) {
        for (const st of ex?.sets || []) {
          if (st && st.done !== false) sets++
        }
      }
      total += Math.max(1, sets) * 7.5 * scale
    }
  }
  return Math.round(total)
}

/** Compute full daily step, burn, distance, and intake summary for `iso`. */
export function dailyStepSummary(S, vitals = null, iso = todayISO()) {
  const weightKg = weightKgOf(S)
  const steps = stepsForDay(S, vitals, iso)
  const goal = Math.max(1000, Number(S?.stepGoal) || DEFAULT_STEP_GOAL)
  const stepBurn = stepCaloriesBurned(steps, weightKg)
  const workoutBurn = workoutCaloriesBurned(S, iso, weightKg)
  const activeBurn = stepBurn + workoutBurn
  const dist = stepDistance(steps, S?.unit)
  const activeMin = stepActiveMinutes(steps)
  const pct = Math.min(1, steps / goal)
  const meals = mealsOf(S, iso)
  const intakeKcal = meals.length ? dailyMacroTotals(meals).kcal : 0
  // Estimated resting baseline (Mifflin-St Jeor approximation) + active burn
  const restingKcal = Math.round(weightKg * 22)
  const totalBurn = restingKcal + activeBurn

  return {
    iso,
    steps,
    goal,
    pct,
    goalHit: steps >= goal,
    stepBurn,
    workoutBurn,
    activeBurn,
    restingKcal,
    totalBurn,
    intakeKcal,
    netKcal: meals.length ? intakeKcal - totalBurn : null,
    distance: dist.value,
    distanceUnit: dist.unit,
    activeMin,
  }
}

/** Return the last `n` days (ending on `today`) of step counts & goal status. */
export function recentStepDays(S, vitals = null, today = todayISO(), n = 7) {
  const goal = Math.max(1000, Number(S?.stepGoal) || DEFAULT_STEP_GOAL)
  const base = new Date(today + 'T12:00:00')
  const out = []
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(base)
    d.setDate(base.getDate() - i)
    const iso = isoOf(d)
    const steps = stepsForDay(S, vitals, iso)
    out.push({
      iso,
      steps,
      pct: Math.min(1, steps / goal),
      hit: steps >= goal,
      label: d.toLocaleDateString(undefined, { weekday: 'narrow' }),
    })
  }
  return out
}

/** Immutably set step count for `iso` in `stepLog`. */
export function withStepCount(stepLog, iso, steps) {
  const next = { ...(stepLog || {}) }
  const clean = Math.max(0, Math.round(Number(steps) || 0))
  next[iso] = { steps: clean, _ts: Date.now() }
  return next
}
