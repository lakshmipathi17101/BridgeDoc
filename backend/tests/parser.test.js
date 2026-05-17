// backend/tests/parser.test.js
//
// Unit tests for the extension → language map. These are the cheapest
// possible tests but they prevent a real class of silent bugs: someone
// adds a new extension to EXT_TO_LANGUAGE but forgets to add it to
// SUPPORTED_LANGUAGES, or vice versa.

'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const { detectLanguage, isSupported } = require('../src/services/parser');

test('detectLanguage: known extensions', () => {
  assert.equal(detectLanguage('face.cpp'), 'C++');
  assert.equal(detectLanguage('Face.CPP'), 'C++'); // case-insensitive
  assert.equal(detectLanguage('detector.hpp'), 'C++');
  assert.equal(detectLanguage('main.cc'), 'C++');
  assert.equal(detectLanguage('helper.c'), 'C');
  assert.equal(detectLanguage('feature.py'), 'Python');
  assert.equal(detectLanguage('script.m'), 'MATLAB');
  assert.equal(detectLanguage('lib.rs'), 'Rust');
});

test('detectLanguage: unknown / no extension', () => {
  assert.equal(detectLanguage('README'), 'Unknown');
  assert.equal(detectLanguage('garbage.xyz'), 'Unknown');
  assert.equal(detectLanguage(''), 'Unknown');
});

test('isSupported: Week 1 supported languages', () => {
  assert.equal(isSupported('C++'), true);
  assert.equal(isSupported('Python'), true);
  assert.equal(isSupported('MATLAB'), false); // runbook: C++ and Python only for Week 1
  assert.equal(isSupported('Rust'), false);
  assert.equal(isSupported('Unknown'), false);
});
