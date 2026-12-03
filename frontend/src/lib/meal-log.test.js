import { describe, it, expect } from 'vitest'
import {
  searchOfflineFoods,
  searchFoodOnline,
  withMealItem,
  removeMealItem,
  mealsOf,
  dailyMacroTotals,
} from './meal-log.js'

describe('meal-log', () => {
  it('scales offline food macros by grams in query', () => {
    const res = searchOfflineFoods('200g chicken breast')
    expect(res[0].grams).toBe(200)
    expect(res[0].proteinG).toBe(62)
    expect(res[0].kcal).toBe(330)
  })

  it('parses Open Food Facts API results and scales by quantity', async () => {
    const fakeFetch = async () => ({
      ok: true,
      json: async () => ({
        products: [
          {
            product_name: 'Greek Style Yogurt',
            serving_quantity: 150,
            nutriments: { 'energy-kcal_100g': 60, proteins_100g: 10, carbohydrates_100g: 4, fat_100g: 0.5 },
          },
        ],
      }),
    })
    const res = await searchFoodOnline('200g greek yogurt', { fetchImpl: fakeFetch })
    expect(res[0].source).toBe('openfoodfacts')
    expect(res[0].kcal).toBe(120)
    expect(res[0].proteinG).toBe(20)
  })

  it('adds, removes, and totals meal items per day', () => {
    let map = withMealItem({}, '2026-12-03', { id: 'm1', mealType: 'lunch', name: 'Chicken', grams: 200, kcal: 330, proteinG: 62, carbsG: 0, fatG: 7 })
    map = withMealItem(map, '2026-12-03', { id: 'm2', mealType: 'snack', name: 'Banana', grams: 120, kcal: 107, proteinG: 1.3, carbsG: 27, fatG: 0.4 })
    const items = mealsOf({ mealLog: map }, '2026-12-03')
    expect(items).toHaveLength(2)
    expect(dailyMacroTotals(items)).toMatchObject({ kcal: 437, proteinG: 63.3 })

    map = removeMealItem(map, '2026-12-03', 'm1')
    expect(mealsOf({ mealLog: map }, '2026-12-03')).toHaveLength(1)
  })
})
