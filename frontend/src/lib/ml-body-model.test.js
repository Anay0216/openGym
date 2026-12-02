import { describe, it, expect } from 'vitest'
import {
  createDefaultMlModel,
  trainBodyModelStep,
  predictSessionStrength,
  fitBodyModelFromHistory,
  learnedFeatureDrivers,
  banisterSimulation,
  detectBiometricAnomaly,
  predictSkipRisk,
  estimateDynamicTDEE,
  exerciseRoiAndAcwr,
} from './ml-body-model.js'
import { withForm } from './daily-form.js'
import { withHabits } from './day-habits.js'

describe('ml-body-model (on-device self-training ML)', () => {
  const now = Date.parse('2026-11-20T12:00:00Z')

  it('trains online SGD weights and learns positive sleep/energy drivers', () => {
    let model = createDefaultMlModel()
    for (let i = 0; i < 20; i++) {
      const good = i % 2 === 0
      const feats = { sleep: good ? 1 : -1, energy: good ? 1 : -1, sore: 0, stress: 0, hrvZ: 0, rhrZ: 0, hydrationL: 0, proteinG: 0, fatigue: 0, gapDays: 0 }
      model = trainBodyModelStep(model, feats, good ? 1.08 : 0.92, { now })
    }
    expect(model.n).toBe(20)
    expect(model.weights.sleep).toBeGreaterThan(0.02)
    expect(predictSessionStrength(model, { sleep: 1, energy: 1 })).toBeGreaterThan(
      predictSessionStrength(model, { sleep: -1, energy: -1 }),
    )
    expect(learnedFeatureDrivers(model).length).toBeGreaterThan(0)
  })

  it('fits from history and runs Banister simulation + skip risk + anomaly detector', () => {
    const workouts = []
    let dayForm = {}
    let dayHabits = {}
    const bodyweight = []
    for (let i = 1; i <= 14; i++) {
      const d = `2026-11-${String(i).padStart(2, '0')}`
      dayForm = withForm(dayForm, d, { sleep: i % 2 ? 5 : 2, energy: 4, sore: 2, stress: 2 }, now)
      dayHabits = withHabits(dayHabits, d, { kcal: 2500, proteinG: 160, hydrationL: 3 }, now)
      bodyweight.push({ d, w: 80 - i * 0.05 })
      workouts.push({
        id: `w${i}`,
        d,
        entries: [{ id: 'barbell_bench_press', sets: [{ w: 80 + i, r: 5, done: true }, { w: 80 + i, r: 5, done: true }] }],
      })
    }
    const S = { workouts, dayForm, dayHabits, bodyweight }
    const model = fitBodyModelFromHistory(S, { now })
    expect(model.n).toBeGreaterThan(0)

    const ban = banisterSimulation(S, now)
    expect(ban.fitness).toBeGreaterThan(0)
    expect(ban.fatigue).toBeGreaterThan(0)

    const tdee = estimateDynamicTDEE(S, now)
    expect(tdee?.tdee).toBeGreaterThan(2500)

    const skip = predictSkipRisk(S, { now })
    expect(skip.probability).toBeGreaterThanOrEqual(0)
    expect(skip.probability).toBeLessThanOrEqual(1)

    const anom = detectBiometricAnomaly(S, {
      vitals: {
        days: {
          '2026-11-10': { hrv: 65, rhr: 54, sleepMin: 450 },
          '2026-11-12': { hrv: 64, rhr: 55, sleepMin: 445 },
          '2026-11-14': { hrv: 66, rhr: 53, sleepMin: 460 },
          '2026-11-16': { hrv: 63, rhr: 54, sleepMin: 450 },
          '2026-11-18': { hrv: 65, rhr: 55, sleepMin: 455 },
          '2026-11-20': { hrv: 38, rhr: 68, sleepMin: 280 },
        },
      },
      now,
    })
    expect(anom.status).not.toBe('normal')
    expect(anom.flags.length).toBeGreaterThan(0)

    const roi = exerciseRoiAndAcwr(S, now)
    expect(roi.topRoi[0]?.id).toBe('barbell_bench_press')
  })
})
