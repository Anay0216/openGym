import { describe, expect, it } from 'vitest'
import { evaluateBossRaids } from './boss-raids.js'

describe('Mykonos weekly Boss Raids', () => {
  it('evaluates volume, steps, and consistency raids and tracks claimed rewards', () => {
    const S = {
      unit: 'kg',
      weekStart: 1,
      workouts: [
        { id: 'w1', d: '2026-12-01', entries: [{ id: '0025', sets: [{ w: 100, r: 20, done: true }] }] },
        { id: 'w2', d: '2026-12-02', entries: [{ id: '0025', sets: [{ w: 100, r: 20, done: true }] }] },
        { id: 'w3', d: '2026-12-03', entries: [{ id: '0025', sets: [{ w: 100, r: 20, done: true }] }] },
        { id: 'w4', d: '2026-12-04', entries: [{ id: '0025', sets: [{ w: 100, r: 20, done: true }] }] },
      ],
      stepLog: {
        '2026-12-01': { steps: 25000 },
        '2026-12-02': { steps: 26000 },
      },
      mealLog: {
        '2026-12-01': { items: [{ name: 'Daal Bhat', kcal: 400 }] },
        '2026-12-02': { items: [{ name: 'Poha', kcal: 260 }] },
        '2026-12-03': { items: [{ name: 'Paneer', kcal: 300 }] },
        '2026-12-04': { items: [{ name: 'Idli', kcal: 200 }] },
      },
      island: {
        claimedBosses: { '2026-11-30:iron_colossus': 100 },
      },
    }
    const raids = evaluateBossRaids(S, null, '2026-12-03')
    expect(raids).toHaveLength(3)
    expect(raids[0].id).toBe('iron_colossus')
    expect(raids[0].defeated).toBe(true)
    expect(raids[0].claimed).toBe(true)
    expect(raids[1].id).toBe('step_titan')
    expect(raids[1].progress).toBe(51000)
    expect(raids[1].defeated).toBe(true)
    expect(raids[1].claimed).toBe(false)
    expect(raids[2].id).toBe('consistency_hydra')
    expect(raids[2].progress).toBe(8)
    expect(raids[2].defeated).toBe(true)
  })
})
