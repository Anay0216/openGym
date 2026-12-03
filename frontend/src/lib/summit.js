// Expedition / Summit Climb progression, upgradable gear perks, ascensions, and weather mechanics.

export const SUMMIT_CAMPS = [
  { id: 'basecamp',  name: 'Basecamp Valley',  altitudeM: 0,    minXp: 0,     biome: 'forest',  desc: 'Pine valley trailhead where every athlete begins the ascent.' },
  { id: 'pine',      name: 'Pine Ridge',       altitudeM: 1100, minXp: 800,   biome: 'ridge',   desc: 'Crisp mountain air above the treeline with views of the valley.' },
  { id: 'alpine',    name: 'Alpine Hut',       altitudeM: 2200, minXp: 2400,  biome: 'alpine',  desc: 'Stone refuge for consistent lifters and daily step striders.' },
  { id: 'glacier',   name: 'Glacier Camp',     altitudeM: 3500, minXp: 5500,  biome: 'glacier', desc: 'Blue ice fields where discipline turns into real momentum.' },
  { id: 'icefall',   name: 'Khumbu Icefall',   altitudeM: 4600, minXp: 10500, biome: 'icefall', desc: 'Shifting seracs and ladders — only steady weekly volume clears this.' },
  { id: 'storm',     name: 'Storm Ridge',      altitudeM: 5700, minXp: 18000, biome: 'storm',   desc: 'High-altitude winds — streaks and recovery discipline keep you moving.' },
  { id: 'deathzone', name: 'Death Zone Ledge', altitudeM: 7100, minXp: 30000, biome: 'zone',    desc: 'Thin air above 7,000m where every rep and step counts.' },
  { id: 'highcamp',  name: 'High Summit Camp', altitudeM: 8000, minXp: 45000, biome: 'snow',    desc: 'Final staging ledge beneath the summit pyramid.' },
  { id: 'apex',      name: 'Apex Peak',        altitudeM: 8848, minXp: 65000, biome: 'apex',    desc: 'Top of the world. Ascend to unlock a permanent Peak Star.' },
]

export const MAX_GEAR_LEVEL = 3

export const SUMMIT_GEAR = [
  { id: 'trekking_poles',  name: 'Carbon Trekking Poles', cost: 180,  perk: '+6% Step XP / lv',           bonusType: 'steps',    mult: 0.06, icon: 'figureRun' },
  { id: 'basecamp_tent',   name: 'Expedition Base Tent',  cost: 260,  perk: '+8% Meal & Form XP / lv',    bonusType: 'recovery', mult: 0.08, icon: 'moon' },
  { id: 'insulated_parka', name: 'Alpine Down Parka',     cost: 380,  perk: '+8% Streak XP / lv',         bonusType: 'streak',   mult: 0.08, icon: 'flame' },
  { id: 'crampons',        name: 'Forged Steel Crampons', cost: 520,  perk: '+6% Step & Workout XP / lv', bonusType: 'hybrid',   mult: 0.06, icon: 'bolt' },
  { id: 'ice_axe',         name: 'Titanium Ice Axe',      cost: 700,  perk: '+8% Workout XP / lv',        bonusType: 'strength', mult: 0.08, icon: 'dumbbell' },
  { id: 'altimeter_watch', name: 'Summit Altimeter',      cost: 950,  perk: '+10% Quest & PR Coins / lv', bonusType: 'coins',    mult: 0.10, icon: 'clock' },
  { id: 'sherpa_pack',     name: 'Expedition Sherpa Pack',cost: 1250, perk: '+8% All XP / lv',            bonusType: 'all',      mult: 0.08, icon: 'trophy' },
  { id: 'oxygen_tank',     name: 'Summit O2 Boost',       cost: 1800, perk: '+10% All XP / lv + Aurora',  bonusType: 'all',      mult: 0.10, icon: 'sparkles' },
]

export const SUMMIT_GEAR_MAP = Object.fromEntries(SUMMIT_GEAR.map(g => [g.id, g]))

/** Cost to upgrade gear from `currentLevel` (0 -> 1, 1 -> 2, 2 -> 3). */
export function gearUpgradeCost(gearOrId, currentLevel = 0) {
  const g = typeof gearOrId === 'string' ? SUMMIT_GEAR_MAP[gearOrId] : gearOrId
  if (!g || currentLevel >= MAX_GEAR_LEVEL) return 0
  const mult = currentLevel === 0 ? 1 : currentLevel === 1 ? 1.5 : 2.2
  return Math.round(g.cost * mult)
}

/** Total coins spent across all gear levels. */
export function totalGearSpent(gearLevels = {}, legacyGearIds = []) {
  const merged = normalizeGearLevels(gearLevels, legacyGearIds)
  let spent = 0
  for (const [id, lv] of Object.entries(merged)) {
    const g = SUMMIT_GEAR_MAP[id]
    if (!g) continue
    for (let l = 0; l < Math.min(MAX_GEAR_LEVEL, lv); l++) {
      spent += gearUpgradeCost(g, l)
    }
  }
  return spent
}

/** Normalize legacy `S.summit.gear` array + `S.summit.gearLevels` map into `{ [id]: level }`. */
export function normalizeGearLevels(gearLevels = {}, legacyGearIds = []) {
  const out = {}
  if (Array.isArray(legacyGearIds)) {
    for (const id of legacyGearIds) {
      if (SUMMIT_GEAR_MAP[id]) out[id] = Math.max(out[id] || 0, 1)
    }
  }
  if (gearLevels && typeof gearLevels === 'object') {
    for (const [id, lv] of Object.entries(gearLevels)) {
      const n = Math.max(0, Math.min(MAX_GEAR_LEVEL, Math.floor(Number(lv) || 0)))
      if (n > 0 && SUMMIT_GEAR_MAP[id]) out[id] = Math.max(out[id] || 0, n)
    }
  }
  return out
}

export function gearBonuses(gearInput = {}) {
  const levels = Array.isArray(gearInput)
    ? normalizeGearLevels({}, gearInput)
    : normalizeGearLevels(gearInput, [])
  const out = {
    steps: 1,
    recovery: 1,
    streak: 1,
    strength: 1,
    coins: 1,
    hasAurora: (levels.oxygen_tank || 0) >= 1,
    count: Object.keys(levels).length,
    totalLevels: Object.values(levels).reduce((s, n) => s + n, 0),
    levels,
  }
  for (const [id, lv] of Object.entries(levels)) {
    const g = SUMMIT_GEAR_MAP[id]
    if (!g || lv <= 0) continue
    const m = g.mult * lv
    if (g.bonusType === 'all') {
      out.steps += m
      out.recovery += m
      out.streak += m
      out.strength += m
    } else if (g.bonusType === 'hybrid') {
      out.steps += m
      out.strength += m
    } else if (out[g.bonusType] != null) {
      out[g.bonusType] += m
    }
  }
  return out
}

/** Compute current climber altitude, camp, and next checkpoint from total XP and ascensions. */
export function evaluateSummit(xp = 0, ascensions = 0) {
  const asc = Math.max(0, Math.floor(Number(ascensions) || 0))
  const scale = 1 + asc * 0.5
  const camps = SUMMIT_CAMPS.map(c => ({ ...c, minXp: Math.round(c.minXp * scale) }))
  const cleanXp = Math.max(0, Number(xp) || 0)

  let idx = 0
  for (let i = 0; i < camps.length; i++) {
    if (cleanXp >= camps[i].minXp) idx = i
  }
  const current = camps[idx]
  const next = camps[idx + 1] || null
  const segPct = next
    ? Math.min(1, Math.max(0, (cleanXp - current.minXp) / Math.max(1, next.minXp - current.minXp)))
    : 1
  const altitudeM = next
    ? Math.round(current.altitudeM + segPct * (next.altitudeM - current.altitudeM))
    : current.altitudeM
  const totalPct = Math.min(1, altitudeM / 8848)
  const canAscend = idx === camps.length - 1 && cleanXp >= camps[camps.length - 1].minXp

  return {
    altitudeM,
    maxAltitudeM: 8848,
    totalPct,
    segPct,
    currentCamp: current,
    nextCamp: next,
    campIndex: idx,
    ascensions: asc,
    canAscend,
    camps: camps.map((c, i) => ({ ...c, reached: cleanXp >= c.minXp, active: i === idx })),
  }
}
