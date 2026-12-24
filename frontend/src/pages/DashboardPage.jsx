import React, { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  PiggyBank,
  Plus,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import api from '../api/client'
import { useAuth } from '../context/AuthContext'
import { formatCurrency, formatDate, MONTH_NAMES } from '../utils/format'
import StatCard from '../components/StatCard'
import TransactionModal from '../components/TransactionModal'

function CustomTooltip({ active, payload, label, currency }) {
  if (!active || !payload?.length) return null
  return (
    <div className="chart-tooltip">
      <div style={{ fontWeight: 600, marginBottom: 6, color: '#fff' }}>{label}</div>
      {payload.map((entry) => (
        <div
          key={entry.name}
          style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}
        >
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: entry.color }} />
          <span style={{ color: 'var(--text-secondary)' }}>{entry.name}:</span>
          <span className="tabular" style={{ fontWeight: 600, marginLeft: 'auto' }}>
            {formatCurrency(entry.value, currency)}
          </span>
        </div>
      ))}
    </div>
  )
}

export default function DashboardPage() {
  const { currency } = useAuth()
  const navigate = useNavigate()
  const now = new Date()
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [year, setYear] = useState(now.getFullYear())
  const [summary, setSummary] = useState(null)
  const [trends, setTrends] = useState([])
  const [categoriesData, setCategoriesData] = useState([])
  const [allCategories, setAllCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [txModalOpen, setTxModalOpen] = useState(false)

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    try {
      const [sumRes, trendRes, catRes, listCatRes] = await Promise.all([
        api.get('/reports/dashboard/', { params: { month, year } }),
        api.get('/reports/monthly-trends/', { params: { months: 6 } }),
        api.get('/reports/category-breakdown/', {
          params: { type: 'expense', scope: 'month', month, year },
        }),
        api.get('/categories/'),
      ])
      setSummary(sumRes.data)
      setTrends(trendRes.data.series || [])
      setCategoriesData(catRes.data.categories || [])
      setAllCategories(listCatRes.data || [])
    } finally {
      setLoading(false)
    }
  }, [month, year])

  useEffect(() => {
    loadDashboard()
  }, [loadDashboard])

  if (loading && !summary) {
    return (
      <div className="loading-screen">
        <div className="spinner lg" />
        <p>Loading your live financial dashboard…</p>
      </div>
    )
  }

  const cm = summary?.current_month || {}
  const at = summary?.all_time || {}
  const recent = summary?.recent_transactions || []
  const hasAnyTx = (at.transaction_count || 0) > 0

  return (
    <div>
      {/* Period Selector & Quick Action */}
      <div className="section-header" style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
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
            {[now.getFullYear() - 2, now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          {summary?.active_budget_alerts > 0 && (
            <button
              className="btn btn-sm"
              style={{
                background: 'rgba(245, 158, 11, 0.14)',
                borderColor: 'rgba(245, 158, 11, 0.35)',
                color: '#fcd34d',
              }}
              onClick={() => navigate('/budgets')}
            >
              <AlertTriangle size={14} />
              {summary.active_budget_alerts} Budget Alert{summary.active_budget_alerts > 1 ? 's' : ''}
            </button>
          )}
        </div>

        <button className="btn btn-primary" onClick={() => setTxModalOpen(true)}>
          <Plus size={16} />
          Add Transaction
        </button>
      </div>

      {/* Onboarding Banner for brand new users */}
      {!hasAnyTx && (
        <div className="info-banner blue">
          <Wallet size={19} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Welcome to SmartSpend AI!</strong> Your database ledger is ready and empty.
            Add your first income or expense transaction (or scan a receipt) to light up live charts, budgets, AI insights, and forecasts.
          </div>
        </div>
      )}

      {/* KPI Stat Cards */}
      <div className="stats-grid">
        <StatCard
          label={`Monthly Income (${MONTH_NAMES[month - 1].slice(0, 3)})`}
          value={formatCurrency(cm.income || 0, currency)}
          icon={TrendingUp}
          accent="emerald"
          changePct={cm.income_change_pct}
          subtext="vs previous month"
        />
        <StatCard
          label={`Monthly Expenses (${MONTH_NAMES[month - 1].slice(0, 3)})`}
          value={formatCurrency(cm.expenses || 0, currency)}
          icon={TrendingDown}
          accent="rose"
          changePct={cm.expense_change_pct}
          invertTrend
          subtext="vs previous month"
        />
        <StatCard
          label="Available Balance"
          value={formatCurrency(at.available_balance || 0, currency)}
          icon={Wallet}
          accent="blue"
          subtext={`${at.transaction_count || 0} total transactions`}
        />
        <StatCard
          label="Monthly Savings"
          value={formatCurrency(cm.savings || 0, currency)}
          icon={PiggyBank}
          accent="purple"
          changePct={cm.savings_change_pct}
          subtext={`${cm.savings_rate || 0}% savings rate`}
        />
      </div>

      {/* Charts Row 1 */}
      <div className="grid-2-asym">
        <div className="glass-card card-pad">
          <div className="section-header">
            <div>
              <h3 className="section-title">Income vs. Expense</h3>
              <p className="section-sub">Last 6 months comparison</p>
            </div>
            <span className="badge badge-info">Live DB Data</span>
          </div>
          <div style={{ height: 290 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trends} barGap={6}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" vertical={false} />
                <XAxis dataKey="label" stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip content={<CustomTooltip currency={currency} />} cursor={{ fill: 'rgba(139,92,246,0.08)' }} />
                <Legend wrapperStyle={{ fontSize: 12, color: '#94a3b8' }} />
                <Bar dataKey="income" name="Income" fill="#10b981" radius={[7, 7, 0, 0]} maxBarSize={32} />
                <Bar dataKey="expenses" name="Expenses" fill="#8b5cf6" radius={[7, 7, 0, 0]} maxBarSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-card card-pad">
          <div className="section-header">
            <div>
              <h3 className="section-title">Category Breakdown</h3>
              <p className="section-sub">Expenses in {summary?.period?.label}</p>
            </div>
          </div>

          {categoriesData.length === 0 ? (
            <div className="empty-state" style={{ padding: '54px 16px' }}>
              <p style={{ fontSize: '0.88rem' }}>No expenses recorded for this month yet.</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ height: 190 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoriesData}
                      dataKey="amount"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={3}
                    >
                      {categoriesData.map((entry, idx) => (
                        <Cell key={`${entry.name}-${idx}`} fill={entry.color} stroke="none" />
                      ))}
                    </Pie>
                    <Tooltip content={<CustomTooltip currency={currency} />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7, maxHeight: 115, overflowY: 'auto' }}>
                {categoriesData.slice(0, 6).map((cat) => (
                  <div key={cat.name} style={{ display: 'flex', alignItems: 'center', fontSize: '0.83rem', gap: 8 }}>
                    <span className="cat-dot" style={{ background: cat.color }} />
                    <span style={{ flex: 1, color: 'var(--text-secondary)' }}>{cat.name}</span>
                    <span className="tabular" style={{ fontWeight: 600 }}>
                      {formatCurrency(cat.amount, currency)}
                    </span>
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.76rem', width: 42, textAlign: 'right' }}>
                      {cat.percentage}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Spending Trends & Recent Transactions */}
      <div className="grid-2-asym">
        <div className="glass-card card-pad">
          <div className="section-header">
            <div>
              <h3 className="section-title">Monthly Spending Trend</h3>
              <p className="section-sub">Expenses and net savings trajectory</p>
            </div>
            <button className="btn btn-secondary btn-sm" onClick={() => navigate('/predictions')}>
              View Forecast <ArrowRight size={14} />
            </button>
          </div>
          <div style={{ height: 260 }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trends}>
                <defs>
                  <linearGradient id="gradExp" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="gradSav" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" vertical={false} />
                <XAxis dataKey="label" stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip content={<CustomTooltip currency={currency} />} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area type="monotone" dataKey="expenses" name="Expenses" stroke="#8b5cf6" strokeWidth={2.5} fill="url(#gradExp)" />
                <Area type="monotone" dataKey="savings" name="Net Savings" stroke="#38bdf8" strokeWidth={2.5} fill="url(#gradSav)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-card card-pad">
          <div className="section-header">
            <div>
              <h3 className="section-title">Recent Transactions</h3>
              <p className="section-sub">Latest account activity</p>
            </div>
            <button className="btn btn-secondary btn-sm" onClick={() => navigate('/transactions')}>
              View All
            </button>
          </div>

          {recent.length === 0 ? (
            <div className="empty-state" style={{ padding: '44px 12px' }}>
              <p style={{ fontSize: '0.88rem', marginBottom: 14 }}>No transactions recorded yet.</p>
              <button className="btn btn-primary btn-sm" onClick={() => setTxModalOpen(true)}>
                <Plus size={14} /> Add First Transaction
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {recent.map((tx) => (
                <div
                  key={tx.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: '10px 12px',
                    borderRadius: 12,
                    background: 'rgba(15, 23, 42, 0.5)',
                    border: '1px solid rgba(148,163,184,0.08)',
                  }}
                >
                  <div
                    className={`stat-icon ${tx.type === 'income' ? 'emerald' : 'rose'}`}
                    style={{ width: 36, height: 36, flexShrink: 0 }}
                  >
                    {tx.type === 'income' ? <ArrowUpRight size={17} /> : <ArrowDownRight size={17} />}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontWeight: 600,
                        fontSize: '0.87rem',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {tx.title}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      {tx.category_name || 'Uncategorized'} · {formatDate(tx.date)}
                    </div>
                  </div>
                  <div
                    className="tabular"
                    style={{
                      fontWeight: 700,
                      fontSize: '0.9rem',
                      color: tx.type === 'income' ? '#34d399' : '#fda4af',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {tx.type === 'income' ? '+' : '-'}
                    {formatCurrency(tx.amount, currency)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <TransactionModal
        open={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        onSaved={loadDashboard}
        categories={allCategories}
      />
    </div>
  )
}

