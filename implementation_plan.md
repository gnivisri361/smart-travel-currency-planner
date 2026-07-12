# Implementation Plan: Phase 3 - Development & Implementation

This document outlines the detailed development and file-creation plan to implement the full-stack **Smart Travel Currency Planner** application.

---

## Proposed Changes

We will construct the backend and frontend modularly. 

### Core Project Configuration

#### [NEW] [package.json](file:///c:/Users/Raji/Desktop/travel_planner/package.json)
Initialize standard Node.js server dependencies:
- `express`: Core REST framework
- `sqlite3`: Local SQL database driver
- `bcryptjs`: Password hashing
- `jsonwebtoken`: Authentication session tokens
- `cors`: Cross-Origin Resource Sharing
- `dotenv`: Config settings management
- `nodemon` (dev-dependency): Auto-restart server on changes

#### [NEW] [.env](file:///c:/Users/Raji/Desktop/travel_planner/.env)
Store configuration values like JWT secret, server port, and mock API keys.

---

### Backend Service (Node.js & SQLite)

#### [NEW] [db.js](file:///c:/Users/Raji/Desktop/travel_planner/server/db.js)
- Establish SQLite connection (`travel_planner.db`).
- Execute initialization SQL to create tables: `users`, `trips`, `category_budgets`, `expenses`, `rate_alerts`, `historical_rates`.
- Enable foreign key constraints in SQLite.

#### [NEW] [rateService.js](file:///c:/Users/Raji/Desktop/travel_planner/server/services/rateService.js)
- Integrate a public exchange rate API fetcher (e.g., `https://open.er-api.com/v6/latest/USD` or similar free endpoint) with automated daily/hourly file caching.
- Seed a reliable fallback mock currency matrix in case the network is offline.

#### [NEW] [predictService.js](file:///c:/Users/Raji/Desktop/travel_planner/server/services/predictService.js)
- Implement predictive trend formulas (linear regression and moving averages) on historical rate data.
- Output high-level advice advice flags (e.g., "Favorable - exchange rates are at a 30-day high").

#### [NEW] [api.js](file:///c:/Users/Raji/Desktop/travel_planner/server/routes/api.js)
- Map HTTP routes to respective controllers.
- Implement token authorization middleware (`verifyToken`).
- Define endpoints for:
  - User registering, login, base currency updates.
  - CRUD for trips and category allocations.
  - CRUD for expenses (automatically applying conversion math).
  - Exchange rate watchlist & prediction forecasts.
  - Alert trigger configurations.
  - Admin reports & user management analytics.

#### [NEW] [server.js](file:///c:/Users/Raji/Desktop/travel_planner/server/server.js)
- Bind Express routers, initialize CORS, enable JSON parsing.
- Serve `public/` as static assets for the client app.
- Initialize database startup routine.

---

### Frontend client (HTML, CSS & JS)

#### [NEW] [index.html](file:///c:/Users/Raji/Desktop/travel_planner/public/index.html)
- Single-Page-App dashboard structure.
- Navigation links, view sections (Auth, Dashboard, Trip Details, Currency Monitor, Admin panel).
- Standard Canvas placeholders for dashboard progress bars and charts.

#### [NEW] [style.css](file:///c:/Users/Raji/Desktop/travel_planner/public/css/style.css)
- Custom CSS design styling: modern dark-theme with neon highlights.
- Glassmorphic card layouts, responsive flexboxes/grids.
- Micro-animations for buttons, loading indicators, and page transitions.

#### [NEW] [app.js](file:///c:/Users/Raji/Desktop/travel_planner/public/js/app.js)
- Client-side navigation routing.
- State store (active user, selected trip, list of conversions).
- Fetch wrappers to communicate with `/api/*` endpoints.
- Event listeners for budgets creation, expense logging, and rate settings.
- Render dynamic graphs (Canvas charts showing category budget spreads and forecast trends).

---

## Verification Plan

### Automated Tests
- Create a test utility script `server/test_run.js` to verify database schemas, basic auth, and API health checks.
- Launch command: `node server/test_run.js`.

### Manual Verification
- Start the server on `http://localhost:3000` via `npm run dev` or `node server/server.js`.
- Access UI, register a test traveler, configure a trip to Japan (USD $\rightarrow$ JPY), log local expenses, check if conversions populate, and verify the administrative analytics panel.
