import { hashCode } from './codes.js';

/**
 * Storage layer with two backends behind one async interface:
 *  - DATABASE_URL set  → PostgreSQL (pg), tables auto-created, demo-seeded.
 *    Use a free Neon / Vercel Postgres database in production.
 *  - DATABASE_URL unset → in-memory demo store (same seed). Resets on
 *    redeploy/restart; fine for demos, not for real reports.
 *
 * Only scrubbed text and hashed tracking codes are ever stored. Originals
 * do not exist in this system.
 */

const DEMO_CASES = [
  { code: 'SV-DEMO-0001', title: 'Procurement kickbacks in vendor selection', category: 'Corruption',
    scrubbedText: "A senior colleague has been steering vendor contracts to one supplier in exchange for payments. Quotations from other vendors were altered before approval, and the chosen supplier's prices are consistently higher than market rates. This has happened repeatedly over recent months.",
    riskBefore: 82, riskAfter: 14, source: 'GEMINI', status: 'UNDER_REVIEW', daysAgo: 9 },
  { code: 'SV-DEMO-0002', title: 'Repeated verbal abuse in team meetings', category: 'Harassment',
    scrubbedText: 'A senior colleague repeatedly shouts at junior staff during meetings and mocks their work in front of others. Several people have stopped speaking up. The behaviour happened again recently during work hours at the workplace.',
    riskBefore: 74, riskAfter: 11, source: 'RULE', status: 'RECEIVED', daysAgo: 3 },
  { code: 'SV-DEMO-0003', title: 'Safety checks skipped on production line', category: 'Safety',
    scrubbedText: 'Mandatory safety inspections are being signed off without being performed. Equipment with known faults remains in use, and staff were told not to record the defects. An incident is likely if this continues.',
    riskBefore: 68, riskAfter: 9, source: 'GEMINI', status: 'ACTION_TAKEN', daysAgo: 15 },
  { code: 'SV-DEMO-0004', title: 'Expense claims inflated with duplicate bills', category: 'Fraud',
    scrubbedText: 'The same travel bills have been submitted multiple times under different expense claims, and amounts were increased before submission. Approvals appear to have been given without verification over recent months.',
    riskBefore: 79, riskAfter: 16, source: 'RULE', status: 'CLOSED', daysAgo: 30 },
];

const RECEIVED_NOTE = 'Your report was received. Keep your tracking code safe — it is the only way to follow this case.';

function demoSeedRows() {
  return DEMO_CASES.map((d, i) => {
    const created = new Date(Date.now() - d.daysAgo * 86400000);
    return {
      id: i + 1, title: d.title, category: d.category, scrubbedText: d.scrubbedText,
      riskBefore: d.riskBefore, riskAfter: d.riskAfter, source: d.source, status: d.status,
      trackingCodeHash: hashCode(d.code),
      createdAt: created.toISOString(),
      updatedAt: new Date(created.getTime() + 86400000).toISOString(),
      updates: [{ status: 'RECEIVED', note: RECEIVED_NOTE, createdAt: created.toISOString() }],
      audit: [{ actor: 'system', action: 'CASE_CREATED', detail: `Seeded demo case (${d.source} scrubbed)`, createdAt: created.toISOString() }],
    };
  });
}

/* ---------------- in-memory backend ---------------- */

function createMemoryStore() {
  const cases = demoSeedRows();
  let nextId = cases.length + 1;
  return {
    kind: 'memory',
    async listCases() { return [...cases].sort((a, b) => b.createdAt.localeCompare(a.createdAt)); },
    async getCase(id) { return cases.find((c) => c.id === Number(id)) || null; },
    async findByCodeHash(hash) { return cases.find((c) => c.trackingCodeHash === hash) || null; },
    async createCase(data) {
      const now = new Date().toISOString();
      const row = { id: nextId++, ...data, status: 'RECEIVED', createdAt: now, updatedAt: now,
        updates: [{ status: 'RECEIVED', note: RECEIVED_NOTE, createdAt: now }],
        audit: [{ actor: 'system', action: 'CASE_CREATED', detail: `Anonymous submission (${data.source} scrubbed)`, createdAt: now }] };
      cases.push(row);
      return row;
    },
    async updateStatus(id, status, note, actor) {
      const row = cases.find((c) => c.id === Number(id));
      if (!row) return null;
      const now = new Date().toISOString();
      row.status = status; row.updatedAt = now;
      if (note) row.updates.push({ status, note, createdAt: now });
      row.audit.push({ actor, action: 'STATUS_CHANGED', detail: `Status set to ${status}`, createdAt: now });
      return row;
    },
  };
}

/* ---------------- PostgreSQL backend ---------------- */

async function createPgStore(connectionString) {
  const { default: pg } = await import('pg');
  const isLocal = /localhost|127\.0\.0\.1/.test(connectionString);
  const pool = new pg.Pool({
    connectionString,
    ssl: isLocal ? false : { rejectUnauthorized: false },
    max: 3,
  });

  await pool.query(`
    CREATE TABLE IF NOT EXISTS sv_cases (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      scrubbed_text TEXT NOT NULL,
      risk_before INT NOT NULL,
      risk_after INT NOT NULL,
      source TEXT NOT NULL,
      status TEXT NOT NULL,
      tracking_code_hash TEXT NOT NULL UNIQUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS sv_updates (
      id SERIAL PRIMARY KEY,
      case_id INT NOT NULL REFERENCES sv_cases(id),
      status TEXT NOT NULL,
      note TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS sv_audit (
      id SERIAL PRIMARY KEY,
      case_id INT NOT NULL REFERENCES sv_cases(id),
      actor TEXT NOT NULL,
      action TEXT NOT NULL,
      detail TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);

  const { rows: countRows } = await pool.query('SELECT COUNT(*)::int AS n FROM sv_cases');
  if (countRows[0].n === 0) {
    for (const d of demoSeedRows()) {
      const { rows } = await pool.query(
        `INSERT INTO sv_cases (title, category, scrubbed_text, risk_before, risk_after, source, status, tracking_code_hash, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
        [d.title, d.category, d.scrubbedText, d.riskBefore, d.riskAfter, d.source, d.status, d.trackingCodeHash, d.createdAt, d.updatedAt]);
      const id = rows[0].id;
      await pool.query('INSERT INTO sv_updates (case_id, status, note, created_at) VALUES ($1,$2,$3,$4)',
        [id, 'RECEIVED', RECEIVED_NOTE, d.createdAt]);
      await pool.query('INSERT INTO sv_audit (case_id, actor, action, detail, created_at) VALUES ($1,$2,$3,$4,$5)',
        [id, 'system', 'CASE_CREATED', d.audit[0].detail, d.createdAt]);
    }
  }

  function mapCase(r, updates = [], audit = []) {
    return {
      id: r.id, title: r.title, category: r.category, scrubbedText: r.scrubbed_text,
      riskBefore: r.risk_before, riskAfter: r.risk_after, source: r.source, status: r.status,
      trackingCodeHash: r.tracking_code_hash,
      createdAt: new Date(r.created_at).toISOString(),
      updatedAt: new Date(r.updated_at).toISOString(),
      updates, audit,
    };
  }

  async function withChildren(row) {
    if (!row) return null;
    const u = await pool.query('SELECT status, note, created_at FROM sv_updates WHERE case_id=$1 ORDER BY created_at, id', [row.id]);
    const a = await pool.query('SELECT actor, action, detail, created_at FROM sv_audit WHERE case_id=$1 ORDER BY created_at, id', [row.id]);
    return mapCase(row,
      u.rows.map((x) => ({ status: x.status, note: x.note, createdAt: new Date(x.created_at).toISOString() })),
      a.rows.map((x) => ({ actor: x.actor, action: x.action, detail: x.detail, createdAt: new Date(x.created_at).toISOString() })));
  }

  return {
    kind: 'postgres',
    async listCases() {
      const { rows } = await pool.query('SELECT * FROM sv_cases ORDER BY created_at DESC, id DESC');
      return rows.map((r) => mapCase(r));
    },
    async getCase(id) {
      const { rows } = await pool.query('SELECT * FROM sv_cases WHERE id=$1', [Number(id)]);
      return withChildren(rows[0] || null);
    },
    async findByCodeHash(hash) {
      const { rows } = await pool.query('SELECT * FROM sv_cases WHERE tracking_code_hash=$1', [hash]);
      return withChildren(rows[0] || null);
    },
    async createCase(data) {
      const { rows } = await pool.query(
        `INSERT INTO sv_cases (title, category, scrubbed_text, risk_before, risk_after, source, status, tracking_code_hash)
         VALUES ($1,$2,$3,$4,$5,$6,'RECEIVED',$7) RETURNING *`,
        [data.title, data.category, data.scrubbedText, data.riskBefore, data.riskAfter, data.source, data.trackingCodeHash]);
      const row = rows[0];
      await pool.query('INSERT INTO sv_updates (case_id, status, note) VALUES ($1,$2,$3)', [row.id, 'RECEIVED', RECEIVED_NOTE]);
      await pool.query('INSERT INTO sv_audit (case_id, actor, action, detail) VALUES ($1,$2,$3,$4)',
        [row.id, 'system', 'CASE_CREATED', `Anonymous submission (${data.source} scrubbed)`]);
      return withChildren(row);
    },
    async updateStatus(id, status, note, actor) {
      const { rows } = await pool.query(
        'UPDATE sv_cases SET status=$1, updated_at=now() WHERE id=$2 RETURNING *', [status, Number(id)]);
      if (!rows[0]) return null;
      if (note) await pool.query('INSERT INTO sv_updates (case_id, status, note) VALUES ($1,$2,$3)', [Number(id), status, note]);
      await pool.query('INSERT INTO sv_audit (case_id, actor, action, detail) VALUES ($1,$2,$3,$4)',
        [Number(id), actor, 'STATUS_CHANGED', `Status set to ${status}`]);
      return withChildren(rows[0]);
    },
  };
}

/* ---------------- singleton ---------------- */


export function getStore() {
  if (!globalThis.__safevoiceStore) {
    globalThis.__safevoiceStore = (async () => {
      if (process.env.DATABASE_URL) {
        try {
          return await createPgStore(process.env.DATABASE_URL);
        } catch (err) {
          console.error('Postgres unavailable, falling back to in-memory demo store:', err.message);
        }
      }
      return createMemoryStore();
    })();
  }
  return globalThis.__safevoiceStore;
}
