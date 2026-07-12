const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { dbRun, dbAll, dbGet } = require('../db');
const { getExchangeRates } = require('../services/rateService');
const { forecastRates } = require('../services/predictService');

const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_key_for_jwt_auth_12345';

// ==========================================
// 🛡️ AUTHENTICATION MIDDLEWARE
// ==========================================
function verifyToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Access denied. Token missing.' });
  }

  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) {
      return res.status(403).json({ error: 'Invalid or expired token.' });
    }
    req.user = decoded;
    next();
  });
}

function verifyAdmin(req, res, next) {
  if (req.user && req.user.role === 'admin') {
    next();
  } else {
    res.status(403).json({ error: 'Access denied. Administrators only.' });
  }
}

// ==========================================
// 🔑 USER AUTH & PROFILE ROUTE HANDLERS
// ==========================================

router.post('/auth/register', async (req, res) => {
  try {
    const { email, password, home_currency } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ error: 'Invalid email format.' });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    }

    // Check if user exists
    const existingUser = await dbGet('SELECT * FROM users WHERE email = ?', [email.toLowerCase()]);
    if (existingUser) {
      return res.status(409).json({ error: 'Email is already registered.' });
    }

    // Hash password and save
    const hash = await bcrypt.hash(password, 10);
    const homeCurr = (home_currency || 'USD').toUpperCase();

    const result = await dbRun(
      'INSERT INTO users (email, password_hash, home_currency) VALUES (?, ?, ?)',
      [email.toLowerCase(), hash, homeCurr]
    );

    res.status(201).json({ message: 'User registered successfully.', userId: result.lastID });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Server registration error.' });
  }
});

router.post('/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = await dbGet('SELECT * FROM users WHERE email = ?', [email.toLowerCase()]);
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    // Create JWT Token
    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({
      message: 'Login successful.',
      token,
      user: {
        id: user.id,
        email: user.email,
        home_currency: user.home_currency,
        role: user.role
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Server authentication error.' });
  }
});

router.get('/user/profile', verifyToken, async (req, res) => {
  try {
    const user = await dbGet('SELECT id, email, home_currency, role, created_at FROM users WHERE id = ?', [req.user.id]);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    res.json(user);
  } catch (error) {
    res.status(500).json({ error: 'Database fetch error.' });
  }
});

router.put('/user/profile', verifyToken, async (req, res) => {
  try {
    const { home_currency } = req.body;
    if (!home_currency || home_currency.length !== 3) {
      return res.status(400).json({ error: 'Invalid currency code format.' });
    }

    await dbRun('UPDATE users SET home_currency = ? WHERE id = ?', [home_currency.toUpperCase(), req.user.id]);
    res.json({ message: 'Profile updated successfully.', home_currency: home_currency.toUpperCase() });
  } catch (error) {
    res.status(500).json({ error: 'Database update error.' });
  }
});

// ==========================================
// ✈️ TRAVEL TRIPS & BUDGET CONTROLLERS
// ==========================================

router.get('/trips', verifyToken, async (req, res) => {
  try {
    // Fetch user trips
    const trips = await dbAll(
      `SELECT t.*, 
       (SELECT SUM(converted_home_amount) FROM expenses WHERE trip_id = t.id) as spent_home,
       (SELECT SUM(converted_trip_amount) FROM expenses WHERE trip_id = t.id) as spent_trip
       FROM trips t WHERE t.user_id = ? ORDER BY t.start_date DESC`,
      [req.user.id]
    );

    res.json(trips.map(t => ({
      ...t,
      spent_home: t.spent_home || 0,
      spent_trip: t.spent_trip || 0
    })));
  } catch (error) {
    res.status(500).json({ error: 'Database trip query error.' });
  }
});

router.post('/trips', verifyToken, async (req, res) => {
  try {
    const { name, start_date, end_date, destination_currency, total_budget, categories } = req.body;

    if (!name || !start_date || !end_date || !destination_currency || total_budget === undefined) {
      return res.status(400).json({ error: 'Missing required trip parameters.' });
    }

    if (total_budget <= 0) {
      return res.status(400).json({ error: 'Total budget must be a positive number.' });
    }

    const tripResult = await dbRun(
      'INSERT INTO trips (user_id, name, start_date, end_date, destination_currency, total_budget) VALUES (?, ?, ?, ?, ?, ?)',
      [req.user.id, name, start_date, end_date, destination_currency.toUpperCase(), total_budget]
    );

    const tripId = tripResult.lastID;

    // Insert category allocations if specified
    if (categories && Array.isArray(categories)) {
      for (const cat of categories) {
        if (cat.category && cat.allocated_amount > 0) {
          await dbRun(
            'INSERT OR REPLACE INTO category_budgets (trip_id, category, allocated_amount) VALUES (?, ?, ?)',
            [tripId, cat.category, cat.allocated_amount]
          );
        }
      }
    }

    res.status(201).json({ message: 'Trip planned successfully.', tripId });
  } catch (error) {
    console.error('Trip creation error:', error);
    res.status(500).json({ error: 'Trip creation query failed.' });
  }
});

router.get('/trips/:id', verifyToken, async (req, res) => {
  try {
    const trip = await dbGet('SELECT * FROM trips WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    if (!trip) {
      return res.status(404).json({ error: 'Trip not found.' });
    }

    const categoryBudgets = await dbAll('SELECT category, allocated_amount FROM category_budgets WHERE trip_id = ?', [trip.id]);
    const expenses = await dbAll('SELECT * FROM expenses WHERE trip_id = ? ORDER BY date DESC', [trip.id]);
    
    // Add cumulative budget consumption summaries
    const spentHome = expenses.reduce((acc, curr) => acc + curr.converted_home_amount, 0);
    const spentTrip = expenses.reduce((acc, curr) => acc + curr.converted_trip_amount, 0);

    res.json({
      ...trip,
      spent_home: spentHome,
      spent_trip: spentTrip,
      categories: categoryBudgets,
      expenses
    });
  } catch (error) {
    res.status(500).json({ error: 'Trip detail fetch error.' });
  }
});

router.delete('/trips/:id', verifyToken, async (req, res) => {
  try {
    const result = await dbRun('DELETE FROM trips WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Trip not found or unauthorized.' });
    }
    res.json({ message: 'Trip and all its dependencies deleted successfully.' });
  } catch (error) {
    res.status(500).json({ error: 'Trip deletion error.' });
  }
});

// ==========================================
// 💵 EXPENSES CONTROLLERS
// ==========================================

router.get('/trips/:id/expenses', verifyToken, async (req, res) => {
  try {
    const tripCheck = await dbGet('SELECT id FROM trips WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    if (!tripCheck) {
      return res.status(404).json({ error: 'Trip not found or unauthorized.' });
    }

    const expenses = await dbAll('SELECT * FROM expenses WHERE trip_id = ? ORDER BY date DESC', [req.params.id]);
    res.json(expenses);
  } catch (error) {
    res.status(500).json({ error: 'Expenses fetch error.' });
  }
});

router.post('/trips/:id/expenses', verifyToken, async (req, res) => {
  try {
    const tripId = req.params.id;
    const { category, amount, currency, date, payment_method, notes } = req.body;

    if (!category || !amount || !currency || !date || !payment_method) {
      return res.status(400).json({ error: 'Missing mandatory expense details.' });
    }

    if (amount <= 0) {
      return res.status(400).json({ error: 'Expense amount must be positive.' });
    }

    // Fetch user and trip parameters to resolve conversion targets
    const trip = await dbGet('SELECT * FROM trips WHERE id = ? AND user_id = ?', [tripId, req.user.id]);
    if (!trip) {
      return res.status(404).json({ error: 'Trip profile not found.' });
    }

    const user = await dbGet('SELECT home_currency FROM users WHERE id = ?', [req.user.id]);
    const homeCurrency = user.home_currency;
    const tripCurrency = trip.destination_currency;

    // Resolve Conversion Math using Exchange Rates
    const rates = await getExchangeRates(currency.toUpperCase());

    const rateToHome = rates[homeCurrency.toUpperCase()];
    const rateToTrip = rates[tripCurrency.toUpperCase()];

    if (rateToHome === undefined || rateToTrip === undefined) {
      return res.status(400).json({ error: 'Could not resolve conversion for currency.' });
    }

    const convertedHomeAmount = parseFloat((amount * rateToHome).toFixed(4));
    const convertedTripAmount = parseFloat((amount * rateToTrip).toFixed(4));

    // Save transaction
    const expResult = await dbRun(
      `INSERT INTO expenses (trip_id, category, amount, currency, converted_home_amount, converted_trip_amount, date, payment_method, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [tripId, category, amount, currency.toUpperCase(), convertedHomeAmount, convertedTripAmount, date, payment_method, notes || '']
    );

    // Compute notifications trigger
    const updatedExpenses = await dbAll('SELECT converted_home_amount FROM expenses WHERE trip_id = ?', [tripId]);
    const totalSpentHome = updatedExpenses.reduce((acc, cur) => acc + cur.converted_home_amount, 0);

    // Alert calculation checks
    const budgetUtilizationRatio = totalSpentHome / trip.total_budget;
    let alertMessage = null;

    if (budgetUtilizationRatio >= 1.0) {
      alertMessage = `CRITICAL WARNING: Your trip "${trip.name}" has completely exceeded its budget limit! Total Spent: ${totalSpentHome.toFixed(2)} ${homeCurrency} / Limit: ${trip.total_budget.toFixed(2)} ${homeCurrency}`;
    } else if (budgetUtilizationRatio >= 0.8) {
      alertMessage = `WARNING: Your trip "${trip.name}" has utilized over 80% of its budget. Total Spent: ${totalSpentHome.toFixed(2)} ${homeCurrency}.`;
    } else if (budgetUtilizationRatio >= 0.5) {
      alertMessage = `NOTE: Your trip "${trip.name}" has spent over 50% of the allocated budget.`;
    }

    res.status(201).json({
      message: 'Expense logged successfully.',
      expenseId: expResult.lastID,
      conversions: {
        home: convertedHomeAmount,
        trip: convertedTripAmount
      },
      notification: alertMessage
    });
  } catch (error) {
    console.error('Expense logging failed:', error);
    res.status(500).json({ error: 'Expense logging failed database process.' });
  }
});

router.delete('/expenses/:id', verifyToken, async (req, res) => {
  try {
    // Auth validation (ensure expense belongs to this user)
    const expense = await dbGet(
      `SELECT e.id FROM expenses e 
       JOIN trips t ON e.trip_id = t.id 
       WHERE e.id = ? AND t.user_id = ?`,
      [req.params.id, req.user.id]
    );

    if (!expense) {
      return res.status(404).json({ error: 'Expense item not found or access denied.' });
    }

    await dbRun('DELETE FROM expenses WHERE id = ?', [req.params.id]);
    res.json({ message: 'Expense deleted successfully.' });
  } catch (error) {
    res.status(500).json({ error: 'Expense deletion failed.' });
  }
});

// ==========================================
// 📈 LIVE RATES & PREDICTIONS
// ==========================================

router.get('/rates/live', async (req, res) => {
  try {
    const base = req.query.base || 'USD';
    const rates = await getExchangeRates(base.toUpperCase());
    res.json({ base: base.toUpperCase(), date: new Date().toISOString().split('T')[0], rates });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.get('/rates/forecast', async (req, res) => {
  try {
    const base = req.query.base || 'USD';
    const target = req.query.target || 'JPY';
    const forecast = await forecastRates(base.toUpperCase(), target.toUpperCase());
    res.json(forecast);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 🔔 RATE TRIGGER ALERTS CONTROLLERS
// ==========================================

router.get('/alerts', verifyToken, async (req, res) => {
  try {
    // Process active alerts against current rate values
    const alerts = await dbAll('SELECT * FROM rate_alerts WHERE user_id = ? AND is_triggered = 0', [req.user.id]);
    const checkedAlerts = [];

    for (const alert of alerts) {
      try {
        const currentRates = await getExchangeRates(alert.base_currency);
        const liveRate = currentRates[alert.target_currency];
        
        if (liveRate !== undefined) {
          let trigger = false;
          if (alert.condition === 'above' && liveRate >= alert.target_rate) trigger = true;
          if (alert.condition === 'below' && liveRate <= alert.target_rate) trigger = true;

          if (trigger) {
            await dbRun('UPDATE rate_alerts SET is_triggered = 1 WHERE id = ?', [alert.id]);
            alert.is_triggered = 1;
            alert.triggered_message = `ALERT: Exchange rate for ${alert.base_currency} to ${alert.target_currency} has gone ${alert.condition} your target rate of ${alert.target_rate}! Current: ${liveRate}`;
          }
        }
      } catch (err) {
        console.error('Failed to resolve rate for alert:', alert.id, err.message);
      }
      checkedAlerts.push(alert);
    }

    // Return active and newly triggered alerts
    const allUserAlerts = await dbAll('SELECT * FROM rate_alerts WHERE user_id = ? ORDER BY created_at DESC LIMIT 50', [req.user.id]);
    
    // Merge triggered descriptions in responses
    const finalAlerts = allUserAlerts.map(a => {
      const activeMatch = checkedAlerts.find(ca => ca.id === a.id);
      return {
        ...a,
        triggered_message: activeMatch ? activeMatch.triggered_message : (a.is_triggered ? 'Alert triggered previously.' : null)
      };
    });

    res.json(finalAlerts);
  } catch (error) {
    res.status(500).json({ error: 'Alert evaluation database failure.' });
  }
});

router.post('/alerts', verifyToken, async (req, res) => {
  try {
    const { base_currency, target_currency, target_rate, condition } = req.body;

    if (!base_currency || !target_currency || target_rate === undefined || !condition) {
      return res.status(400).json({ error: 'Missing mandatory alert details.' });
    }

    if (target_rate <= 0) {
      return res.status(400).json({ error: 'Target rate threshold must be positive.' });
    }

    if (!['above', 'below'].includes(condition)) {
      return res.status(400).json({ error: 'Condition must be either above or below.' });
    }

    const result = await dbRun(
      `INSERT INTO rate_alerts (user_id, base_currency, target_currency, target_rate, condition)
       VALUES (?, ?, ?, ?, ?)`,
      [req.user.id, base_currency.toUpperCase(), target_currency.toUpperCase(), target_rate, condition]
    );

    res.status(201).json({ message: 'Rate alert configured successfully.', alertId: result.lastID });
  } catch (error) {
    res.status(500).json({ error: 'Alert configuration query failure.' });
  }
});

router.delete('/alerts/:id', verifyToken, async (req, res) => {
  try {
    const result = await dbRun('DELETE FROM rate_alerts WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Alert target not found.' });
    }
    res.json({ message: 'Alert notification threshold removed.' });
  } catch (error) {
    res.status(500).json({ error: 'Alert deletion query failed.' });
  }
});

// ==========================================
// 🔑 ADMIN ANALYTICS CONTROLLERS
// ==========================================

router.get('/admin/metrics', verifyToken, verifyAdmin, async (req, res) => {
  try {
    const totalUsers = await dbGet('SELECT COUNT(*) as count FROM users');
    const totalTrips = await dbGet('SELECT COUNT(*) as count FROM trips');
    const totalExpenses = await dbGet('SELECT COUNT(*) as count FROM expenses');
    const popularCurrencies = await dbAll(
      `SELECT currency, COUNT(*) as count FROM expenses 
       GROUP BY currency ORDER BY count DESC LIMIT 5`
    );
    const usersList = await dbAll('SELECT id, email, home_currency, role, created_at FROM users ORDER BY created_at DESC');

    res.json({
      metrics: {
        total_users: totalUsers.count,
        total_trips: totalTrips.count,
        total_expenses: totalExpenses.count,
        popular_currencies: popularCurrencies,
        api_rate_limits: {
          remaining: 980,
          limit: 1000,
          reset_hours: 14
        }
      },
      users: usersList
    });
  } catch (error) {
    res.status(500).json({ error: 'Telemetry query failed.' });
  }
});

router.put('/admin/users/:id/role', verifyToken, verifyAdmin, async (req, res) => {
  try {
    const { role } = req.body;
    if (!['user', 'admin'].includes(role)) {
      return res.status(400).json({ error: 'Invalid user role selection.' });
    }

    if (parseInt(req.params.id) === req.user.id) {
      return res.status(400).json({ error: 'Administrators cannot change their own roles.' });
    }

    const result = await dbRun('UPDATE users SET role = ? WHERE id = ?', [role, req.params.id]);
    if (result.changes === 0) return res.status(404).json({ error: 'User account not found.' });

    res.json({ message: 'User role updated successfully.' });
  } catch (error) {
    res.status(500).json({ error: 'User update database process failure.' });
  }
});

module.exports = router;
