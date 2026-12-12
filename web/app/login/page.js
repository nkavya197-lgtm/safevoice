'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function Login() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function login(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const res = await fetch('/api/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Login failed');
      router.push('/admin');
    } catch (err) { setError(err.message); setBusy(false); }
  }

  return (
    <section className="card" style={{ maxWidth: 480, margin: '20px auto' }}>
      <h2>Investigator login</h2>
      <p className="sub">Investigators only ever see scrubbed reports — originals do not exist in this system.</p>
      <form onSubmit={login}>
        <label htmlFor="username">Username</label>
        <input id="username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" />
        <label htmlFor="password">Password</label>
        <input id="password" type="password" value={password}
               onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
        <button className="btn" disabled={busy || !username || !password}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      {error && <div className="error">{error}</div>}
      <div className="demo-fill">
        <button className="btn secondary small" onClick={() => { setUsername('admin'); setPassword('admin123'); }}>
          Fill demo admin
        </button>
        <button className="btn secondary small" onClick={() => { setUsername('investigator'); setPassword('investigator123'); }}>
          Fill demo investigator
        </button>
      </div>
      <p className="muted" style={{ marginTop: 12 }}>Demo accounts for portfolio exploration — passwords are env-overridable.</p>
    </section>
  );
}
