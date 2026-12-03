import { describe, expect, it } from 'vitest'
import {
  DEFAULT_STEP_GOAL,
  dailyStepSummary,
  recentStepDays,
  stepCaloriesBurned,
  stepDistance,
  withStepCount,
} from './steps.js'

describe('Advanced step & calorie burn tracker', () => {
  it('computes weight-adjusted step burn, distance, and workout burn', () => {
    const S = {
      unit: 'kg',
      bodyweight: [{ d: '2026-12-03', w: 70 }],
      stepGoal: 10000,
      stepLog: { '2026-12-03': { steps: 10000, _ts: 1 } },
      workouts: [
        { id: 'w1', d: '2026-12-03', start: 1000, end: 1000 + 40 * 60000, ex: [] },
      ],
      mealLog: {
        '2026-12-03': { items: [{ name: 'Chicken', kcal: 1800, proteinG: 140, carbsG: 150, fatG: 50 }] },
      },
    }
    const sum = dailyStepSummary(S, null, '2026-12-03')
    expect(sum.steps).toBe(10000)
    expect(sum.goal).toBe(DEFAULT_STEP_GOAL)
    expect(sum.goalHit).toBe(true)
    expect(sum.stepBurn).toBe(400)
    expect(sum.workoutBurn).toBe(208)
    expect(sum.activeBurn).toBe(608)
    expect(sum.distance).toBe(7.6)
    expect(sum.distanceUnit).toBe('km')
    expect(sum.intakeKcal).toBe(1800)
    expect(sum.totalBurn).toBe(70 * 22 + 608)
    expect(sum.netKcal).toBe(1800 - (70 * 22 + 608))
  })

  it('merges Health Connect vitals steps with manual stepLog using max', () => {
    const S = { stepLog: { '2026-12-03': { steps: 4200, _ts: 1 } } }
    const vitals = { days: { '2026-12-03': { steps: 8500 } } }
    const sum = dailyStepSummary(S, vitals, '2026-12-03')
    expect(sum.steps).toBe(8500)
    expect(stepCaloriesBurned(5000, 70)).toBe(200)
    expect(stepDistance(10000, 'lb').unit).toBe('mi')
  })

  it('builds 7-day history and updates stepLog immutably', () => {
    const next = withStepCount({}, '2026-12-03', 6500)
    const days = recentStepDays({ stepLog: next, stepGoal: 6000 }, null, '2026-12-03', 7)
    expect(days).toHaveLength(7)
    expect(days[6].steps).toBe(6500)
    expect(days[6].hit).toBe(true)
  })
})
