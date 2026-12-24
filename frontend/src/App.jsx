import React from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import { ToastProvider } from './context/ToastContext'
import ProtectedRoute from './components/ProtectedRoute'
import Layout from './components/Layout'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import DashboardPage from './pages/DashboardPage'
import TransactionsPage from './pages/TransactionsPage'
import BudgetsPage from './pages/BudgetsPage'
import AIAssistantPage from './pages/AIAssistantPage'
import InsightsPage from './pages/InsightsPage'
import PredictionsPage from './pages/PredictionsPage'
import ReceiptScannerPage from './pages/ReceiptScannerPage'
import SettingsPage from './pages/SettingsPage'

function ProtectedPage({ children }) {
  return (
    <ProtectedRoute>
      <Layout>{children}</Layout>
    </ProtectedRoute>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />

            <Route path="/dashboard" element={<ProtectedPage><DashboardPage /></ProtectedPage>} />
            <Route path="/transactions" element={<ProtectedPage><TransactionsPage /></ProtectedPage>} />
            <Route path="/budgets" element={<ProtectedPage><BudgetsPage /></ProtectedPage>} />
            <Route path="/ai-assistant" element={<ProtectedPage><AIAssistantPage /></ProtectedPage>} />
            <Route path="/insights" element={<ProtectedPage><InsightsPage /></ProtectedPage>} />
            <Route path="/predictions" element={<ProtectedPage><PredictionsPage /></ProtectedPage>} />
            <Route path="/receipt-scanner" element={<ProtectedPage><ReceiptScannerPage /></ProtectedPage>} />
            <Route path="/settings" element={<ProtectedPage><SettingsPage /></ProtectedPage>} />

            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  )
}

