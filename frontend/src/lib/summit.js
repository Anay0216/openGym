// Expedition / Summit Climb progression powered by Athlete XP.

export const SUMMIT_CAMPS = [
  { id: 'basecamp',  name: 'Basecamp Valley',  altitudeM: 0,    minXp: 0,     biome: 'forest' },
  { id: 'pine',      name: 'Pine Ridge',       altitudeM: 1200, minXp: 500,   biome: 'ridge' },
  { id: 'alpine',    name: 'Alpine Hut',       altitudeM: 2400, minXp: 1500,  biome: 'alpine' },
  { id: 'glacier',   name: 'Glacier Camp',     altitudeM: 3800, minXp: 3500,  biome: 'glacier' },
  { id: 'storm',     name: 'Storm Ridge',      altitudeM: 5200, minXp: 7000,  biome: 'storm' },
  { id: 'highcamp',  name: 'High Summit Camp', altitudeM: 6800, minXp: 12000, biome: 'snow' },
  { id: 'apex',      name: 'Apex Peak',        altitudeM: 8848, minXp: 20000, biome: 'apex' },
]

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
