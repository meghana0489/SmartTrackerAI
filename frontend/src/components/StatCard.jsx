import React from 'react'
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'

export default function StatCard({
  label,
  value,
  icon: Icon,
  accent = 'purple',
  changePct = null,
  subtext = '',
  invertTrend = false,
}) {
  let trendClass = 'neutral'
  let TrendIcon = Minus
  if (changePct !== null && changePct !== undefined) {
    const isPositive = changePct >= 0
    if (invertTrend) {
      trendClass = isPositive ? 'down' : 'up'
    } else {
      trendClass = isPositive ? 'up' : 'down'
    }
    TrendIcon = isPositive ? ArrowUpRight : ArrowDownRight
  }

  return (
    <div className={`glass-card glass-card-interactive stat-card ${accent}`}>
      <div className="stat-header">
        <span className="stat-label">{label}</span>
        {Icon && (
          <div className={`stat-icon ${accent}`}>
            <Icon size={19} />
          </div>
        )}
      </div>
      <div className="stat-value tabular">{value}</div>
      <div className="stat-meta">
        {changePct !== null && changePct !== undefined ? (
          <span className={`trend-pill ${trendClass}`}>
            <TrendIcon size={12} />
            {changePct >= 0 ? '+' : ''}
            {changePct}%
          </span>
        ) : null}
        <span>{subtext}</span>
      </div>
    </div>
  )
}

