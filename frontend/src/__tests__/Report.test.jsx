// Render test for Report.jsx. Catches prop-shape regressions: if the
// backend's analysis schema changes and the Report component reads a
// field that no longer exists, this test fails loudly.

import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import Report from '../components/Report.jsx';

const sample = {
  filename: 'face_detector.cpp',
  language: 'C++',
  size_kb: 1.82,
  elapsed_ms: 7234,
  analysis: {
    summary: 'Detects faces in an image using Haar cascades.',
    inputs: [{ name: 'frame', type: 'cv::Mat', description: 'BGR image', constraints: 'non-empty' }],
    outputs: [{ name: 'faces', type: 'vector<Rect>', description: 'bounding boxes' }],
    dependencies: ['opencv'],
    integration_guide: {
      language: 'Node.js',
      approach: 'wrap as a child_process',
      example_code: "spawn('./detector', [path])",
    },
    architecture_recommendation: 'Run as a REST microservice.',
    risks: ['Cascade misses small faces', 'GPU not used'],
    estimated_integration_hours: 6,
  },
};

describe('Report', () => {
  it('renders the headline metadata', () => {
    render(<Report result={sample} onReset={() => {}} />);
    expect(screen.getByText('face_detector.cpp')).toBeInTheDocument();
    expect(screen.getByText('C++')).toBeInTheDocument();
    expect(screen.getByText('1.82 KB')).toBeInTheDocument();
    expect(screen.getByText(/~6h to integrate/)).toBeInTheDocument();
  });

  it('renders summary, inputs, outputs, deps, risks', () => {
    render(<Report result={sample} onReset={() => {}} />);
    expect(screen.getByText(/Detects faces/)).toBeInTheDocument();
    expect(screen.getByText('frame')).toBeInTheDocument();
    expect(screen.getByText('faces')).toBeInTheDocument();
    expect(screen.getByText('opencv')).toBeInTheDocument();
    expect(screen.getByText('Cascade misses small faces')).toBeInTheDocument();
  });

  it('fires onReset when the "Analyze another file" button is clicked', () => {
    let called = 0;
    render(<Report result={sample} onReset={() => { called += 1; }} />);
    fireEvent.click(screen.getByRole('button', { name: /Analyze another file/i }));
    expect(called).toBe(1);
  });

  it('renders nothing when no result is passed', () => {
    const { container } = render(<Report result={null} onReset={() => {}} />);
    expect(container.firstChild).toBeNull();
  });
});
