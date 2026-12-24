import React, { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import api, { extractErrorMessage } from '../api/client'
import { PAYMENT_METHODS, todayISO } from '../utils/format'
import { useToast } from '../context/ToastContext'

export default function TransactionModal({ open, onClose, onSaved, initialData = null, categories = [] }) {
  const { showToast } = useToast()
  const isEditing = Boolean(initialData?.id)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({
    type: 'expense',
    title: '',
    amount: '',
    category: '',
    date: todayISO(),
    payment_method: 'card',
    description: '',
    is_recurring: false,
  })

  useEffect(() => {
    if (!open) return
    setError('')
    if (initialData) {
      setForm({
        type: initialData.type || 'expense',
        title: initialData.title || '',
        amount: initialData.amount ?? '',
        category: initialData.category || '',
        date: initialData.date || todayISO(),
        payment_method: initialData.payment_method || 'card',
        description: initialData.description || '',
        is_recurring: Boolean(initialData.is_recurring),
      })
    } else {
      setForm({
        type: 'expense',
        title: '',
        amount: '',
        category: '',
        date: todayISO(),
        payment_method: 'card',
        description: '',
        is_recurring: false,
      })
    }
  }, [open, initialData])

  if (!open) return null

  const filteredCategories = categories.filter((c) => c.type === form.type)

  const handleTypeSwitch = (newType) => {
    setForm((prev) => ({
      ...prev,
      type: newType,
      category: '',
    }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    const numericAmount = parseFloat(form.amount)
    if (!form.title.trim()) {
      setError('Please enter a title or merchant name.')
      return
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Please enter a valid positive amount.')
      return
    }
    setSaving(true)
    const payload = {
      type: form.type,
      title: form.title.trim(),
      amount: numericAmount.toFixed(2),
      category: form.category ? Number(form.category) : null,
      date: form.date,
      payment_method: form.payment_method,
      description: form.description.trim(),
      is_recurring: form.is_recurring,
    }
    try {
      if (isEditing) {
        await api.put(`/transactions/${initialData.id}/`, payload)
        showToast('Transaction updated.', 'success')
      } else {
        await api.post('/transactions/', payload)
        showToast('Transaction added.', 'success')
      }
      onSaved()
      onClose()
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to save transaction.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3>{isEditing ? 'Edit Transaction' : 'Add Transaction'}</h3>
            <p className="page-subtitle">Record an income or expense in your ledger</p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 15 }}>
          <div className="type-toggle">
            <button
              type="button"
              className={form.type === 'expense' ? 'active expense' : ''}
              onClick={() => handleTypeSwitch('expense')}
            >
              Expense
            </button>
            <button
              type="button"
              className={form.type === 'income' ? 'active income' : ''}
              onClick={() => handleTypeSwitch('income')}
            >
              Income
            </button>
          </div>

          <div className="form-group">
            <label className="form-label">Title / Merchant *</label>
            <input
              className="form-input"
              placeholder={form.type === 'expense' ? 'e.g. Whole Foods Market' : 'e.g. Monthly Salary'}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              required
            />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Amount *</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                className="form-input tabular"
                placeholder="0.00"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Date *</label>
              <input
                type="date"
                className="form-input"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                required
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Category</label>
              <select
                className="form-select"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                <option value="">Uncategorized</option>
                {filteredCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Payment Method</label>
              <select
                className="form-select"
                value={form.payment_method}
                onChange={(e) => setForm({ ...form, payment_method: e.target.value })}
              >
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm.value} value={pm.value}>
                    {pm.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Notes / Description</label>
            <textarea
              rows={2}
              className="form-textarea"
              placeholder="Optional details..."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.85rem', color: 'var(--text-secondary)', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={form.is_recurring}
              onChange={(e) => setForm({ ...form, is_recurring: e.target.checked })}
            />
            Recurring monthly transaction
          </label>

          {error && <div className="form-error">{error}</div>}

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving…' : isEditing ? 'Update Transaction' : 'Add Transaction'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

