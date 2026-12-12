# SafeVoice (Web)

**Anonymous tools protect your name. SafeVoice protects your words.**

Anonymous reporting tools hide *who* submitted a complaint — but the complaint itself gives the writer away: names, relationship phrases ("my manager"), exact dates, specific locations, small-team details, writing style. SafeVoice analyses a report for identity leaks, scores how identifiable it is, scrubs it with every change explained, and only then submits it — anonymously, with a one-time tracking code.

Built by **Nalla Kavya** (B.Tech Computer Science – Cybersecurity, GITAM).
This is the Next.js edition, built for free deployment on Vercel. A Java/Spring Boot edition of the same system also exists.

## How it works

1. **Write it your way** — title, category, description. No account. Nothing is stored at this step.
2. **Analyse & scrub** — Gemini AI (with a deterministic rule-engine fallback) finds identity leaks and returns:
   - identifiability **risk score before → after** (0–100)
   - a **scrubbed version** of the report
   - a **list of changes, each with a reason** ("Removed exact date — narrowed the suspect pool")
3. **Approve** — edit the safe version, re-analyse, submit only when comfortable.
4. **Track anonymously** — a random tracking code (`SV-XXXX-XXXX-XXXX`) is shown once; only its SHA-256 hash is stored. The reporter follows status updates with the code alone.

Investigators log in to a dashboard (stats, case list with search/filters, case detail, status workflow with public update notes, audit history). They only ever see scrubbed text — **originals do not exist in this system**.

## Privacy design decisions

- **Original text is never persisted.** Analysis is stateless; submission stores only the reporter-approved scrubbed text.
- **Tracking codes are stored only as SHA-256 hashes**, shown once, verified with constant-work comparison; a wrong code gets a generic not-found.
- **No submitter logging** — the app never logs IP addresses, user-agents, or tracking codes.
- **Source is recorded** (`GEMINI` / `RULE`) so scrubbing quality is measurable, exactly like a production AI system should be.
- **The AI assists, it does not gate** — if Gemini is down or unconfigured, the rule engine scrubs deterministically and the report still goes through.

## Architecture

```
Reporter (anonymous)                Investigator (login)
        │                                   │
        ▼                                   ▼
┌────────────────────────────────────────────────────┐
│  Next.js (App Router) on Vercel                    │
│  Pages: / (report) · /track · /login · /admin      │
│  API routes: analyse · submit · track · admin      │
│  Scrub service ──► Gemini REST (AI, JSON)          │
│                └──► Rule scrubber (fallback)       │
│  HMAC-signed cookie session (ADMIN/INVESTIGATOR)   │
└──────────────────────┬─────────────────────────────┘
                       ▼
        PostgreSQL via DATABASE_URL (Neon / Vercel
        Postgres free tier), tables auto-created +
        demo-seeded — or in-memory demo store when
        DATABASE_URL is unset
```

**Stack:** Next.js 15, React 19, plain CSS, Gemini API (`gemini-3.8-flash`), PostgreSQL (`pg`) or in-memory demo store, `node:test` unit tests. No other dependencies.

## Demo accounts

| Username | Password | Role |
|---|---|---|
| `admin` | `admin123` | ADMIN |
| `investigator` | `investigator123` | INVESTIGATOR |

Demo tracking codes for seeded cases: `SV-DEMO-0001` … `SV-DEMO-0004`.

> Demo passwords are for portfolio exploration. Override via `ADMIN_PASSWORD` / `INVESTIGATOR_PASSWORD` and set a real `SESSION_SECRET` for any real deployment.

## API

| Method | Endpoint | Who | Purpose |
|---|---|---|---|
| POST | `/api/analyse` | Anonymous | Scrub a draft; returns risk before/after, scrubbed text, explained changes. Stores nothing. |
| POST | `/api/submit` | Anonymous | Submit approved scrubbed text; returns one-time tracking code. |
| POST/GET | `/api/track` | Anonymous | Case status + public update timeline (code in body preferred). |
| POST | `/api/login` · `/api/logout` | Investigator | Session cookie in/out. |
| GET | `/api/me` | Logged in | Current user + role. |
| GET | `/api/admin/cases` | Investigator/Admin | Search/filter/paginate cases (`search, category, status, source, page, size`). |
| GET | `/api/admin/cases/{id}` | Investigator/Admin | Case detail, timeline, audit history. |
| POST | `/api/admin/cases/{id}/status` | Investigator/Admin | Status workflow + public note (audited). |
| GET | `/api/admin/stats` | Investigator/Admin | Totals, by category/status/source, avg risk reduction, AI share. |
| GET | `/api/health` | Public | Health + storage mode. |

Categories: Harassment, Fraud, Safety, Corruption, Discrimination, Other.
Statuses: `RECEIVED → UNDER_REVIEW → ACTION_TAKEN → CLOSED`.

## Run locally

```bash
npm install
npm run dev        # http://localhost:3000
# or production:
npm run build && npm start
```

No API key or database needed — the rule engine handles scrubbing and the in-memory demo store seeds 4 cases.

## Environment variables

| Variable | Purpose | Default |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection string (Neon/Vercel Postgres). Tables auto-created, demo cases seeded if empty. | unset → in-memory demo store (resets on redeploy) |
| `GEMINI_API_KEY` | Enables Gemini AI scrubbing | unset → rule engine |
| `ADMIN_PASSWORD` / `INVESTIGATOR_PASSWORD` | Demo account passwords | `admin123` / `investigator123` |
| `SESSION_SECRET` | HMAC secret for session cookies | demo default — **set a real one in production** |

## Deploy on Vercel (free)

1. Push this folder to a GitHub repo.
2. On [vercel.com](https://vercel.com): **Add New → Project → Import** the repo. Framework preset: Next.js (auto-detected). No build settings to change.
3. (Recommended) Add a free Postgres: Vercel dashboard → **Storage → Create Database** (Neon-backed), connect it to the project — this sets `DATABASE_URL` automatically. Or create a free database at [neon.tech](https://neon.tech) and paste its connection string as `DATABASE_URL` in Project → Settings → Environment Variables.
4. Add `GEMINI_API_KEY` and a random `SESSION_SECRET` in Environment Variables (optionally override the demo passwords).
5. **Deploy.** Open the `*.vercel.app` URL — landing page, report flow, tracking, and `/api/health` should all work; demo cases are seeded on first request.

Without `DATABASE_URL` the app still deploys and demos fully, but submitted cases live in memory and reset whenever the serverless instance recycles — set `DATABASE_URL` for anything real.

## Tests

16 tests (`node:test`): rule scrubber (PII detection, explained changes, risk drop, clean-text passthrough, name pairs), tracking codes (format, hashing, constant-work match), Gemini client (parse/validate, no-key, fetch-failure fallback, AI path), auth (credentials, signed session, tamper rejection).

```bash
npm test
```

## Limitations (honest)

- Rule-engine scrubbing is heuristic; writing-style (stylometry) scrubbing needs the AI path.
- Demo accounts ship with known passwords (env-overridable); no MFA, no rate limiting on tracking-code attempts yet.
- In-memory mode is demo-only; serverless instances don't share it.
- Risk score is a heuristic model, not a calibrated probability.

## Future work

- Stylometry-aware rewriting with before/after style-fingerprint comparison
- Rate limiting + proof-of-work on tracking lookups
- End-to-end encrypted investigator notes; two-way anonymous messaging via tracking code
- Multi-language reports (Telugu/Hindi) with language-aware scrubbing
- Organisation onboarding: per-org categories, SLA timers, escalation rules
