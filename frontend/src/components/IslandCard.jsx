import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { t } from '../lib/i18n.js'
import { computeCoinBreakdown, islandStats, trainedToday } from '../lib/island.js'
import CardHead from './CardHead.jsx'
import Icon from './Icon.jsx'

export function IslandHomeCard({ S }) {
  const nav = useNavigate()
  const coins = useMemo(() => computeCoinBreakdown(S), [S])
  const stats = useMemo(() => islandStats(S.island), [S.island])
  const activeToday = trainedToday(S)

  return (
    <div className="card tap-host island-home-card">
      <CardHead
        icon="sparkles"
        tint="var(--blue)"
        eyebrow={activeToday ? t('Mykonos Sanctuary · Sunset aura') : t('Mykonos Sanctuary')}
        title={t('Lv.{0} {1}', String(stats.level), t(stats.title))}
        sub={t('{0} coins ready · {1} placed', String(coins.balance), String(stats.objects))}
        open={{ onClick: () => nav('/island') }}
        action={<Icon name="chevronRight" className="chev" />}
      />
    </div>
  )
}
