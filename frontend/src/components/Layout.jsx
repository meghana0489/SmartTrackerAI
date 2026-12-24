import React, { useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowLeftRight,
  Bot,
  LayoutDashboard,
  LogOut,
  Menu,
  PiggyBank,
  ScanLine,
  Settings,
  Sparkles,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'

const NAV_GROUPS = [
  {
    label: 'Overview',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/transactions', label: 'Transactions', icon: ArrowLeftRight },
      { to: '/budgets', label: 'Budget Planner', icon: PiggyBank },
    ],
  },
  {
    label: 'AI Intelligence',
    items: [
      { to: '/ai-assistant', label: 'AI Assistant', icon: Bot },
      { to: '/insights', label: 'Spending Analysis', icon: Sparkles },
      { to: '/predictions', label: 'Expense Forecast', icon: TrendingUp },
      { to: '/receipt-scanner', label: 'Receipt Scanner', icon: ScanLine },
    ],
  },
  {
    label: 'Account',
    items: [{ to: '/settings', label: 'Settings', icon: Settings }],
  },
]

const PAGE_META = {
  '/dashboard': {
    title: 'Financial Overview',
    subtitle: 'Live summary of your income, expenses, savings, and trends',
  },
  '/transactions': {
    title: 'Transactions',
    subtitle: 'Track, search, filter, and categorize every income & expense',
  },
  '/budgets': {
    title: 'AI Budget Planner',
    subtitle: 'Set monthly limits, monitor utilization, and apply smart targets',
  },
  '/ai-assistant': {
    title: 'AI Financial Assistant',
    subtitle: 'Ask Gemini anything about your real spending records',
  },
  '/insights': {
    title: 'AI Spending Analysis',
    subtitle: 'Anomaly detection, high-expense drivers, and monthly summaries',
  },
  '/predictions': {
    title: 'Expense Prediction',
    subtitle: 'Statistical forecasting based on your historical spending',
  },
  '/receipt-scanner': {
    title: 'AI Receipt Scanner',
    subtitle: 'Extract merchant, date, total & line items from receipt photos',
  },
  '/settings': {
    title: 'Account Settings',
    subtitle: 'Manage profile, currency preference, categories & security',
  },
}

export default function Layout({ children }) {
  const { user, logout, currency } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const meta = PAGE_META[location.pathname] || {
    title: 'SmartSpend AI',
    subtitle: 'Intelligent Personal Finance Assistant',
  }

  const handleLogout = async () => {
    await logout()
    navigate('/login')
  }

  return (
    <div className="app-shell">
      <div
        className={`sidebar-backdrop ${sidebarOpen ? 'open' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="brand-row">
          <div className="brand-logo">
            <Wallet size={21} color="#fff" />
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="brand-title">SmartSpend AI</div>
            <div className="brand-sub">Finance Copilot</div>
          </div>
          <button
            className="btn-ghost mobile-menu-btn"
            style={{ padding: 4 }}
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>

        <nav style={{ flex: 1, overflowY: 'auto' }}>
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <div className="nav-section-label">{group.label}</div>
              <div className="nav-list">
                {group.items.map((item) => {
                  const Icon = item.icon
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={() => setSidebarOpen(false)}
                      className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                    >
                      <Icon size={18} />
                      <span>{item.label}</span>
                    </NavLink>
                  )
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="user-pill">
            <div className="avatar-circle">{user?.initials || 'U'}</div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div
                style={{
                  fontSize: '0.84rem',
                  fontWeight: 600,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {user?.full_name}
              </div>
              <div
                style={{
                  fontSize: '0.72rem',
                  color: 'var(--text-muted)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {currency} · {user?.email}
              </div>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="btn btn-secondary"
            style={{ width: '100%', padding: '9px 12px', fontSize: '0.84rem' }}
          >
            <LogOut size={16} />
            Sign Out
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="icon-btn mobile-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={19} />
            </button>
            <div style={{ minWidth: 0 }}>
              <h1 className="page-title">{meta.title}</h1>
              <p className="page-subtitle">{meta.subtitle}</p>
            </div>
          </div>

          <div className="topbar-right">
            <span className="badge badge-purple">{currency}</span>
            <button
              className="btn btn-primary btn-sm"
              onClick={() => navigate('/ai-assistant')}
            >
              <Sparkles size={14} />
              Ask AI
            </button>
          </div>
        </header>

        <main className="content-container">{children}</main>
      </div>
    </div>
  )
}

