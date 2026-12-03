import { ASSET_INDEX, ASSET_MANIFEST } from '../voxel/assets/assetManifest.js'
import { streakInfo } from './streak.js'
import { todayISO } from './format.js'

/** Base coins granted to every athlete so they can start building right away. */
export const STARTER_COINS = 120
export const COINS_PER_WORKOUT = 25
export const COINS_PER_SET = 2
export const COINS_PER_STREAK_WEEK = 15
export const COINS_PER_CHALLENGE = 25
export const COINS_PER_MEAL_DAY = 5

const CATEGORY_DEFAULT_COST = {
  terrain: 5,
  nature: 20,
  props: 25,
  water: 45,
  buildings: 90,
}

/** Explicit coin costs for signature Mykonos Island Voxels assets. */
export const ASSET_COSTS = {
  // Terrain
  grass: 5,
  path: 5,
  sand: 5,
  stone: 8,
  water: 8,
  stairs: 12,
  sea_wall: 15,

  // Nature
  dry_grass: 10,
  agave: 15,
  flower_pot: 15,
  cypress: 25,
  bougainvillea: 30,
  olive: 35,

  // Props
  pebbles: 10,
  flat_stone: 10,
  mossy_stone: 12,
  rocks: 15,
  stone_pile: 15,
  large_rock: 20,
  boulder: 25,
  terracotta_pot: 15,
  pottery_jar: 15,
  water_bucket: 15,
  crate: 18,
  hay_bale: 18,
  wood_pile: 18,
  storage_box: 20,
  stone_basin: 25,
  bench: 25,
  signpost: 25,
  banner: 30,
  lantern_post: 30,
  stone_lantern: 30,
  hanging_lantern: 30,
  low_wall: 20,
  corner_wall: 22,
  blue_railing: 25,
  gate_fence: 25,
  archway: 40,

  // Water & Garden features
  well: 45,
  small_bridge: 55,
  garden_bed: 50,
  crop_patch: 55,
  veg_garden: 65,

  // Buildings
  altar: 75,
  house: 90,
  cube_house: 95,
  tower_chapel: 120,
  two_story: 140,
  terrace_house: 150,
  pergola_house: 165,
  main_chapel: 190,
  windmill: 210,
  villa: 250,
}

/** Return the coin cost for a given asset id. */
export function assetCost(id) {
  if (ASSET_COSTS[id] != null) return ASSET_COSTS[id]
  const meta = ASSET_INDEX[id]
  return CATEGORY_DEFAULT_COST[meta?.category] ?? 20
}

/** Count completed working sets across all logged workouts. */
export function countCompletedSets(workouts) {
  let sets = 0
  for (const w of workouts || []) {
    for (const ex of w?.ex || []) {
      for (const st of ex?.sets || []) {
        if (st && st.done !== false) sets++
      }
    }
  }
  return sets
}

/** Count completed monthly challenges across all stored months. */
export function countCompletedChallenges(challenges) {
  if (!challenges || typeof challenges !== 'object') return 0
  let done = 0
  for (const m of Object.values(challenges)) {
    if (Array.isArray(m?.done)) done += m.done.length
  }
  return done
}

/** Count days with at least one logged meal in S.mealLog. */
export function countMealDays(mealLog) {
  if (!mealLog || typeof mealLog !== 'object') return 0
  let days = 0
  for (const day of Object.values(mealLog)) {
    if (Array.isArray(day?.items) && day.items.length > 0) days++
  }
  return days
}

/**
 * Compute total lifetime coins earned from training in openGym.
 * Breakdown is returned alongside the total for transparent UI display.
 */
export function computeCoinBreakdown(S, today = todayISO()) {
  const workouts = Array.isArray(S?.workouts) ? S.workouts : []
  const workoutCoins = workouts.length * COINS_PER_WORKOUT
  const sets = countCompletedSets(workouts)
  const setCoins = sets * COINS_PER_SET
  const streak = streakInfo(S, today)
  const streakCoins = (streak?.current || 0) * COINS_PER_STREAK_WEEK
  const challengesDone = countCompletedChallenges(S?.challenges)
  const challengeCoins = challengesDone * COINS_PER_CHALLENGE
  const mealDays = countMealDays(S?.mealLog)
  const mealCoins = mealDays * COINS_PER_MEAL_DAY
  const claimedBosses = S?.island?.claimedBosses && typeof S.island.claimedBosses === 'object' ? S.island.claimedBosses : {}
  const bossCoins = Object.values(claimedBosses).reduce((sum, v) => sum + (Number(v) || 0), 0)
  const totalEarned = STARTER_COINS + workoutCoins + setCoins + streakCoins + challengeCoins + mealCoins + bossCoins
  const spent = Math.max(0, Number(S?.island?.spent) || 0)
  const balance = Math.max(0, totalEarned - spent)
  return {
    starter: STARTER_COINS,
    workouts: workouts.length,
    workoutCoins,
    sets,
    setCoins,
    streakWeeks: streak?.current || 0,
    streakCoins,
    challengesDone,
    challengeCoins,
    mealDays,
    mealCoins,
    bossCoins,
    totalEarned,
    spent,
    balance,
  }
}

/** Whether the athlete has logged at least one workout today. */
export function trainedToday(S, today = todayISO()) {
  return (S?.workouts || []).some(w => w?.d === today)
}

const RANKS = [
  { minScore: 0,   level: 1, title: 'Harbor Cove' },
  { minScore: 8,   level: 2, title: 'Olive Terrace' },
  { minScore: 20,  level: 3, title: 'Aegean Village' },
  { minScore: 40,  level: 4, title: 'Windmill Ridge' },
  { minScore: 70,  level: 5, title: 'Mykonos Citadel' },
  { minScore: 110, level: 6, title: 'Olympic Sanctuary' },
]

/** Compute island level and rank from serialized tileMap data. */
export function islandStats(island) {
  const tm = island?.tileMap
  const objects = Array.isArray(tm?.objects) ? tm.objects : []
  const terrainCount = Array.isArray(tm?.terrain)
    ? tm.terrain.filter(Boolean).length
    : 0
  const buildingCount = objects.filter(o => ASSET_INDEX[o?.assetId]?.category === 'buildings').length
  const score = objects.length * 2 + buildingCount * 4 + Math.floor(terrainCount / 12)
  let rank = RANKS[0]
  for (const r of RANKS) {
    if (score >= r.minScore) rank = r
  }
  return {
    level: rank.level,
    title: rank.title,
    objects: objects.length,
    buildings: buildingCount,
    terrain: terrainCount,
    score,
  }
}

export const ISLAND_CATEGORIES = [
  { id: 'terrain',   label: 'Terrain' },
  { id: 'nature',    label: 'Nature' },
  { id: 'props',     label: 'Props' },
  { id: 'water',     label: 'Water' },
  { id: 'buildings', label: 'Buildings' },
]

export function assetsForCategory(cat) {
  return ASSET_MANIFEST.filter(a => a.category === cat)
}
