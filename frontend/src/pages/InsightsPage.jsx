import React, { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Lightbulb,
  RefreshCw,
  Sparkles,
  TrendingUp,
} from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import api, { extractErrorMessage } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { formatCurrency, MONTH_NAMES } from '../utils/format'

export default function InsightsPage() {
  const { currency } = useAuth()
  const { showToast } = useToast()
  const now = new Date()
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [year, setYear] = useState(now.getFullYear())
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  const loadAnalysis = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api.get('/ai/spending-analysis/', {
        params: { month, year, include_ai: 'true' },
      })
      setData(res.data)
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to run spending analysis.'), 'error')
    } finally {
      setLoading(false)
    }
  }, [month, year, showToast])

  useEffect(() => {
    loadAnalysis()
  }, [loadAnalysis])

  const anomalies = data?.anomalies || []
  const highCats = data?.high_expense_categories || []
  const suggestions = data?.suggestions || []
  const breakdown = data?.category_breakdown || []

  return (
    <div>
      <div className="section-header" style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <select
            className="form-select"
            style={{ width: 150 }}
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
          >
            {MONTH_NAMES.map((m, i) => (
              <option key={m} value={i + 1}>{m}</option>
            ))}
          </select>
          <select
            className="form-select"
            style={{ width: 105 }}
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
          >
            {[now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </div>

        <button className="btn btn-primary btn-sm" onClick={loadAnalysis} disabled={loading}>
          <RefreshCw size={15} /> {loading ? 'Analyzing…' : 'Refresh Analysis'}
        </button>
      </div>

      {loading && !data ? (
        <div className="loading-screen"><div className="spinner lg" /><p>Analyzing your spending patterns…</p></div>
      ) : (
        <>
          {/* Gemini Executive Summary */}
          <div className="glass-card card-pad" style={{ marginBottom: 22, borderColor: 'rgba(139, 92, 246, 0.35)' }}>
            <div className="section-header">
              <h3 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Sparkles size={19} color="#a78bfa" />
                Monthly AI Financial Summary — {data?.period}
              </h3>
              <span className={`badge ${data?.gemini_configured ? 'badge-purple' : 'badge-warning'}`}>
                {data?.gemini_configured ? 'Gemini Powered' : 'Statistical Mode'}
              </span>
            </div>

            {data?.ai_summary ? (
              <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.7, fontSize: '0.92rem', color: 'var(--text-primary)' }}>
                {data.ai_summary}
              </div>
            ) : (
              <div>
                {data?.ai_error && (
                  <div className="info-banner rose" style={{ marginBottom: 12 }}>{data.ai_error}</div>
                )}
                {!data?.gemini_configured && (
                  <div className="info-banner warning" style={{ marginBottom: 12 }}>
                    Configure <code>GEMINI_API_KEY</code> in <code>backend/.env</code> to generate natural-language monthly summaries via Gemini. Statistical anomaly detection and category insights below are live from your database.
                  </div>
                )}
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: 1.6 }}>
                  In <strong>{data?.period}</strong>, you recorded{' '}
                  <strong style={{ color: '#34d399' }}>
                    {formatCurrency(data?.current_month?.income || 0, currency)}
                  </strong>{' '}
                  in income and{' '}
                  <strong style={{ color: '#fda4af' }}>
                    {formatCurrency(data?.current_month?.expenses || 0, currency)}
                  </strong>{' '}
                  in expenses, leaving net savings of{' '}
                  <strong style={{ color: '#7dd3fc' }}>
                    {formatCurrency(data?.current_month?.savings || 0, currency)}
                  </strong>{' '}
                  ({data?.current_month?.savings_rate || 0}% savings rate).
                </p>
              </div>
            )}
          </div>

          <div className="grid-2">
            {/* Unusual Spending Anomalies */}
            <div className="glass-card card-pad">
              <div className="section-header">
                <div>
                  <h3 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <AlertTriangle size={18} color="#fbbf24" />
                    Unusual Spending Increases
                  </h3>
                  <p className="section-sub">Categories 25%+ above your 3-month baseline</p>
                </div>
              </div>

              {anomalies.length === 0 ? (
                <div className="empty-state" style={{ padding: '34px 12px' }}>
                  <CheckCircle2 size={32} color="#34d399" style={{ marginBottom: 10 }} />
                  <p style={{ fontSize: '0.88rem' }}>No unusual spending spikes detected this month.</p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {anomalies.map((a) => (
                    <div
                      key={a.category}
                      className={`info-banner ${a.severity === 'high' ? 'rose' : 'warning'}`}
                      style={{ marginBottom: 0, flexDirection: 'column', gap: 4 }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
                        <strong>{a.category}</strong>
                        <span className="tabular" style={{ fontWeight: 700 }}>+{a.increase_pct}%</span>
                      </div>
                      <span style={{ fontSize: '0.82rem', opacity: 0.92 }}>
                        {formatCurrency(a.baseline_avg, currency)} avg → {formatCurrency(a.current_amount, currency)} (+{formatCurrency(a.increase_amount, currency)})
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* High-Expense Categories Chart */}
            <div className="glass-card card-pad">
              <div className="section-header">
                <div>
                  <h3 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <TrendingUp size={18} color="#38bdf8" />
                    High-Expense Categories
                  </h3>
                  <p className="section-sub">Top cost drivers in {data?.period}</p>
                </div>
              </div>

              {breakdown.length === 0 ? (
                <div className="empty-state" style={{ padding: '34px 12px' }}>
                  <p style={{ fontSize: '0.88rem' }}>No expenses found for this period.</p>
                </div>
              ) : (
                <>
                  <div style={{ height: 220 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={breakdown.slice(0, 6)} layout="vertical" margin={{ left: 10, right: 16 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" horizontal={false} />
                        <XAxis type="number" stroke="#64748b" fontSize={11} axisLine={false} tickLine={false} />
                        <YAxis dataKey="name" type="category" width={115} stroke="#94a3b8" fontSize={11} axisLine={false} tickLine={false} />
                        <Tooltip
                          formatter={(val) => formatCurrency(val, currency)}
                          contentStyle={{ background: '#090f21', border: '1px solid rgba(139,92,246,0.35)', borderRadius: 10 }}
                        />
                        <Bar dataKey="amount" radius={[0, 7, 7, 0]} maxBarSize={22}>
                          {breakdown.slice(0, 6).map((c) => (
                            <Cell key={c.name} fill={c.color} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                    {highCats.map((c) => (
                      <span key={c.name} className="badge badge-info">
                        {c.name}: {c.share_pct}%
                      </span>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Actionable Savings Tips */}
          <div className="glass-card card-pad">
            <div className="section-header">
              <h3 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Lightbulb size={18} color="#a78bfa" />
                Ways to Reduce Unnecessary Expenses
              </h3>
            </div>
            <div className="grid-3">
              {suggestions.map((tip, idx) => (
                <div
                  key={`${tip.title}-${idx}`}
                  style={{
                    padding: 18,
                    borderRadius: 14,
                    background: 'rgba(15, 23, 42, 0.65)',
                    border: '1px solid var(--glass-border)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <span
                      className={`badge ${
                        tip.impact === 'high'
                          ? 'badge-expense'
                          : tip.impact === 'positive'
                          ? 'badge-income'
                          : 'badge-info'
                      }`}
                    >
                      {tip.impact}
                    </span>
                  </div>
                  <h4 style={{ fontSize: '0.94rem', marginBottom: 6 }}>{tip.title}</h4>
                  <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                    {tip.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

