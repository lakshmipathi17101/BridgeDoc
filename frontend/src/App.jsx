// frontend/src/App.jsx
//
// State machine: idle → loading → result | error → (reset) → idle.
// Keep this dumb. All API logic is in api.js, all rendering is in the
// child components. This file is just the glue.

import { useState } from 'react';
import Upload from './components/Upload.jsx';
import Report from './components/Report.jsx';
import { uploadForAnalysis } from './api.js';

const STATE = { IDLE: 'idle', LOADING: 'loading', RESULT: 'result', ERROR: 'error' };

export default function App() {
  const [phase, setPhase] = useState(STATE.IDLE);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const onAnalyze = async (file) => {
    setPhase(STATE.LOADING);
    setError(null);
    setResult(null);
    try {
      const body = await uploadForAnalysis(file);
      setResult(body);
      setPhase(STATE.RESULT);
    } catch (err) {
      setError({ message: err.message, code: err.code });
      setPhase(STATE.ERROR);
    }
  };

  const reset = () => {
    setPhase(STATE.IDLE);
    setResult(null);
    setError(null);
  };

  return (
    <div className="app">
      <header className="app__header">
        <div className="brand">
          <span className="brand__mark">B</span>
          <span className="brand__name">BridgeDoc</span>
        </div>
        <span className="brand__tag">Research-to-production codebase intelligence</span>
      </header>

      <main className="app__main">
        {phase === STATE.IDLE && (
          <Upload onAnalyze={onAnalyze} />
        )}

        {phase === STATE.LOADING && (
          <div className="loading" role="status" aria-live="polite">
            <div className="spinner" aria-hidden="true" />
            <div className="loading__text">
              Analyzing your file…
              <div className="muted">This usually takes 5–15 seconds.</div>
            </div>
          </div>
        )}

        {phase === STATE.RESULT && result && (
          <Report result={result} onReset={reset} />
        )}

        {phase === STATE.ERROR && error && (
          <div className="error" role="alert">
            <div className="error__title">Analysis failed</div>
            <div className="error__body">{error.message}</div>
            {error.code && <div className="muted">code: <code>{error.code}</code></div>}
            <button type="button" className="btn btn--primary" onClick={reset}>
              Try again
            </button>
          </div>
        )}
      </main>

      <footer className="app__footer">
        <span className="muted">
          Built with Claude · Backend on Railway · Beta — be kind.
        </span>
      </footer>
    </div>
  );
}
