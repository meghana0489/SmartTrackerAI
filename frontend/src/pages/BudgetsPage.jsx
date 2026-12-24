import React, { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  PiggyBank,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react'
import api, { extractErrorMessage } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { formatCurrency, MONTH_NAMES } from '../utils/format'
import BudgetModal from '../components/BudgetModal'
import ConfirmModal from '../components/ConfirmModal'

export default function BudgetsPage() {
  const { currency } = useAuth()
  const { showToast } = useToast()
  const now = new Date()
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [year, setYear] = useState(now.getFullYear())
  const [overview, setOverview] = useState(null)
  const [categories, setCategories] = useState([])
  const [recs, setRecs] = useState(null)
  const [loadingRecs, setLoadingRecs] = useState(false)
  const [applyingRecs, setApplyingRecs] = useState(false)
  const [loading, setLoading] = useState(true)

  const [modalOpen, setModalOpen] = useState(false)
  const [editingBudget, setEditingBudget] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [ovRes, catRes] = await Promise.all([
        api.get('/budgets/overview/', { params: { month, year } }),
        api.get('/categories/'),
      ])
      setOverview(ovRes.data)
      setCategories(catRes.data || [])
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load budgets.'), 'error')
    } finally {
      setLoading(false)
    }
  }, [month, year, showToast])

  useEffect(() => {
    loadData()
    setRecs(null)
  }, [loadData])

  const fetchRecommendations = async () => {
    setLoadingRecs(true)
    try {
      const res = await api.get('/ai/budget-recommendations/', { params: { month, year } })
      setRecs(res.data)
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not generate recommendations.'), 'error')
    } finally {
      setLoadingRecs(false)
    }
  }

  const applyAllRecommendations = async () => {
    if (!recs?.recommendations?.length) return
    setApplyingRecs(true)
    try {
      const items = [
        ...recs.recommendations.map((r) => ({
          category_id: r.category_id,
          amount: r.recommended_amount,
          notes: r.reason,
        })),
      ]
      if (recs.recommended_overall_budget > 0) {
        items.unshift({
          category_id: null,
          amount: recs.recommended_overall_budget,
          notes: 'SmartSpend AI recommended overall cap',
        })
      }
      await api.post('/budgets/apply_recommendations/', { month, year, items })
      showToast('Applied recommended monthly budgets!', 'success')
      setRecs(null)
      loadData()
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to apply budgets.'), 'error')
    } finally {
      setApplyingRecs(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await api.delete(`/budgets/${deleteTarget.id}/`)
      showToast('Budget deleted.', 'success')
      setDeleteTarget(null)
      loadData()
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to delete budget.'), 'error')
    } finally {
      setDeleting(false)
    }
  }

  const budgets = overview?.budgets || []
  const alerts = overview?.alerts || []

  const colorForStatus = (status) => {
    if (status === 'exceeded') return '#f43f5e'
    if (status === 'warning') return '#f59e0b'
    return '#10b981'
  }

  return (
    <div>
      {/* Period & Actions */}
      <div className="section-header" style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <select
            className="form-select"
            style={{ width: 150 }}
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
          >
            {MONTH_NAMES.map((m, i) => (
              <option key={m} value={i + 1}>
                {m}
              </option>
            ))}
          </select>
          <select
            className="form-select"
            style={{ width: 105 }}
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
          >
            {[now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            className="btn btn-secondary"
            onClick={fetchRecommendations}
            disabled={loadingRecs}
          >
            <Sparkles size={16} color="#a78bfa" />
            {loadingRecs ? 'Analyzing…' : 'AI Budget Recommendations'}
          </button>
          <button
            className="btn btn-primary"
            onClick={() => {
              setEditingBudget(null)
              setModalOpen(true)
            }}
          >
            <Plus size={16} /> Create Budget
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      {overview && (
        <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
          <div className="glass-card card-pad">
            <div className="stat-label" style={{ marginBottom: 8 }}>Total Budgeted</div>
            <div className="stat-value tabular" style={{ fontSize: '1.5rem' }}>
              {formatCurrency(overview.total_budgeted, currency)}
            </div>
            <div className="stat-meta">{budgets.length} active budget(s)</div>
          </div>
          <div className="glass-card card-pad">
            <div className="stat-label" style={{ marginBottom: 8 }}>Actual Spent</div>
            <div className="stat-value tabular" style={{ fontSize: '1.5rem', color: '#fda4af' }}>
              {formatCurrency(overview.total_spent, currency)}
            </div>
            <div className="stat-meta">{overview.overall_utilization_pct}% of budget</div>
          </div>
          <div className="glass-card card-pad">
            <div className="stat-label" style={{ marginBottom: 8 }}>Remaining</div>
            <div
              className="stat-value tabular"
              style={{
                fontSize: '1.5rem',
                color: overview.total_budgeted - overview.total_spent >= 0 ? '#6ee7b7' : '#fda4af',
              }}
            >
              {formatCurrency(overview.total_budgeted - overview.total_spent, currency)}
            </div>
            <div className="stat-meta">Income: {formatCurrency(overview.total_income, currency)}</div>
          </div>
          <div className="glass-card card-pad">
            <div className="stat-label" style={{ marginBottom: 8 }}>Budget Health</div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 6 }}>
              <span className="badge badge-income">{overview.on_track_count} On Track</span>
              <span className="badge badge-warning">{overview.warning_count} Warning</span>
              <span className="badge badge-expense">{overview.exceeded_count} Exceeded</span>
            </div>
          </div>
        </div>
      )}

      {/* Alerts Banner */}
      {alerts.length > 0 && (
        <div className="glass-card card-pad" style={{ marginBottom: 20, borderColor: 'rgba(245, 158, 11, 0.35)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <AlertTriangle size={18} color="#fbbf24" />
            <h3 style={{ fontSize: '0.98rem' }}>Active Budget Alerts</h3>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {alerts.map((a) => (
              <div
                key={a.budget_id}
                className={`info-banner ${a.status === 'exceeded' ? 'rose' : 'warning'}`}
                style={{ marginBottom: 0, padding: '10px 14px' }}
              >
                <span>{a.message}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* AI Recommendations Panel */}
      {recs && (
        <div
          className="glass-card card-pad"
          style={{ marginBottom: 22, borderColor: 'rgba(139, 92, 246, 0.45)' }}
        >
          <div className="section-header">
            <div>
              <h3 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Sparkles size={18} color="#a78bfa" />
                Personalized Budget Recommendations
              </h3>
              <p className="section-sub">
                Computed from {recs.based_on_months} month(s) of real spending history
              </p>
            </div>
            {recs.recommendations?.length > 0 && (
              <button
                className="btn btn-primary btn-sm"
                onClick={applyAllRecommendations}
                disabled={applyingRecs}
              >
                <CheckCircle2 size={15} />
                {applyingRecs ? 'Applying…' : `Apply All for ${MONTH_NAMES[month - 1]}`}
              </button>
            )}
          </div>

          {recs.ai_note && (
            <div className="info-banner blue" style={{ marginBottom: 16 }}>
              <Sparkles size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{recs.ai_note}</span>
            </div>
          )}

          {recs.recommendations?.length === 0 ? (
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
              Record at least a few expense transactions first so SmartSpend AI can calculate personalized budget caps.
            </p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Category</th>
                    <th style={{ textAlign: 'right' }}>Historical Avg</th>
                    <th style={{ textAlign: 'right' }}>Recommended Cap</th>
                    <th style={{ textAlign: 'right' }}>Est. Savings</th>
                    <th>Reasoning</th>
                  </tr>
                </thead>
                <tbody>
                  {recs.recommendations.map((r) => (
                    <tr key={r.category_id}>
                      <td>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                          <span className="cat-dot" style={{ background: r.color }} />
                          <strong>{r.category_name}</strong>
                        </span>
                      </td>
                      <td className="tabular" style={{ textAlign: 'right', color: 'var(--text-secondary)' }}>
                        {formatCurrency(r.historical_avg, currency)}
                      </td>
                      <td className="tabular" style={{ textAlign: 'right', fontWeight: 700, color: '#c4b5fd' }}>
                        {formatCurrency(r.recommended_amount, currency)}
                      </td>
                      <td className="tabular" style={{ textAlign: 'right', color: '#34d399' }}>
                        +{formatCurrency(r.potential_savings, currency)}
                      </td>
                      <td style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>{r.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Budget Cards Grid */}
      {loading ? (
        <div className="loading-screen" style={{ minHeight: 240 }}>
          <div className="spinner lg" />
        </div>
      ) : budgets.length === 0 ? (
        <div className="glass-card empty-state">
          <div className="empty-state-icon"><PiggyBank size={26} /></div>
          <h3 style={{ marginBottom: 6 }}>No budgets set for {MONTH_NAMES[month - 1]} {year}</h3>
          <p style={{ fontSize: '0.88rem', marginBottom: 18 }}>
            Create a monthly budget manually or click &ldquo;AI Budget Recommendations&rdquo; to generate limits from your spending history.
          </p>
          <button
            className="btn btn-primary"
            onClick={() => {
              setEditingBudget(null)
              setModalOpen(true)
            }}
          >
            <Plus size={16} /> Create First Budget
          </button>
        </div>
      ) : (
        <div className="grid-3">
          {budgets.map((b) => {
            const fillPct = Math.min(b.utilization_pct, 100)
            const barColor = colorForStatus(b.status)
            return (
              <div key={b.id} className="glass-card glass-card-interactive card-pad">
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span
                      className="cat-dot"
                      style={{ width: 12, height: 12, background: b.category_color }}
                    />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.96rem' }}>{b.category_name}</div>
                      {b.notes && (
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{b.notes}</div>
                      )}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      className="icon-btn"
                      style={{ width: 30, height: 30 }}
                      onClick={() => {
                        setEditingBudget(b)
                        setModalOpen(true)
                      }}
                    >
                      <Edit3 size={13} />
                    </button>
                    <button
                      className="icon-btn danger"
                      style={{ width: 30, height: 30 }}
                      onClick={() => setDeleteTarget(b)}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
                  <span className="tabular" style={{ fontSize: '1.35rem', fontWeight: 800 }}>
                    {formatCurrency(b.spent, currency)}
                  </span>
                  <span className="tabular" style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                    of {formatCurrency(b.amount, currency)}
                  </span>
                </div>

                <div className="progress-track" style={{ marginBottom: 12 }}>
                  <div
                    className="progress-fill"
                    style={{ width: `${fillPct}%`, background: barColor }}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem' }}>
                  <span
                    className={`badge ${
                      b.status === 'exceeded'
                        ? 'badge-expense'
                        : b.status === 'warning'
                        ? 'badge-warning'
                        : 'badge-income'
                    }`}
                  >
                    {b.utilization_pct}% used
                  </span>
                  <span className="tabular" style={{ color: b.remaining >= 0 ? 'var(--text-secondary)' : '#fda4af' }}>
                    {b.remaining >= 0
                      ? `${formatCurrency(b.remaining, currency)} left`
                      : `${formatCurrency(Math.abs(b.remaining), currency)} over`}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <BudgetModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={loadData}
        initialData={editingBudget}
        categories={categories}
        defaultMonth={month}
        defaultYear={year}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Budget"
        message={`Remove the budget for "${deleteTarget?.category_name}"?`}
        onConfirm={handleDelete}
        onClose={() => setDeleteTarget(null)}
        loading={deleting}
      />
    </div>
  )
}

