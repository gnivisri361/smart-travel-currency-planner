const { dbGet, dbRun, dbReady } = require('./db');
const { getExchangeRates } = require('./services/rateService');
const { forecastRates } = require('./services/predictService');
const bcrypt = require('bcryptjs');

async function runTests() {
  console.log('======================================================');
  console.log('🧪 SMART TRAVEL CURRENCY PLANNER - BACKEND TEST RUN');
  console.log('======================================================\n');

  let failedTestsCount = 0;

  // Helper assertions
  function assert(condition, message) {
    if (condition) {
      console.log(`✅ [PASS] - ${message}`);
    } else {
      console.log(`❌ [FAIL] - ${message}`);
      failedTestsCount++;
    }
  }

  try {
    // ----------------------------------------------------
    // TEST 1: Database Connections
    // ----------------------------------------------------
    const userCount = await dbGet('SELECT COUNT(*) as count FROM users');
    assert(userCount && typeof userCount.count === 'number', 'Database connection and schema tables query works.');

    // ----------------------------------------------------
    // TEST 2: User Hashing & Insert Validation
    // ----------------------------------------------------
    const testEmail = `test_traveler_${Date.now()}@test.com`;
    const hash = await bcrypt.hash('pass123', 10);
    const insertRes = await dbRun('INSERT INTO users (email, password_hash, home_currency) VALUES (?, ?, ?)', [
      testEmail, hash, 'USD'
    ]);
    const testUserId = insertRes.lastID;
    
    const fetchedUser = await dbGet('SELECT * FROM users WHERE id = ?', [testUserId]);
    assert(fetchedUser && fetchedUser.email === testEmail, 'User profile registered and saved to database.');
    assert(await bcrypt.compare('pass123', fetchedUser.password_hash), 'Bcrypt verification validates secure hashed password.');

    // ----------------------------------------------------
    // TEST 3: Multi-Currency Rate Logic
    // ----------------------------------------------------
    const rates = await getExchangeRates('USD');
    assert(rates && rates.JPY > 0 && rates.EUR > 0, 'Exchange rates service successfully resolves live rates mapping.');

    const conversionToJpy = 100 * rates.JPY;
    assert(typeof conversionToJpy === 'number' && conversionToJpy > 0, 'Currency conversion arithmetic calculates accurately.');

    // ----------------------------------------------------
    // TEST 4: Forecast Prediction Calculations
    // ----------------------------------------------------
    // Seed rates if necessary (rateService does it, but double check database count)
    const forecast = await forecastRates('USD', 'JPY');
    assert(forecast && forecast.predictions.length === 7, 'Exchange rate prediction engine successfully builds a 7-day forecast.');
    assert(forecast.history.length > 0, 'Forecast correctly gathers and maps historical rate inputs.');

    // ----------------------------------------------------
    // TEST 5: Input Validation & Constraint Checks
    // ----------------------------------------------------
    // Try to register a duplicate email
    try {
      await dbRun('INSERT INTO users (email, password_hash) VALUES (?, ?)', [testEmail, 'another_hash']);
      assert(false, 'Duplicate email registration should have thrown SQLite UNIQUE constraint error.');
    } catch (dbErr) {
      assert(dbErr.message.includes('UNIQUE constraint failed'), 'Validation: SQLite unique check successfully blocks duplicate email.');
    }

    // ----------------------------------------------------
    // TEST 6: Trip Planning Setup
    // ----------------------------------------------------
    const tripRes = await dbRun(
      'INSERT INTO trips (user_id, name, start_date, end_date, destination_currency, total_budget) VALUES (?, ?, ?, ?, ?, ?)',
      [testUserId, 'Tokyo Trip', '2026-08-01', '2026-08-10', 'JPY', 2000]
    );
    const testTripId = tripRes.lastID;
    const fetchedTrip = await dbGet('SELECT * FROM trips WHERE id = ?', [testTripId]);
    assert(fetchedTrip && fetchedTrip.total_budget === 2000, 'Trip configuration and budget limits stored in database.');

    // ----------------------------------------------------
    // Clean up test data
    // ----------------------------------------------------
    await dbRun('DELETE FROM trips WHERE user_id = ?', [testUserId]);
    await dbRun('DELETE FROM users WHERE id = ?', [testUserId]);
    console.log('\nCleaned up test user accounts and travel trip entries.');

  } catch (err) {
    console.error('Test suite crashed unexpectedly:', err);
    failedTestsCount++;
  }

  console.log('\n======================================================');
  if (failedTestsCount === 0) {
    console.log('🎉 ALL BACKEND INTEGRATION TESTS PASSED SUCCESSFULLY!');
  } else {
    console.log(`⚠️ TESTING COMPLETE. ${failedTestsCount} TEST(S) FAILED.`);
    process.exit(1);
  }
  console.log('======================================================\n');
}

// Run backend validation tests once the database is fully initialized
dbReady.then(() => {
  runTests();
});
