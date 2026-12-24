import React, { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import api, { extractErrorMessage } from '../api/client'
import { MONTH_NAMES } from '../utils/format'
import { useToast } from '../context/ToastContext'

export default function BudgetModal({
  open,
  onClose,
  onSaved,
  initialData = null,
  categories = [],
  defaultMonth,
  defaultYear,
}) {
  const { showToast } = useToast()
  const isEditing = Boolean(initialData?.id)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({
    category: '',
    amount: '',
    month: defaultMonth,
    year: defaultYear,
    alert_threshold_pct: 80,
    notes: '',
  })

  useEffect(() => {
    if (!open) return
    setError('')
    if (initialData) {
      setForm({
        category: initialData.category || '',
        amount: initialData.amount ?? '',
        month: initialData.month || defaultMonth,
        year: initialData.year || defaultYear,
        alert_threshold_pct: initialData.alert_threshold_pct ?? 80,
        notes: initialData.notes || '',
      })
    } else {
      setForm({
        category: '',
        amount: '',
        month: defaultMonth,
        year: defaultYear,
        alert_threshold_pct: 80,
        notes: '',
      })
    }
  }, [open, initialData, defaultMonth, defaultYear])

  if (!open) return null

  const expenseCats = categories.filter((c) => c.type === 'expense')

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    const amt = parseFloat(form.amount)
    if (!Number.isFinite(amt) || amt <= 0) {
      setError('Please enter a valid positive budget limit.')
      return
    }
    setSaving(true)
    const payload = {
      category: form.category ? Number(form.category) : null,
      amount: amt.toFixed(2),
      month: Number(form.month),
      year: Number(form.year),
      alert_threshold_pct: Number(form.alert_threshold_pct),
      notes: form.notes.trim(),
    }
    try {
      if (isEditing) {
        await api.put(`/budgets/${initialData.id}/`, payload)
        showToast('Budget updated.', 'success')
      } else {
        await api.post('/budgets/', payload)
        showToast('Budget created.', 'success')
      }
      onSaved()
      onClose()
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to save budget.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3>{isEditing ? 'Edit Monthly Budget' : 'Create Monthly Budget'}</h3>
            <p className="page-subtitle">Track spending against a target limit</p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 15 }}>
          <div className="form-group">
            <label className="form-label">Budget Scope</label>
            <select
              className="form-select"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            >
              <option value="">Overall Monthly Budget (All Expenses)</option>
              {expenseCats.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Monthly Limit *</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                className="form-input tabular"
                placeholder="500.00"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Alert Threshold (%)</label>
              <input
                type="number"
                min="10"
                max="100"
                className="form-input tabular"
                value={form.alert_threshold_pct}
                onChange={(e) => setForm({ ...form, alert_threshold_pct: e.target.value })}
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Month</label>
              <select
                className="form-select"
                value={form.month}
                onChange={(e) => setForm({ ...form, month: Number(e.target.value) })}
              >
                {MONTH_NAMES.map((name, idx) => (
                  <option key={name} value={idx + 1}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Year</label>
              <input
                type="number"
                min="2020"
                max="2050"
                className="form-input tabular"
                value={form.year}
                onChange={(e) => setForm({ ...form, year: Number(e.target.value) })}
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Notes</label>
            <input
              className="form-input"
              placeholder="Optional note or goal..."
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </div>

          {error && <div className="form-error">{error}</div>}

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving…' : isEditing ? 'Update Budget' : 'Create Budget'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

