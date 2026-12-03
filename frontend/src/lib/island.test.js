import { describe, expect, it } from 'vitest'
import {
  COINS_PER_CHALLENGE,
  COINS_PER_MEAL_DAY,
  COINS_PER_SET,
  COINS_PER_STREAK_WEEK,
  COINS_PER_WORKOUT,
  STARTER_COINS,
  assetCost,
  computeCoinBreakdown,
  islandStats,
  trainedToday,
} from './island.js'

describe('Mykonos Sanctuary gamification economy', () => {
  it('grants starter coins and rewards workouts, sets, streaks, and challenges', () => {
    const S = {
      workouts: [
        {
          id: 'w1',
          d: '2026-12-02',
          ex: [
            { id: 'squat', sets: [{ w: 100, r: 5 }, { w: 100, r: 5 }] },
            { id: 'bench', sets: [{ w: 80, r: 8 }, { w: 80, r: 8, done: false }] },
          ],
        },
      ],
      week: { 1: ['r1'] },
      routines: [{ id: 'r1', ex: ['squat'] }],
      challenges: {
        '2026-12': { picked: ['a', 'b'], done: ['a'] },
      },
      mealLog: {
        '2026-12-02': { items: [{ name: 'Chicken breast', kcal: 330 }] },
      },
      island: { spent: 40 },
    }
    const b = computeCoinBreakdown(S, '2026-12-02')
    expect(b.starter).toBe(STARTER_COINS)
    expect(b.workouts).toBe(1)
    expect(b.workoutCoins).toBe(COINS_PER_WORKOUT)
    expect(b.sets).toBe(3)
    expect(b.setCoins).toBe(3 * COINS_PER_SET)
    expect(b.challengeCoins).toBe(COINS_PER_CHALLENGE)
    expect(b.mealDays).toBe(1)
    expect(b.mealCoins).toBe(COINS_PER_MEAL_DAY)
    expect(b.totalEarned).toBe(
      STARTER_COINS + COINS_PER_WORKOUT + 3 * COINS_PER_SET + b.streakWeeks * COINS_PER_STREAK_WEEK + COINS_PER_CHALLENGE + COINS_PER_MEAL_DAY
    )
    expect(b.balance).toBe(b.totalEarned - 40)
    expect(trainedToday(S, '2026-12-02')).toBe(true)
    expect(trainedToday(S, '2026-12-01')).toBe(false)
  })

  it('computes island rank and level from placed objects and buildings', () => {
    const empty = islandStats(null)
    expect(empty.level).toBe(1)
    expect(empty.title).toBe('Harbor Cove')

    const village = islandStats({
      tileMap: {
        terrain: new Array(196).fill('grass'),
        objects: [
          { assetId: 'house' },
          { assetId: 'windmill' },
          { assetId: 'villa' },
          { assetId: 'olive' },
          { assetId: 'well' },
          { assetId: 'bench' },
        ],
      },
    })
    expect(village.buildings).toBe(3)
    expect(village.level).toBeGreaterThanOrEqual(3)
  })

  it('returns positive coin costs for all asset categories', () => {
    expect(assetCost('grass')).toBe(5)
    expect(assetCost('olive')).toBe(35)
    expect(assetCost('villa')).toBe(250)
  })
})
