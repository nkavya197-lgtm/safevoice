'use client';

import { useState } from 'react';

const STATUS_LABEL = {
  RECEIVED: 'Received', UNDER_REVIEW: 'Under review',
  ACTION_TAKEN: 'Action taken', CLOSED: 'Closed',
};

export default function Track() {
  const [code, setCode] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function lookup(e) {
    e.preventDefault();
    setBusy(true); setError(''); setResult(null);
    try {
      const res = await fetch('/api/track', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Lookup failed');
      setResult(data);
    } catch (err) { setError(err.message); }
    setBusy(false);
  }

  return (
    <section className="card" style={{ maxWidth: 720, margin: '20px auto' }}>
      <h2>Track your case</h2>
      <p className="sub">Enter the tracking code you received when you submitted.
         No account, no name — the code is the only key.</p>
      <form onSubmit={lookup}>
        <label htmlFor="code">Tracking code</label>
        <input id="code" value={code} onChange={(e) => setCode(e.target.value)}
               placeholder="SV-XXXX-XXXX-XXXX" autoComplete="off" />
        <button className="btn" disabled={busy || !code.trim()}>
          {busy ? 'Checking…' : 'Check status'}
        </button>
      </form>
      <p className="muted" style={{ marginTop: 14 }}>
        Trying the demo? Seeded cases: SV-DEMO-0001 … SV-DEMO-0004.
      </p>
      {error && <div className="error">{error}</div>}
      {result && (
        <div style={{ marginTop: 24 }}>
          <h3 style={{ color: 'var(--teal2)' }}>{result.title}</h3>
          <p style={{ margin: '8px 0' }}>
            <span className="badge status">{STATUS_LABEL[result.status] || result.status}</span>{' '}
            <span className="muted">{result.category} · submitted {new Date(result.createdAt).toLocaleDateString()}</span>
          </p>
          <div className="timeline">
            {result.updates.map((u, i) => (
              <div className="event" key={i}>
                <b>{STATUS_LABEL[u.status] || u.status}</b>
                <div className="when">{new Date(u.createdAt).toLocaleString()}</div>
                <div>{u.note}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
