import { describe, it, expect } from 'vitest'
import { detectIntraSessionFatigue, hrRestReadiness } from './intra-session.js'

describe('intra-session fatigue & HR rest timer', () => {
  it('flags steeper-than-normal rep drop-off and proposes a -10% backoff', () => {
    const history = [
      { entries: [{ id: 'bench', sets: [{ w: 80, r: 10, done: true }, { w: 80, r: 9, done: true }] }] },
      { entries: [{ id: 'bench', sets: [{ w: 80, r: 10, done: true }, { w: 80, r: 9, done: true }] }] },
    ]
    const liveEntry = {
      id: 'bench',
      sets: [
        { w: 80, r: 10, done: true, rir: 2 },
        { w: 80, r: 6, done: true, rir: 0 },
        { w: 80, r: 10, done: false },
      ],
    }
    const res = detectIntraSessionFatigue(liveEntry, history, { entryIndex: 1 })
    expect(res?.fatigued).toBe(true)
    expect(res?.reason).toBe('steep_rep_dropoff')
    expect(res?.suggestedChanges[0]).toMatchObject({ type: 'weight', entry: 1, pct: -10 })
  })

  it('signals ready when HR drops 30 bpm or below 60% HRmax after minRestSec', () => {
    expect(hrRestReadiness({ peakHr: 165, currentHr: 145, hrMax: 190, elapsedSec: 50 }).ready).toBe(false)
    const ok = hrRestReadiness({ peakHr: 165, currentHr: 132, hrMax: 190, elapsedSec: 60 })
    expect(ok.ready).toBe(true)
    expect(ok.reason).toBe('hr_drop_threshold')
    expect(ok.dropBpm).toBe(33)
    expect(ok.recoveryRateBpmPerMin).toBe(33)
  })
})
