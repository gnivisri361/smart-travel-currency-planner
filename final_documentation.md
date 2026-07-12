# Final Project Documentation: Smart Travel Currency Planner

This document serves as the complete project documentation for the **Smart Travel Currency Planner** application. It details the system architecture, database schema, operational modules, validation results, deployment summary, user manuals, and future enhancements.

---

## 1. Project Overview

The **Smart Travel Currency Planner** is a full-stack web application designed to help travelers manage travel budgets and track expenses across multiple foreign currencies. By providing live currency conversion rates, statistical exchange rate forecasting, customizable threshold notifications, and automated report exports, the platform eliminates the complexity of cross-border financial planning.

### Core Objectives Achieved:
1. **Multi-Currency Planning:** Travelers can set overall budgets in their home currency and log individual expenses in any foreign currency.
2. **Automatic Exchange Conversion:** Conversion calculations are resolved in real-time, mapping expenses instantly to both the destination and home currencies.
3. **Smart rate forecasting:** Employs linear trend regression and moving averages on past data to forecast target rates over the next 7 days.
4. **Data Portability:** Allows instant data exports to CSV and browser-based PDF printing.
5. **Administration:** Built-in admin dashboard for system metrics and user account controls.

---

## 2. System Architecture

The application is built on a **Three-Tier Architecture**:
1. **Presentation Layer (Frontend):** Responsive Single Page Application (SPA) designed using HTML5, modern CSS3 (featuring glassmorphism, glowing gradients, responsive layouts), and Vanilla Javascript (ES6 modules). Data visualizations are custom-rendered using HTML5 Canvas APIs.
2. **Application Layer (Backend):** Built with Node.js and Express.js. It features modular controllers, route handlers, verification middleware (JWT), and services for exchange fetching and trend forecasting.
3. **Data Layer (Storage & Cache):** Employs an SQLite relational database for local storage, combined with a daily rates cache service to prevent public API rate-limit overruns.

---

## 3. Database Design (SQLite)

The database schema utilizes relational constraints to connect users, travel plans, budget parameters, transactions, and alert triggers:

```sql
-- 1. Users Profile
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  home_currency TEXT DEFAULT 'USD',
  role TEXT DEFAULT 'user',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 2. Travel Trips
CREATE TABLE IF NOT EXISTS trips (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  destination_currency TEXT NOT NULL,
  total_budget REAL NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

-- 3. Category Budgets
CREATE TABLE IF NOT EXISTS category_budgets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  trip_id INTEGER NOT NULL,
  category TEXT NOT NULL,
  allocated_amount REAL NOT NULL,
  FOREIGN KEY (trip_id) REFERENCES trips (id) ON DELETE CASCADE,
  UNIQUE(trip_id, category)
);

-- 4. Expenses Transactions
CREATE TABLE IF NOT EXISTS expenses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  trip_id INTEGER NOT NULL,
  category TEXT NOT NULL,
  amount REAL NOT NULL,
  currency TEXT NOT NULL,
  converted_home_amount REAL NOT NULL,
  converted_trip_amount REAL NOT NULL,
  date TEXT NOT NULL,
  payment_method TEXT NOT NULL,
  notes TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (trip_id) REFERENCES trips (id) ON DELETE CASCADE
);

-- 5. Rate Watch Trigger Alerts
CREATE TABLE IF NOT EXISTS rate_alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  base_currency TEXT NOT NULL,
  target_currency TEXT NOT NULL,
  target_rate REAL NOT NULL,
  condition TEXT CHECK(condition IN ('above', 'below')),
  is_triggered INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

-- 6. Historical Rates Cache
CREATE TABLE IF NOT EXISTS historical_rates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  base_currency TEXT NOT NULL,
  target_currency TEXT NOT NULL,
  rate REAL NOT NULL,
  date TEXT NOT NULL,
  UNIQUE(base_currency, target_currency, date)
);
```

---

## 4. Module Description & Implementation Details

* **User Authentication:** Enforces secure registrations. Passwords are encrypted using `bcryptjs` and session queries are authorized via JSON Web Tokens (JWT) carried in headers.
* **Travel Budgeting:** Creates trips, handles date bounds validations, and manages category allocation caps.
* **Expense Logging:** Automatically retrieves conversion values based on exchange rates and checks if limits are exceeded, triggering budget alert notifications.
* **Exchange Rate Forecast:** Analyzes 30 days of historical rates from database cache using linear trend slope regression:
  $$\hat{Y}_t = \beta_0 + \beta_1 t$$
  Plots data on custom canvas graphs and generates advice.
* **Rate Alerts:** Active monitoring system checking live index rates against custom thresholds.
* **Admin Dashboard:** Aggregates user registrations, active budgets, transaction counts, and handles role configurations.

---

## 5. Testing & Validation Results

Testing validated 100% database schema mapping, Bcrypt authentication verification, dynamic conversion math, and forecasting functionality:
* **Automated suite:** Implemented in [test_run.js](file:///c:/Users/Raji/Desktop/travel_planner/server/test_run.js).
* **Race Condition Resolution:** Implemented a `dbReady` Promise in [db.js](file:///c:/Users/Raji/Desktop/travel_planner/server/db.js) resolving startup synchronization issues, ensuring zero database-missing exceptions.

---

## 6. Deployment Summary

The codebase is optimized for production. A database backup script [backup.js](file:///c:/Users/Raji/Desktop/travel_planner/server/backup.js) is set up with auto-rotation (retains 7 latest backups).
* **VPS Deployments:** PM2 Node Process Manager controls the backend process, proxied behind an Nginx server handling Let's Encrypt SSL certificates.
* **PaaS Deployments:** Configured using persistent storage volumes to preserve the SQLite database.

---

## 7. User Manual

### Step 1: Signup & Login
* Visit the application url. Toggle to "Create Account" if you are a new user. Specify an email, password, and default base currency.
* To check the Admin Panel, sign in using the default administrator credentials:
  * **Email:** `admin@travelplanner.com`
  * **Password:** `admin123`

### Step 2: Planning a Trip
* Click **+ New Trip** on the main dashboard.
* Fill in: Trip Name, Start Date, End Date, Destination Currency, and overall Trip Budget limit.
* Input category allocation caps (Food, Accommodation, etc.) and save.

### Step 3: Logging Expenses & Exporting reports
* Click on your trip to open details.
* Fill in the expense amount, transaction currency, category, date, and payment method. The **Live Conversion Preview** calculates values immediately as you type.
* Click **Download PDF Report** to launch a print-friendly summary, or **Export to CSV** to download a spreadsheet.

### Step 4: Trend Forecasting
* Go to the **Rates & Predictor** tab.
* Select target currencies to inspect historical rate movements and view the next 7 days forecast advisory indicators.

---

## 8. Conclusion

The Smart Travel Currency Planner provides a solid, secure, and intuitive platform for multi-currency travel budget planning. 

### Key Achievements:
* Delivered a premium, mobile-responsive glassmorphic interface.
* Implemented reliable currency conversion logic and short-term forecasting.
* Optimized database operations with an automated backup system.
* Resolved database table initialization race conditions.

---

## 9. Future Enhancements

1. **AI-Powered Travel Recommendations:** Analyze past travel spending to recommend budget adjustments for new destinations.
2. **Multi-Language Support (i18n):** Support localization for international users.
3. **Offline Currency Conversion:** Save the latest exchange rates in the client’s browser cache (localStorage) to allow offline conversions.
4. **Booking Platform Integrations:** Connect with flight and hotel booking portals to sync budgets and bookings automatically.
5. **Personalized Spending Insights:** Provide visual breakdowns highlighting areas where travelers are overspending.
6. **Advanced Rate Forecasting:** Utilize neural-net statistical algorithms (e.g. LSTM models) to improve forecasting accuracy.
7. **Mobile Application Support:** Implement hybrid mobile applications (React Native/Ionic) for app stores.
8. **Cloud-Based Synchronizations:** Sync sqlite database snapshots securely to cloud storage (Google Drive / AWS S3).
