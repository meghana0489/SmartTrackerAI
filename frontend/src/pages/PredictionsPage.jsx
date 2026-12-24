import React, { useEffect, useState } from 'react'
import { Info, PiggyBank, TrendingDown, TrendingUp, Activity } from 'lucide-react'
import {
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  Bar,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import api, { extractErrorMessage } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { formatCurrency } from '../utils/format'
import StatCard from '../components/StatCard'

function ForecastTooltip({ active, payload, label, currency }) {
  if (!active || !payload?.length) return null
  return (
    <div className="chart-tooltip">
      <div style={{ fontWeight: 600, marginBottom: 6 }}>{label}</div>
      {payload.map((p) => (
        p.value !== null && p.value !== undefined && (
          <div key={p.name} style={{ display: 'flex', gap: 10, marginBottom: 3 }}>
            <span style={{ color: p.color }}>●</span>
            <span style={{ color: 'var(--text-secondary)' }}>{p.name}:</span>
            <span className="tabular" style={{ fontWeight: 600, marginLeft: 'auto' }}>
              {formatCurrency(p.value, currency)}
            </span>
          </div>
        )
      ))}
    </div>
  )
}

export default function PredictionsPage() {
  const { currency } = useAuth()
  const { showToast } = useToast()
  const [forecast, setForecast] = useState(null)
  const [forecastMonths, setForecastMonths] = useState(3)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const loadForecast = async () => {
      setLoading(true)
      try {
        const res = await api.get('/reports/expense-prediction/', {
          params: { history_months: 12, forecast_months: forecastMonths },
        })
        setForecast(res.data)
      } catch (err) {
        showToast(extractErrorMessage(err, 'Failed to load forecast.'), 'error')
      } finally {
        setLoading(false)
      }
    }
    loadForecast()
  }, [forecastMonths, showToast])

  if (loading && !forecast) {
    return (
      <div className="loading-screen">
        <div className="spinner lg" />
        <p>Running statistical expense forecasting…</p>
      </div>
    )
  }

  const cm = forecast?.current_month || {}
  const nextEst = forecast?.next_month_estimate || {}

  return (
    <div>
      {/* Clear Statistical Estimate Disclaimer */}
      <div className="info-banner blue">
        <Info size={19} style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong>Estimate Disclaimer:</strong> {forecast?.disclaimer}{' '}
          <span style={{ opacity: 0.85 }}>Method: {forecast?.methodology}.</span>
        </div>
      </div>

      {/* Controls */}
      <div className="section-header" style={{ marginBottom: 18 }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <span className={`badge ${forecast?.confidence === 'high' ? 'badge-income' : forecast?.confidence === 'medium' ? 'badge-info' : 'badge-warning'}`}>
            Confidence: {(forecast?.confidence || 'low').toUpperCase()}
          </span>
          <span className="badge badge-purple">
            {forecast?.months_analyzed || 0} Completed Month(s) Analyzed
          </span>
          {forecast?.r_squared !== null && forecast?.r_squared !== undefined && (
            <span className="badge badge-info">R² Fit: {forecast.r_squared}</span>
          )}
        </div>

        <select
          className="form-select"
          style={{ width: 175 }}
          value={forecastMonths}
          onChange={(e) => setForecastMonths(Number(e.target.value))}
        >
          <option value={1}>Forecast 1 Month Ahead</option>
          <option value={3}>Forecast 3 Months Ahead</option>
          <option value={6}>Forecast 6 Months Ahead</option>
        </select>
      </div>

      {/* KPI Estimates */}
      <div className="stats-grid">
        <StatCard
          label={`${cm.label || 'This Month'} Projected Expense*`}
          value={formatCurrency(cm.projected_expense || 0, currency)}
          icon={TrendingDown}
          accent="rose"
          subtext={`MTD Actual: ${formatCurrency(cm.actual_expense_mtd || 0, currency)} (Day ${cm.day_of_month}/${cm.days_in_month})`}
        />
        <StatCard
          label={`${nextEst.label || 'Next Month'} Est. Expense*`}
          value={formatCurrency(nextEst.predicted_expense || 0, currency)}
          icon={Activity}
          accent="purple"
          subtext={`Range: ${formatCurrency(nextEst.lower_bound || 0, currency)} – ${formatCurrency(nextEst.upper_bound || 0, currency)}`}
        />
        <StatCard
          label={`${nextEst.label || 'Next Month'} Expected Savings*`}
          value={formatCurrency(nextEst.expected_savings || 0, currency)}
          icon={PiggyBank}
          accent="emerald"
          subtext={`Est. income: ${formatCurrency(nextEst.predicted_income || 0, currency)}`}
        />
        <StatCard
          label="Monthly Spending Trend"
          value={
            forecast?.monthly_trend_slope > 0
              ? `+${formatCurrency(forecast.monthly_trend_slope, currency)}/mo`
              : `${formatCurrency(forecast?.monthly_trend_slope || 0, currency)}/mo`
          }
          icon={TrendingUp}
          accent="blue"
          subtext={`Direction: ${(forecast?.trend_direction || 'stable').replace('_', ' ')}`}
        />
      </div>

      {/* Actual vs Predicted Chart */}
      <div className="glass-card card-pad" style={{ marginBottom: 22 }}>
        <div className="section-header">
          <div>
            <h3 className="section-title">Actual vs. Predicted Expenses</h3>
            <p className="section-sub">
              Months marked with * are statistical forward estimates
            </p>
          </div>
          <span className="badge badge-warning">*Estimated Values</span>
        </div>

        <div style={{ height: 340 }}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={forecast?.chart_series || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" vertical={false} />
              <XAxis dataKey="label" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
              <YAxis stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} />
              <Tooltip content={<ForecastTooltip currency={currency} />} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="actual_expense" name="Actual Expense" fill="#3b82f6" radius={[6, 6, 0, 0]} maxBarSize={30} />
              <Line
                type="monotone"
                dataKey="predicted_expense"
                name="Predicted Expense (Estimate)"
                stroke="#a855f7"
                strokeWidth={3}
                strokeDasharray="6 4"
                dot={{ r: 4, fill: '#a855f7' }}
              />
              <Line
                type="monotone"
                dataKey="estimated_savings"
                name="Expected Savings"
                stroke="#10b981"
                strokeWidth={2}
                dot={{ r: 3, fill: '#10b981' }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid-2">
        {/* Future Months Table */}
        <div className="glass-card card-pad">
          <div className="section-header">
            <h3 className="section-title">Upcoming Month Forecasts (Estimates)</h3>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Month</th>
                  <th style={{ textAlign: 'right' }}>Est. Expense</th>
                  <th style={{ textAlign: 'right' }}>Confidence Band</th>
                  <th style={{ textAlign: 'right' }}>Exp. Savings</th>
                </tr>
              </thead>
              <tbody>
                {(forecast?.future_forecasts || []).map((f) => (
                  <tr key={f.label}>
                    <td><strong>{f.label}*</strong></td>
                    <td className="tabular" style={{ textAlign: 'right', color: '#c4b5fd', fontWeight: 700 }}>
                      {formatCurrency(f.predicted_expense, currency)}
                    </td>
                    <td className="tabular" style={{ textAlign: 'right', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                      {formatCurrency(f.lower_bound, currency)} – {formatCurrency(f.upper_bound, currency)}
                    </td>
                    <td
                      className="tabular"
                      style={{
                        textAlign: 'right',
                        fontWeight: 700,
                        color: f.expected_savings >= 0 ? '#34d399' : '#fda4af',
                      }}
                    >
                      {formatCurrency(f.expected_savings, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Category Forecasts */}
        <div className="glass-card card-pad">
          <div className="section-header">
            <h3 className="section-title">Category-Level Next Month Estimate</h3>
          </div>
          {(forecast?.category_forecasts || []).length === 0 ? (
            <div className="empty-state" style={{ padding: '30px 12px' }}>
              <p style={{ fontSize: '0.88rem' }}>
                Add expenses across multiple months to generate category-level projections.
              </p>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Category</th>
                    <th style={{ textAlign: 'right' }}>Historical Avg</th>
                    <th style={{ textAlign: 'right' }}>Est. Next Month*</th>
                  </tr>
                </thead>
                <tbody>
                  {forecast.category_forecasts.map((c) => (
                    <tr key={c.category_name}>
                      <td>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                          <span className="cat-dot" style={{ background: c.color }} />
                          {c.category_name}
                        </span>
                      </td>
                      <td className="tabular" style={{ textAlign: 'right', color: 'var(--text-secondary)' }}>
                        {formatCurrency(c.avg_monthly, currency)}
                      </td>
                      <td className="tabular" style={{ textAlign: 'right', fontWeight: 700, color: '#7dd3fc' }}>
                        {formatCurrency(c.predicted_next_month, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

