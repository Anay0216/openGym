import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import { fmtNum } from '../lib/format.js'
import { computeAthleteProfile, evaluateWeeklyQuests } from '../lib/athlete-rank.js'
import { MAX_GEAR_LEVEL, SUMMIT_GEAR, evaluateSummit, gearUpgradeCost } from '../lib/summit.js'
import Icon from '../components/Icon.jsx'
import { Button } from '../components/ui.jsx'

const CAMP_COORDS = [
  [0.06, 0.87],
  [0.16, 0.77],
  [0.27, 0.67],
  [0.38, 0.56],
  [0.49, 0.47],
  [0.60, 0.37],
  [0.71, 0.28],
  [0.81, 0.19],
  [0.90, 0.13],
]

export default function Summit() {
  const nav = useNavigate()
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)
  const canvasRef = useRef(null)
  const [tab, setTab] = useState('trail') // 'trail' | 'gear' | 'rank'
  const [burst, setBurst] = useState(null)

  const profile = useMemo(() => computeAthleteProfile(S), [S])
  const summit = useMemo(() => evaluateSummit(profile.xp, profile.ascensions), [profile.xp, profile.ascensions])
  const quests = useMemo(() => evaluateWeeklyQuests(S), [S])

  const stateRef = useRef({ summit, profile })
  stateRef.current = { summit, profile }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let rafId = null
    let destroyed = false

    const draw = now => {
      if (destroyed) return
      const w = canvas.clientWidth || 340
      const h = canvas.clientHeight || 200
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr)
        canvas.height = Math.round(h * dpr)
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const time = now * 0.001
      const { summit: sm, profile: pr } = stateRef.current

      // Sky gradient
      const sky = ctx.createLinearGradient(0, 0, 0, h)
      sky.addColorStop(0, '#090f24')
      sky.addColorStop(0.55, '#13264a')
      sky.addColorStop(1, '#1e3a5f')
      ctx.fillStyle = sky
      ctx.fillRect(0, 0, w, h)

      // Twinkling stars
      for (let i = 0; i < 26; i++) {
        const sx = ((i * 53 + 17) % 100) / 100 * w
        const sy = ((i * 37 + 11) % 58) / 100 * h
        const a = 0.25 + 0.6 * Math.abs(Math.sin(time * 1.6 + i))
        ctx.fillStyle = `rgba(248, 250, 252, ${a.toFixed(2)})`
        ctx.beginPath(); ctx.arc(sx, sy, (i % 3 === 0 ? 1.5 : 1), 0, Math.PI * 2); ctx.fill()
      }

      // Aurora ribbon when Summit O2 Boost equipped or at high altitude
      if (pr.bonuses.hasAurora || sm.altitudeM >= 5200) {
        ctx.save()
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.22)'
        ctx.lineWidth = 14
        ctx.beginPath()
        for (let x = 0; x <= w; x += 20) {
          const y = h * 0.16 + Math.sin(x * 0.02 + time * 0.9) * 10
          if (x === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.stroke()
        ctx.restore()
      }

      // Back mountain range
      ctx.fillStyle = '#1e293b'
      ctx.beginPath()
      ctx.moveTo(0, h)
      ctx.lineTo(w * 0.18, h * 0.56)
      ctx.lineTo(w * 0.38, h * 0.68)
      ctx.lineTo(w * 0.62, h * 0.32)
      ctx.lineTo(w * 0.88, h * 0.12)
      ctx.lineTo(w, h * 0.34)
      ctx.lineTo(w, h)
      ctx.closePath()
      ctx.fill()

      // Main snowy ridge
      const ridge = ctx.createLinearGradient(0, h * 0.12, 0, h)
      ridge.addColorStop(0, '#f1f5f9')
      ridge.addColorStop(0.4, '#475569')
      ridge.addColorStop(1, '#0f172a')
      ctx.fillStyle = ridge
      ctx.beginPath()
      ctx.moveTo(0, h)
      ctx.lineTo(w * 0.08, h * 0.86)
      ctx.lineTo(w * 0.21, h * 0.72)
      ctx.lineTo(w * 0.35, h * 0.59)
      ctx.lineTo(w * 0.49, h * 0.48)
      ctx.lineTo(w * 0.63, h * 0.36)
      ctx.lineTo(w * 0.76, h * 0.23)
      ctx.lineTo(w * 0.88, h * 0.14)
      ctx.lineTo(w, h * 0.42)
      ctx.lineTo(w, h)
      ctx.closePath()
      ctx.fill()

      // Drifting clouds
      ctx.fillStyle = 'rgba(226, 232, 240, 0.14)'
      for (let i = 0; i < 3; i++) {
        const cx = ((time * (8 + i * 4) + i * w * 0.4) % (w + 120)) - 60
        const cy = h * (0.28 + i * 0.18)
        ctx.beginPath()
        ctx.ellipse(cx, cy, 34 + i * 6, 9, 0, 0, Math.PI * 2)
        ctx.fill()
      }

      // Expedition trail
      ctx.strokeStyle = 'rgba(255,255,255,0.28)'
      ctx.setLineDash([4, 4])
      ctx.lineWidth = 2
      ctx.beginPath()
      CAMP_COORDS.forEach(([nx, ny], i) => {
        if (i === 0) ctx.moveTo(nx * w, ny * h)
        else ctx.lineTo(nx * w, ny * h)
      })
      ctx.stroke()
      ctx.setLineDash([])

      // Reached trail highlight
      ctx.strokeStyle = '#facc15'
      ctx.lineWidth = 2.5
      ctx.beginPath()
      for (let i = 0; i <= sm.campIndex; i++) {
        const [nx, ny] = CAMP_COORDS[i]
        if (i === 0) ctx.moveTo(nx * w, ny * h)
        else ctx.lineTo(nx * w, ny * h)
      }
      if (sm.campIndex < CAMP_COORDS.length - 1) {
        const [ax, ay] = CAMP_COORDS[sm.campIndex]
        const [bx, by] = CAMP_COORDS[sm.campIndex + 1]
        const cx = ax + (bx - ax) * sm.segPct
        const cy = ay + (by - ay) * sm.segPct
        ctx.lineTo(cx * w, cy * h)
      }
      ctx.stroke()

      // Campfires & nodes
      sm.camps.forEach((c, i) => {
        const [nx, ny] = CAMP_COORDS[i]
        const px = nx * w
        const py = ny * h
        if (c.reached) {
          const glow = 0.6 + 0.4 * Math.sin(time * 4 + i)
          ctx.fillStyle = `rgba(251, 146, 60, ${(0.35 * glow).toFixed(2)})`
          ctx.beginPath(); ctx.arc(px, py, 10, 0, Math.PI * 2); ctx.fill()
        }
        ctx.fillStyle = c.reached ? '#facc15' : '#64748b'
        ctx.beginPath(); ctx.arc(px, py, c.active ? 5 : 3.5, 0, Math.PI * 2); ctx.fill()
      })

      // Animated climber marker at interpolated position
      let climberX = CAMP_COORDS[sm.campIndex][0]
      let climberY = CAMP_COORDS[sm.campIndex][1]
      if (sm.campIndex < CAMP_COORDS.length - 1) {
        const [bx, by] = CAMP_COORDS[sm.campIndex + 1]
        climberX += (bx - climberX) * sm.segPct
        climberY += (by - climberY) * sm.segPct
      }
      const clX = climberX * w
      const clY = climberY * h - Math.abs(Math.sin(time * 3)) * 2.5
      // Flagpole + fluttering flag
      ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 1.6
      ctx.beginPath(); ctx.moveTo(clX, clY - 2); ctx.lineTo(clX, clY - 18); ctx.stroke()
      ctx.fillStyle = pr.tier.color
      ctx.beginPath()
      ctx.moveTo(clX, clY - 18)
      ctx.lineTo(clX + 11, clY - 14 + Math.sin(time * 6) * 1.5)
      ctx.lineTo(clX, clY - 10)
      ctx.closePath()
      ctx.fill()
      // Climber dot
      ctx.fillStyle = '#ffffff'
      ctx.beginPath(); ctx.arc(clX, clY - 2, 4.5, 0, Math.PI * 2); ctx.fill()

      rafId = requestAnimationFrame(draw)
    }

    rafId = requestAnimationFrame(draw)
    return () => {
      destroyed = true
      if (rafId != null) cancelAnimationFrame(rafId)
    }
  }, [])

  const upgradeGear = g => {
    const curLv = profile.gearLevels[g.id] || 0
    if (curLv >= MAX_GEAR_LEVEL) return
    const cost = gearUpgradeCost(g, curLv)
    if (profile.coins < cost) {
      useUI.getState().toast(t('Need {0} coins ({1} more)', String(cost), String(cost - profile.coins)))
      return
    }
    const nextLv = curLv + 1
    update(s => {
      const prev = s.summit && typeof s.summit === 'object' ? s.summit : {}
      const gearLevels = { ...profile.gearLevels, [g.id]: nextLv }
      s.summit = { ...prev, gearLevels, gear: Object.keys(gearLevels), updatedAt: Date.now() }
    })
    setBurst(`✓ ${g.name} Lv.${nextLv}`)
    setTimeout(() => setBurst(null), 1400)
    useUI.getState().toast(t('Equipped {0} Lv.{1} ({2})', t(g.name), String(nextLv), g.perk))
  }

  const ascendSummit = () => {
    if (!summit.canAscend) return
    update(s => {
      const prev = s.summit && typeof s.summit === 'object' ? s.summit : {}
      s.summit = { ...prev, ascensions: (profile.ascensions || 0) + 1, updatedAt: Date.now() }
    })
    setBurst(`★ ${t('Ascension')} ${profile.ascensions + 1}`)
    setTimeout(() => setBurst(null), 1800)
    useUI.getState().toast(t('Peak Star unlocked! +10% permanent XP & harder summit climb.'))
  }

  const claimQuest = q => {
    if (!q.done || q.claimed) return
    update(s => {
      const prev = s.summit && typeof s.summit === 'object' ? s.summit : {}
      s.summit = {
        ...prev,
        claimedQuests: { ...(prev.claimedQuests || {}), [q.claimKey]: q.rewardCoins },
        updatedAt: Date.now(),
      }
    })
    setBurst(`+${q.rewardCoins}`)
    setTimeout(() => setBurst(null), 1400)
    useUI.getState().toast(t('{0} complete! +{1} coins & +{2} XP', t(q.name), String(q.rewardCoins), String(q.rewardXp)))
  }

  const claimableCount = quests.filter(q => q.done && !q.claimed).length

  return (
    <div className="narrow summit-page">
      <div className="hdr">
        <button className="iconbtn" onClick={() => nav('/home')} aria-label={t('Back')}><Icon name="chevronLeft" /></button>
        <div>
          <h1>{t('Summit Expedition')}</h1>
          <div className="sub">{fmtNum(summit.altitudeM)}m / {fmtNum(summit.maxAltitudeM)}m · {t(summit.currentCamp.name)}</div>
        </div>
        <div className="summit-coin-pill">
          <Icon name="starFill" />
          <span>{fmtNum(profile.coins)}</span>
        </div>
      </div>

      {burst && <div className="island-burst" aria-live="polite">{burst}</div>}

      {/* Live Animated Mountain Panorama */}
      <div className="card summit-hero">
        <canvas ref={canvasRef} className="summit-canvas" />
        <div className="row between" style={{ marginTop: 10 }}>
          <strong style={{ color: profile.tier.color }}>
            {profile.tier.name} League · Lv.{profile.level}{profile.ascensions > 0 ? ` · ★${profile.ascensions}` : ''}
          </strong>
          <span className="small muted">{fmtNum(profile.xp)} XP · {t(profile.weather)}</span>
        </div>
        <div className="pbar step-pbar"><i style={{ '--p': summit.totalPct }} /></div>
        <div className="step-metrics">
          <div className="step-metric"><span className="step-k">STR</span><span className="step-v">{profile.str}</span></div>
          <div className="step-metric"><span className="step-k">END</span><span className="step-v">{profile.end}</span></div>
          <div className="step-metric"><span className="step-k">CON</span><span className="step-v">{profile.con}</span></div>
          <div className="step-metric"><span className="step-k">{t('Gear')}</span><span className="step-v">{profile.bonuses.totalLevels}/{SUMMIT_GEAR.length * MAX_GEAR_LEVEL}</span></div>
        </div>
        {summit.canAscend && (
          <Button variant="primary" icon="sparkles" style={{ width: '100%', marginTop: 10 }} onClick={ascendSummit}>
            {t('Ascend Peak (+10% Permanent XP)')}
          </Button>
        )}
      </div>

      {/* Sub-navigation Tabs */}
      <div className="seg summit-tabs">
        <button type="button" className={tab === 'trail' ? 'seg-sel' : ''} onClick={() => setTab('trail')}>{t('Trail')}</button>
        <button type="button" className={tab === 'gear' ? 'seg-sel' : ''} onClick={() => setTab('gear')}>{t('Gear Shop')}</button>
        <button type="button" className={tab === 'rank' ? 'seg-sel' : ''} onClick={() => setTab('rank')}>
          {t('Quests')}{claimableCount > 0 ? ` (${claimableCount})` : ''}
        </button>
      </div>

      {tab === 'trail' && (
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
                  <div className="small muted">{t(c.desc)}</div>
                </div>
                <span className="tag" style={c.reached ? { color: 'var(--green-ink)', background: 'color-mix(in srgb,var(--green) 16%,transparent)' } : undefined}>
                  {c.active ? t('Here') : c.reached ? t('Reached') : t('Locked')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'gear' && (
        <div className="card">
          <div className="dfc-sec-head" style={{ marginBottom: 8 }}>
            <span>{t('Expedition gear (Lv 1–3)')}</span>
            <span>{profile.coins} {t('coins available')}</span>
          </div>
          <div className="summit-camps">
            {SUMMIT_GEAR.map(g => {
              const lv = profile.gearLevels[g.id] || 0
              const maxed = lv >= MAX_GEAR_LEVEL
              const cost = gearUpgradeCost(g, lv)
              const afford = !maxed && profile.coins >= cost
              return (
                <div key={g.id} className={'summit-camp' + (lv > 0 ? ' active reached' : ' reached')}>
                  <div className="row" style={{ gap: 10 }}>
                    <Icon name={g.icon} />
                    <div>
                      <strong>{t(g.name)} {lv > 0 ? `· Lv.${lv}` : ''}</strong>
                      <div className="small muted">{t(g.perk)}</div>
                    </div>
                  </div>
                  {maxed ? (
                    <span className="tag" style={{ color: 'var(--green-ink)', background: 'color-mix(in srgb,var(--green) 16%,transparent)' }}>{t('Max Lv.3')}</span>
                  ) : (
                    <Button size="sm" variant={afford ? 'primary' : 'ghost'} disabled={!afford} onClick={() => upgradeGear(g)}>
                      {lv === 0 ? `${cost} ${t('coins')}` : `${t('Upgrade')} (${cost})`}
                    </Button>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {tab === 'rank' && (
        <div className="card">
          <div className="dfc-sec-head" style={{ marginBottom: 8 }}>
            <span>{t('Weekly quests & bosses')}</span>
            <span>{quests.filter(q => q.done).length}/{quests.length}</span>
          </div>
          <div className="island-raids">
            {quests.map(q => (
              <div className={'island-raid-row' + (q.done ? ' defeated' : '')} key={q.id}>
                <div className="row between">
                  <strong>{q.isBoss ? '⛰️ ' : ''}{t(q.name)}</strong>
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
      )}
    </div>
  )
}
