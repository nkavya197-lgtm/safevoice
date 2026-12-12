'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';

const CATEGORIES = ['Harassment', 'Fraud', 'Safety', 'Corruption', 'Discrimination', 'Other'];
const STATUSES = ['RECEIVED', 'UNDER_REVIEW', 'ACTION_TAKEN', 'CLOSED'];
const STATUS_LABEL = { RECEIVED: 'Received', UNDER_REVIEW: 'Under review', ACTION_TAKEN: 'Action taken', CLOSED: 'Closed' };

export default function Admin() {
  const router = useRouter();
  const [me, setMe] = useState(null);
  const [stats, setStats] = useState(null);
  const [cases, setCases] = useState([]);
  const [filters, setFilters] = useState({ search: '', category: '', status: '', source: '' });
  const [selected, setSelected] = useState(null);
  const [newStatus, setNewStatus] = useState('UNDER_REVIEW');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const loadCases = useCallback(async (f) => {
    const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
    const res = await fetch(`/api/admin/cases${qs ? `?${qs}` : ''}`);
    if (res.status === 401) { router.push('/login'); return; }
    const data = await res.json();
    setCases(data.items || []);
  }, [router]);

  const loadStats = useCallback(async () => {
    const res = await fetch('/api/admin/stats');
    if (res.ok) setStats(await res.json());
  }, []);

  useEffect(() => {
    (async () => {
      const res = await fetch('/api/me');
      if (!res.ok) { router.push('/login'); return; }
      setMe(await res.json());
      loadCases(filters);
      loadStats();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function applyFilters(next) {
    setFilters(next);
    loadCases(next);
  }

  async function openCase(id) {
    const res = await fetch(`/api/admin/cases/${id}`);
    if (!res.ok) { setError('Could not load case'); return; }
    const data = await res.json();
    setSelected(data);
    setNewStatus(data.status);
    setNote('');
  }

  async function updateStatus() {
    setError('');
    const res = await fetch(`/api/admin/cases/${selected.id}/status`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: newStatus, note }),
    });
    const data = await res.json();
    if (!res.ok) { setError(data.error || 'Update failed'); return; }
    setSelected(data);
    setNote('');
    loadCases(filters);
    loadStats();
  }

  async function logout() {
    await fetch('/api/logout', { method: 'POST' });
    router.push('/');
  }

  if (!me) return <p className="muted">Loading dashboard…</p>;

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <h2 style={{ color: 'var(--teal2)' }}>Investigator dashboard</h2>
        <div>
          <span className="muted">Signed in as <b>{me.username}</b> ({me.role})</span>{' '}
          <button className="btn secondary small" onClick={logout}>Log out</button>
        </div>
      </div>

      {stats && (
        <div className="stats">
          <div className="stat"><div className="num">{stats.total}</div><div className="lbl">Total cases</div></div>
          <div className="stat"><div className="num">{stats.avgRiskBefore}% → {stats.avgRiskAfter}%</div><div className="lbl">Avg identifiability risk</div></div>
          <div className="stat"><div className="num">−{stats.avgRiskReduction} pts</div><div className="lbl">Avg risk reduction</div></div>
          <div className="stat"><div className="num">{stats.aiSharePercent}%</div><div className="lbl">AI-scrubbed (Gemini)</div></div>
          <div className="stat"><div className="num">{stats.storage === 'postgres' ? 'PostgreSQL' : 'Demo memory'}</div><div className="lbl">Storage</div></div>
        </div>
      )}

      <section className="card">
        <div className="filters">
          <input placeholder="Search title or text…" value={filters.search}
                 onChange={(e) => applyFilters({ ...filters, search: e.target.value })} />
          <select value={filters.category} onChange={(e) => applyFilters({ ...filters, category: e.target.value })}>
            <option value="">All categories</option>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
          <select value={filters.status} onChange={(e) => applyFilters({ ...filters, status: e.target.value })}>
            <option value="">All statuses</option>
            {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
          <select value={filters.source} onChange={(e) => applyFilters({ ...filters, source: e.target.value })}>
            <option value="">All sources</option>
            <option value="GEMINI">Gemini AI</option>
            <option value="RULE">Rule engine</option>
          </select>
        </div>
        {cases.length === 0 ? <p className="muted">No cases match.</p> : (
          <div style={{ overflowX: 'auto' }}>
            <table>
              <thead><tr><th>#</th><th>Title</th><th>Category</th><th>Status</th><th>Risk</th><th>Source</th><th>Received</th></tr></thead>
              <tbody>
                {cases.map((c) => (
                  <tr key={c.id} className="clickable" onClick={() => openCase(c.id)}>
                    <td>{c.id}</td><td><b>{c.title}</b></td><td>{c.category}</td>
                    <td><span className="badge status">{STATUS_LABEL[c.status]}</span></td>
                    <td>{c.riskBefore}% → {c.riskAfter}%</td>
                    <td><span className={`badge ${c.source === 'GEMINI' ? 'gemini' : 'rule'}`}>{c.source}</span></td>
                    <td className="muted">{new Date(c.createdAt).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {error && <div className="error">{error}</div>}

      {selected && (
        <section className="card">
          <h2>Case #{selected.id}: {selected.title}</h2>
          <p className="sub">{selected.category} · {STATUS_LABEL[selected.status]} ·
             risk {selected.riskBefore}% → {selected.riskAfter}% · {selected.source}-scrubbed ·
             received {new Date(selected.createdAt).toLocaleString()}</p>
          <div className="pane"><h4>Scrubbed report (original does not exist)</h4>{selected.scrubbedText}</div>

          <label htmlFor="status">Update status</label>
          <select id="status" value={newStatus} onChange={(e) => setNewStatus(e.target.value)}>
            {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
          <label htmlFor="note">Public update note (visible to reporter via tracking code)</label>
          <textarea id="note" style={{ minHeight: 80 }} value={note}
                    onChange={(e) => setNote(e.target.value)} maxLength={1000}
                    placeholder="e.g. We have opened an internal review. Thank you for reporting." />
          <button className="btn" onClick={updateStatus}>Save status update</button>

          <div className="cols" style={{ marginTop: 24 }}>
            <div>
              <h3 style={{ color: 'var(--teal2)' }}>Public timeline</h3>
              <div className="timeline">
                {selected.updates.map((u, i) => (
                  <div className="event" key={i}>
                    <b>{STATUS_LABEL[u.status] || u.status}</b>
                    <div className="when">{new Date(u.createdAt).toLocaleString()}</div>
                    <div>{u.note}</div>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <h3 style={{ color: 'var(--teal2)' }}>Audit history</h3>
              <div className="timeline">
                {selected.audit.map((a, i) => (
                  <div className="event" key={i}>
                    <b>{a.action}</b> <span className="muted">by {a.actor}</span>
                    <div className="when">{new Date(a.createdAt).toLocaleString()}</div>
                    <div>{a.detail}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
