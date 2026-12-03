import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import { fmtNum } from '../lib/format.js'
import { computeAthleteProfile, evaluateWeeklyQuests } from '../lib/athlete-rank.js'
import {
  GYM_CATEGORIES,
  GYM_GRID_SIZE,
  GYM_ITEM_MAP,
  createStarterGym,
  gymItemCost,
  gymItemsForCategory,
  gymStats,
} from '../lib/gym-tycoon.js'
import Icon from '../components/Icon.jsx'

const toast = msg => useUI.getState().toast(msg)

const TW = 54
const TH = 27

function isoToScreen(gx, gy) {
  return {
    x: (gx - gy) * (TW / 2),
    y: (gx + gy) * (TH / 2),
  }
}

function screenToIso(sx, sy) {
  const gx = (sx / (TW / 2) + sy / (TH / 2)) / 2
  const gy = (sy / (TH / 2) - sx / (TW / 2)) / 2
  return { gx: Math.floor(gx), gy: Math.floor(gy) }
}

function drawIsoDiamond(ctx, cx, cy, fill, stroke) {
  ctx.beginPath()
  ctx.moveTo(cx, cy)
  ctx.lineTo(cx + TW / 2, cy + TH / 2)
  ctx.lineTo(cx, cy + TH)
  ctx.lineTo(cx - TW / 2, cy + TH / 2)
  ctx.closePath()
  if (fill) { ctx.fillStyle = fill; ctx.fill() }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 0.8; ctx.stroke() }
}

function drawIsoBox(ctx, cx, cy, w, d, h, topCol, leftCol, rightCol) {
  const hw = (w * TW) / 2
  const hd = (d * TH) / 2
  // Top face
  ctx.beginPath()
  ctx.moveTo(cx, cy - h)
  ctx.lineTo(cx + hw, cy + hd - h)
  ctx.lineTo(cx, cy + hd * 2 - h)
  ctx.lineTo(cx - hw, cy + hd - h)
  ctx.closePath()
  ctx.fillStyle = topCol
  ctx.fill()
  // Left face
  ctx.beginPath()
  ctx.moveTo(cx - hw, cy + hd - h)
  ctx.lineTo(cx, cy + hd * 2 - h)
  ctx.lineTo(cx, cy + hd * 2)
  ctx.lineTo(cx - hw, cy + hd)
  ctx.closePath()
  ctx.fillStyle = leftCol
  ctx.fill()
  // Right face
  ctx.beginPath()
  ctx.moveTo(cx + hw, cy + hd - h)
  ctx.lineTo(cx, cy + hd * 2 - h)
  ctx.lineTo(cx, cy + hd * 2)
  ctx.lineTo(cx + hw, cy + hd)
  ctx.closePath()
  ctx.fillStyle = rightCol
  ctx.fill()
}

function drawEquipment(ctx, id, cx, cy, time) {
  const pulse = 0.5 + 0.5 * Math.sin(time * 3)
  switch (id) {
    case 'squat_rack':
      drawIsoBox(ctx, cx - 8, cy + 4, 0.25, 0.25, 28, '#94a3b8', '#475569', '#334155')
      drawIsoBox(ctx, cx + 8, cy + 10, 0.25, 0.25, 28, '#94a3b8', '#475569', '#334155')
      ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 2.4
      ctx.beginPath(); ctx.moveTo(cx - 14, cy - 12); ctx.lineTo(cx + 14, cy - 4); ctx.stroke()
      ctx.fillStyle = '#ef4444'
      ctx.beginPath(); ctx.arc(cx - 14, cy - 12, 4.5, 0, Math.PI * 2); ctx.fill()
      ctx.beginPath(); ctx.arc(cx + 14, cy - 4, 4.5, 0, Math.PI * 2); ctx.fill()
      break
    case 'bench_press':
      drawIsoBox(ctx, cx, cy + 7, 0.52, 0.28, 8, '#3b82f6', '#1d4ed8', '#1e40af')
      drawIsoBox(ctx, cx - 5, cy + 3, 0.18, 0.18, 18, '#cbd5e1', '#64748b', '#475569')
      ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 2
      ctx.beginPath(); ctx.moveTo(cx - 12, cy - 10); ctx.lineTo(cx + 6, cy - 4); ctx.stroke()
      ctx.fillStyle = '#2563eb'
      ctx.beginPath(); ctx.arc(cx - 12, cy - 10, 3.5, 0, Math.PI * 2); ctx.fill()
      ctx.beginPath(); ctx.arc(cx + 6, cy - 4, 3.5, 0, Math.PI * 2); ctx.fill()
      break
    case 'db_rack':
      drawIsoBox(ctx, cx, cy + 7, 0.6, 0.3, 12, '#475569', '#334155', '#1e293b')
      ctx.fillStyle = '#cbd5e1'
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath(); ctx.arc(cx + i * 5, cy + 2 + i * 1.5, 2.3, 0, Math.PI * 2); ctx.fill()
      }
      break
    case 'deadlift_pad':
      drawIsoBox(ctx, cx, cy + 6, 0.72, 0.52, 3, '#d97706', '#92400e', '#78350f')
      ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 2.2
      ctx.beginPath(); ctx.moveTo(cx - 13, cy + 6); ctx.lineTo(cx + 13, cy + 14); ctx.stroke()
      ctx.fillStyle = '#e11d48'
      ctx.beginPath(); ctx.arc(cx - 13, cy + 6, 4.5, 0, Math.PI * 2); ctx.fill()
      ctx.beginPath(); ctx.arc(cx + 13, cy + 14, 4.5, 0, Math.PI * 2); ctx.fill()
      break
    case 'cable_tower':
      drawIsoBox(ctx, cx, cy + 4, 0.45, 0.45, 32, '#475569', '#334155', '#1e293b')
      ctx.fillStyle = '#38bdf8'
      ctx.fillRect(cx - 3, cy - 12, 6, 14)
      break
    case 'pullup_rig':
      drawIsoBox(ctx, cx - 9, cy + 4, 0.18, 0.18, 32, '#334155', '#1e293b', '#0f172a')
      drawIsoBox(ctx, cx + 9, cy + 10, 0.18, 0.18, 32, '#334155', '#1e293b', '#0f172a')
      ctx.strokeStyle = '#f97316'; ctx.lineWidth = 3
      ctx.beginPath(); ctx.moveTo(cx - 9, cy - 22); ctx.lineTo(cx + 9, cy - 16); ctx.stroke()
      break
    case 'treadmill':
      drawIsoBox(ctx, cx, cy + 6, 0.65, 0.34, 5, '#334155', '#1e293b', '#0f172a')
      drawIsoBox(ctx, cx - 8, cy + 4, 0.18, 0.25, 19, '#475569', '#1e293b', '#0f172a')
      ctx.fillStyle = '#22c55e'
      ctx.fillRect(cx - 10, cy - 12, 5, 3)
      break
    case 'assault_bike':
      drawIsoBox(ctx, cx, cy + 8, 0.45, 0.25, 8, '#334155', '#1e293b', '#0f172a')
      ctx.fillStyle = '#eab308'
      ctx.beginPath(); ctx.arc(cx - 4, cy + 1, 6, 0, Math.PI * 2); ctx.fill()
      break
    case 'rower':
      drawIsoBox(ctx, cx, cy + 8, 0.72, 0.24, 5, '#3b82f6', '#1d4ed8', '#1e3a8a')
      break
    case 'sauna':
      drawIsoBox(ctx, cx, cy + 2, 0.76, 0.72, 26, '#d97706', '#b45309', '#78350f')
      ctx.fillStyle = `rgba(251, 191, 36, ${(0.55 + pulse * 0.35).toFixed(2)})`
      ctx.fillRect(cx + 4, cy - 10, 8, 9)
      break
    case 'cold_plunge':
      drawIsoBox(ctx, cx, cy + 6, 0.66, 0.48, 12, '#bae6fd', '#0284c7', '#0369a1')
      ctx.strokeStyle = `rgba(255,255,255,${(0.35 + pulse * 0.4).toFixed(2)})`
      ctx.lineWidth = 1.2
      ctx.beginPath(); ctx.moveTo(cx - 6, cy + 2); ctx.lineTo(cx + 6, cy + 2); ctx.stroke()
      break
    case 'juice_bar':
      drawIsoBox(ctx, cx, cy + 4, 0.75, 0.42, 18, '#10b981', '#059669', '#047857')
      ctx.fillStyle = '#fef08a'
      ctx.fillRect(cx - 6, cy - 10, 4, 6)
      ctx.fillStyle = '#f43f5e'
      ctx.fillRect(cx + 2, cy - 9, 4, 5)
      break
    case 'trophy_wall':
      drawIsoBox(ctx, cx, cy + 4, 0.65, 0.25, 24, '#eab308', '#ca8a04', '#a16207')
      ctx.fillStyle = '#fef08a'
      ctx.beginPath(); ctx.arc(cx, cy - 8, 4, 0, Math.PI * 2); ctx.fill()
      break
    default:
      drawIsoBox(ctx, cx, cy + 7, 0.45, 0.32, 10, '#22c55e', '#15803d', '#166534')
      break
  }
}

export default function GymTycoon() {
  const nav = useNavigate()
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)

  const canvasRef = useRef(null)
  const cameraRef = useRef({ x: 0, y: -20, zoom: 1.15 })
  const [tool, setTool] = useState('place') // 'place' | 'erase' | 'pan'
  const [category, setCategory] = useState('strength')
  const [selectedId, setSelectedId] = useState('squat_rack')
  const [showRank, setShowRank] = useState(false)
  const [showQuests, setShowQuests] = useState(false)
  const [burst, setBurst] = useState(null)

  const profile = useMemo(() => computeAthleteProfile(S), [S])
  const quests = useMemo(() => evaluateWeeklyQuests(S), [S])
  const gymState = useMemo(() => S.gymTycoon || createStarterGym(), [S.gymTycoon])
  const gStats = useMemo(() => gymStats(gymState), [gymState])
  const claimableCount = quests.filter(q => q.done && !q.claimed).length

  useEffect(() => {
    if (!S.gymTycoon?.seeded) {
      update(s => {
        const prev = s.gymTycoon && typeof s.gymTycoon === 'object' ? s.gymTycoon : {}
        s.gymTycoon = { ...createStarterGym(), ...prev, seeded: true }
      })
    }
  }, [S.gymTycoon?.seeded, update])

  const stateRef = useRef({ gymState, tool, selectedId, coins: profile.coins })
  stateRef.current = { gymState, tool, selectedId, coins: profile.coins }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let rafId = null
    let destroyed = false
    const lifters = [
      { gx: 3.3, gy: 3.4, color: '#38bdf8', phase: 0 },
      { gx: 5.3, gy: 2.4, color: '#f97316', phase: 2.1 },
      { gx: 8.2, gy: 3.3, color: '#22c55e', phase: 4.2 },
    ]

    const draw = now => {
      if (destroyed) return
      const parent = canvas.parentElement
      const w = parent?.clientWidth || window.innerWidth
      const h = parent?.clientHeight || window.innerHeight
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr)
        canvas.height = Math.round(h * dpr)
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)

      const cam = cameraRef.current
      const t = now * 0.001
      const { gymState: gs } = stateRef.current

      ctx.save()
      ctx.translate(w / 2 + cam.x, h * 0.34 + cam.y)
      ctx.scale(cam.zoom, cam.zoom)

      // Base platform shadow
      const pTop = isoToScreen(0, 0)
      const pRight = isoToScreen(GYM_GRID_SIZE, 0)
      const pBot = isoToScreen(GYM_GRID_SIZE, GYM_GRID_SIZE)
      const pLeft = isoToScreen(0, GYM_GRID_SIZE)
      ctx.fillStyle = 'rgba(0,0,0,0.32)'
      ctx.beginPath()
      ctx.moveTo(pTop.x, pTop.y + 14)
      ctx.lineTo(pRight.x, pRight.y + 14)
      ctx.lineTo(pBot.x, pBot.y + 18)
      ctx.lineTo(pLeft.x, pLeft.y + 14)
      ctx.closePath()
      ctx.fill()

      // Floors
      for (let gy = 0; gy < GYM_GRID_SIZE; gy++) {
        for (let gx = 0; gx < GYM_GRID_SIZE; gx++) {
          const floorId = gs.floors?.[`${gx},${gy}`] || 'rubber_mat'
          const item = GYM_ITEM_MAP[floorId]
          const p = isoToScreen(gx, gy)
          drawIsoDiamond(ctx, p.x, p.y, item?.color || '#27272a', 'rgba(255,255,255,0.08)')
          if (floorId === 'turf_track') {
            ctx.strokeStyle = 'rgba(255,255,255,0.22)'
            ctx.lineWidth = 1
            ctx.beginPath()
            ctx.moveTo(p.x - 10, p.y + TH * 0.45)
            ctx.lineTo(p.x + 10, p.y + TH * 0.45)
            ctx.stroke()
          }
        }
      }

      // Equipment depth-sorted
      const entries = Object.entries(gs.equips || {})
        .map(([k, v]) => {
          const [gx, gy] = k.split(',').map(Number)
          return { gx, gy, ...v }
        })
        .sort((a, b) => (a.gx + a.gy) - (b.gx + b.gy))

      for (const eq of entries) {
        const p = isoToScreen(eq.gx, eq.gy)
        drawEquipment(ctx, eq.id, p.x, p.y, t)
      }

      // Tiny animated lifters
      for (const l of lifters) {
        const p = isoToScreen(l.gx, l.gy)
        const bob = Math.abs(Math.sin(t * 3.4 + l.phase)) * 4
        ctx.fillStyle = l.color
        ctx.beginPath(); ctx.arc(p.x, p.y + 10 - bob, 4, 0, Math.PI * 2); ctx.fill()
        ctx.fillStyle = '#fde68a'
        ctx.beginPath(); ctx.arc(p.x, p.y + 4 - bob, 2.8, 0, Math.PI * 2); ctx.fill()
      }

      ctx.restore()
      rafId = requestAnimationFrame(draw)
    }

    rafId = requestAnimationFrame(draw)
    return () => {
      destroyed = true
      if (rafId != null) cancelAnimationFrame(rafId)
    }
  }, [])

  const handleCellTap = useCallback((clientX, clientY) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const w = rect.width
    const h = rect.height
    const cam = cameraRef.current
    const wx = (clientX - rect.left - (w / 2 + cam.x)) / cam.zoom
    const wy = (clientY - rect.top - (h * 0.34 + cam.y)) / cam.zoom
    const { gx, gy } = screenToIso(wx, wy)
    if (gx < 0 || gy < 0 || gx >= GYM_GRID_SIZE || gy >= GYM_GRID_SIZE) return

    const key = `${gx},${gy}`
    const { tool: curTool, selectedId: curId, coins } = stateRef.current
    if (curTool === 'pan') return

    if (curTool === 'erase') {
      const existing = stateRef.current.gymState.equips?.[key]
      if (!existing) return
      const refund = gymItemCost(existing.id)
      update(s => {
        const g = s.gymTycoon || createStarterGym()
        const equips = { ...(g.equips || {}) }
        delete equips[key]
        s.gymTycoon = { ...g, equips, spent: Math.max(0, (g.spent || 0) - refund), updatedAt: Date.now() }
      })
      toast(t('Removed · +{0} coins refunded', String(refund)))
      return
    }

    const item = GYM_ITEM_MAP[curId]
    if (!item) return
    if (coins < item.cost) {
      toast(t('Need {0} coins ({1} more). Train, walk, or log meals!', String(item.cost), String(item.cost - coins)))
      return
    }

    update(s => {
      const g = s.gymTycoon || createStarterGym()
      if (item.kind === 'floor') {
        s.gymTycoon = {
          ...g,
          floors: { ...(g.floors || {}), [key]: item.id },
          spent: (g.spent || 0) + item.cost,
          updatedAt: Date.now(),
        }
      } else {
        const prev = g.equips?.[key]
        const prevRefund = prev ? gymItemCost(prev.id) : 0
        s.gymTycoon = {
          ...g,
          equips: { ...(g.equips || {}), [key]: { id: item.id, dir: 0 } },
          spent: Math.max(0, (g.spent || 0) - prevRefund + item.cost),
          updatedAt: Date.now(),
        }
      }
    })
  }, [update])

  const dragRef = useRef({ down: false, moved: false, lx: 0, ly: 0 })
  const onPointerDown = e => {
    dragRef.current = { down: true, moved: false, lx: e.clientX, ly: e.clientY }
  }
  const onPointerMove = e => {
    if (!dragRef.current.down) return
    const dx = e.clientX - dragRef.current.lx
    const dy = e.clientY - dragRef.current.ly
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) dragRef.current.moved = true
    if (dragRef.current.moved) {
      cameraRef.current.x += dx
      cameraRef.current.y += dy
      dragRef.current.lx = e.clientX
      dragRef.current.ly = e.clientY
    }
  }
  const onPointerUp = e => {
    if (dragRef.current.down && !dragRef.current.moved) {
      handleCellTap(e.clientX, e.clientY)
    }
    dragRef.current.down = false
  }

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
    toast(t('{0} complete! +{1} coins & +{2} XP', t(q.name), String(q.rewardCoins), String(q.rewardXp)))
  }

  const catItems = useMemo(() => gymItemsForCategory(category), [category])

  return (
    <div className="gym-shell">
      <div className="gym-stage">
        <canvas
          ref={canvasRef}
          className="island-canvas"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
        />
      </div>

      {/* Top HUD */}
      <div className="island-hud-top">
        <div className="island-hud-row">
          <div className="row" style={{ gap: 6, minWidth: 0 }}>
            <button type="button" className="island-pill-btn" onClick={() => nav('/home')} aria-label={t('Back')}>
              <Icon name="chevronLeft" />
            </button>
            <button type="button" className="island-pill island-rank-pill" onClick={() => { setShowRank(v => !v); setShowQuests(false) }}>
              <Icon name="crown" style={{ color: profile.tier.color }} />
              <span>{profile.tier.name} · Lv.{profile.level}</span>
            </button>
          </div>
          <div className="row" style={{ gap: 6, flexShrink: 0 }}>
            <button type="button" className={'island-pill island-raid-btn' + (claimableCount > 0 ? ' ready' : '')} onClick={() => { setShowQuests(v => !v); setShowRank(false) }}>
              <Icon name="trophy" />
              <span>{quests.filter(q => q.done).length}/3</span>
            </button>
            <div className="island-pill island-coin-btn">
              <Icon name="starFill" />
              <span>{profile.coins}</span>
            </div>
          </div>
        </div>

        <div className="island-hud-actions">
          <button type="button" className="island-pill" onClick={() => nav('/summit')}>
            <Icon name="stairs" />
            <span>{t('Summit')}</span>
          </button>
          <button type="button" className="island-pill-btn" onClick={() => { cameraRef.current.zoom = Math.min(2, cameraRef.current.zoom + 0.15) }} aria-label={t('Zoom in')}>+</button>
          <button type="button" className="island-pill-btn" onClick={() => { cameraRef.current.zoom = Math.max(0.7, cameraRef.current.zoom - 0.15) }} aria-label={t('Zoom out')}>−</button>
        </div>
      </div>

      {burst && <div className="island-burst" aria-live="polite">{burst}</div>}

      {showRank && (
        <div className="island-breakdown card">
          <div className="row between" style={{ marginBottom: 8 }}>
            <strong>{t('{0} League · Lv.{1}', profile.tier.name, String(profile.level))}</strong>
            <button type="button" className="iconbtn" onClick={() => setShowRank(false)} aria-label={t('Close')}><Icon name="xmark" /></button>
          </div>
          <div className="small muted" style={{ marginBottom: 6 }}>
            {fmtNum(profile.xp)} XP {profile.nextTier ? `· ${fmtNum(profile.nextTier.minXp - profile.xp)} to ${profile.nextTier.name}` : '· Max Tier'}
          </div>
          <div className="pbar island-pbar"><i style={{ '--p': profile.tierPct }} /></div>
          <div className="step-metrics" style={{ marginTop: 10 }}>
            <div className="step-metric"><span className="step-k">STR</span><span className="step-v">{profile.str}</span></div>
            <div className="step-metric"><span className="step-k">END</span><span className="step-v">{profile.end}</span></div>
            <div className="step-metric"><span className="step-k">CON</span><span className="step-v">{profile.con}</span></div>
          </div>
          <div className="small muted" style={{ marginTop: 8 }}>
            {t('Gym: Lv.{0} {1} ({2} items)', String(gStats.level), t(gStats.title), String(gStats.equipmentCount))}
          </div>
        </div>
      )}

      {showQuests && (
        <div className="island-breakdown card">
          <div className="row between" style={{ marginBottom: 8 }}>
            <strong>{t('Weekly Quests')}</strong>
            <button type="button" className="iconbtn" onClick={() => setShowQuests(false)} aria-label={t('Close')}><Icon name="xmark" /></button>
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
                    : q.done ? <button type="button" className="btn sm primary" onClick={() => claimQuest(q)}>{t('Claim')}</button>
                    : <span className="small muted">{Math.round(q.pct * 100)}%</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Bottom Builder Dock */}
      <div className="island-dock">
        <div className="island-tools">
          <div className="row" style={{ gap: 6 }}>
            <button type="button" className={'island-tool' + (tool === 'place' ? ' on' : '')} onClick={() => setTool('place')}>
              <Icon name="plus" /><span>{t('Build')}</span>
            </button>
            <button type="button" className={'island-tool' + (tool === 'erase' ? ' on' : '')} onClick={() => setTool('erase')}>
              <Icon name="trash" /><span>{t('Remove')}</span>
            </button>
            <button type="button" className={'island-tool' + (tool === 'pan' ? ' on' : '')} onClick={() => setTool('pan')}>
              <Icon name="swap" /><span>{t('Pan')}</span>
            </button>
          </div>
          <span className="small muted">{t('Lv.{0} {1}', String(gStats.level), t(gStats.title))}</span>
        </div>

        <div className="island-cats">
          {GYM_CATEGORIES.map(c => (
            <button key={c.id} type="button" className={'island-cat' + (category === c.id ? ' on' : '')} onClick={() => {
              setCategory(c.id)
              const list = gymItemsForCategory(c.id)
              if (list.length) { setSelectedId(list[0].id); setTool('place') }
            }}>{t(c.label)}</button>
          ))}
        </div>

        <div className="island-palette">
          {catItems.map(item => {
            const afford = profile.coins >= item.cost
            const active = tool === 'place' && selectedId === item.id
            return (
              <button
                key={item.id}
                type="button"
                className={'island-item' + (active ? ' on' : '') + (!afford ? ' locked' : '')}
                onClick={() => { setSelectedId(item.id); setTool('place') }}
              >
                <span className="gym-swatch" style={{ background: item.color, borderColor: item.accent }} />
                <span className="island-item-name">{item.name}</span>
                <span className={'island-item-cost' + (afford ? ' ok' : '')}>{item.cost}</span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
