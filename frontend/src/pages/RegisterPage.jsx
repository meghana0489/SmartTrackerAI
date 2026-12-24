import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, PiggyBank, ScanLine, Sparkles, Wallet } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { extractErrorMessage } from '../api/client'
import { CURRENCIES } from '../utils/format'
import { useToast } from '../context/ToastContext'

export default function RegisterPage() {
  const { register } = useAuth()
  const { showToast } = useToast()
  const navigate = useNavigate()
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    preferred_currency: 'USD',
    password: '',
    confirm_password: '',
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (form.password !== form.confirm_password) {
      setError('Passwords do not match.')
      return
    }
    setLoading(true)
    try {
      await register({
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        preferred_currency: form.preferred_currency,
        password: form.password,
        confirm_password: form.confirm_password,
      })
      showToast('Account created! Welcome to SmartSpend AI.', 'success')
      navigate('/dashboard')
    } catch (err) {
      setError(extractErrorMessage(err, 'Registration failed. Please check your details.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-split">
        <div className="auth-hero">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 40 }}>
              <div className="brand-logo" style={{ width: 44, height: 44 }}>
                <Wallet size={23} color="#fff" />
              </div>
              <div>
                <div className="brand-title" style={{ fontSize: '1.25rem' }}>
                  SmartSpend AI
                </div>
                <div className="brand-sub">Intelligent Personal Finance</div>
              </div>
            </div>

            <h1 style={{ fontSize: '2.05rem', lineHeight: 1.2, marginBottom: 16 }}>
              Start building smarter{' '}
              <span
                style={{
                  background: 'linear-gradient(90deg, #a78bfa, #38bdf8)',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                }}
              >
                financial habits.
              </span>
            </h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', lineHeight: 1.6, marginBottom: 34 }}>
              Your account starts with pre-configured categories so you can track expenses, set budgets, and unlock AI insights in seconds.
            </p>

            <div className="auth-feature">
              <div className="auth-feature-icon"><ScanLine size={18} /></div>
              <div>
                <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>AI Receipt Scanner</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  Upload receipts and let Gemini extract items & totals.
                </div>
              </div>
            </div>
            <div className="auth-feature">
              <div className="auth-feature-icon"><PiggyBank size={18} /></div>
              <div>
                <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>Smart Budget Planner</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  Get personalized monthly limits and overspend alerts.
                </div>
              </div>
            </div>
            <div className="auth-feature">
              <div className="auth-feature-icon"><Sparkles size={18} /></div>
              <div>
                <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>Anomaly & Savings Insights</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  Spot unusual spending spikes automatically.
                </div>
              </div>
            </div>
          </div>

          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            Encrypted passwords · JWT Session Security
          </div>
        </div>

        <div className="auth-form-panel">
          <div style={{ marginBottom: 24 }}>
            <h2 style={{ fontSize: '1.65rem', marginBottom: 6 }}>Create account</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
              Set up your personal finance workspace in under a minute.
            </p>
          </div>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="form-group">
              <label className="form-label">Full name</label>
              <input
                className="form-input"
                placeholder="Alex Morgan"
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                required
              />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Email address</label>
                <input
                  type="email"
                  className="form-input"
                  placeholder="you@example.com"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Currency</label>
                <select
                  className="form-select"
                  value={form.preferred_currency}
                  onChange={(e) => setForm({ ...form, preferred_currency: e.target.value })}
                >
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Password</label>
                <input
                  type="password"
                  className="form-input"
                  placeholder="Min 6 characters"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  required
                  minLength={6}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Confirm password</label>
                <input
                  type="password"
                  className="form-input"
                  placeholder="Repeat password"
                  value={form.confirm_password}
                  onChange={(e) => setForm({ ...form, confirm_password: e.target.value })}
                  required
                  minLength={6}
                />
              </div>
            </div>

            {error && (
              <div className="info-banner rose" style={{ marginBottom: 0, padding: '10px 14px' }}>
                {error}
              </div>
            )}

            <button type="submit" className="btn btn-primary" disabled={loading} style={{ padding: 12, marginTop: 6 }}>
              {loading ? 'Creating account…' : 'Create Account'}
              {!loading && <ArrowRight size={16} />}
            </button>
          </form>

          <p style={{ marginTop: 22, textAlign: 'center', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
            Already have an account?{' '}
            <Link to="/login" style={{ color: '#a78bfa', fontWeight: 600 }}>
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}

