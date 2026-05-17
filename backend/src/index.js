#!/usr/bin/env node
// backend/src/index.js
//
// Bootstrap: load env, build the app, listen on PORT. Keep this file
// boring — all real logic lives in app.js and the routes/ folder so it
// stays testable.

'use strict';

require('dotenv').config();

const { createApp } = require('./app');

const PORT = Number(process.env.PORT || 3000);
const app = createApp();

app.listen(PORT, () => {
  const mock =
    process.env.BRIDGEDOC_MOCK === '1' || process.env.BRIDGEDOC_MOCK === 'true';
  console.log(
    `  ✓ BridgeDoc backend listening on http://localhost:${PORT}` +
      (mock ? '  [MOCK MODE — no real Claude calls]' : '')
  );
  console.log(`    Health:  GET  http://localhost:${PORT}/health`);
  console.log(`    Analyze: POST http://localhost:${PORT}/api/analyze  (multipart 'file')`);
});
