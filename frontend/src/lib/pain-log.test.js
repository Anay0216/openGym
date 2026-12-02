import { describe, it, expect } from 'vitest'
import { cleanPainItem, painOf, withPain, activePainAreas, painWarningForExercise } from './pain-log.js'

describe('pain-log', () => {
  it('cleans and bounds pain items', () => {
    expect(cleanPainItem({ area: 'shoulder_L', severity: 6.4, kind: 'sharp', triggerExId: 'bench' })).toEqual({
      area: 'shoulder_L',
      severity: 6,
      kind: 'sharp',
      triggerExId: 'bench',
    })
    expect(cleanPainItem({ area: '', severity: 5 })).toBeNull()
    expect(cleanPainItem({ area: 'knee_R', severity: 12 })).toBeNull()
  })

  it('aggregates active pain areas and flags trigger or loaded muscle exercises', () => {
    const now = Date.parse('2026-11-10T12:00:00Z')
    let map = withPain({}, '2026-11-08', [
      { area: 'shoulder_L', severity: 6, kind: 'sharp', triggerExId: 'barbell_bench' },
      { area: 'quads', severity: 8, kind: 'sore' },
    ], now)
    const S = { painLog: map }
    expect(painOf(S, '2026-11-08')).toHaveLength(2)

    const active = activePainAreas(S, now)
    expect(active.map(a => a.area)).toEqual(['quads', 'shoulder_L'])

    expect(painWarningForExercise(S, 'barbell_bench', ['chest'], now)).toEqual({
      area: 'shoulder_L',
      severity: 6,
      kind: 'sharp',
      reason: 'trigger',
    })
    expect(painWarningForExercise(S, 'back_squat', ['quads', 'glutes'], now)).toEqual({
      area: 'quads',
      severity: 8,
      kind: 'sore',
      reason: 'muscle',
    })
    expect(painWarningForExercise(S, 'bicep_curl', ['biceps'], now)).toBeNull()
  })
})
