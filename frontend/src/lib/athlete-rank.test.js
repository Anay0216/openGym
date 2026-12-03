import { describe, expect, it } from 'vitest'
import { computeAthleteProfile, evaluateWeeklyQuests } from './athlete-rank.js'
import { evaluateSummit } from './summit.js'
import { createStarterGym, gymStats } from './gym-tycoon.js'

describe('Athlete Rank, Summit Expedition & Dream Gym Tycoon', () => {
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

  it('creates starter gym and calculates prestige', () => {
    const g = createStarterGym()
    const st = gymStats(g)
    expect(st.equipmentCount).toBe(5)
    expect(st.prestige).toBeGreaterThan(15)
  })
})
