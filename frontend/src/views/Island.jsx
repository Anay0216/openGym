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
import { loadAssets } from '../voxel/assets/assetLoader.js'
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
  const [loadPct, setLoadPct] = useState(0)
  const [loadLabel, setLoadLabel] = useState('loading island')
  const [ready, setReady] = useState(false)

  const [tool, setTool] = useState('place')
  const [category, setCategory] = useState('buildings')
  const [selectedId, setSelectedId] = useState('house')
  const [showGrid, setShowGrid] = useState(false)
  const [soundOn, setSoundOn] = useState(true)
  const [skyMode, setSkyMode] = useState(() => (trainedToday(S) ? 'sunset' : 'day'))
  const [showBreakdown, setShowBreakdown] = useState(false)

  const coins = useMemo(() => computeCoinBreakdown(S), [S])
  const stats = useMemo(() => islandStats(S.island), [S.island])
  const balanceRef = useRef(coins.balance)
  balanceRef.current = coins.balance

  const persistIsland = useCallback((deltaSpent = 0) => {
    const g = gameRef.current
    if (!g) return
    const serialized = g.serialize()
    update(s => {
      const prevSpent = Math.max(0, Number(s.island?.spent) || 0)
      s.island = {
        version: 1,
        tileMap: serialized.tileMap,
        spent: Math.max(0, prevSpent + deltaSpent),
        starterSeeded: true,
        updatedAt: Date.now(),
      }
    })
  }, [update])

  useEffect(() => {
    let cancelled = false
    let game = null
    let ro = null

    async function boot() {
      await loadAssets((p, label) => {
        if (cancelled) return
        setLoadPct(Math.round(p * 100))
        if (label) setLoadLabel(label)
      })
      loadUiAudio()
      if (cancelled) return

      const canvas = canvasRef.current
      if (!canvas) return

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
      if (saved?.tileMap) {
        game.deserialize(saved)
      } else {
        seedStarterIsland(game)
        persistIsland(0)
      }

      const syncSize = () => {
        const parent = canvas.parentElement
        if (!parent || !game) return
        const w = parent.clientWidth
        const h = parent.clientHeight
        if (w > 0 && h > 0) {
          game.renderer.markDirty()
        }
      }
      ro = new ResizeObserver(syncSize)
      if (canvas.parentElement) ro.observe(canvas.parentElement)

      setReady(true)
    }

    boot()
    return () => {
      cancelled = true
      ro?.disconnect()
      game?.destroy()
      gameRef.current = null
    }
  }, [persistIsland])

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
        {!ready && (
          <div className="island-loading">
            <div className="island-loading-card">
              <div className="island-loading-title">{t('Mykonos Sanctuary')}</div>
              <div className="small muted">{t('Crafting {0}…', loadLabel)}</div>
              <div className="pbar island-pbar"><i style={{ '--p': loadPct / 100 }} /></div>
            </div>
          </div>
        )}
      </div>

      {/* Top HUD */}
      <div className="island-hud-top">
        <div className="row" style={{ gap: 8 }}>
          <button type="button" className="island-pill-btn" onClick={() => nav('/home')} aria-label={t('Back')}>
            <Icon name="chevronLeft" />
          </button>
          <div className="island-pill">
            <Icon name="crown" />
            <span>Lv.{stats.level} · {t(stats.title)}</span>
          </div>
        </div>

        <div className="row" style={{ gap: 6 }}>
          <button type="button" className="island-pill island-coin-btn" onClick={() => setShowBreakdown(v => !v)}>
            <Icon name="starFill" />
            <span>{coins.balance}</span>
          </button>
          <button type="button" className="island-pill-btn" onClick={cycleSky} aria-label={t('Sky mode')}>
            <Icon name={skyMode === 'night' ? 'moon' : 'sparkles'} />
          </button>
          <button type="button" className={'island-pill-btn' + (showGrid ? ' on' : '')} onClick={toggleGrid} aria-label={t('Grid')}>
            <Icon name="grid" />
          </button>
          <button type="button" className={'island-pill-btn' + (soundOn ? ' on' : '')} onClick={toggleSound} aria-label={t('Sound')}>
            <Icon name="bell" />
          </button>
        </div>
      </div>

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
