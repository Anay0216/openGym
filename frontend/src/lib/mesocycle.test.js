import { describe, it, expect } from 'vitest'
import { mesocyclePhaseOf, countStalledExercises, evaluateMesocycleAutopilot } from './mesocycle.js'

describe('mesocycle autopilot', () => {
  it('ramps RIR down across a 4-week block and schedules week 4 deload', () => {
    expect(mesocyclePhaseOf(1).phase).toBe('accumulation')
    expect(mesocyclePhaseOf(1).targetRir).toBe(3)
    expect(mesocyclePhaseOf(3).phase).toBe('peak')
    expect(mesocyclePhaseOf(3).targetRir).toBe(1)
    expect(mesocyclePhaseOf(4).phase).toBe('deload')
    expect(mesocyclePhaseOf(4).volumeMultiplier).toBe(0.6)
  })

  it('recommends policy pivot from linear to double when 2+ lifts stall', () => {
    const now = Date.parse('2026-11-20T12:00:00Z')
    const workouts = [1, 5, 10].map(day => ({
      d: `2026-11-${String(day).padStart(2, '0')}`,
      entries: [
        { id: 'bench', sets: [{ w: 80, r: 5, done: true }] },
        { id: 'ohp', sets: [{ w: 50, r: 5, done: true }] },
      ],
    }))
    expect(countStalledExercises(workouts, now)).toBe(2)
    const res = evaluateMesocycleAutopilot({ workouts }, { now, weekNumber: 2, currentPolicy: 'linear' })
    expect(res.action).toBe('pivot_policy')
    expect(res.suggestedPolicy).toBe('double')
  })
})
