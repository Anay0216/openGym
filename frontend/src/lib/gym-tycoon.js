// Isometric Dream Gym Tycoon catalog, starter layout, and prestige scoring.

export const GYM_GRID_SIZE = 10

export const GYM_CATEGORIES = [
  { id: 'floors',   label: 'Floors' },
  { id: 'strength', label: 'Strength' },
  { id: 'cardio',   label: 'Cardio' },
  { id: 'recovery', label: 'Recovery' },
]

export const GYM_CATALOG = [
  // Floors (placed on tile grid)
  { id: 'rubber_mat',   name: 'Rubber Mat',   category: 'floors',   kind: 'floor', cost: 5,   color: '#27272a', accent: '#3f3f46' },
  { id: 'oak_platform', name: 'Oak Platform', category: 'floors',   kind: 'floor', cost: 10,  color: '#b45309', accent: '#d97706' },
  { id: 'turf_track',   name: 'Turf Track',   category: 'floors',   kind: 'floor', cost: 12,  color: '#15803d', accent: '#22c55e' },
  { id: 'spa_slate',    name: 'Spa Slate',    category: 'floors',   kind: 'floor', cost: 12,  color: '#334155', accent: '#64748b' },

  // Strength Equipment (placed on top of floor)
  { id: 'squat_rack',   name: 'Squat Rack',   category: 'strength', kind: 'equip', cost: 90,  color: '#ef4444', accent: '#cbd5e1', prestige: 6 },
  { id: 'bench_press',  name: 'Bench Press',  category: 'strength', kind: 'equip', cost: 70,  color: '#2563eb', accent: '#cbd5e1', prestige: 5 },
  { id: 'db_rack',      name: 'Dumbbells',    category: 'strength', kind: 'equip', cost: 55,  color: '#475569', accent: '#94a3b8', prestige: 4 },
  { id: 'deadlift_pad', name: 'Deadlift Pad', category: 'strength', kind: 'equip', cost: 80,  color: '#a16207', accent: '#e11d48', prestige: 5 },
  { id: 'cable_tower',  name: 'Cable Tower',  category: 'strength', kind: 'equip', cost: 110, color: '#334155', accent: '#38bdf8', prestige: 7 },
  { id: 'pullup_rig',   name: 'Pull-Up Rig',  category: 'strength', kind: 'equip', cost: 75,  color: '#0f172a', accent: '#f97316', prestige: 5 },

  // Cardio
  { id: 'treadmill',    name: 'Treadmill',    category: 'cardio',   kind: 'equip', cost: 85,  color: '#1e293b', accent: '#22c55e', prestige: 5 },
  { id: 'assault_bike', name: 'Air Bike',     category: 'cardio',   kind: 'equip', cost: 75,  color: '#0f172a', accent: '#eab308', prestige: 5 },
  { id: 'rower',        name: 'Rower',        category: 'cardio',   kind: 'equip', cost: 80,  color: '#1e293b', accent: '#3b82f6', prestige: 5 },

  // Recovery & Perks
  { id: 'sauna',        name: 'Cedar Sauna',  category: 'recovery', kind: 'equip', cost: 140, color: '#92400e', accent: '#fbbf24', prestige: 8 },
  { id: 'cold_plunge',  name: 'Cold Plunge',  category: 'recovery', kind: 'equip', cost: 120, color: '#0284c7', accent: '#bae6fd', prestige: 7 },
  { id: 'juice_bar',    name: 'Protein Bar',  category: 'recovery', kind: 'equip', cost: 130, color: '#059669', accent: '#a7f3d0', prestige: 8 },
  { id: 'trophy_wall',  name: 'Trophy Wall',  category: 'recovery', kind: 'equip', cost: 100, color: '#eab308', accent: '#fef08a', prestige: 6 },
  { id: 'locker_bench', name: 'Bench & Plant',category: 'recovery', kind: 'equip', cost: 35,  color: '#16a34a', accent: '#854d0e', prestige: 3 },
]

export const GYM_ITEM_MAP = Object.fromEntries(GYM_CATALOG.map(x => [x.id, x]))

export function gymItemCost(id) {
  return GYM_ITEM_MAP[id]?.cost ?? 20
}

export function gymItemsForCategory(cat) {
  return GYM_CATALOG.filter(x => x.category === cat)
}

export function createStarterGym() {
  const floors = {}
  for (let y = 0; y < GYM_GRID_SIZE; y++) {
    for (let x = 0; x < GYM_GRID_SIZE; x++) {
      floors[`${x},${y}`] = x >= 7 ? 'turf_track' : (x >= 2 && x <= 4 && y >= 2 && y <= 4) ? 'oak_platform' : 'rubber_mat'
    }
  }
  const equips = {
    '3,3': { id: 'squat_rack', dir: 0 },
    '5,2': { id: 'bench_press', dir: 0 },
    '2,6': { id: 'db_rack', dir: 0 },
    '8,3': { id: 'treadmill', dir: 0 },
    '1,2': { id: 'locker_bench', dir: 0 },
  }
  return { floors, equips, spent: 0, seeded: true, updatedAt: Date.now() }
}

const GYM_RANKS = [
  { min: 0,   level: 1, title: 'Home Garage' },
  { min: 25,  level: 2, title: 'Iron Den' },
  { min: 55,  level: 3, title: 'Strength Club' },
  { min: 95,  level: 4, title: 'Performance Lab' },
  { min: 145, level: 5, title: 'Olympic Complex' },
]

export function gymStats(gymState) {
  const equips = gymState?.equips && typeof gymState.equips === 'object' ? Object.values(gymState.equips) : []
  let prestige = 0
  for (const e of equips) {
    prestige += GYM_ITEM_MAP[e?.id]?.prestige || 3
  }
  let rank = GYM_RANKS[0]
  for (const r of GYM_RANKS) {
    if (prestige >= r.min) rank = r
  }
  return {
    level: rank.level,
    title: rank.title,
    equipmentCount: equips.length,
    prestige,
  }
}
