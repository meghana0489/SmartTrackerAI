import React, { useEffect, useState } from 'react'
import { FolderCog, Lock, Save, User } from 'lucide-react'
import api, { extractErrorMessage } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { CURRENCIES } from '../utils/format'
import CategoryManagerModal from '../components/CategoryManagerModal'

export default function SettingsPage() {
  const { user, setUser } = useAuth()
  const { showToast } = useToast()

  const [profile, setProfile] = useState({
    full_name: user?.full_name || '',
    preferred_currency: user?.preferred_currency || 'USD',
    monthly_savings_goal: user?.monthly_savings_goal || 0,
  })
  const [savingProfile, setSavingProfile] = useState(false)

  const [pwd, setPwd] = useState({
    current_password: '',
    new_password: '',
    confirm_password: '',
  })
  const [savingPwd, setSavingPwd] = useState(false)

  const [categories, setCategories] = useState([])
  const [catModalOpen, setCatModalOpen] = useState(false)

  const loadCategories = async () => {
    const res = await api.get('/categories/')
    setCategories(res.data || [])
  }

  useEffect(() => {
    loadCategories()
  }, [])

  const handleProfileSave = async (e) => {
    e.preventDefault()
    setSavingProfile(true)
    try {
      const res = await api.patch('/auth/me/', {
        full_name: profile.full_name.trim(),
        preferred_currency: profile.preferred_currency,
        monthly_savings_goal: Number(profile.monthly_savings_goal || 0),
      })
      setUser(res.data)
      showToast('Profile settings saved.', 'success')
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to update profile.'), 'error')
    } finally {
      setSavingProfile(false)
    }
  }

  const handlePasswordChange = async (e) => {
    e.preventDefault()
    setSavingPwd(true)
    try {
      await api.post('/auth/change-password/', pwd)
      setPwd({ current_password: '', new_password: '', confirm_password: '' })
      showToast('Password changed successfully.', 'success')
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not change password.'), 'error')
    } finally {
      setSavingPwd(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      <div className="grid-2">
        <div className="glass-card card-pad">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
            <User size={19} color="#a78bfa" />
            <h3 className="section-title">Profile & Preferences</h3>
          </div>
          <form onSubmit={handleProfileSave} style={{ display: 'flex', flexDirection: 'column', gap: 15 }}>
            <div className="form-group">
              <label className="form-label">Email</label>
              <input className="form-input" value={user?.email || ''} disabled style={{ opacity: 0.65 }} />
            </div>
            <div className="form-group">
              <label className="form-label">Full Name</label>
              <input
                className="form-input"
                value={profile.full_name}
                onChange={(e) => setProfile({ ...profile, full_name: e.target.value })}
                required
              />
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Preferred Currency</label>
                <select
                  className="form-select"
                  value={profile.preferred_currency}
                  onChange={(e) => setProfile({ ...profile, preferred_currency: e.target.value })}
                >
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>{c.label}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Monthly Savings Goal</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="form-input tabular"
                  value={profile.monthly_savings_goal}
                  onChange={(e) => setProfile({ ...profile, monthly_savings_goal: e.target.value })}
                />
              </div>
            </div>
            <button type="submit" className="btn btn-primary" disabled={savingProfile} style={{ alignSelf: 'flex-start' }}>
              <Save size={15} /> {savingProfile ? 'Saving…' : 'Save Preferences'}
            </button>
          </form>
        </div>

        <div className="glass-card card-pad">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
            <Lock size={19} color="#38bdf8" />
            <h3 className="section-title">Change Password</h3>
          </div>
          <form onSubmit={handlePasswordChange} style={{ display: 'flex', flexDirection: 'column', gap: 15 }}>
            <div className="form-group">
              <label className="form-label">Current Password</label>
              <input
                type="password"
                className="form-input"
                value={pwd.current_password}
                onChange={(e) => setPwd({ ...pwd, current_password: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">New Password</label>
              <input
                type="password"
                className="form-input"
                value={pwd.new_password}
                onChange={(e) => setPwd({ ...pwd, new_password: e.target.value })}
                minLength={6}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Confirm New Password</label>
              <input
                type="password"
                className="form-input"
                value={pwd.confirm_password}
                onChange={(e) => setPwd({ ...pwd, confirm_password: e.target.value })}
                minLength={6}
                required
              />
            </div>
            <button type="submit" className="btn btn-secondary" disabled={savingPwd} style={{ alignSelf: 'flex-start' }}>
              <Lock size={15} /> {savingPwd ? 'Updating…' : 'Update Password'}
            </button>
          </form>
        </div>
      </div>

      <div className="glass-card card-pad">
        <div className="section-header" style={{ marginBottom: 0 }}>
          <div>
            <h3 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <FolderCog size={19} color="#a78bfa" />
              Categories ({categories.length})
            </h3>
            <p className="section-sub">Customize your income and expense categories</p>
          </div>
          <button className="btn btn-primary btn-sm" onClick={() => setCatModalOpen(true)}>
            Manage Categories
          </button>
        </div>
      </div>

      <CategoryManagerModal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        categories={categories}
        onChanged={loadCategories}
      />
    </div>
  )
}

