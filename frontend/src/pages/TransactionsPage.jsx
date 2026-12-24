import React, { useCallback, useEffect, useState } from 'react'
import {
  Download,
  Edit3,
  FolderCog,
  Plus,
  Receipt,
  Search,
  Trash2,
} from 'lucide-react'
import api, { extractErrorMessage } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { formatCurrency, formatDate } from '../utils/format'
import TransactionModal from '../components/TransactionModal'
import CategoryManagerModal from '../components/CategoryManagerModal'
import ConfirmModal from '../components/ConfirmModal'

export default function TransactionsPage() {
  const { currency } = useAuth()
  const { showToast } = useToast()

  const [transactions, setTransactions] = useState([])
  const [totalCount, setTotalCount] = useState(0)
  const [page, setPage] = useState(1)
  const [hasNext, setHasNext] = useState(false)
  const [hasPrev, setHasPrev] = useState(false)
  const [summary, setSummary] = useState({ total_income: 0, total_expense: 0, net: 0 })
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)

  const [filters, setFilters] = useState({
    search: '',
    type: '',
    category: '',
    start_date: '',
    end_date: '',
    ordering: '-date',
  })

  const [txModalOpen, setTxModalOpen] = useState(false)
  const [editingTx, setEditingTx] = useState(null)
  const [catModalOpen, setCatModalOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const loadCategories = useCallback(async () => {
    const res = await api.get('/categories/')
    setCategories(res.data || [])
  }, [])

  const loadTransactions = useCallback(async () => {
    setLoading(true)
    const params = { page, ordering: filters.ordering }
    if (filters.search.trim()) params.search = filters.search.trim()
    if (filters.type) params.type = filters.type
    if (filters.category) params.category = filters.category
    if (filters.start_date) params.start_date = filters.start_date
    if (filters.end_date) params.end_date = filters.end_date

    try {
      const [listRes, sumRes] = await Promise.all([
        api.get('/transactions/', { params }),
        api.get('/transactions/summary/', { params }),
      ])
      const data = listRes.data
      if (Array.isArray(data)) {
        setTransactions(data)
        setTotalCount(data.length)
        setHasNext(false)
        setHasPrev(false)
      } else {
        setTransactions(data.results || [])
        setTotalCount(data.count || 0)
        setHasNext(Boolean(data.next))
        setHasPrev(Boolean(data.previous))
      }
      setSummary(sumRes.data)
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load transactions.'), 'error')
    } finally {
      setLoading(false)
    }
  }, [page, filters, showToast])

  useEffect(() => {
    loadCategories()
  }, [loadCategories])

  useEffect(() => {
    const timer = setTimeout(loadTransactions, 180)
    return () => clearTimeout(timer)
  }, [loadTransactions])

  const handleFilterChange = (key, value) => {
    setPage(1)
    setFilters((prev) => ({ ...prev, [key]: value }))
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await api.delete(`/transactions/${deleteTarget.id}/`)
      showToast('Transaction deleted.', 'success')
      setDeleteTarget(null)
      loadTransactions()
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not delete transaction.'), 'error')
    } finally {
      setDeleting(false)
    }
  }

  const handleExportCSV = async () => {
    try {
      const params = {}
      if (filters.type) params.type = filters.type
      if (filters.start_date) params.start_date = filters.start_date
      if (filters.end_date) params.end_date = filters.end_date
      const res = await api.get('/reports/export-csv/', {
        params,
        responseType: 'blob',
      })
      const url = window.URL.createObjectURL(new Blob([res.data]))
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', 'smartspend_transactions.csv')
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
    } catch {
      showToast('Failed to export CSV.', 'error')
    }
  }

  return (
    <div>
      {/* Top Action Bar */}
      <div className="section-header" style={{ marginBottom: 18 }}>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <div className="glass-card" style={{ padding: '10px 16px', display: 'flex', gap: 8, alignItems: 'center' }}>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Income</span>
            <span className="tabular" style={{ color: '#34d399', fontWeight: 700 }}>
              {formatCurrency(summary.total_income, currency)}
            </span>
          </div>
          <div className="glass-card" style={{ padding: '10px 16px', display: 'flex', gap: 8, alignItems: 'center' }}>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Expenses</span>
            <span className="tabular" style={{ color: '#fda4af', fontWeight: 700 }}>
              {formatCurrency(summary.total_expense, currency)}
            </span>
          </div>
          <div className="glass-card" style={{ padding: '10px 16px', display: 'flex', gap: 8, alignItems: 'center' }}>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Net</span>
            <span className="tabular" style={{ color: summary.net >= 0 ? '#7dd3fc' : '#fda4af', fontWeight: 700 }}>
              {formatCurrency(summary.net, currency)}
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button className="btn btn-secondary btn-sm" onClick={() => setCatModalOpen(true)}>
            <FolderCog size={15} /> Categories
          </button>
          <button className="btn btn-secondary btn-sm" onClick={handleExportCSV}>
            <Download size={15} /> Export CSV
          </button>
          <button
            className="btn btn-primary btn-sm"
            onClick={() => {
              setEditingTx(null)
              setTxModalOpen(true)
            }}
          >
            <Plus size={15} /> Add Transaction
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="glass-card filter-bar">
        <div style={{ position: 'relative', flex: '1 1 220px' }}>
          <Search
            size={16}
            style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
          />
          <input
            className="form-input"
            style={{ paddingLeft: 36 }}
            placeholder="Search merchant, notes, or category…"
            value={filters.search}
            onChange={(e) => handleFilterChange('search', e.target.value)}
          />
        </div>
        <select
          className="form-select"
          style={{ width: 135 }}
          value={filters.type}
          onChange={(e) => handleFilterChange('type', e.target.value)}
        >
          <option value="">All Types</option>
          <option value="expense">Expenses</option>
          <option value="income">Income</option>
        </select>
        <select
          className="form-select"
          style={{ width: 170 }}
          value={filters.category}
          onChange={(e) => handleFilterChange('category', e.target.value)}
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.type})
            </option>
          ))}
        </select>
        <input
          type="date"
          className="form-input"
          style={{ width: 150 }}
          value={filters.start_date}
          onChange={(e) => handleFilterChange('start_date', e.target.value)}
          title="From date"
        />
        <input
          type="date"
          className="form-input"
          style={{ width: 150 }}
          value={filters.end_date}
          onChange={(e) => handleFilterChange('end_date', e.target.value)}
          title="To date"
        />
        <select
          className="form-select"
          style={{ width: 145 }}
          value={filters.ordering}
          onChange={(e) => handleFilterChange('ordering', e.target.value)}
        >
          <option value="-date">Newest First</option>
          <option value="date">Oldest First</option>
          <option value="-amount">Highest Amount</option>
          <option value="amount">Lowest Amount</option>
        </select>
      </div>

      {/* Table */}
      <div className="glass-card card-pad" style={{ padding: 0, overflow: 'hidden' }}>
        {loading ? (
          <div className="loading-screen" style={{ minHeight: 260 }}>
            <div className="spinner lg" />
          </div>
        ) : transactions.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon"><Receipt size={26} /></div>
            <h3 style={{ marginBottom: 6 }}>No transactions found</h3>
            <p style={{ fontSize: '0.88rem', marginBottom: 18 }}>
              Try adjusting your filters or record a new transaction.
            </p>
            <button
              className="btn btn-primary"
              onClick={() => {
                setEditingTx(null)
                setTxModalOpen(true)
              }}
            >
              <Plus size={16} /> Add Transaction
            </button>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Title / Merchant</th>
                  <th>Category</th>
                  <th>Type</th>
                  <th>Payment</th>
                  <th style={{ textAlign: 'right' }}>Amount</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((tx) => (
                  <tr key={tx.id}>
                    <td style={{ whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                      {formatDate(tx.date)}
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{tx.title}</div>
                      {tx.description && (
                        <div
                          style={{
                            fontSize: '0.75rem',
                            color: 'var(--text-muted)',
                            maxWidth: 260,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {tx.description}
                        </div>
                      )}
                    </td>
                    <td>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                        <span
                          className="cat-dot"
                          style={{ background: tx.category_color || '#64748B' }}
                        />
                        {tx.category_name || 'Uncategorized'}
                      </span>
                    </td>
                    <td>
                      <span className={`badge ${tx.type === 'income' ? 'badge-income' : 'badge-expense'}`}>
                        {tx.type === 'income' ? 'Income' : 'Expense'}
                      </span>
                    </td>
                    <td style={{ textTransform: 'capitalize', color: 'var(--text-secondary)' }}>
                      {tx.payment_method}
                      {tx.source === 'receipt' && (
                        <span className="badge badge-info" style={{ marginLeft: 6, padding: '2px 7px', fontSize: '0.66rem' }}>
                          Receipt
                        </span>
                      )}
                    </td>
                    <td
                      className="tabular"
                      style={{
                        textAlign: 'right',
                        fontWeight: 700,
                        color: tx.type === 'income' ? '#34d399' : '#fda4af',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {tx.type === 'income' ? '+' : '-'}
                      {formatCurrency(tx.amount, currency)}
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button
                          className="icon-btn"
                          style={{ width: 32, height: 32 }}
                          onClick={() => {
                            setEditingTx(tx)
                            setTxModalOpen(true)
                          }}
                          title="Edit"
                        >
                          <Edit3 size={14} />
                        </button>
                        <button
                          className="icon-btn danger"
                          style={{ width: 32, height: 32 }}
                          onClick={() => setDeleteTarget(tx)}
                          title="Delete"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {totalCount > 0 && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '14px 20px',
              borderTop: '1px solid rgba(148,163,184,0.1)',
              fontSize: '0.83rem',
              color: 'var(--text-secondary)',
            }}
          >
            <span>
              Showing {transactions.length} of {totalCount} transactions
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                className="btn btn-secondary btn-sm"
                disabled={!hasPrev}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </button>
              <button
                className="btn btn-secondary btn-sm"
                disabled={!hasNext}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      <TransactionModal
        open={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        onSaved={() => {
          loadTransactions()
          loadCategories()
        }}
        initialData={editingTx}
        categories={categories}
      />

      <CategoryManagerModal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        categories={categories}
        onChanged={() => {
          loadCategories()
          loadTransactions()
        }}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Transaction"
        message={`Delete "${deleteTarget?.title}" (${formatCurrency(deleteTarget?.amount || 0, currency)})? This cannot be undone.`}
        onConfirm={handleDelete}
        onClose={() => setDeleteTarget(null)}
        loading={deleting}
      />
    </div>
  )
}

