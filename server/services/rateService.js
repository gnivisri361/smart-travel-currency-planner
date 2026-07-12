const axios = require('http'); // we will use standard http/https core modules to avoid extra dependencies
const https = require('https');
const { dbRun, dbAll, dbGet, dbReady } = require('../db');

// In-memory cache for live rates to prevent excessive API requests
const ratesCache = {};
const CACHE_DURATION = 1000 * 60 * 60; // 1 hour cache duration

// Prepopulated standard rate matrix relative to USD (fallback and seed)
const fallbackRates = {
  USD: 1.0,
  EUR: 0.92,
  GBP: 0.78,
  JPY: 160.5,
  AUD: 1.49,
  CAD: 1.36,
  SGD: 1.35,
  CHF: 0.89,
  CNY: 7.25,
  INR: 83.5
};

// Helper function to fetch exchange rates over HTTPS
function fetchRatesFromAPI() {
  return new Promise((resolve, reject) => {
    https.get('https://open.er-api.com/v6/latest/USD', (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          if (parsed && parsed.result === 'success' && parsed.rates) {
            resolve(parsed.rates);
          } else {
            reject(new Error('Invalid response format'));
          }
        } catch (e) {
          reject(e);
        }
      });
    }).on('error', (err) => {
      reject(err);
    });
  });
}

// Seed historical rates for the last 30 days so the prediction model has data to work with
async function seedHistoricalRates() {
  try {
    const rowCount = await dbGet('SELECT COUNT(*) as count FROM historical_rates');
    if (rowCount && rowCount.count > 10) {
      return; // Already seeded
    }

    console.log('Seeding mock historical rates for trend forecasts...');
    const currencies = ['EUR', 'GBP', 'JPY', 'CAD', 'INR'];
    const now = new Date();

    // Loop through past 30 days
    for (let i = 30; i >= 0; i--) {
      const date = new Date(now);
      date.setDate(now.getDate() - i);
      const dateString = date.toISOString().split('T')[0];

      // Add slight random walk to baseline rates to make predictions realistic
      for (const cur of currencies) {
        const baseRate = fallbackRates[cur];
        // Introduce small noise +/- 1.5%
        const noise = 1 + (Math.random() * 0.03 - 0.015);
        const dailyRate = parseFloat((baseRate * noise).toFixed(4));
        
        await dbRun(
          'INSERT OR IGNORE INTO historical_rates (base_currency, target_currency, rate, date) VALUES (?, ?, ?, ?)',
          ['USD', cur, dailyRate, dateString]
        );
      }
    }
    console.log('Historical rates seeded successfully.');
  } catch (error) {
    console.error('Error seeding historical rates:', error);
  }
}

// Get rates relative to any base currency
async function getExchangeRates(base = 'USD') {
  base = base.toUpperCase();
  const cacheKey = base;
  const now = Date.now();

  // Return cached rates if valid
  if (ratesCache[cacheKey] && (now - ratesCache[cacheKey].timestamp < CACHE_DURATION)) {
    return ratesCache[cacheKey].rates;
  }

  let usdRates = fallbackRates;

  try {
    // Attempt live fetch
    usdRates = await fetchRatesFromAPI();
  } catch (error) {
    console.warn('Unable to fetch live rates from API. Using fallback rates. Error:', error.message);
  }

  // Calculate rates relative to requested base
  const finalRates = {};
  const baseToUsdRate = usdRates[base];

  if (!baseToUsdRate) {
    throw new Error(`Unsupported base currency: ${base}`);
  }

  for (const [cur, rate] of Object.entries(usdRates)) {
    // Conversion math: 1 Base = (1 / usdRates[Base]) * usdRates[Cur]
    finalRates[cur] = parseFloat((rate / baseToUsdRate).toFixed(6));
  }

  // Cache final rates
  ratesCache[cacheKey] = {
    timestamp: now,
    rates: finalRates
  };

  // Cache current day's rate in database
  const todayStr = new Date().toISOString().split('T')[0];
  try {
    for (const [targetCur, rateVal] of Object.entries(finalRates)) {
      if (['USD', 'EUR', 'GBP', 'JPY', 'CAD', 'INR', 'AUD', 'SGD'].includes(targetCur) && targetCur !== base) {
        await dbRun(
          'INSERT OR IGNORE INTO historical_rates (base_currency, target_currency, rate, date) VALUES (?, ?, ?, ?)',
          [base, targetCur, rateVal, todayStr]
        );
      }
    }
  } catch (dbErr) {
    console.error('Failed to log daily rates in historical_rates:', dbErr.message);
  }

  return finalRates;
}

// Initialize seed data once database is fully schema initialized
dbReady.then(() => {
  seedHistoricalRates();
});

module.exports = {
  getExchangeRates,
  fallbackRates,
  seedHistoricalRates
};
