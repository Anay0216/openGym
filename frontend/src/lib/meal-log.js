// Meal Logging & Online Food/Macro Search (lib/meal-log.js).
// Supports Breakfast, Lunch, Dinner, and Snack; queries Open Food Facts online (no API key)
// with an instant offline fallback for common whole foods, scales by grams/count,
// stores items in S.mealLog (stamped per day), and rolls up macros into S.dayHabits.

import { INDIAN_FOODS, PACKAGED_INDIAN_SNACKS } from './indian-foods.js'

export const MEAL_TYPES = Object.freeze(['breakfast', 'lunch', 'dinner', 'snack'])

// Per-100g baseline nutrition for instant offline / fallback matching.
const BASE_FOODS = [
  { name: 'Chicken breast (cooked)', kcal: 165, proteinG: 31, carbsG: 0, fatG: 3.6, fibreG: 0, defaultG: 150 },
  { name: 'Boiled egg', kcal: 155, proteinG: 13, carbsG: 1.1, fatG: 11, fibreG: 0, defaultG: 100 },
  { name: 'Egg (whole)', kcal: 143, proteinG: 12.6, carbsG: 0.7, fatG: 9.5, fibreG: 0, defaultG: 100 },
  { name: 'White rice (cooked)', kcal: 130, proteinG: 2.7, carbsG: 28, fatG: 0.3, fibreG: 0.4, defaultG: 180 },
  { name: 'Brown rice (cooked)', kcal: 111, proteinG: 2.6, carbsG: 23, fatG: 0.9, fibreG: 1.8, defaultG: 180 },
  { name: 'Oats (rolled)', kcal: 389, proteinG: 16.9, carbsG: 66, fatG: 6.9, fibreG: 10.6, defaultG: 60 },
  { name: 'Whey protein scoop', kcal: 400, proteinG: 80, carbsG: 8, fatG: 5, fibreG: 0, defaultG: 30 },
  { name: 'Paneer', kcal: 265, proteinG: 18.3, carbsG: 1.2, fatG: 20.8, fibreG: 0, defaultG: 100 },
  { name: 'Dal / lentils (cooked)', kcal: 116, proteinG: 9, carbsG: 20, fatG: 0.4, fibreG: 7.9, defaultG: 200 },
  { name: 'Greek yogurt', kcal: 59, proteinG: 10, carbsG: 3.6, fatG: 0.4, fibreG: 0, defaultG: 150 },
  { name: 'Banana', kcal: 89, proteinG: 1.1, carbsG: 22.8, fatG: 0.3, fibreG: 2.6, defaultG: 120 },
  { name: 'Milk (whole)', kcal: 61, proteinG: 3.2, carbsG: 4.8, fatG: 3.3, fibreG: 0, defaultG: 250 },
  { name: 'Bread (whole wheat)', kcal: 247, proteinG: 13, carbsG: 41, fatG: 3.4, fibreG: 7, defaultG: 60 },
  { name: 'Peanut butter', kcal: 588, proteinG: 25, carbsG: 20, fatG: 50, fibreG: 6, defaultG: 32 },
  { name: 'Almonds', kcal: 579, proteinG: 21, carbsG: 21.6, fatG: 49.9, fibreG: 12.5, defaultG: 30 },
  { name: 'Salmon (cooked)', kcal: 208, proteinG: 20, carbsG: 0, fatG: 13, fibreG: 0, defaultG: 150 },
  { name: 'Tofu', kcal: 76, proteinG: 8, carbsG: 1.9, fatG: 4.8, fibreG: 0.3, defaultG: 150 },
  { name: 'Roti / chapati', kcal: 297, proteinG: 9.8, carbsG: 46, fatG: 7.5, fibreG: 4.9, defaultG: 80 },
  { name: 'Potato (boiled)', kcal: 87, proteinG: 1.9, carbsG: 20.1, fatG: 0.1, fibreG: 1.8, defaultG: 150 },
  { name: 'Pasta (cooked)', kcal: 131, proteinG: 5, carbsG: 25, fatG: 1.1, fibreG: 1.8, defaultG: 180 },
]

const OFFLINE_FOODS = [...INDIAN_FOODS, ...PACKAGED_INDIAN_SNACKS, ...BASE_FOODS]

const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v)
const r1 = v => Math.round((Number(v) || 0) * 10) / 10

/** Parse optional gram/ml or count multiplier from query, e.g. "200g chicken" or "2 eggs". */
export function parseQueryQuantity(raw) {
  const s = String(raw || '').trim()
  const gramMatch = s.match(/(\d+(?:\.\d+)?)\s*(?:g|gm|grams|ml)\b/i)
  if (gramMatch) {
    const grams = Math.max(1, Math.min(3000, Number(gramMatch[1])))
    const clean = s.replace(gramMatch[0], '').trim() || s
    return { cleanQuery: clean, grams, count: null }
  }
  const countMatch = s.match(/^(\d+(?:\.\d+)?)\s+(.+)$/)
  if (countMatch) {
    const count = Math.max(0.25, Math.min(20, Number(countMatch[1])))
    return { cleanQuery: countMatch[2].trim(), grams: null, count }
  }
  return { cleanQuery: s, grams: null, count: null }
}

function scaleFood(basePer100, grams) {
  const factor = grams / 100
  return {
    name: basePer100.name,
    grams: Math.round(grams),
    kcal: Math.round((basePer100.kcal || 0) * factor),
    proteinG: r1((basePer100.proteinG || 0) * factor),
    carbsG: r1((basePer100.carbsG || 0) * factor),
    fatG: r1((basePer100.fatG || 0) * factor),
    fibreG: r1((basePer100.fibreG || 0) * factor),
  }
}

export function searchOfflineFoods(query, limit = 8) {
  const { cleanQuery, grams, count } = parseQueryQuantity(query)
  const q = cleanQuery.toLowerCase()
  if (!q) return []
  const tokens = q.split(/\s+/).filter(Boolean)
  const scored = []
  for (const f of OFFLINE_FOODS) {
    const hay = `${f.name} ${f.aliases || ''}`.toLowerCase()
    const hits = tokens.filter(tok => hay.includes(tok)).length
    if (!hits) continue
    const exactPhrase = hay.includes(q) ? 10 : 0
    const allTokens = hits === tokens.length ? 5 : 0
    const score = exactPhrase + allTokens + hits
    scored.push({ f, score })
  }
  scored.sort((a, b) => b.score - a.score)
  return scored.slice(0, limit).map(({ f }) => {
    const g = grams != null ? grams : count != null ? count * (f.defaultG / 2) : f.defaultG
    return { ...scaleFood(f, g), source: 'builtin' }
  })
}

export async function lookupFoodByBarcode(barcode, { fetchImpl = globalThis.fetch, customBarcodes = null } = {}) {
  const clean = String(barcode || '').replace(/\D+/g, '')
  if (!clean) return []
  const custom = isMap(customBarcodes) ? customBarcodes[clean] : null
  if (custom && custom.name) {
    return [{ ...scaleFood(custom, custom.defaultG || 100), barcode: clean, source: 'custom-barcode' }]
  }
  const localMatch = PACKAGED_INDIAN_SNACKS.find(f => f.barcode === clean)

  if (typeof fetchImpl === 'function') {
    try {
      const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(clean)}.json?fields=product_name,brands,nutriments,serving_quantity`
      const res = await fetchImpl(url, {
        headers: { Accept: 'application/json' },
        signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(5000) : undefined,
      })
      if (res.ok) {
        const data = await res.json()
        const p = data?.product
        const n = p?.nutriments
        const rawName = typeof p?.product_name === 'string' ? p.product_name.trim() : ''
        if (rawName && n) {
          const kcal100 = Number(n['energy-kcal_100g'] ?? n['energy-kcal'])
          const prot100 = Number(n.proteins_100g ?? n.proteins) || 0
          const carb100 = Number(n.carbohydrates_100g ?? n.carbohydrates) || 0
          const fat100 = Number(n.fat_100g ?? n.fat) || 0
          const fib100 = Number(n.fiber_100g ?? n.fiber) || 0
          if (kcal100 > 0 || prot100 > 0 || carb100 > 0 || fat100 > 0) {
            const brand = typeof p.brands === 'string' && p.brands.trim() ? `${p.brands.split(',')[0].trim()} ` : ''
            const servingG = Number(p.serving_quantity) > 0 && Number(p.serving_quantity) <= 1000 ? Number(p.serving_quantity) : 100
            return [{
              ...scaleFood({
                name: `${brand}${rawName}`.slice(0, 80),
                kcal: kcal100 || (prot100 * 4 + carb100 * 4 + fat100 * 9),
                proteinG: prot100,
                carbsG: carb100,
                fatG: fat100,
                fibreG: fib100,
              }, servingG),
              barcode: clean,
              source: 'openfoodfacts-barcode',
            }]
          }
        }
      }
    } catch {
      /* fall through to local packaged snack match */
    }
  }

  return localMatch ? [{ ...scaleFood(localMatch, localMatch.defaultG), barcode: clean, source: 'builtin-barcode' }] : []
}

/**
 * Search Open Food Facts online for food macros, falling back/supplementing with offline foods.
 */
export async function searchFoodOnline(query, { fetchImpl = globalThis.fetch, limit = 8, customBarcodes = null } = {}) {
  const { cleanQuery, grams, count } = parseQueryQuantity(query)
  if (!cleanQuery) return []
  if (/^\d{8,14}$/.test(cleanQuery)) {
    return lookupFoodByBarcode(cleanQuery, { fetchImpl, customBarcodes })
  }
  const offline = searchOfflineFoods(query, 5)

  if (typeof fetchImpl !== 'function') return offline
  try {
    const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(cleanQuery)}&search_simple=1&action=process&json=1&page_size=10&fields=product_name,nutriments,serving_quantity`
    const res = await fetchImpl(url, {
      headers: { Accept: 'application/json' },
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(5000) : undefined,
    })
    if (!res.ok) return offline
    const data = await res.json()
    const online = []
    for (const p of Array.isArray(data?.products) ? data.products : []) {
      const name = typeof p?.product_name === 'string' ? p.product_name.trim() : ''
      const n = p?.nutriments
      if (!name || !n) continue
      const kcal100 = Number(n['energy-kcal_100g'] ?? n['energy-kcal'])
      const prot100 = Number(n.proteins_100g ?? n.proteins) || 0
      const carb100 = Number(n.carbohydrates_100g ?? n.carbohydrates) || 0
      const fat100 = Number(n.fat_100g ?? n.fat) || 0
      const fib100 = Number(n.fiber_100g ?? n.fiber) || 0
      if (!(kcal100 > 0 || prot100 > 0 || carb100 > 0 || fat100 > 0)) continue
      const servingG = Number(p.serving_quantity) > 0 && Number(p.serving_quantity) <= 1000 ? Number(p.serving_quantity) : 100
      const targetG = grams != null ? grams : count != null ? count * servingG : servingG
      online.push({
        ...scaleFood({ name: name.slice(0, 80), kcal: kcal100 || (prot100 * 4 + carb100 * 4 + fat100 * 9), proteinG: prot100, carbsG: carb100, fatG: fat100, fibreG: fib100 }, targetG),
        source: 'openfoodfacts',
      })
      if (online.length >= limit) break
    }
    return [...online, ...offline].slice(0, limit)
  } catch {
    return offline
  }
}

export function cleanMealItem(item) {
  if (!isMap(item)) return null
  const name = typeof item.name === 'string' ? item.name.trim().slice(0, 80) : ''
  if (!name) return null
  const mealType = MEAL_TYPES.includes(item.mealType) ? item.mealType : 'snack'
  return {
    id: typeof item.id === 'string' && item.id ? item.id.slice(0, 40) : `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    mealType,
    name,
    grams: Math.max(0, Math.round(Number(item.grams) || 100)),
    kcal: Math.max(0, Math.round(Number(item.kcal) || 0)),
    proteinG: Math.max(0, r1(item.proteinG)),
    carbsG: Math.max(0, r1(item.carbsG)),
    fatG: Math.max(0, r1(item.fatG)),
    fibreG: Math.max(0, r1(item.fibreG)),
    at: Number(item.at) > 0 ? Number(item.at) : Date.now(),
  }
}

export function mealsOf(S, iso) {
  const entry = isMap(S?.mealLog) ? S.mealLog[iso] : null
  if (!isMap(entry) || !Array.isArray(entry.items)) return []
  return entry.items.map(cleanMealItem).filter(Boolean)
}

export function withMealItem(map, iso, item, now = Date.now()) {
  const clean = cleanMealItem(item)
  if (!clean) return map || {}
  const prev = isMap(map?.[iso]) && Array.isArray(map[iso].items) ? map[iso].items : []
  const items = [...prev, clean].slice(-40)
  return { ...(isMap(map) ? map : {}), [iso]: { items, _ts: now } }
}

export function removeMealItem(map, iso, itemId, now = Date.now()) {
  const prev = isMap(map?.[iso]) && Array.isArray(map[iso].items) ? map[iso].items : []
  const items = prev.filter(it => it?.id !== itemId)
  return { ...(isMap(map) ? map : {}), [iso]: { items, _ts: now } }
}

export function dailyMacroTotals(items = []) {
  let kcal = 0, proteinG = 0, carbsG = 0, fatG = 0, fibreG = 0
  for (const it of items) {
    kcal += Number(it?.kcal) || 0
    proteinG += Number(it?.proteinG) || 0
    carbsG += Number(it?.carbsG) || 0
    fatG += Number(it?.fatG) || 0
    fibreG += Number(it?.fibreG) || 0
  }
  return {
    kcal: Math.round(kcal),
    proteinG: r1(proteinG),
    carbsG: r1(carbsG),
    fatG: r1(fatG),
    fibreG: r1(fibreG),
  }
}

/** Parse pasted or OCR nutrition label text into per-serving macros. */
export function parseNutritionLabel(text) {
  const s = String(text || '')
  const pick = re => {
    const m = s.match(re)
    return m ? Number(m[1]) : 0
  }
  const kcal = pick(/(?:energy|calories|kcal)\D{0,12}(\d+(?:\.\d+)?)/i) || pick(/(\d+(?:\.\d+)?)\s*kcal\b/i)
  const proteinG = pick(/protein[s]?\D{0,12}(\d+(?:\.\d+)?)/i)
  const carbsG = pick(/(?:carb(?:ohydrate)?s?)\D{0,12}(\d+(?:\.\d+)?)/i)
  const fatG = pick(/(?:total\s*)?fat\D{0,12}(\d+(?:\.\d+)?)/i)
  const grams = pick(/serving(?:\s*size)?\D{0,12}(\d+(?:\.\d+)?)\s*(?:g|ml)/i) || 100
  return {
    grams: Math.max(1, Math.round(grams)),
    kcal: Math.round(kcal || (proteinG * 4 + carbsG * 4 + fatG * 9)),
    proteinG: r1(proteinG),
    carbsG: r1(carbsG),
    fatG: r1(fatG),
  }
}

export const INDIAN_COMBOS = [
  { id: 'dal_bhat', name: 'Dal Bhat + Curd Thali', mealType: 'lunch', grams: 500, kcal: 560, proteinG: 20, carbsG: 94, fatG: 9, fibreG: 10 },
  { id: 'paneer_roti', name: '2 Roti + Paneer Bhurji + Curd', mealType: 'dinner', grams: 330, kcal: 620, proteinG: 29, carbsG: 52, fatG: 31, fibreG: 7 },
  { id: 'egg_oats', name: '3 Boiled Eggs + Masala Oats', mealType: 'breakfast', grams: 240, kcal: 465, proteinG: 27, carbsG: 42, fatG: 20, fibreG: 6 },
  { id: 'chicken_rice', name: 'Tandoori Chicken + Jeera Rice', mealType: 'lunch', grams: 380, kcal: 610, proteinG: 48, carbsG: 56, fatG: 18, fibreG: 3 },
  { id: 'idli_sambar', name: '3 Idli + Sambar + Chutney', mealType: 'breakfast', grams: 360, kcal: 410, proteinG: 14, carbsG: 72, fatG: 7, fibreG: 8 },
]

export const HIGH_PROTEIN_SWAPS = [
  { name: 'Whey protein scoop', grams: 30, kcal: 120, proteinG: 24, carbsG: 2.4, fatG: 1.5, fibreG: 0 },
  { name: 'Paneer (100g)', grams: 100, kcal: 265, proteinG: 18.3, carbsG: 1.2, fatG: 20.8, fibreG: 0 },
  { name: '2 Boiled eggs', grams: 100, kcal: 155, proteinG: 13, carbsG: 1.1, fatG: 11, fibreG: 0 },
  { name: 'Chicken breast (150g)', grams: 150, kcal: 248, proteinG: 46.5, carbsG: 0, fatG: 5.4, fibreG: 0 },
]

/** Compute daily protein target, calorie balance vs burn, and smart Indian swap suggestions. */
export function computeNutritionCoach(S, totals, burnKcal = 0) {
  const arr = Array.isArray(S?.bodyweight) ? S.bodyweight : []
  const lastBw = arr.length ? Number(arr[arr.length - 1]?.w) : 0
  const bw = lastBw > 0 ? lastBw : (Number(S?.bodyweight) > 0 ? Number(S.bodyweight) : 70)
  const weightKg = S?.unit === 'lb' ? bw * 0.453592 : bw
  const proteinTarget = Math.max(80, Math.round(weightKg * 1.6))
  const proteinLeft = Math.max(0, Math.round(proteinTarget - (totals?.proteinG || 0)))
  const proteinPct = Math.min(1, (totals?.proteinG || 0) / proteinTarget)
  const netKcal = Math.round((totals?.kcal || 0) - (burnKcal || 0))
  const suggestions = proteinLeft >= 10
    ? HIGH_PROTEIN_SWAPS.filter(s => s.proteinG <= proteinLeft + 15).slice(0, 2)
    : []
  return { proteinTarget, proteinLeft, proteinPct, netKcal, suggestions }
}
