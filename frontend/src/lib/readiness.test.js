import { describe, it, expect } from 'vitest'
import { computeReadiness, autoregulateTarget } from './readiness.js'
import { withForm } from './daily-form.js'
import { withPain } from './pain-log.js'

describe('readiness and autoregulation', () => {
  const now = Date.parse('2026-11-10T12:00:00Z')
  const today = '2026-11-10'

  it('produces low readiness and deload recommendation on HRV drop + sleep debt + rough checkin', () => {
    const days = {}
    for (let i = 1; i <= 10; i++) {
      days[`2026-10-${String(20 + i).padStart(2, '0')}`] = { hrv: 65 + (i % 2 ? 3 : -3), rhr: 54, sleepMin: 450 }
    }
    days[today] = { hrv: 42, rhr: 66, sleepMin: 300 }
    const S = { dayForm: withForm({}, today, { sleep: 1, energy: 2, sore: 4, stress: 5 }, now) }

    const r = computeReadiness(S, { vitals: { days }, now })
    expect(r.score).toBeLessThan(45)
    expect(r.recommendation).toBe('deload_session')
    expect(r.drivers).toContain('hrv_low')
    expect(r.drivers).toContain('sleep_debt')

    const adj = autoregulateTarget({ weight: 100, reps: 8, sets: 4 }, r)
    expect(adj.weight).toBe(90)
    expect(adj.sets).toBe(3)
    expect(adj.rirCap).toBe(3)
  })

  it('produces peak readiness on great checkin + high HRV and protects painful exercises', () => {
    const days = {}
    for (let i = 1; i <= 10; i++) {
      days[`2026-10-${String(20 + i).padStart(2, '0')}`] = { hrv: 60 + (i % 2 ? 2 : -2), rhr: 55, sleepMin: 450 }
    }
    days[today] = { hrv: 72, rhr: 53, sleepMin: 490 }
    const S = {
      dayForm: withForm({}, today, { sleep: 5, energy: 5, sore: 1, stress: 1 }, now),
      painLog: withPain({}, today, [{ area: 'shoulder_L', severity: 6, kind: 'sharp', triggerExId: 'bench_press' }], now),
    }

    const r = computeReadiness(S, { vitals: { days }, now })
    expect(r.score).toBeGreaterThanOrEqual(75)

    const adjPain = autoregulateTarget({ weight: 100, reps: 8, sets: 3 }, r, { S, exId: 'bench_press', now })
    expect(adjPain.painWarning?.reason).toBe('trigger')
    expect(adjPain.weight).toBe(85)
  })
})
