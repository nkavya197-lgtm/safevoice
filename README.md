# SafeVoice

**Anonymous tools protect your name. SafeVoice protects your words.**

Anonymous reporting tools hide *who* submitted a complaint — but the complaint itself gives the writer away: names, relationship phrases ("my manager"), exact dates, specific locations, small-team details, writing style. SafeVoice analyses a report for identity leaks, scores how identifiable it is, scrubs it with every change explained, and only then submits it — anonymously, with a one-time tracking code.

Built by **Nalla Kavya** (B.Tech Computer Science – Cybersecurity, GITAM).

## How it works

1. **Write it your way** — title, category, description. No account. Nothing is stored at this step.
2. **Analyse & scrub** — Gemini AI (with a deterministic rule-engine fallback) finds identity leaks and returns:
   - identifiability **risk score before → after** (0–100)
   - a **scrubbed version** of the report
   - a **list of changes, each with a reason** ("Removed exact date — narrowed the suspect pool")
3. **Approve** — edit the safe version, re-analyse, submit only when comfortable.
4. **Track anonymously** — a random tracking code (`SV-XXXX-XXXX-XXXX`) is shown once; only its SHA-256 hash is stored. The reporter follows status updates with the code alone.

Investigators log in to a dashboard (case list with search/filters/pagination, case detail, status workflow with public update notes, audit history, stats including average risk reduction and % AI-scrubbed). They only ever see scrubbed text — **originals do not exist in this system**.

## Privacy design decisions

- **Original text is never persisted.** Analysis is stateless; submission stores only the reporter-approved scrubbed text.
- **Tracking codes are stored only as SHA-256 hashes**, shown once, looked up with constant-work comparison; a wrong code gets a generic not-found.
- **No submitter logging** — request logs exclude IP address, user-agent and query strings (tracking codes travel in a query parameter).
- **Source is recorded** (`GEMINI` / `RULE`) so scrubbing quality is measurable, exactly like a production AI system should be.
- **The AI assists, it does not gate** — if Gemini is down or unconfigured, the rule engine scrubs deterministically and the report still goes through.

## Architecture

```
Reporter (anonymous)                Investigator (login)
        │                                   │
        ▼                                   ▼
┌────────────────────────────────────────────────────┐
│  Spring Boot 3.3.5 · Java 21                       │
│  Public API: analyse · submit · track              │
│  Admin API: cases · status workflow · stats        │
│  ScrubService ──► GeminiScrubClient (AI, JSON)     │
│              └──► RuleScrubber (fallback engine)   │
│  Spring Security (ADMIN / INVESTIGATOR, BCrypt)    │
│  Actuator health · JSON errors · request logging   │
└──────────────────────┬─────────────────────────────┘
                       ▼
        PostgreSQL (prod) / H2 file (local)
        report_cases · case_updates · audit_events · app_users
```

**Stack:** Java 21, Spring Boot 3.3.5 (Web, Data JPA, Security, Actuator), Gemini API (`gemini-3.8-flash`), PostgreSQL / H2, vanilla-JS single-page UI, Docker (Temurin 21), JUnit + MockMvc tests.

## Demo accounts

| Username | Password | Role |
|---|---|---|
| `admin` | `admin123` | ADMIN |
| `investigator` | `investigator123` | INVESTIGATOR |

Demo tracking codes for seeded cases: `SV-DEMO-0001` … `SV-DEMO-0004`.

> Demo passwords are for portfolio exploration. Override via `ADMIN_PASSWORD` / `INVESTIGATOR_PASSWORD` for any real deployment.

## API

| Method | Endpoint | Who | Purpose |
|---|---|---|---|
| POST | `/api/analyse` | Anonymous | Scrub a draft; returns risk before/after, scrubbed text, explained changes. Stores nothing. |
| POST | `/api/submit` | Anonymous | Submit approved scrubbed text; returns one-time tracking code. |
| GET | `/api/track?code=` | Anonymous | Case status + public update timeline. |
| GET | `/api/admin/cases` | Investigator/Admin | Search/filter/paginate cases (`search, category, status, source, page, size, sort`). |
| GET | `/api/admin/cases/{id}` | Investigator/Admin | Case detail, timeline, audit history. |
| POST | `/api/admin/cases/{id}/status` | Investigator/Admin | Status workflow + public note (audited). |
| GET | `/api/admin/stats` | Investigator/Admin | Totals, by category/status/source, avg risk reduction, AI share. |
| GET | `/api/me` | Logged in | Current user + role. |
| GET | `/actuator/health` | Public | Platform health check. |

Categories: Harassment, Fraud, Safety, Corruption, Discrimination, Other.
Statuses: `RECEIVED → UNDER_REVIEW → ACTION_TAKEN → CLOSED`.

## Run locally

```bash
mvn spring-boot:run
# or
mvn -DskipTests package && java -jar target/safevoice-0.0.1-SNAPSHOT.jar
```

Open http://localhost:8080 — no API key needed; the rule engine handles scrubbing. Set `GEMINI_API_KEY` to enable AI scrubbing.

## Environment variables

| Variable | Purpose | Default |
|---|---|---|
| `PORT` | HTTP port | `8080` |
| `DB_URL` / `DB_USERNAME` / `DB_PASSWORD` | PostgreSQL JDBC connection | H2 file DB |
| `GEMINI_API_KEY` | Enables Gemini scrubbing | unset → rule engine |
| `ADMIN_PASSWORD` / `INVESTIGATOR_PASSWORD` | Demo account passwords | `admin123` / `investigator123` |

## Tests

20 tests: rule scrubber (PII detection, explained changes, risk drop, clean-text passthrough), Gemini client (parse/validate/fallback), API (analyse stores nothing, submit stores scrubbed-only + hashed code, tracking, wrong code, filters, status workflow, stats), security (public vs protected endpoints, role restrictions, seeded logins).

```bash
mvn test
```

CI workflow is included at `.github/workflows/ci.yml` (JDK 21, test + package on push/PR).

## Deployment

Dockerfile included (multi-stage, Temurin 21). On Railway: create a service from this repo, add PostgreSQL, set `DB_URL=jdbc:postgresql://${{Postgres.PGHOST}}:${{Postgres.PGPORT}}/${{Postgres.PGDATABASE}}`, `DB_USERNAME=${{Postgres.PGUSER}}`, `DB_PASSWORD=${{Postgres.PGPASSWORD}}`, and `GEMINI_API_KEY`.

**Backups:** `pg_dump "$DATABASE_URL" > safevoice-backup.sql` / restore with `psql "$DATABASE_URL" < safevoice-backup.sql`. Note backups contain only scrubbed reports and hashed tracking codes — by design there is nothing more sensitive to leak.

## Limitations (honest)

- Rule-engine scrubbing is heuristic; writing-style (stylometry) scrubbing needs the AI path.
- Demo accounts ship with known passwords (env-overridable); no MFA, no rate limiting on tracking-code attempts yet.
- Single-instance deployment; no email/SMS notifications (by design — they would de-anonymise).
- Risk score is a heuristic model, not a calibrated probability.

## Future work

- Stylometry-aware rewriting with before/after style-fingerprint comparison
- Rate limiting + proof-of-work on tracking lookups
- End-to-end encrypted investigator notes; two-way anonymous messaging via tracking code
- Multi-language reports (Telugu/Hindi) with language-aware scrubbing
- Organisation onboarding: per-org categories, SLA timers, escalation rules
