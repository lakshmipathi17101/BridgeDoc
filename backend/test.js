#!/usr/bin/env node
// backend/test.js
//
// Week 1 checkpoint script. Reads a code file from disk, calls Claude,
// prints the validated JSON analysis. Use this to iterate on the system
// prompt against real-ish code.
//
// Usage:
//   node test.js fixtures/face_detector.cpp
//   node test.js fixtures/feature_extractor.py
//   node test.js path/to/your/own/file.py

'use strict';

require('dotenv').config();

const fs = require('fs');
const path = require('path');

const { analyzeCode } = require('./src/services/claude');
const { detectLanguage, isSupported } = require('./src/services/parser');

function fail(msg, code = 1) {
  console.error(`\n  ✗ ${msg}\n`);
  process.exit(code);
}

async function main() {
  const target = process.argv[2];
  if (!target) {
    fail(
      'Usage: node test.js <path-to-code-file>\n    e.g. node test.js fixtures/face_detector.cpp'
    );
  }

  const absPath = path.resolve(process.cwd(), target);
  if (!fs.existsSync(absPath)) {
    fail(`File not found: ${absPath}`);
  }

  const filename = path.basename(absPath);
  const fileContent = fs.readFileSync(absPath, 'utf8');
  const sizeKB = Buffer.byteLength(fileContent, 'utf8') / 1024;
  const maxKB = Number(process.env.MAX_FILE_SIZE_KB || 100);

  if (sizeKB > maxKB) {
    fail(`File is ${sizeKB.toFixed(1)} KB — over the ${maxKB} KB cap.`);
  }

  const language = detectLanguage(filename);
  if (!isSupported(language)) {
    console.warn(
      `  ⚠ ${filename} → "${language}". BridgeDoc officially supports C++ and Python in Week 1.`
    );
    console.warn('    Continuing anyway so you can see the output.\n');
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    fail(
      'ANTHROPIC_API_KEY is not set.\n    Copy backend/.env.example to backend/.env and add your key.'
    );
  }

  console.log(`  → Analysing ${filename} (${language}, ${sizeKB.toFixed(1)} KB)…`);
  const started = Date.now();

  let analysis;
  try {
    analysis = await analyzeCode(filename, fileContent, language);
  } catch (err) {
    if (err.name === 'ZodError') {
      console.error('\n  ✗ Claude returned JSON that did not match the schema:');
      console.error(JSON.stringify(err.issues, null, 2));
      process.exit(2);
    }
    fail(`Analysis failed: ${err.message}`);
  }

  const elapsed = ((Date.now() - started) / 1000).toFixed(1);
  console.log(`  ✓ Done in ${elapsed}s\n`);
  console.log(JSON.stringify(analysis, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
