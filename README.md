# Smart Travel Currency Planner 🌐✈️

A premium, responsive full-stack web application designed for international travelers, business professionals, and digital nomads to plan budgets and track expenses across multiple foreign currencies. The application features live exchange rate integrations, linear-regression exchange rate forecasting, automated budget limit alerts, administrative dashboards, and data portability exports.

---

## 📁 Folder Structure

```
travel_planner/
├── backups/                 # Database backup history logs (automatically rotated)
├── public/                  # Frontend Single Page Application (SPA)
│   ├── css/
│   │   └── style.css        # Premium dark-mode glassmorphic CSS styling
│   ├── js/
│   │   └── app.js           # Client state, router, API integrations, Canvas graphs
│   └── index.html           # Main markup layouts and modal structures
├── server/                  # Backend REST API Server (Node/Express)
│   ├── routes/
│   │   └── api.js           # Auth routes, trips CRUD, rate predictions, admin metrics
│   ├── services/
│   │   ├── predictService.js# 7-day rate regression trends calculator
│   │   └── rateService.js   # Live exchange rates fetcher, caching, and rate seeder
│   ├── backup.js            # Automated database backups utility script
│   ├── db.js                # Database connection, schemas, and promise wrappers
│   ├── server.js            # Express server configuration and static asset routes
│   └── test_run.js          # Integration test runner suite
├── .env.example             # Configuration variables blueprint
├── .gitignore               # Ignored version control patterns
├── final_documentation.md   # Project analysis overview reports
├── package.json             # NPM dependencies manifest
└── README.md                # General manual
```

---

## 🛠️ Technology Stack

* **Frontend:** HTML5, Vanilla CSS3 (custom CSS variables, glassmorphic card designs, animations), JavaScript ES6 (client-side routers, Canvas API rendering, PDF/CSV exporters).
* **Backend:** Node.js, Express.js.
* **Database:** SQLite (local persistent relational database).
* **Libraries:** `bcryptjs` (password encryption), `jsonwebtoken` (JWT sessions validation).

---

## 🚀 Installation & Local Setup

### Prerequisites
* Install **Node.js** (v18.0.0 or higher).

### Steps
1. **Clone the repository:**
   ```bash
   git clone <your-repository-url>
   cd travel_planner
   ```
2. **Install node packages:**
   ```bash
   npm install
   ```
3. **Configure Environment Variables:**
   Create a `.env` file in the project root based on `.env.example`:
   ```properties
   PORT=3000
   JWT_SECRET=specify_a_secure_token_secret_here
   DATABASE_FILE=travel_planner.db
   EXCHANGE_RATE_API_URL=https://open.er-api.com/v6/latest/USD
   ```
4. **Seed database rates:**
   Running tests automatically seeds 30 days of mock rates so forecasting maps display graphs immediately:
   ```bash
   node server/test_run.js
   ```
5. **Start server locally:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000` to interact with the application.

---

## 💡 Usage Guide

### User Journey
1. **Create Account:** Register a new profile by specifying an email, password, and home currency.
2. **Log In:** Log in. Access the admin dashboard using the default administrator credentials:
   * **Email:** `admin@travelplanner.com`
   * **Password:** `admin123`
3. **Plan a Trip:** Click **+ New Trip**. Input name, start/end dates, target destination currency, and budget limit. Set optional category caps.
4. **Log Transactions:** Select your trip. Input expense details. The conversion math converts amount to home/destination indexes instantly as you type.
5. **View Predictions:** Open **Rates & Predictor**. Select target currencies to inspect linear regression line charts for the next 7 days.
6. **Export Data:** Download CSV sheets or open a print dialogue layout to save PDF files.

---

## 🌐 Production Deployment Instructions

### Deploying the Backend on Render
1. Create a new **Web Service** on Render connected to your GitHub repository.
2. Set Environment parameters:
   * Build Command: `npm install`
   * Start Command: `node server/server.js`
3. **CRITICAL:** SQLite requires persistent files. Create a persistent disk volume on Render (e.g. Mount path: `/data`).
4. Update the environment variables in Render:
   * Set `DATABASE_FILE=/data/travel_planner.db`
   * Set `JWT_SECRET=your_production_secret`

---

## 🔧 Troubleshooting Guide

### 1. Missing Database Tables / SQL Errors
* **Symptom:** API endpoints return 500 errors with `no such table` warnings.
* **Resolution:** Ensure the database connection has finished configuring tables before running queries. The database is equipped with a `dbReady` Promise wrapper that other services depend on to prevent synchronization races.

### 2. Predictions Chart Is Empty
* **Symptom:** The Canvas forecast trends render no coordinate plots.
* **Resolution:** The forecasting model needs historical rate records. Run `node server/test_run.js` to seed the database cache with 30 days of historical USD/JPY rates.

### 3. API Quota Overrun Issues
* **Symptom:** Live currency queries trigger fallback values.
* **Resolution:** The currency service caches third-party API data for 1 hour in memory. Check the admin console's API Telemetry widget to verify remaining API calls limits.
