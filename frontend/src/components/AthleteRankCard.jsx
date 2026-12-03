import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { t } from '../lib/i18n.js'
import { fmtNum } from '../lib/format.js'
import { computeAthleteProfile } from '../lib/athlete-rank.js'
import { evaluateSummit } from '../lib/summit.js'
import CardHead from './CardHead.jsx'
import { Button } from './ui.jsx'

export function AthleteRankCard({ S }) {
  const nav = useNavigate()
  const profile = useMemo(() => computeAthleteProfile(S), [S])
  const summit = useMemo(() => evaluateSummit(profile.xp), [profile.xp])

  return (
    <div className="card rank-home-card" data-athlete-rank>
      <CardHead
        icon="crown"
        tint={profile.tier.color}
        eyebrow={t('{0} League · {1} XP', profile.tier.name, fmtNum(profile.xp))}
        title={t('Lv.{0} · {1} coins', String(profile.level), fmtNum(profile.coins))}
        sub={`STR ${profile.str} · END ${profile.end} · CON ${profile.con} · ${fmtNum(summit.altitudeM)}m`}
      />
      <div className="pbar step-pbar" aria-label={t('Rank progress')}>
        <i style={{ '--p': profile.tierPct }} />
      </div>
      <div className="row" style={{ gap: 8, marginTop: 4 }}>
        <Button size="sm" variant="tinted" icon="dumbbell" onClick={() => nav('/gym')}>{t('Dream Gym')}</Button>
        <Button size="sm" variant="ghost" icon="stairs" onClick={() => nav('/summit')}>{t('Summit Climb')}</Button>
      </div>
    </div>
  )
}
