'use client';

import { useState } from 'react';

const CATEGORIES = ['Harassment', 'Fraud', 'Safety', 'Corruption', 'Discrimination', 'Other'];

function riskColor(v) {
  if (v >= 60) return 'var(--red)';
  if (v >= 30) return 'var(--amber)';
  return 'var(--green)';
}

function Score({ label, value }) {
  return (
    <div className="score">
      <div className="num" style={{ color: riskColor(value) }}>{value}%</div>
      <div className="lbl">{label}</div>
      <div className="bar"><i style={{ width: `${value}%`, background: riskColor(value) }} /></div>
    </div>
  );
}

export default function Home() {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Harassment');
  const [text, setText] = useState('');
  const [result, setResult] = useState(null);
  const [scrubbed, setScrubbed] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [trackingCode, setTrackingCode] = useState('');

  async function analyse(sourceText) {
    setBusy('analyse'); setError('');
    try {
      const res = await fetch('/api/analyse', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, category, text: sourceText }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Analysis failed');
      setResult(data);
      setScrubbed(data.scrubbedText);
    } catch (e) { setError(e.message); }
    setBusy('');
  }

  async function submit() {
    setBusy('submit'); setError('');
    try {
      const res = await fetch('/api/submit', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title, category, scrubbedText: scrubbed,
          riskBefore: result.riskBefore, riskAfter: result.riskAfter, source: result.source,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Submission failed');
      setTrackingCode(data.trackingCode);
    } catch (e) { setError(e.message); }
    setBusy('');
  }

  function reset() {
    setTitle(''); setText(''); setResult(null); setScrubbed(''); setTrackingCode(''); setError('');
  }

  return (
    <>
      <section className="hero">
        <h1>Anonymous tools protect your name.<br /><em>SafeVoice protects your words.</em></h1>
        <p>Your complaint can identify you even when your name is hidden — names, “my manager”,
           exact dates, small-team details. SafeVoice finds those identity leaks, scores the risk,
           scrubs your report with every change explained, and only then submits it.</p>
      </section>

      <section className="steps">
        <div className="step"><b>1</b><h3>Write it your way</h3>
          <p>Title, category, description. No account. Nothing is stored at this step.</p></div>
        <div className="step"><b>2</b><h3>Analyse &amp; scrub</h3>
          <p>AI (with a rule-engine fallback) finds identity leaks and shows your risk score before → after.</p></div>
        <div className="step"><b>3</b><h3>Approve the safe version</h3>
          <p>Edit the scrubbed text, re-analyse, submit only when you are comfortable.</p></div>
        <div className="step"><b>4</b><h3>Track anonymously</h3>
          <p>A one-time tracking code follows your case. Only its hash is stored.</p></div>
      </section>

      {trackingCode ? (
        <section className="card" id="report">
          <h2>Report submitted anonymously ✓</h2>
          <p className="sub">Save this tracking code now — it is shown only once and is the only way
             to follow your case. Your original text was discarded; only the scrubbed version exists.</p>
          <div className="code-box">
            <div>Your tracking code</div>
            <div className="code">{trackingCode}</div>
            <div>Use it on the Track page to see status updates.</div>
          </div>
          <a className="btn" href="/track">Track this case</a>{' '}
          <button className="btn secondary" onClick={reset}>Write another report</button>
        </section>
      ) : (
        <section className="card" id="report">
          <h2>Make an anonymous report</h2>
          <p className="sub">Write naturally — SafeVoice will show you exactly what could identify
             you before anything is submitted.</p>
          <label htmlFor="title">Title</label>
          <input id="title" value={title} onChange={(e) => setTitle(e.target.value)}
                 placeholder="e.g. Repeated verbal abuse in team meetings" maxLength={200} />
          <label htmlFor="category">Category</label>
          <select id="category" value={category} onChange={(e) => setCategory(e.target.value)}>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
          <label htmlFor="text">Your report</label>
          <textarea id="text" value={text} onChange={(e) => setText(e.target.value)}
            placeholder="Describe what happened, in your own words…" maxLength={10000} />
          <button className="btn" disabled={busy === 'analyse' || !text.trim()}
                  onClick={() => analyse(text)}>
            {busy === 'analyse' ? 'Analysing…' : 'Analyse & Scrub'}
          </button>
          <div className="privacy">🔒 Analysis is stateless — nothing you type here is stored.
            Submission stores only the scrubbed version you approve, plus a hashed tracking code.</div>
          {error && <div className="error">{error}</div>}

          {result && (
            <div style={{ marginTop: 28 }}>
              <h2>Identifiability risk{' '}
                <span className={`badge ${result.source === 'GEMINI' ? 'gemini' : 'rule'}`}>
                  {result.source === 'GEMINI' ? 'AI-scrubbed (Gemini)' : 'Rule-engine scrubbed'}
                </span>
              </h2>
              <div className="scores">
                <Score label="Before scrubbing" value={result.riskBefore} />
                <div className="arrow">→</div>
                <Score label="After scrubbing" value={result.riskAfter} />
              </div>
              <div className="cols">
                <div className="pane"><h4>Your original (never stored)</h4>{text}</div>
                <div className="pane"><h4>Scrubbed version (editable)</h4>
                  <textarea value={scrubbed} onChange={(e) => setScrubbed(e.target.value)} maxLength={10000} />
                </div>
              </div>
              {result.changes.length > 0 ? (
                <div className="changes">
                  <h3 style={{ color: 'var(--teal2)', marginBottom: 12 }}>
                    {result.changes.length} change{result.changes.length === 1 ? '' : 's'} — and why</h3>
                  {result.changes.map((c, i) => (
                    <div className="change" key={i}>
                      <span className="type">{c.type}</span><br />
                      <del>{c.original}</del> → <ins>{c.replacement}</ins><br />
                      <span className="reason">{c.reason}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="privacy">No identity leaks detected — your report already looks safe to submit.</div>
              )}
              <button className="btn secondary" disabled={busy === 'analyse' || !scrubbed.trim()}
                      onClick={() => analyse(scrubbed)}>
                Re-analyse edited version
              </button>{' '}
              <button className="btn accent" disabled={busy === 'submit' || !scrubbed.trim()} onClick={submit}>
                {busy === 'submit' ? 'Submitting…' : 'Submit scrubbed report anonymously'}
              </button>
            </div>
          )}
        </section>
      )}
    </>
  );
}
