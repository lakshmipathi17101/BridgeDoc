// backend/tests/claude.schema.test.js
//
// Unit tests for the Zod schema and the mock-mode short-circuit. These
// don't touch the network and don't need an API key.

'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const {
  AnalysisSchema,
  analyzeCode,
  buildMockAnalysis,
  isMockMode,
} = require('../src/services/claude');

const validAnalysis = {
  summary: 'Does a thing.',
  inputs: [{ name: 'x', type: 'int', description: 'd', constraints: '0..1' }],
  outputs: [{ name: 'y', type: 'int', description: 'd' }],
  dependencies: ['libfoo'],
  integration_guide: {
    language: 'Node.js',
    approach: 'child_process',
    example_code: "spawn('x')",
  },
  architecture_recommendation: 'wrap as service',
  risks: ['gpu memory'],
  estimated_integration_hours: 8,
};

test('AnalysisSchema accepts a complete valid object', () => {
  const parsed = AnalysisSchema.parse(validAnalysis);
  assert.equal(parsed.summary, 'Does a thing.');
  assert.equal(parsed.inputs.length, 1);
});

test('AnalysisSchema rejects missing required fields', () => {
  assert.throws(
    () => AnalysisSchema.parse({ summary: 'incomplete' }),
    (err) => err.name === 'ZodError'
  );
});

test('AnalysisSchema rejects wrong type on estimated_integration_hours', () => {
  const bad = { ...validAnalysis, estimated_integration_hours: 'eight' };
  assert.throws(
    () => AnalysisSchema.parse(bad),
    (err) => err.name === 'ZodError'
  );
});

test('buildMockAnalysis is schema-valid', () => {
  const mock = buildMockAnalysis('foo.cpp', 'C++');
  AnalysisSchema.parse(mock); // throws if invalid
  assert.match(mock.summary, /MOCK/);
});

test('isMockMode honours options.mock and env var', () => {
  // explicit option wins over env
  const savedEnv = process.env.BRIDGEDOC_MOCK;
  try {
    process.env.BRIDGEDOC_MOCK = '0';
    assert.equal(isMockMode({ mock: true }), true);
    assert.equal(isMockMode({ mock: false }), false);

    delete process.env.BRIDGEDOC_MOCK;
    assert.equal(isMockMode({}), false);

    process.env.BRIDGEDOC_MOCK = '1';
    assert.equal(isMockMode({}), true);

    process.env.BRIDGEDOC_MOCK = 'true';
    assert.equal(isMockMode({}), true);

    process.env.BRIDGEDOC_MOCK = 'no';
    assert.equal(isMockMode({}), false);
  } finally {
    if (savedEnv === undefined) delete process.env.BRIDGEDOC_MOCK;
    else process.env.BRIDGEDOC_MOCK = savedEnv;
  }
});

test('analyzeCode in mock mode returns valid analysis without API key', async () => {
  const savedKey = process.env.ANTHROPIC_API_KEY;
  delete process.env.ANTHROPIC_API_KEY;
  try {
    const result = await analyzeCode('foo.cpp', '// code', 'C++', { mock: true });
    AnalysisSchema.parse(result); // shape OK
    assert.match(result.summary, /MOCK/);
  } finally {
    if (savedKey !== undefined) process.env.ANTHROPIC_API_KEY = savedKey;
  }
});
