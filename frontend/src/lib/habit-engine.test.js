import { describe, it, expect } from 'vitest'
import {
  timeOfDayPerformance,
  laggedCorrelations,
  learnedPreferences,
  adherenceAndDrift,
  habitSummaryForCoach,
} from './habit-engine.js'

const at = (iso, hour) => new Date(`${iso}T${String(hour).padStart(2, '0')}:00:00`).getTime()

describe('habit-engine', () => {
  it('identifies peak time-of-day training window and strength spread', () => {
    const workouts = []
    for (let i = 1; i <= 10; i++) {
      const d = `2026-10-${String(i).padStart(2, '0')}`
      const morning = i % 2 === 1
      workouts.push({
        id: `w${i}`,
        d,
        start: at(d, morning ? 7 : 18),
        entries: [{ id: 'bench', sets: [{ w: morning ? 80 : 95, r: 5, done: true, rir: 2 }] }],
      })
    }
    const res = timeOfDayPerformance({ workouts })
    expect(res.peakWindow).toBe('evening')
    expect(res.strengthSpreadPct).toBeGreaterThan(5)
  })

  it('learns preferred rest times, skipped exercises, and RPE bias', () => {
    const baseTs = Date.parse('2026-11-01T10:00:00Z')
    const workouts = [1, 2, 3].map(i => ({
      id: `w${i}`,
      d: `2026-11-0${i}`,
      entries: [
        {
          id: 'squat',
          sets: [
            { w: 100, r: 10, rir: 3, done: true, doneAt: baseTs },
            { w: 100, r: 6, rir: 1, done: true, doneAt: baseTs + 150000 },
            { w: 100, r: 4, rir: 0, done: true, doneAt: baseTs + 310000 },
          ],
        },
        {
          id: 'bulgarian_split_squat',
          sets: [{ w: 20, r: 10, done: false }, { w: 20, r: 10, done: false }],
        },
      ],
    }))
    const prefs = learnedPreferences({ workouts })
    expect(prefs.preferredRest.squat).toBe(155)
    expect(prefs.lowAdherenceExercises[0].id).toBe('bulgarian_split_squat')
    expect(prefs.rpeBias?.note).toBe('tends_to_overestimate_rir')
  })

  it('detects lagged correlations and adherence drift and builds coach summary', () => {
    const workouts = []
    const dayHabits = {}
    for (let i = 1; i <= 12; i++) {
      const d = `2026-10-${String(i * 2).padStart(2, '0')}`
      const prev = `2026-10-${String(i * 2 - 1).padStart(2, '0')}`
      const good = i % 2 === 0
      dayHabits[d] = { hydrationL: good ? 3.5 : 1.0 }
      dayHabits[prev] = { hydrationL: good ? 3.5 : 1.0 }
      workouts.push({
        id: `w${i}`,
        d,
        start: at(d, 18),
        entries: [{ id: 'deadlift', sets: [{ w: good ? 160 : 130, r: 5, done: true }] }],
      })
    }
    const S = { workouts, dayHabits }
    const corr = laggedCorrelations(S, { windowDays: 2 })
    expect(corr.some(c => c.factor === 'hydrationL' && c.r > 0.5)).toBe(true)

    const drift = adherenceAndDrift(S, Date.parse('2026-10-30T12:00:00Z'))
    expect(drift.usualGapDays).toBe(2)
    expect(drift.drifting).toBe(true)

    const summary = habitSummaryForCoach(S, { now: Date.parse('2026-10-30T12:00:00Z') })
    expect(summary.peakWindow).toBe('evening')
    expect(summary.cadence.drifting).toBe(true)
  })
})
