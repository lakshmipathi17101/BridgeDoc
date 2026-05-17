// frontend/src/api.js
//
// Single source of truth for talking to the BridgeDoc backend. Components
// import { uploadForAnalysis } and don't know anything about fetch, error
// codes, or env vars. That keeps the components small and this module
// trivially unit-testable.

// In dev, leave VITE_API_BASE_URL empty so requests go through Vite's proxy
// at /api → http://localhost:3000. In Vercel production, set it to your
// Railway backend URL.
const API_BASE = (import.meta.env?.VITE_API_BASE_URL || '').replace(/\/$/, '');

export const MAX_FILE_SIZE_KB = 100;

/**
 * Friendly error wrapper. `code` matches the backend's error codes
 * (missing_file, file_too_large, unsupported_language, api_key_missing,
 * upstream_failure, invalid_analysis_response, etc.) plus client-only
 * codes like `network_error` and `file_too_large_client`.
 */
export class AnalyzeError extends Error {
  constructor(message, code, details = {}) {
    super(message);
    this.name = 'AnalyzeError';
    this.code = code;
    this.details = details;
  }
}

/** Maps a backend error body into a user-facing message. */
export function describeError(code, body = {}) {
  switch (code) {
    case 'file_too_large':
    case 'file_too_large_client':
      return `File is larger than ${body.limit_kb || MAX_FILE_SIZE_KB} KB. Try a smaller snippet.`;
    case 'unsupported_language':
      return `BridgeDoc currently supports C++ and Python. Detected: ${body.detected || 'unknown'}.`;
    case 'missing_file':
      return 'No file was attached. Pick a .cpp or .py file and try again.';
    case 'api_key_missing':
      return 'The server is missing an Anthropic API key. Tell the operator.';
    case 'invalid_analysis_response':
      return 'Claude returned an unexpected response. Try again — this is usually transient.';
    case 'upstream_failure':
      return 'The Claude API failed. Try again in a moment.';
    case 'network_error':
      return 'Could not reach the BridgeDoc server. Is the backend running?';
    default:
      return body.message || 'Something went wrong. Try again.';
  }
}

/**
 * Upload a single file for analysis. Returns the parsed JSON body on
 * success, throws AnalyzeError on any failure.
 *
 * @param {File} file
 * @returns {Promise<{filename:string, language:string, size_kb:number, elapsed_ms:number, analysis:object}>}
 */
export async function uploadForAnalysis(file) {
  if (!file) {
    throw new AnalyzeError('No file selected.', 'missing_file');
  }
  const sizeKB = file.size / 1024;
  if (sizeKB > MAX_FILE_SIZE_KB) {
    throw new AnalyzeError(
      describeError('file_too_large_client', { limit_kb: MAX_FILE_SIZE_KB }),
      'file_too_large_client',
      { limit_kb: MAX_FILE_SIZE_KB, actual_kb: sizeKB }
    );
  }

  const fd = new FormData();
  fd.append('file', file, file.name);

  let res;
  try {
    res = await fetch(`${API_BASE}/api/analyze`, { method: 'POST', body: fd });
  } catch (err) {
    throw new AnalyzeError(describeError('network_error'), 'network_error', {
      cause: err.message,
    });
  }

  let body = {};
  try {
    body = await res.json();
  } catch {
    // server returned non-JSON; keep body = {}
  }

  if (!res.ok) {
    const code = body.error || 'unknown_error';
    throw new AnalyzeError(describeError(code, body), code, body);
  }
  return body;
}

/** GET /health — used by the smoke script and a future status pill. */
export async function checkHealth() {
  const res = await fetch(`${API_BASE}/health`);
  if (!res.ok) throw new AnalyzeError('Server is not healthy.', 'unhealthy');
  return res.json();
}
