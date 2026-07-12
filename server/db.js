const sqlite3 = require('sqlite3').verbose();
const path = require('path');
require('dotenv').config();

const dbPath = path.resolve(__dirname, '..', process.env.DATABASE_FILE || 'travel_planner.db');
let resolveReady;
const dbReady = new Promise((resolve) => {
  resolveReady = resolve;
});

const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Error opening database:', err.message);
  } else {
    console.log('Connected to SQLite database at:', dbPath);
    db.run('PRAGMA foreign_keys = ON;', (err) => {
      if (err) console.error('Failed to enable foreign keys pragma:', err.message);
    });
    initializeDatabase().then(() => {
      resolveReady();
    });
  }
});

// Helper wrapper functions using Promises
const dbRun = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve(this);
    });
  });
};

const dbAll = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
};

const dbGet = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
};

async function initializeDatabase() {
  try {
    // 1. Users Table
    await dbRun(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        home_currency TEXT DEFAULT 'USD',
        role TEXT DEFAULT 'user',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Add default admin user if not exists
    const adminEmail = 'admin@travelplanner.com';
    const adminCheck = await dbGet('SELECT * FROM users WHERE email = ?', [adminEmail]);
    if (!adminCheck) {
      const bcrypt = require('bcryptjs');
      const hash = await bcrypt.hash('admin123', 10);
      await dbRun('INSERT INTO users (email, password_hash, home_currency, role) VALUES (?, ?, ?, ?)', [
        adminEmail, hash, 'USD', 'admin'
      ]);
      console.log('Admin account initialized: admin@travelplanner.com / admin123');
    }

    // 2. Trips Table
    await dbRun(`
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
      )
    `);

    // 3. Category Budgets Table
    await dbRun(`
      CREATE TABLE IF NOT EXISTS category_budgets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        trip_id INTEGER NOT NULL,
        category TEXT NOT NULL,
        allocated_amount REAL NOT NULL,
        FOREIGN KEY (trip_id) REFERENCES trips (id) ON DELETE CASCADE,
        UNIQUE(trip_id, category)
      )
    `);

    // 4. Expenses Table
    await dbRun(`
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
      )
    `);

    // 5. Rate Alerts Table
    await dbRun(`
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
      )
    `);

    // 6. Historical Rates Cache Table
    await dbRun(`
      CREATE TABLE IF NOT EXISTS historical_rates (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        base_currency TEXT NOT NULL,
        target_currency TEXT NOT NULL,
        rate REAL NOT NULL,
        date TEXT NOT NULL,
        UNIQUE(base_currency, target_currency, date)
      )
    `);

    console.log('Database tables successfully initialized.');
  } catch (error) {
    console.error('Error during database table initialization:', error);
  }
}

module.exports = {
  db,
  dbRun,
  dbAll,
  dbGet,
  dbReady
};
