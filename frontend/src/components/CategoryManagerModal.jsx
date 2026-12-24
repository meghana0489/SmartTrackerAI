import React, { useState } from 'react'
import { Plus, Trash2, X } from 'lucide-react'
import api, { extractErrorMessage } from '../api/client'
import { useToast } from '../context/ToastContext'

const PRESET_COLORS = [
  '#8B5CF6', '#3B82F6', '#06B6D4', '#10B981', '#22C55E',
  '#F59E0B', '#F97316', '#EF4444', '#EC4899', '#64748B',
]

export default function CategoryManagerModal({ open, onClose, categories = [], onChanged }) {
  const { showToast } = useToast()
  const [name, setName] = useState('')
  const [type, setType] = useState('expense')
  const [color, setColor] = useState('#8B5CF6')
  const [saving, setSaving] = useState(false)
  const [activeTab, setActiveTab] = useState('expense')

  if (!open) return null

  const filtered = categories.filter((c) => c.type === activeTab)

  const handleAdd = async (e) => {
    e.preventDefault()
    if (!name.trim()) return
    setSaving(true)
    try {
      await api.post('/categories/', { name: name.trim(), type, color })
      setName('')
      setActiveTab(type)
      showToast('Category created.', 'success')
      onChanged()
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not create category.'), 'error')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (cat) => {
    try {
      await api.delete(`/categories/${cat.id}/`)
      showToast(`Deleted "${cat.name}".`, 'success')
      onChanged()
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not delete category.'), 'error')
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" style={{ maxWidth: 580 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3>Manage Categories</h3>
            <p className="page-subtitle">Add or remove income & expense categories</p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleAdd} style={{ marginBottom: 20, paddingBottom: 18, borderBottom: '1px solid var(--glass-border)' }}>
          <div className="form-row" style={{ marginBottom: 10 }}>
            <input
              className="form-input"
              placeholder="New category name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <select
              className="form-select"
              value={type}
              onChange={(e) => setType(e.target.value)}
            >
              <option value="expense">Expense Category</option>
              <option value="income">Income Category</option>
            </select>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {PRESET_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: '50%',
                    background: c,
                    border: color === c ? '2px solid #fff' : '2px solid transparent',
                    cursor: 'pointer',
                  }}
                />
              ))}
            </div>
            <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
              <Plus size={14} /> Add Category
            </button>
          </div>
        </form>

        <div className="type-toggle" style={{ marginBottom: 14 }}>
          <button
            type="button"
            className={activeTab === 'expense' ? 'active expense' : ''}
            onClick={() => setActiveTab('expense')}
          >
            Expenses ({categories.filter((c) => c.type === 'expense').length})
          </button>
          <button
            type="button"
            className={activeTab === 'income' ? 'active income' : ''}
            onClick={() => setActiveTab('income')}
          >
            Income ({categories.filter((c) => c.type === 'income').length})
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 280, overflowY: 'auto' }}>
          {filtered.map((c) => (
            <div
              key={c.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 14px',
                borderRadius: 12,
                background: 'rgba(15, 23, 42, 0.7)',
                border: '1px solid var(--glass-border)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span className="cat-dot" style={{ background: c.color, width: 11, height: 11 }} />
                <span style={{ fontWeight: 500, fontSize: '0.9rem' }}>{c.name}</span>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  {c.transaction_count || 0} tx
                </span>
              </div>
              <button
                type="button"
                className="icon-btn danger"
                style={{ width: 30, height: 30 }}
                onClick={() => handleDelete(c)}
                title="Delete category"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

