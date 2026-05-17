#!/usr/bin/env node
// backend/scripts/run-mock.js
//
// Cross-platform launcher: sets BRIDGEDOC_MOCK=1 then forks the normal
// server. Saves us a `cross-env` dependency and works the same on
// Windows, macOS, and Linux. Use this when you want to develop the
// frontend / hit /api/analyze without burning API credits.

'use strict';

const { spawn } = require('node:child_process');
const path = require('node:path');

const env = { ...process.env, BRIDGEDOC_MOCK: '1' };
const entry = path.resolve(__dirname, '..', 'src', 'index.js');

const child = spawn(process.execPath, ['--watch', entry], {
  env,
  stdio: 'inherit',
});

child.on('exit', (code) => process.exit(code ?? 0));
