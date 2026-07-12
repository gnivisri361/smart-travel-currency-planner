# System Design Document: Smart Travel Currency Planner

This document serves as the architectural blueprint and technical specification for the **Smart Travel Currency Planner** system.

---

## 1. System Architecture

The application is structured around a classic **Three-Tier Architecture** style, designed for local deployments using modern web patterns.

```mermaid
graph TD
    subgraph Presentation Layer (Frontend SPA)
        UI[HTML5 / CSS3 / JavaScript SPA]
        ChartJS[ChartJS / Data Visualizer]
    end

    subgraph Application Layer (Express API Server)
        API[Express.js router]
        AuthCtrl[AuthController]
        TripCtrl[TripController]
        ExpCtrl[ExpenseController]
        RateCtrl[RateController]
        AlertCtrl[AlertController]
        AdminCtrl[AdminController]
        
        RateSvc[RateService]
        PredictSvc[PredictService]
    end

    subgraph Data Layer (Storage & Services)
        DB[(SQLite File DB)]
        ExtAPI[External Exchange Rate API]
    end

    UI -->|HTTPS Request / REST API| API
    API --> AuthCtrl
    API --> TripCtrl
    API --> ExpCtrl
    API --> RateCtrl
    API --> AlertCtrl
    API --> AdminCtrl
    
    RateCtrl --> RateSvc
    RateCtrl --> PredictSvc
    AlertCtrl --> RateSvc

    TripCtrl --> DB
    ExpCtrl --> DB
    AuthCtrl --> DB
    AlertCtrl --> DB
    
    RateSvc -->|HTTP Cache Fetch| ExtAPI
    RateSvc -->|Cache Store| DB
```

---

## 2. Use Case Diagram

The diagram below details how the primary user roles interact with the system boundaries.

```mermaid
left_to_right_design
actor User as "Traveler (End User)"
actor Admin as "System Admin"
actor API as "External Rates Provider"

rectangle "Smart Travel Currency Planner" {
    usecase UC1 as "Register & Login"
    usecase UC2 as "Manage Currency Profile"
    usecase UC3 as "Create Trip & Categories Budget"
    usecase UC4 as "Log & Auto-Convert Expenses"
    usecase UC5 as "View Live Rates & Watchlist"
    usecase UC6 as "Get Rate Predictions"
    usecase UC7 as "Configure Alerts"
    usecase UC8 as "Export Expense Reports (PDF/CSV)"
    usecase UC9 as "Monitor API & Usage Analytics"
    usecase UC10 as "Manage User Accounts"
}

User --> UC1
User --> UC2
User --> UC3
User --> UC4
User --> UC5
User --> UC6
User --> UC7
User --> UC8

Admin --> UC9
Admin --> UC10

API --> UC5
API --> UC6
```

---

## 3. Entity Relationship (ER) Diagram

The system employs a relational database structure with constraints enforcing data integrity across user records, trips, budgets, expenses, and system notifications.

```mermaid
erDiagram
    USERS ||--o{ TRIPS : "plans"
    USERS ||--o{ RATE_ALERTS : "configures"
    TRIPS ||--o{ CATEGORY_BUDGETS : "allocates"
    TRIPS ||--o{ EXPENSES : "contains"

    USERS {
        integer id PK
        string email UNIQUE
        string password_hash
        string home_currency "e.g. USD"
        datetime created_at
    }

    TRIPS {
        integer id PK
        integer user_id FK
        string name
        string start_date
        string end_date
        string destination_currency "e.g. EUR"
        real total_budget
        datetime created_at
    }

    CATEGORY_BUDGETS {
        integer id PK
        integer trip_id FK
        string category "e.g. Food, Transport"
        real allocated_amount
    }

    EXPENSES {
        integer id PK
        integer trip_id FK
        string category
        real amount
        string currency "e.g. JPY"
        real converted_home_amount
        real converted_trip_amount
        string date
        string payment_method "e.g. Cash, Card"
        string notes
        datetime created_at
    }

    RATE_ALERTS {
        integer id PK
        integer user_id FK
        string base_currency
        string target_currency
        real target_rate
        string condition "e.g. above, below"
        integer is_triggered "0 or 1"
        datetime created_at
    }

    HISTORICAL_RATES {
        integer id PK
        string base_currency
        string target_currency
        real rate
        string date
    }
```

---

## 4. User Flow Diagram

The diagram below traces the typical user journey, from page entry to dashboard management and reporting.

```mermaid
graph TD
    Start[User Visits App] --> IsLoggedIn{Logged In?}
    IsLoggedIn -->|No| LoginRegister[Login / Registration Page]
    LoginRegister --> LoginSuccess[Authenticate User]
    LoginSuccess --> Dashboard[Dashboard Home]
    IsLoggedIn -->|Yes| Dashboard
    
    Dashboard --> SelectAction{Action?}
    SelectAction -->|Manage Profile| ProfilePage[Profile Settings]
    ProfilePage -->|Save Prefs| Dashboard
    
    SelectAction -->|Convert Currency| QuickConvert[Quick Rate Converter]
    
    SelectAction -->|Trips Planning| TripList[Trips Dashboard]
    TripList -->|Create Trip| NewTrip[Trip Config Form]
    NewTrip -->|Set Budget/Categories| TripDetails[Trip Details View]
    
    TripList -->|View Existing| TripDetails
    
    TripDetails --> TripAction{Action?}
    TripAction -->|Add Expense| LogExpense[Expense Entry Form]
    LogExpense -->|Auto-Convert & Store| TripDetails
    TripAction -->|Predict Rates| ForecastView[Rate Trend Prediction]
    TripAction -->|Configure Alert| SetAlert[Alerts Config Form]
    TripAction -->|Export Data| DownloadReport[Export PDF/CSV]
    
    DownloadReport --> TripDetails
```

---

## 5. UI Layout & Visual Wireframes

### User Interface Concept
The application will feature a premium glassmorphic UI layout with dark/light themes. The interface is optimized to work beautifully on mobile viewports as well as large dashboard monitors.

#### 📱 Main Dashboard Layout Mockup
![Main Dashboard Mockup](dashboard_ui_mockup_1783847407343.png)

#### ⚙️ Admin Dashboard Layout Mockup
![Admin Dashboard Mockup](admin_analytics_mockup_1783847422668.png)

---

## 6. Detailed Module Design

### 1. User Authentication and Profile Management
* **Core Functions:** Registration, JWT authentication, session handling, home currency configuration.
* **Logic flow:** Email/password received $\rightarrow$ Password hashed with bcrypt $\rightarrow$ Saved to DB. Login returns a JWT containing `userId` and `email` for client requests.

### 2. Currency Conversion Module
* **Core Functions:** Instant cross-rate calculations.
* **Logic flow:** Accepts `fromCurrency`, `toCurrency`, and `amount` $\rightarrow$ Fetches rates relative to standard base $\rightarrow$ Returns converted amount:
  $$\text{Converted Amount} = \text{Amount} \times \frac{\text{Rate}_{\text{to}}}{\text{Rate}_{\text{from}}}$$

### 3. Exchange Rate Monitoring Module
* **Core Functions:** Live currency index page, customized currency watchlist, historical price charts (Canvas-based).
* **Logic flow:** Periodically fetches rates via the rates service. Caches responses to prevent exceeding third-party API rate limits.

### 4. Travel Budget Planning Module
* **Core Functions:** Create/Edit trips, designate total budgets, set category allocation caps.
* **Logic flow:** Enforces start/end date validations and checks that cumulative category allocations do not exceed the main trip budget cap.

### 5. Expense Tracking and Categorization Module
* **Core Functions:** Multi-currency expense logger, payment method indicator, auto-conversion.
* **Logic flow:** Logs expense in local currency $\rightarrow$ Converts amount to Home Currency and Destination Currency (based on transaction date) $\rightarrow$ Updates corresponding budget utilization levels.

### 6. Exchange Rate Prediction Module
* **Core Functions:** Visual rate forecasting (next 7 to 14 days), indicator signaling whether users should buy now or wait.
* **Logic flow:** Employs a linear trend regression combined with 30-day moving average calculation:
  $$\hat{Y}_t = \beta_0 + \beta_1 t$$
  Where $\beta_1$ determines if the rate is trending upward or downward, which is then mapped to simple qualitative indicators.

### 7. Budget & Exchange Rate Alerts Module
* **Core Functions:** Budget utilization alerts (50%, 80%, 100%), exchange rate watch triggers.
* **Logic flow:** A background check verifies actual spends against trip budgets and current rates against active rate alerts. If conditions are met, database states update and triggers are flagged.

### 8. Report Generation Module
* **Core Functions:** CSV exporter, PDF summarization.
* **Logic flow:** Aggregates expenses by categories and creates formatted layouts containing cost tables, metadata summary, and breakdown charts.

### 9. Admin Analytics Module
* **Core Functions:** User list view, account lock/unlock, system performance, API call graphs.
* **Logic flow:** Accesses admin-only telemetry data stored in user logs and request caching tables.
