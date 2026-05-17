// backend/tests/analyze.route.test.js
//
// HTTP integration tests for POST /api/analyze. Boots the real Express
// app in mock mode on an ephemeral port and hits it via fetch. No API
// key needed. Validates:
//
//   - 200 on a good upload (returns analysis with the expected fields)
//   - 400 on missing file
//   - 413 on file over the 100KB cap
//   - 415 on unsupported language (e.g. .js right now)
//   - GET /health returns ok
//
// If any of these fail, Week 2 is not done.

'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

process.env.BRIDGEDOC_MOCK = '1';
process.env.MAX_FILE_SIZE_KB = process.env.MAX_FILE_SIZE_KB || '100';

const { createApp } = require('../src/app');

let server;
let baseUrl;

before(async () => {
  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

// Tiny helper to build a multipart/form-data body without pulling in
// form-data or supertest. Node 18+ has native FormData/Blob.
function makeForm(name, content, fieldName = 'file') {
  const fd = new FormData();
  fd.append(fieldName, new Blob([content], { type: 'text/plain' }), name);
  return fd;
}

test('GET /health returns ok and reports mock mode', async () => {
  const res = await fetch(`${baseUrl}/health`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, 'ok');
  assert.equal(body.mock, true);
});

test('POST /api/analyze returns analysis for a small C++ file', async () => {
  const body = makeForm('hello.cpp', '#include <iostream>\nint main(){return 0;}');
  const res = await fetch(`${baseUrl}/api/analyze`, { method: 'POST', body });
  assert.equal(res.status, 200, `expected 200, got ${res.status}`);
  const data = await res.json();
  assert.equal(data.filename, 'hello.cpp');
  assert.equal(data.language, 'C++');
  assert.ok(data.analysis);
  assert.ok(data.analysis.summary);
  assert.ok(Array.isArray(data.analysis.inputs));
  assert.ok(Array.isArray(data.analysis.outputs));
  assert.equal(typeof data.analysis.estimated_integration_hours, 'number');
  assert.equal(typeof data.elapsed_ms, 'number');
});

test('POST /api/analyze accepts a Python file', async () => {
  const body = makeForm('thing.py', 'print("hi")\n');
  const res = await fetch(`${baseUrl}/api/analyze`, { method: 'POST', body });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.language, 'Python');
});

test('POST /api/analyze returns 400 when no file is attached', async () => {
  const res = await fetch(`${baseUrl}/api/analyze`, { method: 'POST', body: new FormData() });
  assert.equal(res.status, 400);
  const data = await res.json();
  assert.equal(data.error, 'missing_file');
});

test('POST /api/analyze returns 415 for unsupported language (.js)', async () => {
  const body = makeForm('something.js', 'console.log("nope")');
  const res = await fetch(`${baseUrl}/api/analyze`, { method: 'POST', body });
  assert.equal(res.status, 415);
  const data = await res.json();
  assert.equal(data.error, 'unsupported_language');
  assert.equal(data.detected, 'JavaScript');
});

test('POST /api/analyze returns 413 when file exceeds 100KB', async () => {
  // 110 KB of content
  const big = '// pad\n'.repeat(Math.ceil((110 * 1024) / 7));
  const body = makeForm('big.cpp', big);
  const res = await fetch(`${baseUrl}/api/analyze`, { method: 'POST', body });
  assert.equal(res.status, 413, `expected 413, got ${res.status}`);
  const data = await res.json();
  assert.equal(data.error, 'file_too_large');
  assert.equal(data.limit_kb, 100);
});

test('Unknown route returns 404 JSON', async () => {
  const res = await fetch(`${baseUrl}/api/nope`);
  assert.equal(res.status, 404);
  const data = await res.json();
  assert.equal(data.error, 'not_found');
});
