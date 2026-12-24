import React, { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Plus,
  ScanLine,
  Trash2,
  UploadCloud,
} from 'lucide-react'
import api, { extractErrorMessage } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { formatCurrency, PAYMENT_METHODS, todayISO } from '../utils/format'

export default function ReceiptScannerPage() {
  const { currency } = useAuth()
  const { showToast } = useToast()
  const fileRef = useRef(null)

  const [geminiConfigured, setGeminiConfigured] = useState(true)
  const [categories, setCategories] = useState([])
  const [history, setHistory] = useState([])
  const [scanning, setScanning] = useState(false)
  const [saving, setSaving] = useState(false)
  const [previewUrl, setPreviewUrl] = useState(null)
  const [activeScan, setActiveScan] = useState(null)
  const [form, setForm] = useState({
    merchant_name: '',
    purchase_date: todayISO(),
    total_amount: '',
    category: '',
    payment_method: 'card',
    description: '',
    items: [],
  })

  const loadInitial = async () => {
    try {
      const [scansRes, catsRes] = await Promise.all([
        api.get('/ai/receipts/'),
        api.get('/categories/', { params: { type: 'expense' } }),
      ])
      setGeminiConfigured(Boolean(scansRes.data.gemini_configured))
      setHistory(scansRes.data.scans || [])
      setCategories(catsRes.data || [])
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load receipt scanner.'), 'error')
    }
  }

  useEffect(() => {
    loadInitial()
  }, [])

  const populateFormFromScan = (scan) => {
    setActiveScan(scan)
    setPreviewUrl(scan.image || null)
    setForm({
      merchant_name: scan.merchant_name || '',
      purchase_date: scan.purchase_date || todayISO(),
      total_amount: scan.total_amount ?? '',
      category: scan.suggested_category || '',
      payment_method: 'card',
      description: scan.raw_notes || '',
      items: Array.isArray(scan.items) ? scan.items : [],
    })
  }

  const handleFileUpload = async (file) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      showToast('Please select a valid image file (PNG, JPG, WEBP).', 'error')
      return
    }
    setPreviewUrl(URL.createObjectURL(file))
    setScanning(true)
    const fd = new FormData()
    fd.append('image', file)
    try {
      const res = await api.post('/ai/receipts/', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      populateFormFromScan(res.data)
      showToast('Receipt analyzed! Please verify details before saving.', 'success')
      loadInitial()
    } catch (err) {
      const code = err?.response?.data?.code
      if (code === 'GEMINI_NOT_CONFIGURED') setGeminiConfigured(false)
      showToast(extractErrorMessage(err, 'Receipt scan failed.'), 'error', 5000)
    } finally {
      setScanning(false)
    }
  }

  const updateItem = (idx, field, val) => {
    setForm((prev) => {
      const next = [...prev.items]
      next[idx] = { ...next[idx], [field]: val }
      return { ...prev, items: next }
    })
  }

  const removeItem = (idx) => {
    setForm((prev) => ({ ...prev, items: prev.items.filter((_, i) => i !== idx) }))
  }

  const addItem = () => {
    setForm((prev) => ({
      ...prev,
      items: [...prev.items, { name: '', quantity: 1, price: 0 }],
    }))
  }

  const handleConfirmSave = async (e) => {
    e.preventDefault()
    if (!activeScan) return
    setSaving(true)
    try {
      await api.post(`/ai/receipts/${activeScan.id}/confirm/`, {
        merchant_name: form.merchant_name,
        purchase_date: form.purchase_date,
        total_amount: form.total_amount,
        category: form.category || null,
        payment_method: form.payment_method,
        description: form.description,
        items: form.items,
      })
      showToast('Receipt saved as an expense transaction!', 'success')
      setActiveScan(null)
      setPreviewUrl(null)
      loadInitial()
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to save transaction.'), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      {!geminiConfigured && (
        <div className="info-banner warning">
          <AlertCircle size={19} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Gemini Vision Required:</strong> Add a valid <code>GEMINI_API_KEY</code> in{' '}
            <code>backend/.env</code> and restart the backend server to extract merchant names, dates, totals, and line items automatically.
          </div>
        </div>
      )}

      <div className="grid-2">
        {/* Upload Area */}
        <div className="glass-card card-pad">
          <div className="section-header">
            <div>
              <h3 className="section-title">Upload Receipt Image</h3>
              <p className="section-sub">JPG, PNG, or WEBP up to 10 MB</p>
            </div>
          </div>

          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={(e) => handleFileUpload(e.target.files?.[0])}
          />

          <div
            className="dropzone"
            onClick={() => !scanning && fileRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              handleFileUpload(e.dataTransfer.files?.[0])
            }}
          >
            {scanning ? (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
                <div className="spinner lg" />
                <strong>Scanning receipt with Gemini Vision…</strong>
                <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                  Extracting merchant, date, total & line items
                </span>
              </div>
            ) : (
              <>
                <div className="empty-state-icon" style={{ marginBottom: 10 }}>
                  <UploadCloud size={26} />
                </div>
                <div style={{ fontWeight: 600, marginBottom: 6 }}>
                  Click to upload or drag & drop a receipt
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  AI extracts details so you can verify before saving
                </div>
              </>
            )}
          </div>

          {previewUrl && (
            <div style={{ marginTop: 18 }}>
              <div className="form-label" style={{ marginBottom: 8 }}>Receipt Preview</div>
              <img
                src={previewUrl}
                alt="Uploaded receipt"
                style={{
                  width: '100%',
                  maxHeight: 340,
                  objectFit: 'contain',
                  borderRadius: 14,
                  background: '#050914',
                  border: '1px solid var(--glass-border)',
                }}
              />
            </div>
          )}
        </div>

        {/* Verification Form */}
        <div className="glass-card card-pad">
          <div className="section-header">
            <div>
              <h3 className="section-title">Verify Extracted Details</h3>
              <p className="section-sub">Review and edit before saving as an expense</p>
            </div>
            {activeScan && (
              <span className={`badge ${activeScan.status === 'saved' ? 'badge-income' : 'badge-warning'}`}>
                {activeScan.status === 'saved' ? 'Saved' : 'Pending Review'}
              </span>
            )}
          </div>

          {!activeScan ? (
            <div className="empty-state" style={{ padding: '60px 18px' }}>
              <div className="empty-state-icon"><ScanLine size={26} /></div>
              <p style={{ fontSize: '0.88rem' }}>
                Upload a receipt on the left (or select a pending scan below) to inspect and confirm extracted fields.
              </p>
            </div>
          ) : (
            <form onSubmit={handleConfirmSave} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="form-group">
                <label className="form-label">Merchant Name *</label>
                <input
                  className="form-input"
                  value={form.merchant_name}
                  onChange={(e) => setForm({ ...form, merchant_name: e.target.value })}
                  required
                />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Total Amount *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    className="form-input tabular"
                    value={form.total_amount}
                    onChange={(e) => setForm({ ...form, total_amount: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Purchase Date *</label>
                  <input
                    type="date"
                    className="form-input"
                    value={form.purchase_date}
                    onChange={(e) => setForm({ ...form, purchase_date: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">
                    Category {activeScan.suggested_category_name ? `(AI: ${activeScan.suggested_category_name})` : ''}
                  </label>
                  <select
                    className="form-select"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                  >
                    <option value="">Uncategorized</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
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
                      <option key={pm.value} value={pm.value}>{pm.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Extracted Line Items */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <label className="form-label">Extracted Items ({form.items.length})</label>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={addItem}>
                    <Plus size={13} /> Add Item
                  </button>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 190, overflowY: 'auto' }}>
                  {form.items.map((item, idx) => (
                    <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1fr 64px 86px 32px', gap: 6, alignItems: 'center' }}>
                      <input
                        className="form-input"
                        style={{ padding: '7px 10px', fontSize: '0.82rem' }}
                        placeholder="Item name"
                        value={item.name || ''}
                        onChange={(e) => updateItem(idx, 'name', e.target.value)}
                      />
                      <input
                        type="number"
                        className="form-input tabular"
                        style={{ padding: '7px 8px', fontSize: '0.82rem' }}
                        placeholder="Qty"
                        value={item.quantity ?? 1}
                        onChange={(e) => updateItem(idx, 'quantity', Number(e.target.value))}
                      />
                      <input
                        type="number"
                        step="0.01"
                        className="form-input tabular"
                        style={{ padding: '7px 8px', fontSize: '0.82rem' }}
                        placeholder="Price"
                        value={item.price ?? 0}
                        onChange={(e) => updateItem(idx, 'price', Number(e.target.value))}
                      />
                      <button type="button" className="icon-btn danger" style={{ width: 30, height: 30 }} onClick={() => removeItem(idx)}>
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Notes</label>
                <textarea
                  rows={2}
                  className="form-textarea"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>

              <button
                type="submit"
                className="btn btn-primary"
                disabled={saving || activeScan.status === 'saved'}
              >
                <CheckCircle2 size={16} />
                {activeScan.status === 'saved'
                  ? 'Already Saved as Transaction'
                  : saving
                  ? 'Saving…'
                  : 'Verify & Save Transaction'}
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Scan History */}
      {history.length > 0 && (
        <div className="glass-card card-pad" style={{ marginTop: 22 }}>
          <h3 className="section-title" style={{ marginBottom: 14 }}>Recent Receipt Scans</h3>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Merchant</th>
                  <th>Date</th>
                  <th>Suggested Category</th>
                  <th style={{ textAlign: 'right' }}>Total</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {history.map((s) => (
                  <tr key={s.id}>
                    <td><strong>{s.merchant_name || 'Unknown Merchant'}</strong></td>
                    <td style={{ color: 'var(--text-secondary)' }}>{s.purchase_date || '—'}</td>
                    <td>{s.suggested_category_name || '—'}</td>
                    <td className="tabular" style={{ textAlign: 'right' }}>
                      {s.total_amount ? formatCurrency(s.total_amount, s.currency || currency) : '—'}
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          s.status === 'saved'
                            ? 'badge-income'
                            : s.status === 'failed'
                            ? 'badge-expense'
                            : 'badge-warning'
                        }`}
                      >
                        {s.status}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => populateFormFromScan(s)}
                      >
                        {s.status === 'saved' ? 'View' : 'Review'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

