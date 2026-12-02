// Intra-Session Fatigue Early-Warning & Heart-Rate-Guided Rest Timer (lib/intra-session.js).

import { isWarmupRow, hasCompletedWork } from './workout-model.js'
import { rirOf } from './effort.js'

const mean = xs => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)

/**
 * Compute historical Set 1 -> last-set rep drop-off % for an exercise at constant weight.
 */
export function historicalRepDropPct(exId, workouts = []) {
  const drops = []
  for (const w of workouts || []) {
    for (const en of w?.entries || []) {
      if (en?.id !== exId) continue
      const done = (en.sets || []).filter(s => s && !isWarmupRow(s) && hasCompletedWork(s))
      if (done.length < 2) continue
      const w0 = Number(done[0].w)
      const r0 = Number(done[0].r ?? done[0].reps)
      const last = done.at(-1)
      const wl = Number(last.w)
      const rl = Number(last.r ?? last.reps)
      if (w0 > 0 && w0 === wl && r0 >= 3 && rl >= 1) {
        drops.push(Math.max(0, ((r0 - rl) / r0) * 100))
      }
    }
  }
  return drops.length >= 2 ? Math.round(mean(drops) * 10) / 10 : 15
}

/**
 * Detect steeper-than-normal rep drop-off or early failure during a live exercise entry.
 * Returns null if normal, or { fatigued: true, reason, dropPct, historicalDropPct, suggestedChanges }.
 */
export function detectIntraSessionFatigue(entry, workouts = [], { entryIndex = 0 } = {}) {
  if (!entry || !Array.isArray(entry.sets)) return null
  const work = entry.sets.filter(s => s && !isWarmupRow(s))
  const done = work.filter(hasCompletedWork)
  const open = work.filter(s => !hasCompletedWork(s))
  if (!done.length || !open.length) return null

  const histDrop = historicalRepDropPct(entry.id, workouts)
  const first = done[0]
  const latest = done.at(-1)
  const r0 = Number(first.r ?? first.reps)
  const rl = Number(latest.r ?? latest.reps)
  const w0 = Number(first.w)
  const wl = Number(latest.w)

  let dropPct = 0
  if (done.length >= 2 && w0 > 0 && w0 === wl && r0 >= 3 && rl >= 0) {
    dropPct = Math.round(((r0 - rl) / r0) * 1000) / 10
  }

  const latestRir = rirOf(latest)
  const earlyFailure = latestRir != null && latestRir <= 0 && open.length >= 1
  const steepDrop = dropPct >= Math.max(25, histDrop + 12)

  if (!steepDrop && !earlyFailure) return null

  const reason = steepDrop ? 'steep_rep_dropoff' : 'early_failure'
  const suggestedChanges =
    wl > 0
      ? [{ id: `fatigue-backoff-${entryIndex}`, type: 'weight', entry: entryIndex, exId: entry.id, pct: -10 }]
      : [{ id: `fatigue-trim-${entryIndex}`, type: 'sets', entry: entryIndex, exId: entry.id, sets: Math.max(0, open.length - 1) }]

  return {
    fatigued: true,
    reason,
    dropPct,
    historicalDropPct: histDrop,
    suggestedChanges,
  }
}

/**
 * Evaluate live heart-rate recovery during rest between sets.
 * Signals ready when elapsed >= maxRestSec, or elapsed >= minRestSec and HR dropped
 * below 60% HRmax or >= 30 bpm below set peak.
 */
export function hrRestReadiness({
  peakHr,
  currentHr,
  hrMax = 190,
  elapsedSec = 0,
  minRestSec = 45,
  maxRestSec = 300,
} = {}) {
  const cur = Number(currentHr)
  const peak = Number(peakHr)
  const elapsed = Math.max(0, Number(elapsedSec) || 0)

  const dropBpm = Number.isFinite(peak) && Number.isFinite(cur) ? Math.max(0, Math.round(peak - cur)) : null
  const recoveryRateBpmPerMin =
    dropBpm != null && elapsed >= 15 ? Math.round((dropBpm / (elapsed / 60)) * 10) / 10 : null

  if (elapsed >= maxRestSec) {
    return { ready: true, reason: 'max_rest_reached', dropBpm, recoveryRateBpmPerMin }
  }
  if (elapsed >= minRestSec && Number.isFinite(cur) && cur > 0) {
    if (cur <= hrMax * 0.6) {
      return { ready: true, reason: 'hr_zone_recovered', dropBpm, recoveryRateBpmPerMin }
    }
    if (dropBpm != null && dropBpm >= 30) {
      return { ready: true, reason: 'hr_drop_threshold', dropBpm, recoveryRateBpmPerMin }
    }
  }

  return { ready: false, reason: 'recovering', dropBpm, recoveryRateBpmPerMin }
}
