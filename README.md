# SmartSpend AI — Intelligent Personal Finance Assistant

A full-stack AI-powered personal finance application built with **React + Vite**, **Django REST Framework**, **MySQL**, and **Google Gemini API**.

---

## Architecture Overview

```
SmartTrackerAI/
├── backend/                     # Django 6 + DRF + SimpleJWT + PyMySQL + google-genai
│   ├── smartspend_backend/      # Project settings, URLs, WSGI/ASGI
│   ├── accounts/                # Email-based Auth, JWT login/register/logout, Profile
│   ├── transactions/            # Categories, Transactions CRUD, search/filter, CSV & demo seeder
│   ├── budgets/                 # Monthly category & overall budgets, alerts, utilization
│   ├── ai_assistant/            # Gemini Chatbot, Spending Analysis, Budget Recs, Receipt Scanner
│   ├── reports/                 # Dashboard KPIs, trends, breakdown, statistical forecasting
│   ├── .env.example
│   └── requirements.txt
└── frontend/                    # React 18 + Vite + React Router + Axios + Recharts + Lucide
    └── src/
        ├── api/client.js        # Axios + JWT bearer header & automatic token refresh
        ├── context/             # AuthContext & ToastContext
        ├── components/          # Layout, ProtectedRoute, StatCard, Transaction/Budget/Category Modals
        ├── pages/               # Dashboard, Transactions, Budgets, AI Assistant, Insights, Predictions, Receipt Scanner, Settings, Login, Register
        └── index.css            # Dark navy glassmorphism fintech design system
```

---

## Quick Setup

### 1. Create MySQL Database

Log in to your local MySQL 8.0 server and create the database:

```sql
CREATE DATABASE smartspend_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

### 2. Configure Backend Environment

Copy `backend/.env.example` to `backend/.env` and update your credentials:

```env
SECRET_KEY=replace-with-a-strong-random-secret-key
DEBUG=True
DB_ENGINE=mysql
DB_NAME=smartspend_db
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_HOST=127.0.0.1
DB_PORT=3306

GEMINI_API_KEY=your_google_gemini_api_key
GEMINI_MODEL=gemini-3.5-flash-lite
```

> **Security:** Keep `GEMINI_API_KEY` strictly in `backend/.env`. Never expose it in frontend code or commit `.env` to git.

### 3. Run Migrations & Start Backend

```powershell
cd backend
.\venv\Scripts\python.exe manage.py migrate
.\venv\Scripts\python.exe manage.py runserver 8000
```

*(Optional)* Seed realistic multi-month sample transactions & budgets into MySQL for testing charts, anomalies, and forecasting:

```powershell
.\venv\Scripts\python.exe manage.py seed_demo_data --email demo@smartspend.ai --password Demo@12345 --months 6
```

### 4. Start Frontend (Vite Dev Server)

```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

Open **http://localhost:5173** in your browser. Vite proxies `/api` and `/media` automatically to `http://127.0.0.1:8000`.

---

## Key REST API Endpoints

| Module | Endpoint | Purpose |
| --- | --- | --- |
| Auth | `POST /api/auth/register/` | Create user & seed default categories |
| Auth | `POST /api/auth/login/` | Obtain JWT access & refresh tokens |
| Auth | `POST /api/auth/logout/` | Blacklist refresh token |
| Auth | `POST /api/auth/token/refresh/` | Refresh JWT access token |
| Auth | `GET/PATCH /api/auth/me/` | Read or update user profile & currency |
| Auth | `POST /api/auth/change-password/` | Change account password |
| Categories | `GET/POST/DELETE /api/categories/` | Manage income & expense categories |
| Transactions | `GET/POST/PUT/DELETE /api/transactions/` | Full CRUD with search, filters, sorting, pagination |
| Budgets | `GET /api/budgets/overview/` | Utilization, status & overspend alerts |
| Budgets | `POST /api/budgets/apply_recommendations/` | Apply AI budget limits in bulk |
| Reports | `GET /api/reports/dashboard/` | Real DB KPIs & recent activity |
| Reports | `GET /api/reports/monthly-trends/` | Income vs. expense & savings history |
| Reports | `GET /api/reports/category-breakdown/` | Category share & totals |
| Reports | `GET /api/reports/expense-prediction/` | Blended statistical forecast (WMA + OLS trend) |
| Reports | `GET /api/reports/export-csv/` | Download filtered transactions as CSV |
| AI | `GET/DELETE /api/ai/chat/history/` | Conversation history management |
| AI | `POST /api/ai/chat/ask/` | Gemini Q&A grounded in live user DB records |
| AI | `GET /api/ai/spending-analysis/` | Anomaly detection, cost drivers & AI summary |
| AI | `GET /api/ai/budget-recommendations/` | Data-driven personalized budget caps |
| AI | `GET/POST /api/ai/receipts/` | Upload & extract receipt details via Gemini Vision |
| AI | `POST /api/ai/receipts/<id>/confirm/` | Verify & save scanned receipt as transaction |

---

## Notes on Expense Forecasting

The forecasting engine (`backend/reports/forecasting.py`) uses a **blended statistical model**:
- **60% Recency-Weighted Moving Average**
- **40% Ordinary Least Squares (OLS) Linear Trend**
- Current month projection blends daily run-rate pacing with the statistical baseline.
- Uncertainty bounds (`±1 residual standard deviation`) and `R²` goodness-of-fit are reported.
- All predicted numbers are clearly labeled as statistical **estimates** in the UI and API.

