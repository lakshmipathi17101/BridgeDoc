// backend/src/services/claude.js
//
// Core BridgeDoc intelligence layer. Sends a code file to Claude and returns
// a structured JSON analysis. Validates the response shape with Zod and
// retries once on parse/validation failure with a stricter follow-up prompt.
//
// Keep the SYSTEM_PROMPT and ResponseSchema in sync. If you change one,
// change the other and re-run `node test.js` against a fixture.

'use strict';

const Anthropic = require('@anthropic-ai/sdk');
const { z } = require('zod');

const DEFAULT_MODEL = process.env.CLAUDE_MODEL || 'claude-sonnet-4-6';
const MAX_TOKENS = 4096;

// ---------------------------------------------------------------------------
// System prompt — copied verbatim from the BridgeDoc runbook, Section 3.
// Do not modify without re-testing the output against fixtures.
// ---------------------------------------------------------------------------
const SYSTEM_PROMPT = `You are BridgeDoc, an expert software architect specialising in
research-to-production codebase analysis. You help engineering
teams understand and integrate research codebases written by
scientists and researchers who are not professional software
engineers.

When given a codebase or code file, you produce a structured
JSON response with the following fields:
{
  "summary": "2-3 sentence plain English explanation of what
              this code does and its purpose",
  "inputs": [
    {
      "name": "parameter name",
      "type": "data type",
      "description": "what it represents",
      "constraints": "valid ranges, formats, or edge cases"
    }
  ],
  "outputs": [
    {
      "name": "output name",
      "type": "data type",
      "description": "what it returns"
    }
  ],
  "dependencies": ["list of external libraries or system deps"],
  "integration_guide": {
    "language": "Node.js",
    "approach": "how to call this from Node.js (child_process,
                 socket, REST wrapper, etc.)",
    "example_code": "a working code snippet"
  },
  "architecture_recommendation": "1-2 paragraphs on how to
    wrap this in a production service: error handling,
    retry logic, scaling considerations",
  "risks": ["potential issues or gotchas engineering teams
             should know about"],
  "estimated_integration_hours": number
}

Return ONLY valid JSON. No preamble, no markdown, no backticks.`;

// ---------------------------------------------------------------------------
// Zod schema — mirrors the JSON shape above. Used to validate Claude's
// response before we hand it back to the caller. Cheap insurance against
// malformed responses breaking the UI downstream.
// ---------------------------------------------------------------------------
const InputSchema = z.object({
  name: z.string(),
  type: z.string(),
  description: z.string(),
  constraints: z.string().optional().default(''),
});

const OutputSchema = z.object({
  name: z.string(),
  type: z.string(),
  description: z.string(),
});

const IntegrationGuideSchema = z.object({
  language: z.string(),
  approach: z.string(),
  example_code: z.string(),
});

const AnalysisSchema = z.object({
  summary: z.string(),
  inputs: z.array(InputSchema),
  outputs: z.array(OutputSchema),
  dependencies: z.array(z.string()),
  integration_guide: IntegrationGuideSchema,
  architecture_recommendation: z.string(),
  risks: z.array(z.string()),
  estimated_integration_hours: z.number(),
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function getClient() {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error(
      'ANTHROPIC_API_KEY is not set. Copy backend/.env.example to backend/.env and add your key.'
    );
  }
  return new Anthropic({ apiKey });
}

function buildUserPrompt(filename, fileContent, language) {
  return `Analyse the following research codebase file.

Filename: ${filename}
Language detected: ${language}

--- BEGIN CODE ---
${fileContent}
--- END CODE ---

Produce the full JSON analysis as specified in your instructions.`;
}

// Strip accidental ```json fences if the model adds them despite the instruction.
function stripFences(text) {
  return text
    .replace(/^\s*```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim();
}

function parseAndValidate(rawText) {
  const cleaned = stripFences(rawText);
  const parsed = JSON.parse(cleaned); // throws SyntaxError on bad JSON
  return AnalysisSchema.parse(parsed); // throws ZodError on shape mismatch
}

async function callClaude(client, model, userPrompt, extraInstruction = '') {
  const messages = [{ role: 'user', content: userPrompt }];
  if (extraInstruction) {
    messages.push({
      role: 'assistant',
      content: 'I will produce only valid JSON matching the schema, no other text.',
    });
    messages.push({ role: 'user', content: extraInstruction });
  }

  const response = await client.messages.create({
    model,
    max_tokens: MAX_TOKENS,
    system: SYSTEM_PROMPT,
    messages,
  });

  // The SDK returns content as an array of blocks; the first text block holds the JSON.
  const textBlock = response.content.find((b) => b.type === 'text');
  if (!textBlock) {
    throw new Error('Claude response contained no text block.');
  }
  return textBlock.text;
}

// ---------------------------------------------------------------------------
// Mock mode
// ---------------------------------------------------------------------------
// When BRIDGEDOC_MOCK=1 (or options.mock = true), analyzeCode returns a
// canned, schema-valid analysis without calling the Anthropic API. This is
// the keystone of our testability strategy: routes, frontend, and
// integration tests can all run without an API key or burning credits.
//
// Run real Claude calls only when you explicitly want to: leave the env var
// unset, or set BRIDGEDOC_MOCK=0.
function buildMockAnalysis(filename, language) {
  return {
    summary:
      `[MOCK] BridgeDoc would normally call Claude here. This stub analysis ` +
      `is returned because BRIDGEDOC_MOCK=1. File: ${filename} (${language}).`,
    inputs: [
      {
        name: 'input_path',
        type: 'string',
        description: 'Path to an input file the research code reads.',
        constraints: 'Must exist on disk and be readable.',
      },
    ],
    outputs: [
      {
        name: 'result',
        type: 'string',
        description: 'Whatever the research code prints to stdout.',
      },
    ],
    dependencies: ['mock-dependency'],
    integration_guide: {
      language: 'Node.js',
      approach: 'child_process.spawn() — wrap the binary as a subprocess.',
      example_code:
        "const { spawn } = require('child_process');\n" +
        "spawn('./bin/tool', [inputPath]);",
    },
    architecture_recommendation:
      'This is a mock response used for offline testing. Set BRIDGEDOC_MOCK=0 ' +
      'and provide ANTHROPIC_API_KEY to get a real architecture recommendation.',
    risks: ['Mock data — do not show to end users.'],
    estimated_integration_hours: 4,
  };
}

function isMockMode(options) {
  if (options && typeof options.mock === 'boolean') return options.mock;
  return process.env.BRIDGEDOC_MOCK === '1' || process.env.BRIDGEDOC_MOCK === 'true';
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------
/**
 * Analyse a single code file with Claude.
 *
 * @param {string} filename     e.g. "face_detector.cpp"
 * @param {string} fileContent  raw source code (<= MAX_FILE_SIZE_KB)
 * @param {string} language     e.g. "C++", "Python"
 * @param {object} [options]
 * @param {string} [options.model]  override CLAUDE_MODEL for this call
 * @param {boolean} [options.mock]  force mock mode on/off (overrides env)
 * @returns {Promise<object>}   validated analysis object
 */
async function analyzeCode(filename, fileContent, language, options = {}) {
  // Mock short-circuit — validated against the same schema so we can't
  // accidentally drift the mock away from real responses.
  if (isMockMode(options)) {
    const mock = buildMockAnalysis(filename, language);
    return AnalysisSchema.parse(mock);
  }

  const client = getClient();
  const model = options.model || DEFAULT_MODEL;
  const userPrompt = buildUserPrompt(filename, fileContent, language);

  // First attempt
  let raw;
  try {
    raw = await callClaude(client, model, userPrompt);
    return parseAndValidate(raw);
  } catch (err) {
    // Only retry on JSON / schema problems. Network/API errors bubble up.
    const isJsonProblem = err instanceof SyntaxError || err.name === 'ZodError';
    if (!isJsonProblem) throw err;

    // Retry once with a stricter follow-up.
    const stricter =
      'Your previous response was not valid JSON matching the schema. ' +
      'Reply again with ONLY the JSON object — no prose, no markdown fences, ' +
      'no commentary. Ensure all required fields are present.';
    raw = await callClaude(client, model, userPrompt, stricter);
    return parseAndValidate(raw);
  }
}

module.exports = {
  analyzeCode,
  AnalysisSchema,
  SYSTEM_PROMPT,
  DEFAULT_MODEL,
  isMockMode,
  buildMockAnalysis,
};
