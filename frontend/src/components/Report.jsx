// frontend/src/components/Report.jsx
//
// Renders a validated analysis object (the `analysis` field returned by
// POST /api/analyze). Pure presentation — no fetching, no state.

const Section = ({ title, children }) => (
  <section className="report__section">
    <h2 className="report__h2">{title}</h2>
    {children}
  </section>
);

const Pill = ({ children, tone }) => (
  <span className={`pill ${tone ? `pill--${tone}` : ''}`}>{children}</span>
);

export default function Report({ result, onReset }) {
  if (!result) return null;
  const { filename, language, size_kb, elapsed_ms, analysis } = result;

  return (
    <div className="report">
      <header className="report__header">
        <div>
          <h1 className="report__h1">{filename}</h1>
          <div className="report__meta">
            <Pill tone="muted">{language}</Pill>
            <Pill tone="muted">{size_kb} KB</Pill>
            <Pill tone="muted">{(elapsed_ms / 1000).toFixed(1)}s</Pill>
            <Pill tone="accent">
              ~{analysis.estimated_integration_hours}h to integrate
            </Pill>
          </div>
        </div>
        <button type="button" className="btn btn--ghost" onClick={onReset}>
          Analyze another file
        </button>
      </header>

      <Section title="Summary">
        <p className="report__summary">{analysis.summary}</p>
      </Section>

      <Section title="Inputs">
        {analysis.inputs.length === 0 ? (
          <p className="muted">No inputs detected.</p>
        ) : (
          <table className="table">
            <thead>
              <tr><th>Name</th><th>Type</th><th>Description</th><th>Constraints</th></tr>
            </thead>
            <tbody>
              {analysis.inputs.map((i, idx) => (
                <tr key={idx}>
                  <td><code>{i.name}</code></td>
                  <td><code>{i.type}</code></td>
                  <td>{i.description}</td>
                  <td className="muted">{i.constraints || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      <Section title="Outputs">
        {analysis.outputs.length === 0 ? (
          <p className="muted">No outputs detected.</p>
        ) : (
          <table className="table">
            <thead>
              <tr><th>Name</th><th>Type</th><th>Description</th></tr>
            </thead>
            <tbody>
              {analysis.outputs.map((o, idx) => (
                <tr key={idx}>
                  <td><code>{o.name}</code></td>
                  <td><code>{o.type}</code></td>
                  <td>{o.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      <Section title="Dependencies">
        <div className="chips">
          {analysis.dependencies.length === 0 ? (
            <span className="muted">None</span>
          ) : (
            analysis.dependencies.map((d, idx) => (
              <span key={idx} className="chip"><code>{d}</code></span>
            ))
          )}
        </div>
      </Section>

      <Section title={`Integration guide (${analysis.integration_guide.language})`}>
        <p>{analysis.integration_guide.approach}</p>
        <pre className="code">
          <code>{analysis.integration_guide.example_code}</code>
        </pre>
      </Section>

      <Section title="Production architecture">
        <p className="report__paragraph">
          {analysis.architecture_recommendation}
        </p>
      </Section>

      <Section title="Risks">
        {analysis.risks.length === 0 ? (
          <p className="muted">None flagged.</p>
        ) : (
          <ul className="risks">
            {analysis.risks.map((r, idx) => (
              <li key={idx}>{r}</li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
