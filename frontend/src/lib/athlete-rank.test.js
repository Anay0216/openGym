import { describe, expect, it } from 'vitest'
import { computeAthleteProfile, evaluateWeeklyQuests } from './athlete-rank.js'
import { SUMMIT_CAMPS, SUMMIT_GEAR, evaluateSummit, gearBonuses, gearUpgradeCost } from './summit.js'

describe('Athlete Rank & Enhanced Summit Expedition', () => {
  it('computes XP, rank tier, STR/END/CON, coins, and summit altitude with harder progression', () => {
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
    expect(p.xp).toBeGreaterThan(300)
    expect(p.str).toBeGreaterThan(10)
    expect(p.end).toBeGreaterThan(10)
    expect(p.con).toBeGreaterThan(10)
    expect(p.coins).toBeGreaterThan(100)

    expect(SUMMIT_CAMPS).toHaveLength(9)
    const summit = evaluateSummit(p.xp)
    expect(summit.altitudeM).toBeGreaterThan(0)
    expect(summit.canAscend).toBe(false)

    const quests = evaluateWeeklyQuests(S, null, '2026-12-03')
    expect(quests).toHaveLength(6)
    expect(quests.filter(q => q.isBoss)).toHaveLength(3)
  })

  it('applies upgradable Summit Gear Lv 1-3 multipliers, Aurora, and Ascensions', () => {
    const bonuses = gearBonuses({ trekking_poles: 2, oxygen_tank: 1 })
    expect(bonuses.steps).toBeCloseTo(1.22, 2)
    expect(bonuses.strength).toBeCloseTo(1.1, 2)
    expect(bonuses.hasAurora).toBe(true)
    expect(SUMMIT_GEAR).toHaveLength(8)
    expect(gearUpgradeCost('trekking_poles', 1)).toBe(270)

    const ascSummit = evaluateSummit(65000, 1)
    expect(ascSummit.ascensions).toBe(1)
    expect(ascSummit.canAscend).toBe(false)
    expect(evaluateSummit(65000, 0).canAscend).toBe(true)
  })
})
