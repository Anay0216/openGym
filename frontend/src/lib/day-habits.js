// Daily Habit & Lifestyle Tracking (S.dayHabits): optional 1-tap chips alongside the
// daily check-in for hydration, electrolytes, caffeine, alcohol, supplements, subjective
// mood/focus/digestion/libido, active recovery, and local nutrition macros.
// Merged per day by `_ts` via sync-merge.js STAMPED_MAPS.

export const HABIT_NUM_RANGES = Object.freeze({
  hydrationL: [0, 15],
  caffeineMg: [0, 2000],
  caffeineCutoffHr: [0, 24],
  alcoholDrinks: [0, 20],
  steps: [0, 150000],
  kcal: [0, 15000],
  proteinG: [0, 600],
  carbsG: [0, 1500],
  fatG: [0, 500],
})

export const HABIT_BOOL_KEYS = Object.freeze([
  'electrolytes',
  'creatine',
  'sauna',
  'coldPlunge',
  'stretching',
  'walk',
])

export const HABIT_RATING_KEYS = Object.freeze([
  'mood',
  'focus',
  'digestion',
  'libido',
])

const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v)
const fin = v => (v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null)

/** Parse and bound a single day's habit entry; returns null if no valid fields exist. */
export function readHabits(entry) {
  if (!isMap(entry)) return null
  const out = {}
  let any = false

  for (const [k, [lo, hi]] of Object.entries(HABIT_NUM_RANGES)) {
    const n = fin(entry[k])
    if (n != null && n >= lo && n <= hi) {
      out[k] = Math.round(n * 100) / 100
      any = true
    }
  }

  for (const k of HABIT_BOOL_KEYS) {
    if (typeof entry[k] === 'boolean') {
      out[k] = entry[k]
      any = true
    }
  }

  for (const k of HABIT_RATING_KEYS) {
    const n = fin(entry[k])
    if (n != null && Number.isInteger(n) && n >= 1 && n <= 5) {
      out[k] = n
      any = true
    }
  }

  return any ? out : null
}

/** Habits logged on `iso` (YYYY-MM-DD), or null. */
export const habitsOf = (S, iso) => readHabits(isMap(S?.dayHabits) ? S.dayHabits[iso] : null)

/** All days with logged habits, sorted oldest first: [{ d, ...habits }]. */
export function habitDays(S) {
  const map = isMap(S?.dayHabits) ? S.dayHabits : {}
  return Object.keys(map)
    .sort()
    .map(d => {
      const h = readHabits(map[d])
      return h ? { d, ...h } : null
    })
    .filter(Boolean)
}

/** Return updated `S.dayHabits` map for `iso`, stamped with `now`. Empty clears the day. */
export function withHabits(map, iso, h, now = Date.now()) {
  const clean = readHabits(h)
  const entry = { _ts: now, ...(clean || {}) }
  return { ...(isMap(map) ? map : {}), [iso]: entry }
}

/**
 * Consecutive-day streak ending on `today` (or yesterday if today isn't logged yet)
 * for a boolean habit (e.g. 'creatine') or numeric threshold (e.g. hydrationL >= 2).
 */
export function habitStreak(S, key, today, { minVal = 1 } = {}) {
  const map = isMap(S?.dayHabits) ? S.dayHabits : {}
  const hit = iso => {
    const h = readHabits(map[iso])
    if (!h) return false
    if (HABIT_BOOL_KEYS.includes(key)) return h[key] === true
    const v = h[key]
    return typeof v === 'number' && v >= minVal
  }
  const shift = (iso, deltaDays) => {
    const ms = Date.parse(iso + 'T12:00:00Z') + deltaDays * 86400000
    return new Date(ms).toISOString().slice(0, 10)
  }
  let cur = hit(today) ? today : shift(today, -1)
  if (!hit(cur)) return 0
  let count = 0
  while (hit(cur)) {
    count++
    cur = shift(cur, -1)
  }
  return count
}
