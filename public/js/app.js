// ==========================================================================
// 🌐 SMART TRAVEL CURRENCY PLANNER - FRONTEND Orchestrator (Vanilla JS SPA)
// ==========================================================================

const API_BASE = '/api';

// 📂 Global Client State
const state = {
  token: localStorage.getItem('token') || null,
  user: JSON.parse(localStorage.getItem('user')) || null,
  currentView: 'auth',
  trips: [],
  activeTrip: null,
  liveRates: {},
  activeAlerts: [],
  selectedTripIdForDetails: null
};

// ⚙️ App Initialization on Page Load
document.addEventListener('DOMContentLoaded', () => {
  setupEventListeners();
  checkAuthenticationState();
});

// ==========================================
// 🛡️ AUTHENTICATION & SESSION MANAGEMENT
// ==========================================

function checkAuthenticationState() {
  if (state.token && state.user) {
    document.getElementById('main-nav').style.display = 'block';
    document.getElementById('user-display-email').textContent = state.user.email;
    
    // Toggle Admin Panel in Nav
    if (state.user.role === 'admin') {
      document.getElementById('admin-nav-item').style.display = 'block';
    } else {
      document.getElementById('admin-nav-item').style.display = 'none';
    }

    navigateTo('dashboard');
  } else {
    document.getElementById('main-nav').style.display = 'none';
    navigateTo('auth');
  }
}

function handleLogin(email, password) {
  fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  })
  .then(res => {
    if (!res.ok) return res.json().then(e => { throw new Error(e.error || 'Login failed') });
    return res.json();
  })
  .then(data => {
    state.token = data.token;
    state.user = data.user;
    localStorage.setItem('token', data.token);
    localStorage.setItem('user', JSON.stringify(data.user));
    
    showToast('Signed in successfully.');
    checkAuthenticationState();
  })
  .catch(err => {
    showToast(err.message, 'error');
  });
}

function handleRegister(email, password, homeCurrency) {
  fetch(`${API_BASE}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, home_currency: homeCurrency })
  })
  .then(res => {
    if (!res.ok) return res.json().then(e => { throw new Error(e.error || 'Registration failed') });
    return res.json();
  })
  .then(() => {
    showToast('Registration complete. You can now login.');
    // Toggle view to login card
    document.getElementById('register-card').style.display = 'none';
    document.getElementById('login-card').style.display = 'block';
  })
  .catch(err => {
    showToast(err.message, 'error');
  });
}

function handleLogout() {
  state.token = null;
  state.user = null;
  state.trips = [];
  state.activeTrip = null;
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  showToast('Logged out successfully.');
  checkAuthenticationState();
}

// ==========================================
// 🧭 ROUTING & VIEW NAVIGATION
// ==========================================

function navigateTo(viewId) {
  // Hide all view sections
  document.querySelectorAll('.view').forEach(view => {
    view.style.display = 'none';
  });

  // Show target view
  const targetView = document.getElementById(`${viewId}-view`);
  if (targetView) {
    targetView.style.display = 'block';
    state.currentView = viewId;
  }

  // Update navbar links active status
  document.querySelectorAll('.nav-link').forEach(link => {
    if (link.getAttribute('data-view') === viewId) {
      link.classList.add('active');
    } else {
      link.classList.remove('active');
    }
  });

  // Load view-specific data dependencies
  if (viewId === 'dashboard') {
    loadUserTrips();
  } else if (viewId === 'rates') {
    loadRatesViewData();
  } else if (viewId === 'alerts') {
    loadAlertsViewData();
  } else if (viewId === 'admin') {
    loadAdminViewData();
  }
}

// ==========================================
// ✈️ TRAVEL TRIPS & BUDGET LOGIC
// ==========================================

function loadUserTrips() {
  fetch(`${API_BASE}/trips`, {
    headers: { 'Authorization': `Bearer ${state.token}` }
  })
  .then(res => res.json())
  .then(trips => {
    state.trips = trips;
    renderTripsGrid();
  })
  .catch(err => console.error('Failed to load trips:', err));
}

function renderTripsGrid() {
  const container = document.getElementById('trips-list-container');
  container.innerHTML = '';

  if (state.trips.length === 0) {
    container.innerHTML = `
      <div class="card glass w-100" style="text-align:center; grid-column: 1/-1; padding: 3rem;">
        <h3>No trips planned yet!</h3>
        <p style="color: var(--text-secondary); margin-top:0.5rem;">Click "+ New Trip" above to schedule a budget planner.</p>
      </div>
    `;
    return;
  }

  state.trips.forEach(trip => {
    const percent = Math.min(100, Math.round((trip.spent_home / trip.total_budget) * 100));
    
    // Choose neon progress bar tint color
    let barClass = '';
    if (percent >= 100) barClass = 'danger';
    else if (percent >= 80) barClass = 'warn';

    const card = document.createElement('div');
    card.className = `card glass trip-card ${percent >= 80 ? 'alert-active' : ''}`;
    card.innerHTML = `
      <h3>${escapeHtml(trip.name)}</h3>
      <div class="trip-dates">${trip.start_date} to ${trip.end_date}</div>
      <div class="trip-stat-grid">
        <div>
          <span class="trip-lbl">Budget limit</span>
          <span class="trip-val">${trip.total_budget.toFixed(2)} ${state.user.home_currency}</span>
        </div>
        <div>
          <span class="trip-lbl">Total Spent</span>
          <span class="trip-val">${trip.spent_home.toFixed(2)} ${state.user.home_currency}</span>
        </div>
      </div>
      <div class="trip-stat-grid" style="margin-bottom:0.5rem;">
        <div>
          <span class="trip-lbl">Local currency</span>
          <span class="trip-val">${trip.destination_currency}</span>
        </div>
        <div>
          <span class="trip-lbl">Utilization</span>
          <span class="trip-val">${percent}%</span>
        </div>
      </div>
      <div class="card-progress-bar">
        <div class="card-progress-fill ${barClass}" style="width: ${percent}%;"></div>
      </div>
    `;

    // Click triggers single trip detail view
    card.addEventListener('click', () => {
      openTripDetails(trip.id);
    });

    container.appendChild(card);
  });
}

function openTripDetails(tripId) {
  state.selectedTripIdForDetails = tripId;
  fetch(`${API_BASE}/trips/${tripId}`, {
    headers: { 'Authorization': `Bearer ${state.token}` }
  })
  .then(res => {
    if (!res.ok) throw new Error('Failed to load trip details');
    return res.json();
  })
  .then(trip => {
    state.activeTrip = trip;
    renderTripDetails();
    navigateTo('trip-details');
  })
  .catch(err => {
    showToast(err.message, 'error');
  });
}

function renderTripDetails() {
  const trip = state.activeTrip;
  if (!trip) return;

  document.getElementById('detail-trip-name').textContent = escapeHtml(trip.name);
  document.getElementById('detail-budget-total').textContent = `${trip.total_budget.toFixed(2)} ${state.user.home_currency}`;
  document.getElementById('detail-spent-home').textContent = `${trip.spent_home.toFixed(2)} ${state.user.home_currency}`;
  document.getElementById('detail-spent-trip').textContent = `${trip.spent_trip.toFixed(2)} ${trip.destination_currency}`;

  // Update budget consumption bar
  const percent = Math.min(100, Math.round((trip.spent_home / trip.total_budget) * 100));
  const fill = document.getElementById('detail-progress-fill');
  fill.style.width = `${percent}%`;
  
  if (percent >= 100) fill.style.background = 'var(--color-red)';
  else if (percent >= 80) fill.style.background = 'var(--color-yellow)';
  else fill.style.background = 'var(--primary-glow)';

  document.getElementById('progress-percent-label').textContent = `${percent}% spent`;
  const remaining = Math.max(0, trip.total_budget - trip.spent_home);
  document.getElementById('progress-remaining-label').textContent = `${remaining.toFixed(2)} ${state.user.home_currency} remaining`;

  // Render category allocations breakdown list
  const categoryContainer = document.getElementById('category-spend-list');
  categoryContainer.innerHTML = '';

  if (trip.categories && trip.categories.length > 0) {
    trip.categories.forEach(cat => {
      // Find actual expenses belonging to this category
      const catSpent = trip.expenses
        .filter(e => e.category === cat.category)
        .reduce((sum, curr) => sum + curr.converted_home_amount, 0);

      const catPercent = Math.min(100, Math.round((catSpent / cat.allocated_amount) * 100));
      
      const catRow = document.createElement('div');
      catRow.className = 'category-row';
      catRow.innerHTML = `
        <div class="category-meta">
          <span class="category-name">${cat.category}</span>
          <span class="category-numbers">${catSpent.toFixed(2)} / ${cat.allocated_amount.toFixed(2)} ${state.user.home_currency} (${catPercent}%)</span>
        </div>
        <div class="card-progress-bar" style="height: 5px;">
          <div class="card-progress-fill ${catPercent >= 100 ? 'danger' : (catPercent >= 80 ? 'warn' : '')}" style="width: ${catPercent}%;"></div>
        </div>
      `;
      categoryContainer.appendChild(catRow);
    });
  } else {
    categoryContainer.innerHTML = '<p class="section-help-text">No category allocations configured.</p>';
  }

  // Populate dynamic currency dropdown inside add expense form
  const expCurSelect = document.getElementById('expense-currency');
  expCurSelect.innerHTML = '';
  // Include home, trip, and other primary currencies
  const availableCurrencies = [...new Set([trip.destination_currency, state.user.home_currency, 'USD', 'EUR', 'GBP', 'JPY', 'INR'])];
  availableCurrencies.forEach(cur => {
    const opt = document.createElement('option');
    opt.value = cur;
    opt.textContent = cur;
    expCurSelect.appendChild(opt);
  });

  // Populate expense log table list
  const tableBody = document.getElementById('expense-log-table-body');
  tableBody.innerHTML = '';

  if (trip.expenses && trip.expenses.length > 0) {
    trip.expenses.forEach(exp => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${exp.date}</td>
        <td><span class="badge">${exp.category}</span></td>
        <td>${exp.amount.toFixed(2)} ${exp.currency}</td>
        <td>${exp.converted_home_amount.toFixed(2)} ${state.user.home_currency}</td>
        <td>${exp.payment_method} ${exp.notes ? `(${escapeHtml(exp.notes)})` : ''}</td>
        <td><button class="btn btn-danger btn-sm delete-expense-btn" data-id="${exp.id}">×</button></td>
      `;
      tableBody.appendChild(tr);
    });

    // Add delete event handlers
    tableBody.querySelectorAll('.delete-expense-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = e.target.getAttribute('data-id');
        deleteExpense(id);
      });
    });
  } else {
    tableBody.innerHTML = '<tr><td colspan="6" style="text-align:center;">No transactions logged for this trip yet.</td></tr>';
  }
}

function deleteTrip(tripId) {
  if (!confirm('Are you sure you want to delete this trip and all its expense data?')) return;

  fetch(`${API_BASE}/trips/${tripId}`, {
    method: 'DELETE',
    headers: { 'Authorization': `Bearer ${state.token}` }
  })
  .then(res => res.json())
  .then(() => {
    showToast('Trip deleted.');
    navigateTo('dashboard');
  })
  .catch(err => showToast(err.message, 'error'));
}

function handleAddExpense(form) {
  const tripId = state.activeTrip.id;
  const expenseData = {
    amount: parseFloat(document.getElementById('expense-amount').value),
    currency: document.getElementById('expense-currency').value,
    category: document.getElementById('expense-category').value,
    date: document.getElementById('expense-date').value,
    payment_method: document.getElementById('expense-payment').value,
    notes: document.getElementById('expense-notes').value
  };

  fetch(`${API_BASE}/trips/${tripId}/expenses`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${state.token}`
    },
    body: JSON.stringify(expenseData)
  })
  .then(res => {
    if (!res.ok) return res.json().then(e => { throw new Error(e.error) });
    return res.json();
  })
  .then(data => {
    showToast('Expense transaction added.');
    if (data.notification) {
      showToast(data.notification, 'warn');
    }
    form.reset();
    document.getElementById('live-calc-preview').style.display = 'none';
    // Refresh detailed view
    openTripDetails(tripId);
  })
  .catch(err => showToast(err.message, 'error'));
}

function deleteExpense(expenseId) {
  if (!confirm('Delete this expense?')) return;

  fetch(`${API_BASE}/expenses/${expenseId}`, {
    method: 'DELETE',
    headers: { 'Authorization': `Bearer ${state.token}` }
  })
  .then(res => {
    if (!res.ok) throw new Error('Deletion process failed');
    return res.json();
  })
  .then(() => {
    showToast('Expense item deleted.');
    openTripDetails(state.activeTrip.id);
  })
  .catch(err => showToast(err.message, 'error'));
}

// ==========================================
// 💹 LIVE RATES & PREDICTION CHARTS
// ==========================================

function loadRatesViewData() {
  const baseSelect = document.getElementById('rates-base-select');
  const base = baseSelect.value || 'USD';

  // Load Live watchlist index
  fetch(`${API_BASE}/rates/live?base=${base}`)
  .then(res => res.json())
  .then(data => {
    state.liveRates = data.rates;
    renderRatesWatchlist(base, data.rates);
  })
  .catch(err => console.error('Failed to load rates:', err));

  // Run dynamic rate forecasting logic
  loadForecastData();
}

function renderRatesWatchlist(base, rates) {
  const container = document.getElementById('rates-watchlist-container');
  container.innerHTML = '';

  const watchListCurrencies = ['USD', 'EUR', 'GBP', 'JPY', 'INR', 'CAD', 'AUD', 'SGD'];
  
  watchListCurrencies.forEach(cur => {
    if (cur === base) return;
    const rateVal = rates[cur];
    if (rateVal === undefined) return;

    const div = document.createElement('div');
    div.className = 'watchlist-item';
    div.innerHTML = `
      <span class="watchlist-currency">1 ${base} → ${cur}</span>
      <span class="watchlist-rate">${rateVal.toFixed(4)}</span>
    `;
    container.appendChild(div);
  });
}

function loadForecastData() {
  const base = document.getElementById('forecast-base').value;
  const target = document.getElementById('forecast-target').value;

  fetch(`${API_BASE}/rates/forecast?base=${base}&target=${target}`)
  .then(res => res.json())
  .then(forecast => {
    const advBox = document.getElementById('forecast-advisory-box');
    advBox.style.display = 'block';

    document.getElementById('forecast-live-val').textContent = forecast.currentRate.toFixed(4);
    
    const slope = forecast.slope;
    const slopeText = slope > 0 ? `+${slope.toFixed(5)}` : slope.toFixed(5);
    document.getElementById('forecast-trend-val').textContent = slopeText;

    const statusVal = document.getElementById('forecast-status-val');
    statusVal.textContent = forecast.trend;
    if (forecast.trend.includes('Upward')) {
      statusVal.style.color = 'var(--color-green)';
    } else if (forecast.trend.includes('Downward')) {
      statusVal.style.color = 'var(--color-pink)';
    } else {
      statusVal.style.color = 'var(--color-teal)';
    }

    document.getElementById('forecast-recommendation-text').textContent = forecast.recommendation;

    // Draw canvas line chart dynamically
    drawPredictionChart(forecast.history, forecast.predictions);
  })
  .catch(err => console.error('Forecast render failed:', err));
}

// Custom canvas visual chart renderer for exchange trends
function drawPredictionChart(history, predictions) {
  const canvas = document.getElementById('prediction-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  
  // Clear canvas
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const padding = 45;
  const graphWidth = canvas.width - padding * 2;
  const graphHeight = canvas.height - padding * 2;

  // Combine datasets to calculate bounds
  const allData = [
    ...history.map(h => ({ val: h.rate, type: 'hist' })),
    ...predictions.map(p => ({ val: p.rate, type: 'pred' }))
  ];

  const rates = allData.map(d => d.val);
  const minRate = Math.min(...rates) * 0.995;
  const maxRate = Math.max(...rates) * 1.005;
  const rateRange = maxRate - minRate;

  const totalPoints = allData.length;

  // Draw background grids
  ctx.strokeStyle = 'rgba(255,255,255,0.04)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = padding + (graphHeight / 4) * i;
    ctx.beginPath();
    ctx.moveTo(padding, y);
    ctx.lineTo(canvas.width - padding, y);
    ctx.stroke();

    // Rate labels
    const rateLblVal = maxRate - (rateRange / 4) * i;
    ctx.fillStyle = 'var(--text-muted)';
    ctx.font = '10px Outfit';
    ctx.fillText(rateLblVal.toFixed(2), 8, y + 4);
  }

  // Draw Line path
  ctx.beginPath();
  ctx.lineWidth = 3;

  const points = [];
  allData.forEach((d, index) => {
    const x = padding + (graphWidth / (totalPoints - 1)) * index;
    const y = padding + graphHeight - ((d.val - minRate) / rateRange) * graphHeight;
    points.push({ x, y, type: d.type });
  });

  // Plot history line segment
  ctx.strokeStyle = 'var(--color-teal)';
  ctx.beginPath();
  let drawingHistory = true;

  points.forEach((p, idx) => {
    if (idx === 0) {
      ctx.moveTo(p.x, p.y);
    } else {
      if (p.type === 'pred' && drawingHistory) {
        // Break stroke and start predictions stroke
        ctx.stroke();
        ctx.strokeStyle = 'var(--color-purple)';
        ctx.setLineDash([5, 4]); // Dashed line for forecast values
        ctx.beginPath();
        ctx.moveTo(points[idx-1].x, points[idx-1].y);
        drawingHistory = false;
      }
      ctx.lineTo(p.x, p.y);
    }
  });
  ctx.stroke();
  ctx.setLineDash([]); // Reset dash state

  // Draw indicators / timeline splits
  const splitIndex = history.length;
  if (points[splitIndex]) {
    const splitX = points[splitIndex].x;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.beginPath();
    ctx.moveTo(splitX, padding);
    ctx.lineTo(splitX, canvas.height - padding);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.font = '9px Outfit';
    ctx.fillText('Forecast Begins', splitX - 35, padding - 8);
  }

  // Plot hover data endpoints text labels
  ctx.fillStyle = 'var(--text-secondary)';
  ctx.fillText('Past 30 Days Rate Trend & 7 Days Algorithmic Regression', padding, canvas.height - 10);
}

// ==========================================
// 🔔 ALERTS TRIGGER HANDLERS
// ==========================================

function loadAlertsViewData() {
  fetch(`${API_BASE}/alerts`, {
    headers: { 'Authorization': `Bearer ${state.token}` }
  })
  .then(res => res.json())
  .then(alerts => {
    state.activeAlerts = alerts;
    renderAlertsList();
  })
  .catch(err => console.error('Alert load error:', err));
}

function renderAlertsList() {
  const container = document.getElementById('active-alerts-container');
  container.innerHTML = '';

  if (state.activeAlerts.length === 0) {
    container.innerHTML = '<p class="section-help-text">No custom rate triggers set.</p>';
    return;
  }

  state.activeAlerts.forEach(alert => {
    const div = document.createElement('div');
    div.className = `alert-item ${alert.is_triggered ? 'triggered' : ''}`;
    div.innerHTML = `
      <div class="alert-details">
        <span class="alert-title">${alert.base_currency} to ${alert.target_currency} ${alert.condition} ${alert.target_rate.toFixed(4)}</span>
        <span class="alert-date">Configured: ${alert.created_at.split(' ')[0]} ${alert.is_triggered ? '<strong>(TRIGGERED)</strong>' : '(Active Monitoring)'}</span>
        ${alert.triggered_message ? `<span style="color:var(--color-pink); margin-top:0.3rem; font-size:0.82rem;">${alert.triggered_message}</span>` : ''}
      </div>
      <button class="btn btn-secondary btn-sm delete-alert-btn" data-id="${alert.id}">Delete</button>
    `;

    div.querySelector('.delete-alert-btn').addEventListener('click', () => {
      deleteAlert(alert.id);
    });

    container.appendChild(div);
  });
}

function handleCreateAlert(form) {
  const alertData = {
    base_currency: document.getElementById('alert-base').value,
    target_currency: document.getElementById('alert-target').value,
    condition: document.getElementById('alert-condition').value,
    target_rate: parseFloat(document.getElementById('alert-rate').value)
  };

  fetch(`${API_BASE}/alerts`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${state.token}`
    },
    body: JSON.stringify(alertData)
  })
  .then(res => {
    if (!res.ok) throw new Error('Could not set rate threshold alert');
    return res.json();
  })
  .then(() => {
    showToast('Rate alert trigger initialized.');
    form.reset();
    loadAlertsViewData();
  })
  .catch(err => showToast(err.message, 'error'));
}

function deleteAlert(alertId) {
  fetch(`${API_BASE}/alerts/${alertId}`, {
    method: 'DELETE',
    headers: { 'Authorization': `Bearer ${state.token}` }
  })
  .then(res => res.json())
  .then(() => {
    showToast('Alert removed.');
    loadAlertsViewData();
  })
  .catch(err => showToast(err.message, 'error'));
}

// ==========================================
// 🔑 ADMIN MANAGEMENT PORTAL
// ==========================================

function loadAdminViewData() {
  fetch(`${API_BASE}/admin/metrics`, {
    headers: { 'Authorization': `Bearer ${state.token}` }
  })
  .then(res => {
    if (!res.ok) throw new Error('Forbidden. Admins only.');
    return res.json();
  })
  .then(data => {
    renderAdminMetrics(data);
  })
  .catch(err => {
    showToast(err.message, 'error');
    navigateTo('dashboard');
  });
}

function renderAdminMetrics(data) {
  document.getElementById('admin-metric-users').textContent = data.metrics.total_users;
  document.getElementById('admin-metric-trips').textContent = data.metrics.total_trips;
  document.getElementById('admin-metric-expenses').textContent = data.metrics.total_expenses;
  
  const limitObj = data.metrics.api_rate_limits;
  document.getElementById('admin-metric-api').textContent = `${limitObj.remaining} / ${limitObj.limit}`;

  // Users listing table
  const tbody = document.getElementById('admin-users-table-body');
  tbody.innerHTML = '';

  data.users.forEach(u => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${u.id}</td>
      <td>${escapeHtml(u.email)}</td>
      <td>${u.home_currency}</td>
      <td><span class="badge" style="background:${u.role === 'admin' ? 'var(--color-purple)' : 'rgba(255,255,255,0.05)'};">${u.role}</span></td>
      <td>${u.created_at.split(' ')[0]}</td>
      <td>
        <button class="btn btn-secondary btn-sm toggle-role-btn" data-id="${u.id}" data-role="${u.role}">
          Make ${u.role === 'admin' ? 'User' : 'Admin'}
        </button>
      </td>
    `;
    tbody.appendChild(tr);
  });

  // Toggle user permissions roles event bindings
  tbody.querySelectorAll('.toggle-role-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const id = e.target.getAttribute('data-id');
      const currentRole = e.target.getAttribute('data-role');
      const targetRole = currentRole === 'admin' ? 'user' : 'admin';
      changeUserRole(id, targetRole);
    });
  });

  // Target popular currencies rendering
  const popContainer = document.getElementById('admin-popular-container');
  popContainer.innerHTML = '';

  if (data.metrics.popular_currencies && data.metrics.popular_currencies.length > 0) {
    const maxCount = Math.max(...data.metrics.popular_currencies.map(c => c.count));
    
    data.metrics.popular_currencies.forEach(cur => {
      const barPercent = Math.round((cur.count / maxCount) * 100);
      
      const div = document.createElement('div');
      div.className = 'currency-bar-row';
      div.innerHTML = `
        <div class="currency-bar-meta">
          <span>${cur.currency}</span>
          <span>${cur.count} transactions</span>
        </div>
        <div class="currency-bar-container">
          <div class="currency-bar-fill" style="width: ${barPercent}%;"></div>
        </div>
      `;
      popContainer.appendChild(div);
    });
  } else {
    popContainer.innerHTML = '<p class="section-help-text">No transaction currency metrics logged yet.</p>';
  }
}

function changeUserRole(userId, newRole) {
  fetch(`${API_BASE}/admin/users/${userId}/role`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${state.token}`
    },
    body: JSON.stringify({ role: newRole })
  })
  .then(res => {
    if (!res.ok) return res.json().then(e => { throw new Error(e.error) });
    return res.json();
  })
  .then(() => {
    showToast('User authorization credentials updated.');
    loadAdminViewData();
  })
  .catch(err => showToast(err.message, 'error'));
}

// ==========================================
// 📥 EXPORT & DOCUMENT DOWNLOADS
// ==========================================

function handleExportCSV() {
  const trip = state.activeTrip;
  if (!trip || !trip.expenses) return;

  let csvContent = 'data:text/csv;charset=utf-8,';
  csvContent += 'Transaction ID,Date,Category,Amount,Currency,Home Equiv Amount,Payment Method,Notes\n';

  trip.expenses.forEach(exp => {
    const row = [
      exp.id,
      exp.date,
      `"${exp.category}"`,
      exp.amount.toFixed(2),
      exp.currency,
      exp.converted_home_amount.toFixed(2),
      exp.payment_method,
      `"${exp.notes ? exp.notes.replace(/"/g, '""') : ''}"`
    ].join(',');
    csvContent += row + '\n';
  });

  const encodedUri = encodeURI(csvContent);
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute('download', `${trip.name.replace(/\s+/g, '_')}_expenses.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  showToast('CSV transaction sheet exported.');
}

function handleExportPDF() {
  const trip = state.activeTrip;
  if (!trip) return;

  // Open formatted print-friendly window
  const printWin = window.open('', '', 'width=800,height=600');
  
  let expensesHTML = '';
  trip.expenses.forEach(exp => {
    expensesHTML += `
      <tr>
        <td>${exp.date}</td>
        <td>${exp.category}</td>
        <td>${exp.amount.toFixed(2)} ${exp.currency}</td>
        <td>${exp.converted_home_amount.toFixed(2)} ${state.user.home_currency}</td>
        <td>${exp.payment_method}</td>
        <td>${escapeHtml(exp.notes || '')}</td>
      </tr>
    `;
  });

  printWin.document.write(`
    <html>
    <head>
      <title>Expense Report - ${escapeHtml(trip.name)}</title>
      <style>
        body { font-family: sans-serif; padding: 20px; color: #333; }
        h1 { margin-bottom: 5px; }
        .meta { color: #666; margin-bottom: 20px; font-size: 14px; }
        table { width: 100%; border-collapse: collapse; margin-top: 20px; }
        th, td { padding: 8px; border-bottom: 1px solid #ddd; text-align: left; font-size: 13px; }
        th { background: #f5f5f5; }
        .total-box { margin-top: 30px; font-size: 16px; font-weight: bold; background: #e6f7ff; padding: 15px; border-radius: 5px; }
        @media print {
          button { display: none; }
        }
      </style>
    </head>
    <body>
      <h1>Trip Financial Summary: ${escapeHtml(trip.name)}</h1>
      <div class="meta">
        Timeline: ${trip.start_date} to ${trip.end_date} | 
        Destination Local Currency: ${trip.destination_currency}
      </div>
      
      <div class="total-box">
        Total Budget Allocations: ${trip.total_budget.toFixed(2)} ${state.user.home_currency}<br/>
        Total Actual Expenses: ${trip.spent_home.toFixed(2)} ${state.user.home_currency} (${Math.round((trip.spent_home/trip.total_budget)*100)}% utilization)
      </div>

      <h2>Expense Items Statement</h2>
      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Category</th>
            <th>Logged Amount</th>
            <th>Converted Value (${state.user.home_currency})</th>
            <th>Method</th>
            <th>Notes</th>
          </tr>
        </thead>
        <tbody>
          ${expensesHTML || '<tr><td colspan="6" style="text-align:center;">No items recorded.</td></tr>'}
        </tbody>
      </table>

      <div style="margin-top: 30px; text-align: center;">
        <button onclick="window.print();" style="padding: 10px 20px; font-weight: bold; cursor: pointer;">Print / Save as PDF</button>
      </div>
    </body>
    </html>
  `);
  printWin.document.close();
  showToast('Print layout window launched.');
}

// ==========================================
// 🛠️ HELPER & UTILITIES BINDINGS
// ==========================================

function setupEventListeners() {
  // Navigation Links click routing
  document.querySelectorAll('.nav-link').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const targetView = e.target.getAttribute('data-view');
      navigateTo(targetView);
    });
  });

  // Logout Click
  document.getElementById('logout-btn').addEventListener('click', handleLogout);

  // Authentication toggles
  document.getElementById('toggle-to-register').addEventListener('click', () => {
    document.getElementById('login-card').style.display = 'none';
    document.getElementById('register-card').style.display = 'block';
  });

  document.getElementById('toggle-to-login').addEventListener('click', () => {
    document.getElementById('register-card').style.display = 'none';
    document.getElementById('login-card').style.display = 'block';
  });

  // Auth Forms submission handlers
  document.getElementById('login-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email').value;
    const pass = document.getElementById('login-password').value;
    handleLogin(email, pass);
  });

  document.getElementById('register-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const email = document.getElementById('register-email').value;
    const pass = document.getElementById('register-password').value;
    const homeCur = document.getElementById('register-home-currency').value;
    handleRegister(email, pass, homeCur);
  });

  // Trip creation triggers
  const tripModal = document.getElementById('trip-modal');
  document.getElementById('open-trip-modal-btn').addEventListener('click', () => {
    tripModal.style.display = 'flex';
  });
  document.getElementById('close-trip-modal').addEventListener('click', () => {
    tripModal.style.display = 'none';
  });

  // Trip form submits
  document.getElementById('create-trip-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('trip-name').value;
    const start = document.getElementById('trip-start-date').value;
    const end = document.getElementById('trip-end-date').value;
    const dest = document.getElementById('trip-dest-currency').value;
    const budget = parseFloat(document.getElementById('trip-budget').value);

    // Collect category inputs allocation caps
    const categories = [];
    document.querySelectorAll('.cat-allocation').forEach(input => {
      const capVal = parseFloat(input.value);
      if (capVal > 0) {
        categories.push({
          category: input.getAttribute('data-cat'),
          allocated_amount: capVal
        });
      }
    });

    // Validation checks
    if (new Date(start) > new Date(end)) {
      showToast('Start date cannot fall after end date.', 'error');
      return;
    }

    const totalAllocated = categories.reduce((sum, c) => sum + c.allocated_amount, 0);
    if (totalAllocated > budget) {
      showToast('Sum of category limits exceeds the total trip budget.', 'error');
      return;
    }

    fetch(`${API_BASE}/trips`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${state.token}`
      },
      body: JSON.stringify({ name, start_date: start, end_date: end, destination_currency: dest, total_budget: budget, categories })
    })
    .then(res => {
      if (!res.ok) throw new Error('Trip registration database failure');
      return res.json();
    })
    .then(() => {
      showToast('Trip budget planner scheduled.');
      tripModal.style.display = 'none';
      document.getElementById('create-trip-form').reset();
      loadUserTrips();
    })
    .catch(err => showToast(err.message, 'error'));
  });

  // Trip detail back navigations
  document.getElementById('back-to-dashboard-btn').addEventListener('click', () => {
    navigateTo('dashboard');
  });

  // Delete trip binding
  document.getElementById('delete-trip-btn').addEventListener('click', () => {
    if (state.activeTrip) {
      deleteTrip(state.activeTrip.id);
    }
  });

  // Add Expense form triggers
  const expForm = document.getElementById('add-expense-form');
  expForm.addEventListener('submit', (e) => {
    e.preventDefault();
    handleAddExpense(expForm);
  });

  // Add expense real-time live preview rate conversions calculation on input change
  const expAmtInput = document.getElementById('expense-amount');
  const expCurSelect = document.getElementById('expense-currency');
  const livePreview = document.getElementById('live-calc-preview');

  function calculateLiveExpensePreview() {
    const amt = parseFloat(expAmtInput.value);
    const fromCur = expCurSelect.value;
    
    if (isNaN(amt) || amt <= 0 || !state.activeTrip) {
      livePreview.style.display = 'none';
      return;
    }

    const homeCur = state.user.home_currency;
    const destCur = state.activeTrip.destination_currency;

    fetch(`${API_BASE}/rates/live?base=${fromCur}`)
    .then(res => res.json())
    .then(data => {
      const rateHome = data.rates[homeCur];
      const rateDest = data.rates[destCur];
      
      if (rateHome !== undefined && rateDest !== undefined) {
        const homeVal = (amt * rateHome).toFixed(2);
        const destVal = (amt * rateDest).toFixed(2);
        livePreview.style.display = 'block';
        livePreview.textContent = `Live Conversion: ${amt} ${fromCur} ≅ ${homeVal} ${homeCur} (Home) | ${destVal} ${destCur} (Trip currency)`;
      }
    })
    .catch(() => {
      livePreview.style.display = 'none';
    });
  }

  expAmtInput.addEventListener('input', calculateLiveExpensePreview);
  expCurSelect.addEventListener('change', calculateLiveExpensePreview);

  // Rate monitor list base change listener
  document.getElementById('rates-base-select').addEventListener('change', loadRatesViewData);

  // Forecast selector bindings
  document.getElementById('forecast-base').addEventListener('change', loadForecastData);
  document.getElementById('forecast-target').addEventListener('change', loadForecastData);

  // Rate Alert form setups
  document.getElementById('create-alert-form').addEventListener('submit', (e) => {
    e.preventDefault();
    handleCreateAlert(e.target);
  });

  // Rate calculator triggers
  document.getElementById('calculator-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const amt = parseFloat(document.getElementById('calc-amount').value);
    const from = document.getElementById('calc-from').value;
    const to = document.getElementById('calc-to').value;

    fetch(`${API_BASE}/rates/live?base=${from}`)
    .then(res => res.json())
    .then(data => {
      const rate = data.rates[to];
      const resBox = document.getElementById('calc-result-box');
      resBox.style.display = 'block';
      if (rate !== undefined) {
        const converted = (amt * rate).toFixed(2);
        resBox.innerHTML = `${amt} ${from} = <span>${converted} ${to}</span> (Rate: ${rate.toFixed(4)})`;
      } else {
        resBox.textContent = 'Unable to fetch target currency exchange rate.';
      }
    })
    .catch(err => showToast(err.message, 'error'));
  });

  // Export triggers
  document.getElementById('export-csv-btn').addEventListener('click', handleExportCSV);
  document.getElementById('export-pdf-btn').addEventListener('click', handleExportPDF);
}

// Global System Toast Messaging Component
function showToast(message, type = 'success') {
  const toast = document.getElementById('toast');
  toast.className = `toast ${type}`;
  toast.innerHTML = message;
  toast.style.display = 'block';

  // Clear timeout triggers
  if (toast.timeoutId) clearTimeout(toast.timeoutId);
  
  toast.timeoutId = setTimeout(() => {
    toast.style.display = 'none';
  }, 4000);
}

// SQL injection protection and escape layout rendering
function escapeHtml(str) {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
