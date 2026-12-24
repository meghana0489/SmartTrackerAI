import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import api from '../api/client'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  const clearSession = useCallback(() => {
    localStorage.removeItem('smartspend_access')
    localStorage.removeItem('smartspend_refresh')
    setUser(null)
  }, [])

  const fetchMe = useCallback(async () => {
    const token = localStorage.getItem('smartspend_access')
    if (!token) {
      setLoading(false)
      return
    }
    try {
      const res = await api.get('/auth/me/')
      setUser(res.data)
    } catch {
      clearSession()
    } finally {
      setLoading(false)
    }
  }, [clearSession])

  useEffect(() => {
    fetchMe()
    const onForceLogout = () => clearSession()
    window.addEventListener('smartspend:logout', onForceLogout)
    return () => window.removeEventListener('smartspend:logout', onForceLogout)
  }, [fetchMe, clearSession])

  const login = async (email, password) => {
    const res = await api.post('/auth/login/', { email, password })
    localStorage.setItem('smartspend_access', res.data.access)
    localStorage.setItem('smartspend_refresh', res.data.refresh)
    setUser(res.data.user)
    return res.data.user
  }

  const register = async (payload) => {
    const res = await api.post('/auth/register/', payload)
    localStorage.setItem('smartspend_access', res.data.access)
    localStorage.setItem('smartspend_refresh', res.data.refresh)
    setUser(res.data.user)
    return res.data.user
  }

  const logout = async () => {
    const refresh = localStorage.getItem('smartspend_refresh')
    try {
      await api.post('/auth/logout/', { refresh })
    } catch {
      // ignore network error on logout
    } finally {
      clearSession()
    }
  }

  const refreshUser = async () => {
    const res = await api.get('/auth/me/')
    setUser(res.data)
    return res.data
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        loading,
        isAuthenticated: Boolean(user),
        currency: user?.preferred_currency || 'USD',
        login,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}

