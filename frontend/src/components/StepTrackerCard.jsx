import { useEffect, useMemo, useState } from 'react'
import { t } from '../lib/i18n.js'
import { fmtNum, todayISO } from '../lib/format.js'
import { MOBILE } from '../lib/mobile.js'
import { loadHealth, onHealthChange } from '../lib/health-sync.js'
import {
  STEP_GOAL_PRESETS,
  dailyStepSummary,
  recentStepDays,
  withStepCount,
} from '../lib/steps.js'
import { useStore } from '../store/useStore.js'
import CardHead from './CardHead.jsx'
import { Button } from './ui.jsx'

export default function StepTrackerCard({ S }) {
  const [h, setH] = useState(null)

  useEffect(() => {
    if (!MOBILE) return
    let gone = false
    loadHealth().then(f => { if (!gone) setH(f) }).catch(() => {})
    const off = onHealthChange(f => { if (!gone) setH(f) })
    return () => { gone = true; off() }
  }, [])

  const vitals = h?.readVitals ? h.vitals : null
  const today = todayISO()
  const sum = useMemo(() => dailyStepSummary(S, vitals, today), [S, vitals, today])
  const week = useMemo(() => recentStepDays(S, vitals, today, 7), [S, vitals, today])

  const addSteps = delta => {
    useStore.getState().update(s => {
      s.stepLog = withStepCount(s.stepLog, today, sum.steps + delta)
    })
  }

  const cycleGoal = () => {
    const idx = STEP_GOAL_PRESETS.indexOf(sum.goal)
    const next = STEP_GOAL_PRESETS[(idx + 1) % STEP_GOAL_PRESETS.length]
    useStore.getState().update(s => { s.stepGoal = next })
  }

  return (
    <div className="card step-card" data-step-tracker>
      <CardHead
        icon="figureRun"
        tint={sum.goalHit ? 'var(--green)' : 'var(--orange)'}
        eyebrow={t('Step & burn tracker')}
        title={<>{fmtNum(sum.steps)} <span className="small muted">/ {fmtNum(sum.goal)} {t('steps')}</span></>}
        sub={t('{0} {1} · {2} min active', fmtNum(sum.distance), sum.distanceUnit, fmtNum(sum.activeMin))}
        action={
          <Button size="sm" variant="ghost" onClick={cycleGoal}>
            {t('Goal {0}k', fmtNum(Math.round(sum.goal / 1000)))}
          </Button>
        }
      />

      <div className="pbar step-pbar" role="progressbar" aria-label={t('Daily steps')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(sum.pct * 100)}>
        <i style={{ '--p': sum.pct }} />
      </div>

      <div className="step-metrics">
        <div className="step-metric">
          <span className="step-k">{t('Step burn')}</span>
          <span className="step-v">{fmtNum(sum.stepBurn)} kcal</span>
        </div>
        <div className="step-metric">
          <span className="step-k">{t('Workout')}</span>
          <span className="step-v">{fmtNum(sum.workoutBurn)} kcal</span>
        </div>
        <div className="step-metric">
          <span className="step-k">{t('Total burn')}</span>
          <span className="step-v">{fmtNum(sum.totalBurn)} kcal</span>
        </div>
        {sum.netKcal !== null && (
          <div className="step-metric">
            <span className="step-k">{t('Net')}</span>
            <span className="step-v" style={{ color: sum.netKcal <= 0 ? 'var(--green-ink)' : 'var(--orange-ink)' }}>
              {sum.netKcal > 0 ? '+' : '−'}{fmtNum(Math.abs(sum.netKcal))} kcal
            </span>
          </div>
        )}
      </div>

      <div className="step-week" aria-label={t('Last 7 days')}>
        {week.map(d => (
          <div className="step-day" key={d.iso}>
            <div className="step-bar-wrap">
              <div className={'step-bar' + (d.hit ? ' hit' : '')} style={{ height: `${Math.max(8, Math.round(d.pct * 100))}%` }} />
            </div>
            <span className="step-day-lbl">{d.label}</span>
          </div>
        ))}
      </div>

      <div className="row" style={{ gap: 6, marginTop: 8 }}>
        <Button size="sm" variant="tinted" onClick={() => addSteps(500)}>+500</Button>
        <Button size="sm" variant="tinted" onClick={() => addSteps(1000)}>+1,000</Button>
        <Button size="sm" variant="tinted" onClick={() => addSteps(2500)}>+2,500</Button>
      </div>
    </div>
  )
}
