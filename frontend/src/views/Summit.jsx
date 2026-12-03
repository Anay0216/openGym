import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import { fmtNum } from '../lib/format.js'
import { computeAthleteProfile, evaluateWeeklyQuests } from '../lib/athlete-rank.js'
import { evaluateSummit } from '../lib/summit.js'
import { createStarterGym } from '../lib/gym-tycoon.js'
import Icon from '../components/Icon.jsx'
import { Button } from '../components/ui.jsx'

export default function Summit() {
  const nav = useNavigate()
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)
  const [burst, setBurst] = useState(null)

  const profile = useMemo(() => computeAthleteProfile(S), [S])
  const summit = useMemo(() => evaluateSummit(profile.xp), [profile.xp])
  const quests = useMemo(() => evaluateWeeklyQuests(S), [S])

  const claimQuest = q => {
    if (!q.done || q.claimed) return
    update(s => {
      const g = s.gymTycoon || createStarterGym()
      s.gymTycoon = {
        ...g,
        claimedQuests: { ...(g.claimedQuests || {}), [q.claimKey]: q.rewardCoins },
        updatedAt: Date.now(),
      }
    })
    setBurst(`+${q.rewardCoins}`)
    setTimeout(() => setBurst(null), 1400)
    useUI.getState().toast(t('{0} complete! +{1} coins & +{2} XP', t(q.name), String(q.rewardCoins), String(q.rewardXp)))
  }

  return (
    <div className="narrow summit-page">
      <div className="hdr">
        <button className="iconbtn" onClick={() => nav('/home')} aria-label={t('Back')}><Icon name="chevronLeft" /></button>
        <div>
          <h1>{t('Summit Expedition')}</h1>
          <div className="sub">{fmtNum(summit.altitudeM)}m / {fmtNum(summit.maxAltitudeM)}m · {t(summit.currentCamp.name)}</div>
        </div>
        <Button size="sm" variant="tinted" icon="dumbbell" onClick={() => nav('/gym')}>{t('Dream Gym')}</Button>
      </div>

      {burst && <div className="island-burst" aria-live="polite">{burst}</div>}

      {/* Scenic Mountain Peak Visualizer */}
      <div className="card summit-hero">
        <svg viewBox="0 0 360 150" className="summit-svg" aria-hidden="true">
          <defs>
            <linearGradient id="summitSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0f172a" />
              <stop offset="100%" stopColor="#1e3a5f" />
            </linearGradient>
            <linearGradient id="summitPeak" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#e2e8f0" />
              <stop offset="45%" stopColor="#475569" />
              <stop offset="100%" stopColor="#1e293b" />
            </linearGradient>
          </defs>
          <rect width="360" height="150" rx="14" fill="url(#summitSky)" />
          <polygon points="0,150 95,64 175,112 275,24 360,150" fill="url(#summitPeak)" />
          <polygon points="275,24 248,54 272,48 294,56" fill="#f8fafc" />
          {/* Trail line */}
          <polyline
            points="24,136 74,116 124,96 174,80 224,60 274,34 328,24"
            fill="none"
            stroke="rgba(255,255,255,0.25)"
            strokeWidth="2"
            strokeDasharray="4 4"
          />
          {/* Camp markers */}
          {summit.camps.map((c, i) => {
            const pts = [
              [24, 136], [74, 116], [124, 96], [174, 80], [224, 60], [274, 34], [328, 24],
            ]
            const [cx, cy] = pts[i]
            return (
              <g key={c.id}>
                <circle cx={cx} cy={cy} r={c.active ? 6 : 4} fill={c.reached ? '#facc15' : '#64748b'} />
                {c.active && <circle cx={cx} cy={cy} r="10" fill="none" stroke="#facc15" strokeWidth="1.5" opacity="0.65" />}
              </g>
            )
          })}
        </svg>

        <div className="row between" style={{ marginTop: 10 }}>
          <strong style={{ color: profile.tier.color }}>{profile.tier.name} · Lv.{profile.level}</strong>
          <span className="small muted">{fmtNum(profile.xp)} XP · {profile.coins} {t('coins')}</span>
        </div>
        <div className="pbar step-pbar"><i style={{ '--p': summit.totalPct }} /></div>
        <div className="step-metrics">
          <div className="step-metric"><span className="step-k">STR</span><span className="step-v">{profile.str}</span></div>
          <div className="step-metric"><span className="step-k">END</span><span className="step-v">{profile.end}</span></div>
          <div className="step-metric"><span className="step-k">CON</span><span className="step-v">{profile.con}</span></div>
        </div>
      </div>

      {/* Expedition Camps */}
      <div className="card">
        <div className="dfc-sec-head" style={{ marginBottom: 8 }}>
          <span>{t('Expedition checkpoints')}</span>
          <span>{summit.nextCamp ? t('{0} XP to {1}', fmtNum(summit.nextCamp.minXp - profile.xp), t(summit.nextCamp.name)) : t('Summit reached!')}</span>
        </div>
        <div className="summit-camps">
          {summit.camps.map(c => (
            <div key={c.id} className={'summit-camp' + (c.reached ? ' reached' : '') + (c.active ? ' active' : '')}>
              <div>
                <strong>{t(c.name)}</strong>
                <div className="small muted">{fmtNum(c.altitudeM)}m · {fmtNum(c.minXp)} XP</div>
              </div>
              <span className="tag" style={c.reached ? { color: 'var(--green-ink)', background: 'color-mix(in srgb,var(--green) 16%,transparent)' } : undefined}>
                {c.active ? t('Here') : c.reached ? t('Reached') : t('Locked')}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Weekly Quests */}
      <div className="card">
        <div className="dfc-sec-head" style={{ marginBottom: 8 }}>
          <span>{t('Weekly quests')}</span>
          <span>{quests.filter(q => q.done).length}/3</span>
        </div>
        <div className="island-raids">
          {quests.map(q => (
            <div className={'island-raid-row' + (q.done ? ' defeated' : '')} key={q.id}>
              <div className="row between">
                <strong>{t(q.name)}</strong>
                <span className="small muted">{fmtNum(q.progress)} / {fmtNum(q.target)} {q.unit}</span>
              </div>
              <div className="small muted">{t(q.subtitle)}</div>
              <div className="pbar island-pbar"><i style={{ '--p': q.pct }} /></div>
              <div className="row between" style={{ marginTop: 4 }}>
                <span className="small" style={{ color: 'var(--gold-ink)', fontWeight: 600 }}>+{q.rewardCoins} {t('coins')} · +{q.rewardXp} XP</span>
                {q.claimed ? <span className="small muted">{t('Claimed')}</span>
                  : q.done ? <Button size="sm" variant="primary" onClick={() => claimQuest(q)}>{t('Claim')}</Button>
                  : <span className="small muted">{Math.round(q.pct * 100)}%</span>}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
