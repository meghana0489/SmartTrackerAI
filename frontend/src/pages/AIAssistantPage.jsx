import React, { useEffect, useRef, useState } from 'react'
import { AlertCircle, Bot, Send, Sparkles, Trash2 } from 'lucide-react'
import api, { extractErrorMessage } from '../api/client'
import { useToast } from '../context/ToastContext'

const SUGGESTED_PROMPTS = [
  'How much did I spend this month?',
  'Where am I spending the most?',
  'Analyze my spending habits.',
  'How can I save more money?',
  'Compare this month with last month.',
  'Suggest a monthly budget based on my history.',
]

export default function AIAssistantPage() {
  const { showToast } = useToast()
  const [messages, setMessages] = useState([])
  const [geminiConfigured, setGeminiConfigured] = useState(true)
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [loading, setLoading] = useState(true)
  const bottomRef = useRef(null)

  useEffect(() => {
    const loadHistory = async () => {
      try {
        const res = await api.get('/ai/chat/history/')
        setMessages(res.data.messages || [])
        setGeminiConfigured(Boolean(res.data.gemini_configured))
      } catch (err) {
        showToast(extractErrorMessage(err, 'Failed to load chat history.'), 'error')
      } finally {
        setLoading(false)
      }
    }
    loadHistory()
  }, [showToast])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, sending])

  const sendMessage = async (textToSend) => {
    const text = (textToSend ?? input).trim()
    if (!text || sending) return
    setInput('')
    setSending(true)

    const tempId = `temp-${Date.now()}`
    setMessages((prev) => [...prev, { id: tempId, role: 'user', content: text }])

    try {
      const res = await api.post('/ai/chat/ask/', { message: text })
      setGeminiConfigured(true)
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== tempId),
        res.data.user_message,
        res.data.assistant_message,
      ])
    } catch (err) {
      const detail = extractErrorMessage(err, 'Could not reach Gemini AI.')
      const code = err?.response?.data?.code
      if (code === 'GEMINI_NOT_CONFIGURED') {
        setGeminiConfigured(false)
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: `⚠️ ${detail}`,
        },
      ])
      showToast(detail, 'error', 5000)
    } finally {
      setSending(false)
    }
  }

  const clearHistory = async () => {
    try {
      await api.delete('/ai/chat/history/')
      setMessages([])
      showToast('Chat history cleared.', 'success')
    } catch {
      showToast('Failed to clear history.', 'error')
    }
  }

  return (
    <div>
      {!geminiConfigured && (
        <div className="info-banner warning">
          <AlertCircle size={19} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Gemini API Key Not Configured:</strong> Add your <code>GEMINI_API_KEY</code> to{' '}
            <code>backend/.env</code> and restart the Django server to enable live Gemini chat responses.
            Your API key stays strictly on the backend and is never exposed to the browser.
          </div>
        </div>
      )}

      <div className="chat-layout">
        <div className="glass-card chat-box">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '15px 22px',
              borderBottom: '1px solid var(--glass-border)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
              <div className="brand-logo" style={{ width: 38, height: 38 }}>
                <Bot size={19} color="#fff" />
              </div>
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.96rem' }}>SmartSpend Gemini Copilot</div>
                <div style={{ fontSize: '0.75rem', color: geminiConfigured ? '#34d399' : '#fbbf24' }}>
                  {geminiConfigured
                    ? '● Connected to live database context'
                    : '● Waiting for GEMINI_API_KEY in backend/.env'}
                </div>
              </div>
            </div>
            {messages.length > 0 && (
              <button className="btn btn-secondary btn-sm" onClick={clearHistory}>
                <Trash2 size={14} /> Clear
              </button>
            )}
          </div>

          <div className="chat-messages">
            {loading ? (
              <div className="loading-screen" style={{ minHeight: 200 }}>
                <div className="spinner" />
              </div>
            ) : messages.length === 0 ? (
              <div className="empty-state" style={{ margin: 'auto' }}>
                <div className="empty-state-icon"><Sparkles size={26} /></div>
                <h3 style={{ marginBottom: 8 }}>Ask anything about your finances</h3>
                <p style={{ fontSize: '0.88rem', maxWidth: 420, margin: '0 auto' }}>
                  SmartSpend AI analyzes your real income, expenses, budgets, and historical trends from MySQL to give personalized answers.
                </p>
              </div>
            ) : (
              messages.map((m) => (
                <div key={m.id} className={`chat-bubble ${m.role}`}>
                  {m.content}
                </div>
              ))
            )}
            {sending && (
              <div className="chat-bubble assistant" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div className="spinner" style={{ width: 16, height: 16 }} />
                <span>Analyzing your financial records with Gemini…</span>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <form
            className="chat-input-bar"
            onSubmit={(e) => {
              e.preventDefault()
              sendMessage()
            }}
          >
            <input
              className="form-input"
              placeholder="Ask about your spending, top categories, savings tips…"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={sending}
            />
            <button type="submit" className="btn btn-primary" disabled={sending || !input.trim()}>
              <Send size={16} />
              Send
            </button>
          </form>
        </div>

        <div className="glass-card card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 12, height: 'fit-content' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sparkles size={17} color="#a78bfa" />
            <h3 style={{ fontSize: '0.96rem' }}>Quick Questions</h3>
          </div>
          <p style={{ fontSize: '0.79rem', color: 'var(--text-secondary)' }}>
            Click a prompt to query your actual account records:
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {SUGGESTED_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                className="prompt-chip"
                onClick={() => sendMessage(q)}
                disabled={sending}
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

