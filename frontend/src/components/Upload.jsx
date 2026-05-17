// frontend/src/components/Upload.jsx
//
// Drag-and-drop or click-to-pick a single file. Does a client-side size
// precheck so we don't waste a roundtrip for >100KB files. Calling
// `onAnalyze(file)` is the parent's cue to flip into loading state.

import { useCallback, useRef, useState } from 'react';
import { MAX_FILE_SIZE_KB } from '../api.js';

const ACCEPT = '.cpp,.cc,.cxx,.hpp,.h,.c,.py';

export default function Upload({ onAnalyze, disabled = false }) {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState(null);

  const accept = useCallback((picked) => {
    if (!picked) return;
    setLocalError(null);
    const sizeKB = picked.size / 1024;
    if (sizeKB > MAX_FILE_SIZE_KB) {
      setLocalError(
        `File is ${sizeKB.toFixed(1)} KB — over the ${MAX_FILE_SIZE_KB} KB limit. Try a smaller snippet.`
      );
      setFile(null);
      return;
    }
    setFile(picked);
  }, []);

  const onDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    const picked = e.dataTransfer.files?.[0];
    accept(picked);
  };

  return (
    <div className="upload">
      <div
        className={`dropzone ${dragging ? 'dropzone--active' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        aria-label="Choose a code file or drop one here"
      >
        <div className="dropzone__inner">
          <div className="dropzone__icon" aria-hidden="true">↑</div>
          <div className="dropzone__primary">
            {file ? file.name : 'Drop a C++ or Python file here'}
          </div>
          <div className="dropzone__secondary">
            {file
              ? `${(file.size / 1024).toFixed(1)} KB · ready to analyze`
              : `or click to pick a file (max ${MAX_FILE_SIZE_KB} KB)`}
          </div>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          style={{ display: 'none' }}
          onChange={(e) => accept(e.target.files?.[0])}
        />
      </div>

      {localError && (
        <div className="error error--inline" role="alert">{localError}</div>
      )}

      <div className="upload__actions">
        <button
          type="button"
          className="btn btn--primary"
          disabled={!file || disabled}
          onClick={() => file && onAnalyze(file)}
        >
          Analyze
        </button>
        {file && !disabled && (
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => {
              setFile(null);
              setLocalError(null);
              if (inputRef.current) inputRef.current.value = '';
            }}
          >
            Clear
          </button>
        )}
      </div>
    </div>
  );
}
