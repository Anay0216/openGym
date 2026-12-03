import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { t } from '../lib/i18n.js'
import {
  ISLAND_CATEGORIES,
  assetCost,
  assetsForCategory,
  computeCoinBreakdown,
  islandStats,
  trainedToday,
} from '../lib/island.js'
import { evaluateBossRaids } from '../lib/boss-raids.js'
import { fmtNum } from '../lib/format.js'
import { initAssetsImmediate, loadAssets } from '../voxel/assets/assetLoader.js'
import { Game } from '../voxel/core/Game.js'
import { loadUiAudio, playUiClick, setUiAudioEnabled } from '../voxel/ui/Audio.js'
import { useUI } from '../store/useUI.js'
import Icon from '../components/Icon.jsx'

const toast = msg => useUI.getState().toast(msg)

function seedStarterIsland(game) {
  const W = game.tileMap.width
  const H = game.tileMap.height
  const STEP_MS = 24
  const OBJECT_DELAY = 70
  const placeT = (id, gx, gy) => game.placeAndAnimate(id, gx, gy, { delay: (gx + gy) * STEP_MS })
  const placeO = (id, gx, gy) => game.placeAndAnimate(id, gx, gy, { delay: (gx + gy) * STEP_MS + OBJECT_DELAY })

  for (let gy = 0; gy < H; gy++) {
    for (let gx = 0; gx < W; gx++) {
      placeT('grass', gx, gy)
    }
  }
  const midX = Math.floor(W / 2)
  const midY = Math.floor(H / 2)
  for (let gx = 1; gx < W - 1; gx++) placeT('path', gx, midY)
  for (let gy = 1; gy < H - 1; gy++) placeT('path', midX, gy)
  for (let gx = 0; gx < W; gx++) {
    placeT('water', gx, H - 1)
    placeT('water', gx, H - 2)
    placeT('sand', gx, H - 3)
  }
  placeO('house', 2, 2)
  placeO('olive', 5, 3)
  placeO('bougainvillea', 4, 2)
  placeO('well', 6, 6)
  placeO('bench', 8, 6)
  placeO('lantern_post', 6, 8)
}

export default function Island() {
  const nav = useNavigate()
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)

  const canvasRef = useRef(null)
  const gameRef = useRef(null)

  const [tool, setTool] = useState('place')
  const [category, setCategory] = useState('buildings')
  const [selectedId, setSelectedId] = useState('house')
  const [showGrid, setShowGrid] = useState(false)
  const [soundOn, setSoundOn] = useState(true)
  const [skyMode, setSkyMode] = useState(() => (trainedToday(S) ? 'sunset' : 'day'))
  const [showBreakdown, setShowBreakdown] = useState(false)
  const [showRaids, setShowRaids] = useState(false)
  const [coinBurst, setCoinBurst] = useState(null)

  const coins = useMemo(() => computeCoinBreakdown(S), [S])
  const stats = useMemo(() => islandStats(S.island), [S.island])
  const raids = useMemo(() => evaluateBossRaids(S), [S])
  const claimableRaids = raids.filter(r => r.defeated && !r.claimed).length
  const balanceRef = useRef(coins.balance)
  balanceRef.current = coins.balance

  const persistIsland = useCallback((deltaSpent = 0) => {
    const g = gameRef.current
    if (!g) return
    const serialized = g.serialize()
    update(s => {
      const prevSpent = Math.max(0, Number(s.island?.spent) || 0)
      const prevClaimed = s.island?.claimedBosses && typeof s.island.claimedBosses === 'object' ? s.island.claimedBosses : undefined
      s.island = {
        version: 1,
        tileMap: serialized.tileMap,
        spent: Math.max(0, prevSpent + deltaSpent),
        ...(prevClaimed ? { claimedBosses: prevClaimed } : {}),
        starterSeeded: true,
        updatedAt: Date.now(),
      }
    })
  }, [update])

  useEffect(() => {
    let cancelled = false
    const canvas = canvasRef.current
    if (!canvas) return

    initAssetsImmediate()
    loadUiAudio()

    let game = null
    try {
      game = new Game(canvas, {
        update: () => {},
        showToast: msg => toast(msg),
        hud: { syncToggles: () => {} },
      })
      gameRef.current = game
      game.setCategory('buildings')
      game.selectAsset('house')

      game.onBeforePlace = assetId => {
        const cost = assetCost(assetId)
        if (balanceRef.current < cost) {
          toast(t('Need {0} coins ({1} more). Log workouts to earn more!', String(cost), String(cost - balanceRef.current)))
          return false
        }
        return true
      }
      game.onPlaced = assetId => {
        persistIsland(assetCost(assetId))
      }
      game.onErased = assetId => {
        persistIsland(assetId ? -assetCost(assetId) : 0)
      }

      const saved = useStore.getState().S.island
      let restored = false
      if (saved?.tileMap) {
        try {
          restored = game.deserialize(saved)
        } catch (err) {
          console.warn('[island] failed to restore saved tileMap, reseeding:', err)
        }
      }
      if (!restored) {
        seedStarterIsland(game)
        persistIsland(0)
      }
    } catch (err) {
      console.error('[island] init failed:', err)
      toast(t('Could not start island renderer'))
    }

    const syncSize = () => {
      const parent = canvas.parentElement
      if (!parent) return
      const w = parent.clientWidth
      const h = parent.clientHeight
      if (w > 0 && h > 0) game.renderer.markDirty()
    }
    const ro = new ResizeObserver(syncSize)
    if (canvas.parentElement) ro.observe(canvas.parentElement)

    // Stream high-res PNG textures in the background without blocking startup.
    loadAssets(
      () => {},
      () => {
        if (cancelled || !gameRef.current) return
        gameRef.current.renderer._terrainVersion = -1
        gameRef.current.renderer._objectsVersion = -1
        gameRef.current.renderer.markDirty()
      }
    )

    return () => {
      cancelled = true
      ro.disconnect()
      game?.destroy()
      gameRef.current = null
    }
  }, [persistIsland])

  useEffect(() => {
    const g = gameRef.current
    if (!g) return
    g.renderer.skyMode = skyMode
    g.renderer.streakActive = coins.streakWeeks > 0
    g.renderer.markDirty()
  }, [skyMode, coins.streakWeeks])

  const claimRaid = boss => {
    if (!boss.defeated || boss.claimed) return
    playUiClick()
    update(s => {
      const prev = s.island && typeof s.island === 'object' ? s.island : { version: 1, spent: 0 }
      s.island = {
        ...prev,
        claimedBosses: { ...(prev.claimedBosses || {}), [boss.claimKey]: boss.rewardCoins },
        updatedAt: Date.now(),
      }
    })
    setCoinBurst(`+${boss.rewardCoins}`)
    setTimeout(() => setCoinBurst(null), 1500)
    toast(t('{0} defeated! +{1} Sanctuary Coins', t(boss.name), String(boss.rewardCoins)))
  }

  const sharePostcard = async () => {
    const src = canvasRef.current
    if (!src) return
    playUiClick()
    try {
      const out = document.createElement('canvas')
      out.width = src.width || 1080
      out.height = src.height || 1080
      const ctx = out.getContext('2d')
      ctx.fillStyle = skyMode === 'night' ? '#0f172a' : skyMode === 'sunset' ? '#f5c396' : '#dce7f2'
      ctx.fillRect(0, 0, out.width, out.height)
      ctx.drawImage(src, 0, 0, out.width, out.height)
      const barH = Math.round(out.height * 0.11)
      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)'
      ctx.fillRect(0, out.height - barH, out.width, barH)
      ctx.fillStyle = '#f8fafc'
      ctx.font = `700 ${Math.max(18, Math.round(barH * 0.34))}px system-ui, sans-serif`
      ctx.fillText(`openGym · Lv.${stats.level} ${stats.title}`, 24, out.height - barH * 0.52)
      ctx.fillStyle = '#facc15'
      ctx.font = `600 ${Math.max(14, Math.round(barH * 0.26))}px system-ui, sans-serif`
      ctx.fillText(`${coins.balance} coins · ${coins.streakWeeks}w streak · ${raids.filter(r => r.defeated).length}/3 raids`, 24, out.height - barH * 0.18)
      const blob = await new Promise(res => out.toBlob(res, 'image/png'))
      if (blob && navigator.share) {
        const file = new File([blob], 'mykonos-sanctuary.png', { type: 'image/png' })
        await navigator.share({ title: 'Mykonos Sanctuary', files: [file] })
      } else if (blob) {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = 'mykonos-sanctuary.png'
        a.click()
      }
    } catch {
      toast(t('Postcard ready'))
    }
  }

  const pickTool = next => {
    playUiClick()
    setTool(next)
    gameRef.current?.setTool(next)
  }

  const pickCategory = cat => {
    playUiClick()
    setCategory(cat)
    const list = assetsForCategory(cat)
    if (list.length) {
      setSelectedId(list[0].id)
      setTool('place')
      gameRef.current?.setCategory(cat)
      gameRef.current?.selectAsset(list[0].id)
    }
  }

  const pickAsset = id => {
    playUiClick()
    setSelectedId(id)
    setTool('place')
    gameRef.current?.selectAsset(id)
  }

  const toggleGrid = () => {
    playUiClick()
    gameRef.current?.toggleGrid()
    setShowGrid(v => !v)
  }

  const toggleSound = () => {
    const next = !soundOn
    setSoundOn(next)
    setUiAudioEnabled(next)
    if (next) playUiClick()
  }

  const cycleSky = () => {
    playUiClick()
    setSkyMode(m => (m === 'day' ? 'sunset' : m === 'sunset' ? 'night' : 'day'))
  }

  const resetToStarter = () => {
    const g = gameRef.current
    if (!g) return
    playUiClick()
    g.tileMap.clearAll()
    seedStarterIsland(g)
    update(s => {
      s.island = {
        version: 1,
        tileMap: g.serialize().tileMap,
        spent: 0,
        starterSeeded: true,
        updatedAt: Date.now(),
      }
    })
    toast(t('Island reset to starter harbor — all coins refunded'))
  }

  const catAssets = useMemo(() => assetsForCategory(category), [category])

  return (
    <div className={'island-shell sky-' + skyMode}>
      <div className="island-stage">
        <canvas ref={canvasRef} className="island-canvas" />
      </div>

      {/* Top HUD */}
      <div className="island-hud-top">
        <div className="island-hud-row">
          <div className="row" style={{ gap: 6, minWidth: 0 }}>
            <button type="button" className="island-pill-btn" onClick={() => nav('/home')} aria-label={t('Back')}>
              <Icon name="chevronLeft" />
            </button>
            <div className="island-pill island-rank-pill">
              <Icon name="crown" />
              <span>Lv.{stats.level} · {t(stats.title)}</span>
            </div>
          </div>
          <div className="row" style={{ gap: 6, flexShrink: 0 }}>
            <button type="button" className={'island-pill island-raid-btn' + (claimableRaids > 0 ? ' ready' : '')} onClick={() => { setShowRaids(v => !v); setShowBreakdown(false) }} aria-label={t('Boss Raids')}>
              <Icon name="trophy" />
              <span>{raids.filter(r => r.defeated).length}/3</span>
            </button>
            <button type="button" className="island-pill island-coin-btn" onClick={() => { setShowBreakdown(v => !v); setShowRaids(false) }}>
              <Icon name="starFill" />
              <span>{coins.balance}</span>
            </button>
          </div>
        </div>

        <div className="island-hud-actions">
          <button type="button" className="island-pill-btn" onClick={cycleSky} aria-label={t('Sky mode')}>
            <Icon name={skyMode === 'night' ? 'moon' : 'sparkles'} />
          </button>
          <button type="button" className={'island-pill-btn' + (showGrid ? ' on' : '')} onClick={toggleGrid} aria-label={t('Grid')}>
            <Icon name="grid" />
          </button>
          <button type="button" className="island-pill-btn" onClick={sharePostcard} aria-label={t('Share island')}>
            <Icon name="share" />
          </button>
          <button type="button" className={'island-pill-btn' + (soundOn ? ' on' : '')} onClick={toggleSound} aria-label={t('Sound')}>
            <Icon name="bell" />
          </button>
        </div>
      </div>

      {coinBurst && <div className="island-burst" aria-live="polite">{coinBurst}</div>}

      {/* Weekly Boss Raids Popover */}
      {showRaids && (
        <div className="island-breakdown card">
          <div className="row between" style={{ marginBottom: 8 }}>
            <strong>{t('Weekly Boss Raids')}</strong>
            <button type="button" className="iconbtn" onClick={() => setShowRaids(false)} aria-label={t('Close')}>
              <Icon name="xmark" />
            </button>
          </div>
          <div className="island-raids">
            {raids.map(b => (
              <div className={'island-raid-row' + (b.defeated ? ' defeated' : '')} key={b.id}>
                <div className="row between">
                  <strong>{t(b.name)}</strong>
                  <span className="small muted">{fmtNum(b.progress)} / {fmtNum(b.target)} {b.unit}</span>
                </div>
                <div className="small muted">{t(b.subtitle)}</div>
                <div className="pbar island-pbar"><i style={{ '--p': b.pct }} /></div>
                <div className="row between" style={{ marginTop: 4 }}>
                  <span className="small" style={{ color: 'var(--gold-ink)', fontWeight: 600 }}>+{b.rewardCoins} {t('coins')}</span>
                  {b.claimed ? <span className="small muted">{t('Claimed')}</span>
                    : b.defeated ? <button type="button" className="btn sm primary" onClick={() => claimRaid(b)}>{t('Claim')}</button>
                    : <span className="small muted">{Math.round(b.pct * 100)}%</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Coin Breakdown Popover */}
      {showBreakdown && (
        <div className="island-breakdown card">
          <div className="row between" style={{ marginBottom: 8 }}>
            <strong>{t('Sanctuary Coins')}</strong>
            <button type="button" className="iconbtn" onClick={() => setShowBreakdown(false)} aria-label={t('Close')}>
              <Icon name="xmark" />
            </button>
          </div>
          <div className="island-bd-grid small">
            <span>{t('Starter grant')}</span><span>+{coins.starter}</span>
            <span>{t('Workouts ({0} × 25)', String(coins.workouts))}</span><span>+{coins.workoutCoins}</span>
            <span>{t('Completed sets ({0} × 2)', String(coins.sets))}</span><span>+{coins.setCoins}</span>
            <span>{t('Streak ({0} wk × 15)', String(coins.streakWeeks))}</span><span>+{coins.streakCoins}</span>
            <span>{t('Challenges ({0} × 25)', String(coins.challengesDone))}</span><span>+{coins.challengeCoins}</span>
            <span>{t('Meal days ({0} × 5)', String(coins.mealDays))}</span><span>+{coins.mealCoins}</span>
            <span>{t('Boss raids claimed')}</span><span>+{coins.bossCoins}</span>
            <span className="muted">{t('Spent on island (100% refundable)')}</span><span className="muted">−{coins.spent}</span>
            <strong>{t('Available balance')}</strong><strong>{coins.balance}</strong>
          </div>
          <div className="row between" style={{ marginTop: 10 }}>
            <span className="small muted">{stats.objects} {t('objects')} · {stats.buildings} {t('buildings')}</span>
            <button type="button" className="btn sm ghost" onClick={resetToStarter}>{t('Reset island')}</button>
          </div>
        </div>
      )}

      {/* Bottom Builder Dock */}
      <div className="island-dock">
        <div className="island-tools">
          <div className="row" style={{ gap: 6 }}>
            <button type="button" className={'island-tool' + (tool === 'place' ? ' on' : '')} onClick={() => pickTool('place')}>
              <Icon name="plus" /><span>{t('Build')}</span>
            </button>
            <button type="button" className={'island-tool' + (tool === 'erase' ? ' on' : '')} onClick={() => pickTool('erase')}>
              <Icon name="trash" /><span>{t('Erase')}</span>
            </button>
            <button type="button" className={'island-tool' + (tool === 'pan' ? ' on' : '')} onClick={() => pickTool('pan')}>
              <Icon name="swap" /><span>{t('Pan')}</span>
            </button>
          </div>
          <div className="row" style={{ gap: 4 }}>
            <button type="button" className="island-mini-btn" onClick={() => gameRef.current?.toggleFlipH()} aria-label={t('Flip horizontal')}>H</button>
            <button type="button" className="island-mini-btn" onClick={() => gameRef.current?.toggleFlipV()} aria-label={t('Flip vertical')}>V</button>
            <button type="button" className="island-mini-btn" onClick={() => gameRef.current?.camera.zoomBy(1.2)} aria-label={t('Zoom in')}>+</button>
            <button type="button" className="island-mini-btn" onClick={() => gameRef.current?.camera.zoomBy(0.83)} aria-label={t('Zoom out')}>−</button>
          </div>
        </div>

        <div className="island-cats">
          {ISLAND_CATEGORIES.map(c => (
            <button
              key={c.id}
              type="button"
              className={'island-cat' + (category === c.id ? ' on' : '')}
              onClick={() => pickCategory(c.id)}
            >
              {t(c.label)}
            </button>
          ))}
        </div>

        <div className="island-palette">
          {catAssets.map(a => {
            const cost = assetCost(a.id)
            const afford = coins.balance >= cost
            const active = tool === 'place' && selectedId === a.id
            return (
              <button
                key={a.id}
                type="button"
                className={'island-item' + (active ? ' on' : '') + (!afford ? ' locked' : '')}
                onClick={() => pickAsset(a.id)}
              >
                <img src={`./mykonos/assets/${a.filename}`} alt={a.name} loading="lazy" />
                <span className="island-item-name">{a.name}</span>
                <span className={'island-item-cost' + (afford ? ' ok' : '')}>{cost}</span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
