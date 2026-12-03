import { describe, expect, it } from 'vitest'
import { computeAthleteProfile, evaluateWeeklyQuests } from './athlete-rank.js'
import { SUMMIT_GEAR, evaluateSummit, gearBonuses } from './summit.js'

describe('Athlete Rank & Summit Expedition', () => {
  it('computes XP, rank tier, STR/END/CON, coins, and summit altitude from user activity', () => {
    const S = {
      unit: 'kg',
      weekStart: 1,
      workouts: [
        { id: 'w1', d: '2026-12-01', entries: [{ id: '0025', sets: [{ w: 100, r: 10, done: true }, { w: 100, r: 10, done: true }] }] },
        { id: 'w2', d: '2026-12-02', entries: [{ id: '0025', sets: [{ w: 100, r: 10, done: true }] }] },
      ],
      stepLog: {
        '2026-12-01': { steps: 12000 },
        '2026-12-02': { steps: 10500 },
      },
      mealLog: {
        '2026-12-01': { items: [{ name: 'Daal Bhat', kcal: 420 }] },
      },
      dayForm: {
        '2026-12-01': { sleep: 4, energy: 4, sore: 2, stress: 2 },
      },
    }
    const p = computeAthleteProfile(S, null, '2026-12-03')
    expect(p.xp).toBeGreaterThan(500)
    expect(p.tier.id).toBe('bronze')
    expect(p.str).toBeGreaterThan(10)
    expect(p.end).toBeGreaterThan(10)
    expect(p.con).toBeGreaterThan(10)
    expect(p.coins).toBeGreaterThan(150)

    const summit = evaluateSummit(p.xp)
    expect(summit.altitudeM).toBeGreaterThanOrEqual(1200)
    expect(summit.currentCamp.id).toBe('pine')

    const quests = evaluateWeeklyQuests(S, null, '2026-12-03')
    expect(quests).toHaveLength(3)
  })

  it('applies Summit Gear XP multipliers and Aurora bonus', () => {
    const bonuses = gearBonuses(['trekking_poles', 'oxygen_tank'])
    expect(bonuses.steps).toBeCloseTo(1.3, 2)
    expect(bonuses.strength).toBeCloseTo(1.2, 2)
    expect(bonuses.hasAurora).toBe(true)
    expect(SUMMIT_GEAR).toHaveLength(5)

    const baseS = {
      unit: 'kg',
      weekStart: 1,
      workouts: [],
      stepLog: { '2026-12-01': { steps: 10000 } },
      mealLog: {},
      dayForm: {},
    }
    const baseProfile = computeAthleteProfile(baseS, null, '2026-12-03')
    const gearedProfile = computeAthleteProfile({ ...baseS, summit: { gear: ['trekking_poles', 'oxygen_tank'] } }, null, '2026-12-03')
    expect(gearedProfile.xp).toBeGreaterThan(baseProfile.xp)
  })
})
