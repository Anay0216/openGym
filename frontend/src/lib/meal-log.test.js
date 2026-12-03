import { describe, it, expect } from 'vitest'
import {
  searchOfflineFoods,
  searchFoodOnline,
  lookupFoodByBarcode,
  withMealItem,
  removeMealItem,
  mealsOf,
  dailyMacroTotals,
  parseNutritionLabel,
  INDIAN_COMBOS,
  computeNutritionCoach,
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

  it('finds Indian meals, daal bhat, and bhajis offline with relevance ranking', () => {
    const db = searchOfflineFoods('daal bhat')
    expect(db[0].name).toContain('Daal Bhat')
    expect(db[0].kcal).toBeGreaterThan(0)

    const bhindi = searchOfflineFoods('bhindi bhaji')
    expect(bhindi[0].name).toContain('Bhindi')

    const paneer = searchOfflineFoods('200g palak paneer')
    expect(paneer[0].name).toBe('Palak Paneer')
    expect(paneer[0].grams).toBe(200)

    const poha = searchOfflineFoods('poha')
    expect(poha[0].name).toContain('Poha')
  })

  it('looks up packaged Indian snacks by barcode offline and online', async () => {
    const offline = await lookupFoodByBarcode('8901262150125', { fetchImpl: null })
    expect(offline[0].name).toContain('Amul Malai Paneer')
    expect(offline[0].source).toBe('builtin-barcode')

    const online = await lookupFoodByBarcode('8901234567890', {
      fetchImpl: async () => ({
        ok: true,
        json: async () => ({
          product: {
            product_name: 'Masala Oats',
            brands: 'Saffola',
            serving_quantity: 40,
            nutriments: { 'energy-kcal_100g': 370, proteins_100g: 10, carbohydrates_100g: 65, fat_100g: 7 },
          },
        }),
      }),
    })
    expect(online[0].source).toBe('openfoodfacts-barcode')
    expect(online[0].name).toContain('Saffola Masala Oats')
    expect(online[0].grams).toBe(40)
  })

  it('supports custom offline barcode memory, nutrition label parsing, Indian combos, and protein coach', async () => {
    const customBarcodes = {
      '8909999999999': { name: 'Local Chana Jor', kcal: 450, proteinG: 20, carbsG: 55, fatG: 15, defaultG: 50 },
    }
    const res = await lookupFoodByBarcode('8909999999999', { fetchImpl: null, customBarcodes })
    expect(res[0].source).toBe('custom-barcode')
    expect(res[0].name).toBe('Local Chana Jor')
    expect(res[0].kcal).toBe(225)

    const parsed = parseNutritionLabel('Serving Size 40g Calories 180 Protein 10g Carbs 22g Fat 5g')
    expect(parsed).toMatchObject({ grams: 40, kcal: 180, proteinG: 10, carbsG: 22, fatG: 5 })

    expect(INDIAN_COMBOS.length).toBeGreaterThanOrEqual(5)
    const coach = computeNutritionCoach({ unit: 'kg', bodyweight: [{ w: 75 }] }, { kcal: 1400, proteinG: 50 }, 500)
    expect(coach.proteinTarget).toBe(120)
    expect(coach.proteinLeft).toBe(70)
    expect(coach.netKcal).toBe(900)
    expect(coach.suggestions.length).toBeGreaterThan(0)
  })
})
