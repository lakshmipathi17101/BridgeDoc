// backend/src/app.js
//
// Express app factory. Returns the configured app WITHOUT calling
// app.listen(). Splitting "build the app" from "start the server" is what
// lets us run real HTTP integration tests against routes (the tests boot
// the app on an ephemeral port, hit it via fetch, and shut it down).
//
// src/index.js is the only place that actually listens.

'use strict';

const express = require('express');
const analyzeRouter = require('./routes/analyze');

function createApp() {
  const app = express();

  // We accept JSON bodies on non-upload routes (e.g. future /api/reports).
  // The /api/analyze route uses multer, not this parser.
  app.use(express.json({ limit: '256kb' }));

  // Liveness probe. Used by Railway / smoke tests / "is the server up?" checks.
  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'bridgedoc-backend',
      mock: process.env.BRIDGEDOC_MOCK === '1' || process.env.BRIDGEDOC_MOCK === 'true',
      time: new Date().toISOString(),
    });
  });

  app.use('/api', analyzeRouter);

  // 404 fallback for anything we didn't route.
  app.use((req, res) => {
    res.status(404).json({ error: 'not_found', path: req.originalUrl });
  });

  // Catch-all error handler. Keeps stack traces out of responses but logs
  // them so we can debug locally.
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    console.error('[express:error]', err);
    res.status(500).json({ error: 'internal_error', message: err.message });
  });

  return app;
}

module.exports = { createApp };
