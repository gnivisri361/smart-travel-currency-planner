const { dbAll } = require('../db');

/**
 * Predicts next 7 days of exchange rates using simple linear regression
 * on historical rates recorded in the database.
 * 
 * @param {string} base - Base currency
 * @param {string} target - Target currency
 */
async function forecastRates(base = 'USD', target = 'JPY') {
  base = base.toUpperCase();
  target = target.toUpperCase();

  // Query historical rates (limit to last 30 days)
  const history = await dbAll(
    `SELECT rate, date FROM historical_rates 
     WHERE base_currency = ? AND target_currency = ? 
     ORDER BY date ASC LIMIT 30`,
    [base, target]
  );

  // If we don't have enough history, return basic predictions
  if (history.length < 5) {
    return {
      history: [],
      predictions: [],
      slope: 0,
      average: 0,
      current: 1.0,
      recommendation: 'Stable - Insufficient data to forecast.'
    };
  }

  const n = history.length;
  const currentRate = history[n - 1].rate;

  // Perform Linear Regression calculations
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;

  for (let i = 0; i < n; i++) {
    const x = i; // Time index
    const y = history[i].rate;
    sumX += x;
    sumY += y;
    sumXY += x * y;
    sumXX += x * x;
  }

  const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
  const intercept = (sumY - slope * sumX) / n;
  const average = sumY / n;

  // Generate 7 days forecast
  const predictions = [];
  const lastDate = new Date(history[n - 1].date);

  for (let j = 1; j <= 7; j++) {
    const forecastX = n - 1 + j;
    const forecastVal = parseFloat((slope * forecastX + intercept).toFixed(4));
    
    const nextDate = new Date(lastDate);
    nextDate.setDate(lastDate.getDate() + j);
    const dateStr = nextDate.toISOString().split('T')[0];

    predictions.push({
      date: dateStr,
      rate: Math.max(0.0001, forecastVal) // Prevent negative rates
    });
  }

  // Determine Recommendation based on trend slope and current rate relation to average
  let recommendation = '';
  let trend = '';
  
  if (Math.abs(slope) < 0.0001) {
    trend = 'Stable';
    recommendation = 'Highly Stable. Volatility is low. Exchange currency whenever convenient.';
  } else if (slope > 0) {
    trend = 'Upward Trend';
    if (currentRate > average) {
      recommendation = `Favorable - The base currency (${base}) is strong and rising against ${target}. You are getting more destination value. Recommended to buy now.`;
    } else {
      recommendation = `Improving - The exchange rate is rising. Consider buying target currency soon as rates improve.`;
    }
  } else {
    trend = 'Downward Trend';
    if (currentRate < average) {
      recommendation = `Unfavorable - The base currency (${base}) is weakening against ${target}. You get less destination value. Consider converting early before rates drop further.`;
    } else {
      recommendation = `Declining - Rates are starting to slide from their high point. Consider converting soon to avoid drops.`;
    }
  }

  return {
    base,
    target,
    currentRate,
    average: parseFloat(average.toFixed(4)),
    trend,
    slope: parseFloat(slope.toFixed(6)),
    recommendation,
    history: history.map(h => ({ date: h.date, rate: h.rate })),
    predictions
  };
}

module.exports = {
  forecastRates
};
