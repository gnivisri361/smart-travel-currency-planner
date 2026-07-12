const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Enable Cross-Origin Resource Sharing
app.use(cors());

// Enable parsing of JSON body requests
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Log requests in development
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// Import database to trigger schema check & initialization
require('./db');

// Import and bind core API routes
const apiRouter = require('./routes/api');
app.use('/api', apiRouter);

// Serve static UI assets
app.use(express.static(path.join(__dirname, '..', 'public')));

// Fallback all non-API routing to index.html for Single Page App client routing
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('Unhandled server error:', err.stack);
  res.status(500).json({ error: 'Internal Server Error' });
});

app.listen(PORT, () => {
  console.log(`Smart Travel Currency Planner running at http://localhost:${PORT}`);
});
