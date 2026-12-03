// Expedition / Summit Climb progression, gear perks, and weather mechanics powered by Athlete XP.

export const SUMMIT_CAMPS = [
  { id: 'basecamp',  name: 'Basecamp Valley',  altitudeM: 0,    minXp: 0,     biome: 'forest',  desc: 'Pine valley trailhead where every athlete begins the ascent.' },
  { id: 'pine',      name: 'Pine Ridge',       altitudeM: 1200, minXp: 500,   biome: 'ridge',   desc: 'Crisp mountain air above the treeline with views of the valley.' },
  { id: 'alpine',    name: 'Alpine Hut',       altitudeM: 2400, minXp: 1500,  biome: 'alpine',  desc: 'Stone refuge for consistent lifters and daily step striders.' },
  { id: 'glacier',   name: 'Glacier Camp',     altitudeM: 3800, minXp: 3500,  biome: 'glacier', desc: 'Blue ice fields where discipline turns into real momentum.' },
  { id: 'storm',     name: 'Storm Ridge',      altitudeM: 5200, minXp: 7000,  biome: 'storm',   desc: 'High-altitude winds — only steady streaks push past here.' },
  { id: 'highcamp',  name: 'High Summit Camp', altitudeM: 6800, minXp: 12000, biome: 'snow',    desc: 'Final staging ledge beneath the summit pyramid.' },
  { id: 'apex',      name: 'Apex Peak',        altitudeM: 8848, minXp: 20000, biome: 'apex',    desc: 'Top of the world. Mythic territory.' },
]

export const SUMMIT_GEAR = [
  { id: 'trekking_poles', name: 'Carbon Trekking Poles', cost: 100, perk: '+10% Step XP',          bonusType: 'steps',    mult: 0.10, icon: 'figureRun' },
  { id: 'basecamp_tent',  name: 'Expedition Base Tent',  cost: 140, perk: '+15% Meal & Form XP',   bonusType: 'recovery', mult: 0.15, icon: 'moon' },
  { id: 'insulated_parka',name: 'Alpine Down Parka',     cost: 180, perk: '+15% Streak XP',        bonusType: 'streak',   mult: 0.15, icon: 'flame' },
  { id: 'ice_axe',        name: 'Titanium Ice Axe',      cost: 240, perk: '+15% Workout XP',       bonusType: 'strength', mult: 0.15, icon: 'dumbbell' },
  { id: 'oxygen_tank',    name: 'Summit O2 Boost',       cost: 320, perk: '+20% All XP + Aurora',  bonusType: 'all',      mult: 0.20, icon: 'sparkles' },
]

export const SUMMIT_GEAR_MAP = Object.fromEntries(SUMMIT_GEAR.map(g => [g.id, g]))

export function gearBonuses(ownedIds = []) {
  const set = new Set(Array.isArray(ownedIds) ? ownedIds : [])
  const out = { steps: 1, recovery: 1, streak: 1, strength: 1, hasAurora: set.has('oxygen_tank'), count: set.size }
  for (const id of set) {
    const g = SUMMIT_GEAR_MAP[id]
    if (!g) continue
    if (g.bonusType === 'all') {
      out.steps += g.mult
      out.recovery += g.mult
      out.streak += g.mult
      out.strength += g.mult
    } else if (out[g.bonusType] != null) {
      out[g.bonusType] += g.mult
    }
  }
  return out
}

/** Compute current climber altitude, camp, and next checkpoint from total XP. */
export function evaluateSummit(xp = 0) {
  const cleanXp = Math.max(0, Number(xp) || 0)
  let idx = 0
  for (let i = 0; i < SUMMIT_CAMPS.length; i++) {
    if (cleanXp >= SUMMIT_CAMPS[i].minXp) idx = i
  }
  const current = SUMMIT_CAMPS[idx]
  const next = SUMMIT_CAMPS[idx + 1] || null
  const segPct = next
    ? Math.min(1, Math.max(0, (cleanXp - current.minXp) / (next.minXp - current.minXp)))
    : 1
  const altitudeM = next
    ? Math.round(current.altitudeM + segPct * (next.altitudeM - current.altitudeM))
    : current.altitudeM
  const totalPct = Math.min(1, altitudeM / 8848)

  return {
    altitudeM,
    maxAltitudeM: 8848,
    totalPct,
    segPct,
    currentCamp: current,
    nextCamp: next,
    campIndex: idx,
    camps: SUMMIT_CAMPS.map((c, i) => ({ ...c, reached: cleanXp >= c.minXp, active: i === idx })),
  }
}
