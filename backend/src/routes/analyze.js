// backend/src/routes/analyze.js
//
// POST /api/analyze
// multipart/form-data with a single `file` field.
// Returns the Claude analysis JSON (or a clear error).
//
// Week 2 deliverable per the runbook:
//   curl -X POST -F 'file=@test.cpp' http://localhost:3000/api/analyze

'use strict';

const express = require('express');
const multer = require('multer');

const { analyzeCode } = require('../services/claude');
const { detectLanguage, isSupported, SUPPORTED_LANGUAGES } = require('../services/parser');

const router = express.Router();

const MAX_FILE_SIZE_KB = Number(process.env.MAX_FILE_SIZE_KB || 100);
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_KB * 1024;

// In-memory storage — file goes straight to req.file.buffer. Avoids
// disk writes and keeps the request hot-path fast. 100KB cap means
// memory pressure is irrelevant.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
    fields: 5,
  },
});

// We wrap multer's middleware so we can translate its errors into our
// uniform JSON error shape instead of letting them bubble to Express'
// default HTML handler.
function uploadSingle(fieldName) {
  const mw = upload.single(fieldName);
  return (req, res, next) => {
    mw(req, res, (err) => {
      if (!err) return next();
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({
          error: 'file_too_large',
          message: `File exceeds the ${MAX_FILE_SIZE_KB} KB limit.`,
          limit_kb: MAX_FILE_SIZE_KB,
        });
      }
      return res.status(400).json({
        error: 'upload_failed',
        message: err.message,
      });
    });
  };
}

router.post('/analyze', uploadSingle('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({
      error: 'missing_file',
      message: "Expected a multipart 'file' field. Try: curl -F 'file=@your.cpp' ...",
    });
  }

  const filename = req.file.originalname || 'unknown';
  const language = detectLanguage(filename);

  if (!isSupported(language)) {
    return res.status(415).json({
      error: 'unsupported_language',
      message: `BridgeDoc currently supports: ${[...SUPPORTED_LANGUAGES].join(', ')}.`,
      detected: language,
      filename,
    });
  }

  // Decode buffer as UTF-8 source code.
  const fileContent = req.file.buffer.toString('utf8');
  const sizeKB = req.file.size / 1024;

  try {
    const startedAt = Date.now();
    const analysis = await analyzeCode(filename, fileContent, language);
    const elapsed_ms = Date.now() - startedAt;

    return res.json({
      filename,
      language,
      size_kb: Number(sizeKB.toFixed(2)),
      elapsed_ms,
      analysis,
    });
  } catch (err) {
    // Differentiate "Claude returned bad data twice" from "API/network blew up".
    const zod = err.name === 'ZodError';
    const missingKey = /ANTHROPIC_API_KEY/.test(err.message || '');

    if (missingKey) {
      return res.status(503).json({
        error: 'api_key_missing',
        message: err.message,
      });
    }

    return res.status(502).json({
      error: zod ? 'invalid_analysis_response' : 'upstream_failure',
      message: zod
        ? 'Claude returned JSON that did not match the expected schema, even after retry.'
        : err.message,
    });
  }
});

module.exports = router;
