// backend/src/services/parser.js
//
// File parsing utilities. Right now this just maps extensions to a
// human-readable language label that goes into the Claude prompt. Week 2
// will lean on this from the upload route, so it lives in services/ now.

'use strict';

const path = require('path');

const EXT_TO_LANGUAGE = {
  '.cpp': 'C++',
  '.cc': 'C++',
  '.cxx': 'C++',
  '.hpp': 'C++',
  '.h': 'C/C++',
  '.c': 'C',
  '.py': 'Python',
  '.m': 'MATLAB',
  '.rs': 'Rust',
  '.js': 'JavaScript',
  '.ts': 'TypeScript',
};

// Languages BridgeDoc officially supports in Week 1 (runbook decision).
const SUPPORTED_LANGUAGES = new Set(['C++', 'C', 'C/C++', 'Python']);

function detectLanguage(filename) {
  const ext = path.extname(filename).toLowerCase();
  return EXT_TO_LANGUAGE[ext] || 'Unknown';
}

function isSupported(language) {
  return SUPPORTED_LANGUAGES.has(language);
}

module.exports = { detectLanguage, isSupported, EXT_TO_LANGUAGE, SUPPORTED_LANGUAGES };
