import { isoOf, todayISO, weekDayOffset, weekStartOf } from './format.js'
import { workoutVolume } from './history.js'
import { stepsForDay } from './steps.js'
import { mealsOf } from './meal-log.js'

/** Return the 7 ISO date strings for the current week (starting on S.weekStart). */
export function currentWeekISOs(S, today = todayISO()) {
  const ws = weekStartOf(S)
  const d = new Date(today + 'T12:00:00')
  const offset = weekDayOffset(d.getDay(), ws)
  const start = new Date(d)
  start.setDate(d.getDate() - offset)
  const isos = []
  for (let i = 0; i < 7; i++) {
    const x = new Date(start)
    x.setDate(start.getDate() + i)
    isos.push(isoOf(x))
  }
  return { weekKey: isos[0], isos }
}

/**
 * Evaluate the 3 weekly Mykonos Boss Raids against real workouts, steps, and meal logs.
 */
export function evaluateBossRaids(S, vitals = null, today = todayISO()) {
  const { weekKey, isos } = currentWeekISOs(S, today)
  const inWeek = new Set(isos)
  const workouts = (S?.workouts || []).filter(w => inWeek.has(w?.d))
  const weekVol = Math.round(workouts.reduce((sum, w) => sum + workoutVolume(w), 0))
  const weekSteps = isos.reduce((sum, d) => sum + stepsForDay(S, vitals, d), 0)
  const weekMealDays = isos.filter(d => mealsOf(S, d).length > 0).length
  const claimed = S?.island?.claimedBosses || {}

  const volTarget = (S?.workouts || []).length >= 5 ? 10000 : 5000
  const bosses = [
    {
      id: 'iron_colossus',
      name: 'Iron Colossus',
      subtitle: 'Weekly Volume Raid',
      unit: S?.unit || 'kg',
      progress: weekVol,
      target: volTarget,
      rewardCoins: 100,
    },
    {
      id: 'step_titan',
      name: 'Aegean Step Titan',
      subtitle: 'Weekly Steps Raid',
      unit: 'steps',
      progress: weekSteps,
      target: 50000,
      rewardCoins: 80,
    },
    {
      id: 'consistency_hydra',
      name: 'Consistency Hydra',
      subtitle: '4 Workouts + 4 Meal Days',
      unit: 'pts',
      progress: Math.min(4, workouts.length) + Math.min(4, weekMealDays),
      target: 8,
      rewardCoins: 120,
    },
  ]

  return bosses.map(b => {
    const key = `${weekKey}:${b.id}`
    const pct = Math.min(1, b.progress / Math.max(1, b.target))
    return {
      ...b,
      weekKey,
      claimKey: key,
      pct,
      defeated: b.progress >= b.target,
      claimed: Number(claimed[key]) > 0,
    }
  })
}
