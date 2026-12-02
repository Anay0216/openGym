// Structured Joint & Muscle Pain / Soreness Tracking (S.painLog).
// Keyed by ISO date in a stamped map: { [iso]: { items: [{ area, severity, kind, triggerExId? }], _ts } }.
// Enables recovery.js and coach-adapt.js to protect irritated joints/muscles selectively.

export const PAIN_KINDS = Object.freeze(['sharp', 'dull', 'stiff', 'sore'])

export const PAIN_AREAS = Object.freeze([
  'neck', 'shoulder_L', 'shoulder_R', 'elbow_L', 'elbow_R', 'wrist_L', 'wrist_R',
  'upper_back', 'lower_back', 'hip_L', 'hip_R', 'knee_L', 'knee_R', 'ankle_L', 'ankle_R',
  'chest', 'biceps', 'triceps', 'forearms', 'abs', 'glutes', 'quads', 'hamstrings', 'calves',
])

const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v)
const DAY = 86400000

/** Normalize a single pain/soreness item; returns null if invalid. */
export function cleanPainItem(item) {
  if (!isMap(item)) return null
  const area = typeof item.area === 'string' ? item.area.trim().slice(0, 40) : ''
  if (!area) return null
  const sev = Number(item.severity)
  if (!Number.isFinite(sev) || sev < 1 || sev > 10) return null
  const kind = PAIN_KINDS.includes(item.kind) ? item.kind : 'sore'
  const triggerExId = typeof item.triggerExId === 'string' && item.triggerExId.trim()
    ? item.triggerExId.trim().slice(0, 64)
    : null
  return {
    area,
    severity: Math.round(sev),
    kind,
    ...(triggerExId ? { triggerExId } : {}),
  }
}

/** Read one day's pain log entry; returns array of clean items or null. */
export function readPainDay(entry) {
  if (!isMap(entry) || !Array.isArray(entry.items)) return null
  const items = entry.items.map(cleanPainItem).filter(Boolean).slice(0, 20)
  return items.length ? items : null
}

/** Pain items logged on `iso`, or []. */
export const painOf = (S, iso) => readPainDay(isMap(S?.painLog) ? S.painLog[iso] : null) || []

/** Return updated `S.painLog` map for `iso`, stamped with `now`. */
export function withPain(map, iso, items, now = Date.now()) {
  const clean = (Array.isArray(items) ? items : []).map(cleanPainItem).filter(Boolean).slice(0, 20)
  const entry = { _ts: now, ...(clean.length ? { items: clean } : {}) }
  return { ...(isMap(map) ? map : {}), [iso]: entry }
}

/**
 * Aggregate active pain/irritation areas over the last `windowDays` (default 14).
 * Returns [{ area, maxSeverity, latestSeverity, latestOn, kind, triggerExIds }] sorted by severity desc.
 */
export function activePainAreas(S, now = Date.now(), { windowDays = 14, minSeverity = 3 } = {}) {
  const map = isMap(S?.painLog) ? S.painLog : {}
  const end = new Date(now).toISOString().slice(0, 10)
  const from = new Date(now - windowDays * DAY).toISOString().slice(0, 10)
  const byArea = new Map()

  for (const d of Object.keys(map).sort()) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d < from || d > end) continue
    const items = readPainDay(map[d])
    if (!items) continue
    for (const it of items) {
      if (it.severity < minSeverity) continue
      const rec = byArea.get(it.area) || {
        area: it.area,
        maxSeverity: 0,
        latestSeverity: 0,
        latestOn: d,
        kind: it.kind,
        triggerExIds: new Set(),
      }
      rec.maxSeverity = Math.max(rec.maxSeverity, it.severity)
      rec.latestSeverity = it.severity
      rec.latestOn = d
      rec.kind = it.kind
      if (it.triggerExId) rec.triggerExIds.add(it.triggerExId)
      byArea.set(it.area, rec)
    }
  }

  return [...byArea.values()]
    .map(r => ({ ...r, triggerExIds: [...r.triggerExIds] }))
    .sort((a, b) => b.latestSeverity - a.latestSeverity || b.maxSeverity - a.maxSeverity)
}

/**
 * Check if `exId` was flagged as a pain trigger or loads an area with sharp/high pain (>= threshold).
 */
export function painWarningForExercise(S, exId, muscles = [], now = Date.now(), { sharpThreshold = 4, anyThreshold = 7 } = {}) {
  const active = activePainAreas(S, now, { windowDays: 10, minSeverity: sharpThreshold })
  if (!active.length) return null
  const normMuscles = new Set((muscles || []).map(m => String(m).toLowerCase()))

  for (const p of active) {
    if (p.triggerExIds.includes(exId)) {
      return { area: p.area, severity: p.latestSeverity, kind: p.kind, reason: 'trigger' }
    }
    const baseArea = p.area.replace(/_(L|R)$/, '').toLowerCase()
    const isSharpOrHigh = (p.kind === 'sharp' && p.latestSeverity >= sharpThreshold) || p.latestSeverity >= anyThreshold
    if (isSharpOrHigh && normMuscles.has(baseArea)) {
      return { area: p.area, severity: p.latestSeverity, kind: p.kind, reason: 'muscle' }
    }
  }
  return null
}
