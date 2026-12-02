import { describe, it, expect } from 'vitest'
import { readHabits, habitsOf, habitDays, withHabits, habitStreak } from './day-habits.js'

describe('day-habits', () => {
  it('bounds numeric, boolean, and 1-5 rating fields', () => {
    const h = readHabits({
      hydrationL: 3.256,
      caffeineMg: 2500, // out of range
      caffeineCutoffHr: 14,
      creatine: true,
      sauna: 'yes', // invalid type
      mood: 4,
      focus: 6, // out of range
      kcal: 2400,
      proteinG: 175,
    })
    expect(h).toEqual({
      hydrationL: 3.26,
      caffeineCutoffHr: 14,
      creatine: true,
      mood: 4,
      kcal: 2400,
      proteinG: 175,
    })
  })

  it('returns null when nothing valid is present', () => {
    expect(readHabits(null)).toBeNull()
    expect(readHabits({ hydrationL: -1, mood: 0 })).toBeNull()
  })

  it('writes stamped entries and lists sorted days', () => {
    let map = withHabits({}, '2026-11-02', { creatine: true, hydrationL: 2.5 }, 200)
    map = withHabits(map, '2026-11-01', { creatine: true, mood: 5 }, 100)
    expect(map['2026-11-02']._ts).toBe(200)
    const S = { dayHabits: map }
    expect(habitsOf(S, '2026-11-01')?.mood).toBe(5)
    expect(habitDays(S).map(d => d.d)).toEqual(['2026-11-01', '2026-11-02'])
  })

  it('computes consecutive streaks for boolean and numeric habits', () => {
    let map = {}
    map = withHabits(map, '2026-11-01', { creatine: true, hydrationL: 2.5 }, 1)
    map = withHabits(map, '2026-11-02', { creatine: true, hydrationL: 3.0 }, 2)
    map = withHabits(map, '2026-11-03', { creatine: true, hydrationL: 1.0 }, 3)
    const S = { dayHabits: map }
    expect(habitStreak(S, 'creatine', '2026-11-03')).toBe(3)
    expect(habitStreak(S, 'hydrationL', '2026-11-03', { minVal: 2 })).toBe(2)
  })
})
