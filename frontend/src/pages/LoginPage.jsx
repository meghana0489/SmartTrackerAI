import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Bot, Eye, EyeOff, ShieldCheck, TrendingUp, Wallet } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { extractErrorMessage } from '../api/client'
import { useToast } from '../context/ToastContext'

export default function LoginPage() {
  const { login } = useAuth()
  const { showToast } = useToast()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPwd, setShowPwd] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login(email.trim(), password)
      showToast('Welcome back to SmartSpend AI!', 'success')
      navigate('/dashboard')
    } catch (err) {
      setError(extractErrorMessage(err, 'Invalid email or password.'))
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

            <h1 style={{ fontSize: '2.1rem', lineHeight: 1.2, marginBottom: 16 }}>
              Master your money with{' '}
              <span
                style={{
                  background: 'linear-gradient(90deg, #a78bfa, #38bdf8)',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                }}
              >
                real AI clarity.
              </span>
            </h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.96rem', lineHeight: 1.6, marginBottom: 34 }}>
              Track transactions, scan receipts, forecast upcoming expenses, and chat with a Gemini-powered assistant grounded in your live financial records.
            </p>

            <div className="auth-feature">
              <div className="auth-feature-icon"><Bot size={18} /></div>
              <div>
                <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>Gemini Financial Copilot</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  Ask natural questions about your spending habits and savings.
                </div>
              </div>
            </div>
            <div className="auth-feature">
              <div className="auth-feature-icon"><TrendingUp size={18} /></div>
              <div>
                <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>Statistical Expense Forecasting</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  Visualize actual vs. predicted spending and expected savings.
                </div>
              </div>
            </div>
            <div className="auth-feature">
              <div className="auth-feature-icon"><ShieldCheck size={18} /></div>
              <div>
                <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>Private, User-Isolated Data</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  Secured with JWT authentication and server-side AI keys.
                </div>
              </div>
            </div>
          </div>

          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            SmartSpend AI · Powered by Django, React & Google Gemini
          </div>
        </div>

        <div className="auth-form-panel">
          <div style={{ marginBottom: 28 }}>
            <h2 style={{ fontSize: '1.65rem', marginBottom: 6 }}>Sign in</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
              Enter your credentials to access your financial workspace.
            </p>
          </div>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="form-group">
              <label className="form-label">Email address</label>
              <input
                type="email"
                className="form-input"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Password</label>
              <div style={{ position: 'relative' }}>
                <input
                  type={showPwd ? 'text' : 'password'}
                  className="form-input"
                  style={{ paddingRight: 42 }}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  style={{
                    position: 'absolute',
                    right: 10,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                    display: 'flex',
                  }}
                  aria-label="Toggle password visibility"
                >
                  {showPwd ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {error && (
              <div className="info-banner rose" style={{ marginBottom: 0, padding: '10px 14px' }}>
                {error}
              </div>
            )}

            <button type="submit" className="btn btn-primary" disabled={loading} style={{ padding: 12, marginTop: 6 }}>
              {loading ? 'Signing in…' : 'Sign In'}
              {!loading && <ArrowRight size={16} />}
            </button>
          </form>

          <p style={{ marginTop: 24, textAlign: 'center', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
            New to SmartSpend AI?{' '}
            <Link to="/register" style={{ color: '#a78bfa', fontWeight: 600 }}>
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}

