// API client unit tests. Stubs global fetch so we exercise the error-code
// → friendly-message mapping without touching the real backend.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { uploadForAnalysis, describeError, AnalyzeError, MAX_FILE_SIZE_KB } from '../api.js';

function makeFile({ name = 'x.cpp', size = 100, type = 'text/plain' } = {}) {
  // jsdom File honours `size` via the array content length.
  const buf = new Uint8Array(size);
  return new File([buf], name, { type });
}

function mockFetch(status, body) {
  global.fetch = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  });
}

describe('describeError', () => {
  it('handles every known backend error code', () => {
    expect(describeError('file_too_large', { limit_kb: 100 })).toMatch(/larger than 100/);
    expect(describeError('unsupported_language', { detected: 'JavaScript' })).toMatch(/JavaScript/);
    expect(describeError('missing_file')).toMatch(/No file was attached/);
    expect(describeError('api_key_missing')).toMatch(/Anthropic API key/);
    expect(describeError('invalid_analysis_response')).toMatch(/unexpected response/);
    expect(describeError('upstream_failure')).toMatch(/Claude API failed/);
    expect(describeError('network_error')).toMatch(/Could not reach/);
  });

  it('falls back to body.message for unknown codes', () => {
    expect(describeError('weird', { message: 'specifically this' })).toBe('specifically this');
  });
});

describe('uploadForAnalysis', () => {
  beforeEach(() => { global.fetch = undefined; });
  afterEach(() => { vi.restoreAllMocks(); });

  it('throws missing_file when called with no file', async () => {
    await expect(uploadForAnalysis(null)).rejects.toMatchObject({
      name: 'AnalyzeError',
      code: 'missing_file',
    });
  });

  it('throws file_too_large_client before sending if file exceeds cap', async () => {
    const big = makeFile({ size: (MAX_FILE_SIZE_KB + 1) * 1024 });
    const fetchSpy = vi.fn();
    global.fetch = fetchSpy;
    await expect(uploadForAnalysis(big)).rejects.toMatchObject({
      code: 'file_too_large_client',
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('returns parsed body on 200', async () => {
    mockFetch(200, { filename: 'x.cpp', analysis: { summary: 'ok' } });
    const out = await uploadForAnalysis(makeFile());
    expect(out.filename).toBe('x.cpp');
  });

  it('translates backend 415 into a friendly AnalyzeError', async () => {
    mockFetch(415, { error: 'unsupported_language', detected: 'JavaScript' });
    await expect(uploadForAnalysis(makeFile({ name: 'x.js' }))).rejects.toMatchObject({
      code: 'unsupported_language',
      message: expect.stringContaining('JavaScript'),
    });
  });

  it('treats fetch rejection as network_error', async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error('boom'));
    await expect(uploadForAnalysis(makeFile())).rejects.toMatchObject({
      code: 'network_error',
    });
  });
});

describe('AnalyzeError', () => {
  it('preserves code and details', () => {
    const e = new AnalyzeError('msg', 'thing', { x: 1 });
    expect(e.code).toBe('thing');
    expect(e.details.x).toBe(1);
    expect(e instanceof Error).toBe(true);
  });
});
