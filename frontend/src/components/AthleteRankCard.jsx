import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { t } from '../lib/i18n.js'
import { fmtNum } from '../lib/format.js'
import { computeAthleteProfile } from '../lib/athlete-rank.js'
import { evaluateSummit } from '../lib/summit.js'
import CardHead from './CardHead.jsx'
import Icon from './Icon.jsx'

export function AthleteRankCard({ S }) {
  const nav = useNavigate()
  const profile = useMemo(() => computeAthleteProfile(S), [S])
  const summit = useMemo(() => evaluateSummit(profile.xp, profile.ascensions), [profile.xp, profile.ascensions])

  return (
    <div className="card tap-host rank-home-card" data-athlete-rank>
      <CardHead
        icon="crown"
        tint={profile.tier.color}
        eyebrow={t('{0} League · {1} XP{2}', profile.tier.name, fmtNum(profile.xp), profile.ascensions > 0 ? ` · ★${profile.ascensions}` : '')}
        title={t('Lv.{0} · {1}m {2}', String(profile.level), fmtNum(summit.altitudeM), t(summit.currentCamp.name))}
        sub={`STR ${profile.str} · END ${profile.end} · CON ${profile.con} · ${fmtNum(profile.coins)} coins`}
        open={{ onClick: () => nav('/summit') }}
        action={<Icon name="chevronRight" className="chev" />}
      />
      <div className="pbar step-pbar" aria-label={t('Summit progress')}>
        <i style={{ '--p': summit.totalPct }} />
      </div>
    </div>
  )
}
