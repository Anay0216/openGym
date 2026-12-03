import { todayISO, weekDayOffset, weekStartOf, isoOf } from './format.js'
import { workoutVolume } from './history.js'
import { streakInfo } from './streak.js'
import { stepsForDay, DEFAULT_STEP_GOAL } from './steps.js'
import { mealsOf } from './meal-log.js'
import { formDays } from './daily-form.js'
import { gearBonuses, SUMMIT_GEAR_MAP } from './summit.js'

export const STARTER_COINS = 150

export const RANK_TIERS = [
  { id: 'iron',     name: 'Iron',     minXp: 0,     color: '#94a3b8' },
  { id: 'bronze',   name: 'Bronze',   minXp: 500,   color: '#d97706' },
  { id: 'silver',   name: 'Silver',   minXp: 1500,  color: '#cbd5e1' },
  { id: 'gold',     name: 'Gold',     minXp: 3500,  color: '#facc15' },
  { id: 'platinum', name: 'Platinum', minXp: 7000,  color: '#38bdf8' },
  { id: 'titan',    name: 'Titan',    minXp: 12000, color: '#a855f7' },
  { id: 'mythic',   name: 'Mythic',   minXp: 20000, color: '#f43f5e' },
]

function countCompletedSets(workouts) {
  let sets = 0
  for (const w of workouts || []) {
    for (const ex of w?.ex || w?.entries || []) {
      for (const st of ex?.sets || []) {
        if (st && st.done !== false) sets++
      }
    }
  }
  return sets
}

function countTotalSteps(S, vitals) {
  const days = new Set([
    ...Object.keys(S?.stepLog || {}),
    ...Object.keys(vitals?.days || {}),
  ])
  let total = 0
  let goalDays = 0
  const goal = Math.max(1000, Number(S?.stepGoal) || DEFAULT_STEP_GOAL)
  for (const d of days) {
    const n = stepsForDay(S, vitals, d)
    total += n
    if (n >= goal) goalDays++
  }
  return { total, goalDays }
}

function countMealDays(mealLog) {
  if (!mealLog || typeof mealLog !== 'object') return 0
  let n = 0
  for (const day of Object.values(mealLog)) {
    if (Array.isArray(day?.items) && day.items.length > 0) n++
  }
  return n
}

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
 * Evaluate the 3 weekly quests (Volume, Steps, Consistency) for bonus XP & Summit Coins.
 */
export function evaluateWeeklyQuests(S, vitals = null, today = todayISO()) {
  const { weekKey, isos } = currentWeekISOs(S, today)
  const inWeek = new Set(isos)
  const workouts = (S?.workouts || []).filter(w => inWeek.has(w?.d))
  const weekVol = Math.round(workouts.reduce((sum, w) => sum + workoutVolume(w), 0))
  const weekSteps = isos.reduce((sum, d) => sum + stepsForDay(S, vitals, d), 0)
  const weekMealDays = isos.filter(d => mealsOf(S, d).length > 0).length
  const claimed = S?.summit?.claimedQuests || S?.gymTycoon?.claimedQuests || {}

  const volTarget = (S?.workouts || []).length >= 5 ? 10000 : 5000
  const quests = [
    {
      id: 'iron_volume',
      name: 'Iron Volume',
      subtitle: 'Lift weekly tonnage target',
      unit: S?.unit || 'kg',
      progress: weekVol,
      target: volTarget,
      rewardCoins: 100,
      rewardXp: 180,
    },
    {
      id: 'trail_steps',
      name: 'Trail Strider',
      subtitle: 'Hit weekly step target',
      unit: 'steps',
      progress: weekSteps,
      target: 50000,
      rewardCoins: 80,
      rewardXp: 150,
    },
    {
      id: 'consistency_chain',
      name: 'All-Rounder',
      subtitle: '4 Workouts + 4 Meal Days',
      unit: 'pts',
      progress: Math.min(4, workouts.length) + Math.min(4, weekMealDays),
      target: 8,
      rewardCoins: 120,
      rewardXp: 220,
    },
  ]

  return quests.map(q => {
    const claimKey = `${weekKey}:${q.id}`
    const pct = Math.min(1, q.progress / Math.max(1, q.target))
    return {
      ...q,
      weekKey,
      claimKey,
      pct,
      done: q.progress >= q.target,
      claimed: Number(claimed[claimKey]) > 0,
    }
  })
}

/**
 * Compute unified Athlete Rank, Level, STR/END/CON stats, XP, and Summit Coins
 * from all openGym activities + equipped Summit Gear multipliers.
 */
export function computeAthleteProfile(S, vitals = null, today = todayISO()) {
  const workouts = Array.isArray(S?.workouts) ? S.workouts : []
  const sets = countCompletedSets(workouts)
  const totalVol = Math.round(workouts.reduce((sum, w) => sum + workoutVolume(w), 0))
  const { total: totalSteps, goalDays: stepGoalDays } = countTotalSteps(S, vitals)
  const mealDays = countMealDays(S?.mealLog)
  const checkInDays = formDays(S).length
  const streak = streakInfo(S, today)
  const streakWeeks = streak?.current || 0

  const ownedGear = Array.isArray(S?.summit?.gear) ? S.summit.gear : []
  const bonuses = gearBonuses(ownedGear)
  const gearSpent = ownedGear.reduce((s, id) => s + (SUMMIT_GEAR_MAP[id]?.cost || 0), 0)

  const claimedQuests = S?.summit?.claimedQuests || S?.gymTycoon?.claimedQuests || {}
  const questCount = Object.keys(claimedQuests).length
  const questCoins = Object.values(claimedQuests).reduce((s, v) => s + (Number(v) || 0), 0)

  const strengthXp = Math.round((workouts.length * 100 + sets * 10 + Math.floor(totalVol / 100)) * bonuses.strength)
  const stepsXp = Math.round(Math.floor(totalSteps / 100) * bonuses.steps)
  const recoveryXp = Math.round((mealDays * 30 + checkInDays * 20) * bonuses.recovery)
  const streakXp = Math.round((streakWeeks * 75) * bonuses.streak)
  const questXp = questCount * 150

  const xp = strengthXp + stepsXp + recoveryXp + streakXp + questXp
  const level = Math.max(1, Math.floor(Math.sqrt(xp / 100)) + 1)

  let tierIdx = 0
  for (let i = 0; i < RANK_TIERS.length; i++) {
    if (xp >= RANK_TIERS[i].minXp) tierIdx = i
  }
  const tier = RANK_TIERS[tierIdx]
  const nextTier = RANK_TIERS[tierIdx + 1] || null
  const tierPct = nextTier
    ? Math.min(1, Math.max(0, (xp - tier.minXp) / (nextTier.minXp - tier.minXp)))
    : 1

  const str = Math.min(99, Math.round(10 + workouts.length * 2.5 + sets * 0.25 + totalVol / 4000))
  const end = Math.min(99, Math.round(10 + totalSteps / 4000 + stepGoalDays * 2))
  const con = Math.min(99, Math.round(10 + streakWeeks * 6 + mealDays * 1.5 + checkInDays * 1.5))

  const earnedCoins =
    STARTER_COINS +
    workouts.length * 30 +
    sets * 2 +
    stepGoalDays * 20 +
    mealDays * 15 +
    streakWeeks * 25 +
    questCoins
  const coins = Math.max(0, earnedCoins - gearSpent)

  const trainedToday = workouts.some(w => w?.d === today)
  const weather = trainedToday || stepGoalDays > 0 ? 'Tailwind' : 'Calm'

  return {
    xp,
    level,
    tier,
    nextTier,
    tierPct,
    str,
    end,
    con,
    coins,
    earnedCoins,
    gearSpent,
    ownedGear,
    bonuses,
    weather,
    workouts: workouts.length,
    sets,
    totalVol,
    totalSteps,
    stepGoalDays,
    mealDays,
    checkInDays,
    streakWeeks,
  }
}
