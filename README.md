# Job Engineer

**Your career, engineered.**

Job Engineer is an AI-powered job discovery and application platform. It discovers relevant roles, matches them against your profile, generates tailored resumes and cover letters, and helps automate applications with safety controls and tracking.

> Built with Next.js, TypeScript, Prisma, PostgreSQL, BullMQ, Redis, Playwright, and pluggable AI providers (Gemini/OpenAI/Anthropic/OpenRouter).

---

## What it does

- **Branded product experience**: Job Engineer UI with 5 selectable themes (Modern Light default).
- **Profile-driven matching**: scores jobs against skills, experience, role fit, location, and user preferences.
- **Job discovery**: pulls jobs from configured sources (RSS/career pages/adapters/demo source) and dedupes/stores them.
- **Document generation**: creates job-specific resume + cover letter drafts.
- **Application automation**: supports manual approval, semi-automatic, and auto-apply modes with daily limits.
- **Background autopilot**: scheduled discovery/matching pipeline via cron + queue worker.
- **Tracking & visibility**: dashboard metrics, recent activity, execution history, application statuses.
- **Safety defaults**: pause/resume, domain allowlist, duplicate prevention, CAPTCHA/2FA/manual-review pauses (no bypass).

---

## Platform flow

```mermaid
flowchart TD
    A[User signs up / logs in] --> B[Complete profile & resume]
    B --> C[Set automation preferences]
    C --> D[Choose theme in Settings → Appearance]
    C --> E[Connect AI provider key]
    C --> F[Connect Gmail optional]
    C --> G[Configure autopilot mode & limits]

    G --> H{Run trigger}
    H -->|Manual: Dashboard Run now| I[POST /api/automation/run]
    H -->|Scheduled: Cron| J[GET /api/cron/autopilot]
    H -->|Worker internal scheduler| K[BullMQ hourly tick]

    I --> L[Discovery service]
    J --> M{Mode}
    M -->|queue mode| N[Enqueue scheduler/discovery jobs]
    M -->|inline mode| L
    K --> N
    N --> O[Worker processes queue]
    O --> L

    L --> P[Fetch jobs from sources]
    P --> Q[Normalize + dedupe + store jobs]
    Q --> R[Matching engine scores jobs]
    R --> S{Relevant match?}
    S -->|No| T[Store score / skip]
    S -->|Yes| U[Create/update application as matched]
    U --> V[Generate tailored resume & cover letter]
    V --> W[Mark ready for review/submission]

    W --> X{Application mode}
    X -->|Manual| Y[User reviews and approves]
    X -->|Approval required| Y
    X -->|Automatic| Z[Auto-submit if limits/rules pass]

    Y --> Z
    Z --> AA{Submission channel}
    AA -->|Gmail available + recipient| AB[Send via Gmail API]
    AA -->|Application URL| AC[Playwright website automation]
    AA -->|No safe channel| AD[Mark failed/needs action]

    AC --> AE{Site check}
    AE -->|CAPTCHA/OTP/unknown required fields| AF[Pause for manual action]
    AE -->|Supported flow| AG[Submit]

    AB --> AH[Track status + activity log]
    AG --> AH
    AF --> AH
    AD --> AH
    AH --> AI[Dashboard, Applications, Activity, Notifications]
```

### Flow (plain English)

1. **Onboard**: user creates an account, adds profile/resume, sets job preferences (titles, locations, work mode, salary, skills, companies, thresholds).
2. **Configure**: user selects a theme, sets automation mode (manual/approval/auto), daily limit, and optionally connects Gmail + AI provider key.
3. **Discover**: jobs are fetched from configured sources, normalized, deduped, and stored.
4. **Match**: Job Engineer scores each job against the user profile/preferences and keeps relevant matches.
5. **Prepare**: for relevant jobs, it generates a tailored resume and cover letter.
6. **Apply**: based on mode/rules, applications are sent by Gmail or attempted via Playwright website automation.
7. **Track**: statuses, failures, automation runs, and activity are logged and shown on the dashboard.
8. **Run continuously**: cron/worker triggers autopilot even when the user is logged out (when deployed with worker + scheduler).

---

## Architecture

| Layer | Responsibility | Runs on |
|---|---|---|
| Next.js app (UI + API routes) | Auth, dashboard, settings, APIs, cron endpoint | Vercel / Node host |
| PostgreSQL (Prisma) | Users, profile, jobs, matches, applications, docs, logs, settings | Supabase / Postgres |
| Redis + BullMQ | Queueing, retries, scheduled/background jobs | Upstash / Redis |
| Worker (`src/worker/index.ts`) | Processes discovery/matching/docs/apply/follow-up jobs | Railway/Fly/Render/VM/container |
| Playwright | Website application automation (best-effort) | Worker host with browsers |
| Gmail OAuth/API | Email sending + notifications (optional) | Google Cloud OAuth |
| AI provider | Resume/cover letter customization | Gemini/OpenAI/Anthropic/OpenRouter |

> **Important:** Vercel serverless cannot run the persistent BullMQ worker. Deploy the worker separately.

---

## Tech stack

- **Frontend/App**: Next.js 16, React 19, TypeScript, Tailwind CSS
- **Backend**: Next.js API routes, Prisma ORM
- **DB**: PostgreSQL (Supabase compatible)
- **Queue/Jobs**: BullMQ + Redis
- **Automation**: Playwright
- **AI**: AI SDK providers (Google/OpenAI/Anthropic/OpenRouter)
- **Auth**: custom app auth (JWT/session cookie)
- **Tests**: Vitest, Playwright (e2e)

---

## Project structure

```text
.
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts
├── public/
│   ├── brand/
│   └── demo/
├── src/
│   ├── app/                 # Next.js app routes (UI + API)
│   ├── components/          # UI components
│   ├── lib/
│   │   ├── ai/              # AI provider abstraction
│   │   ├── applications/    # application lifecycle/submission
│   │   ├── automation/      # Playwright workflows
│   │   ├── discovery/       # source adapters + normalization
│   │   ├── documents/       # resume/cover generation
│   │   ├── matching/        # scoring engine
│   │   ├── queue/           # BullMQ queues + handlers
│   │   └── ...
│   └── worker/              # background worker entry
├── tests/
│   ├── unit/
│   └── e2e/
├── .env.example
├── vercel.json
└── DEPLOYMENT.md
```

---

## Getting started (local development)

### 1. Prerequisites

- **Node.js 22.x** (see `package.json` engines)
- **npm**
- **PostgreSQL** (local or Supabase)
- **Redis** (local or Upstash/hosted Redis)

Optional (for full functionality):
- AI provider API key (Gemini/OpenAI/Anthropic/OpenRouter)
- Google OAuth credentials (for Gmail)
- Playwright browsers (for website automation)

### 2. Clone and install

```bash
git clone <your-repo-url>
cd jobEngineer
npm install
```

### 3. Configure environment

```bash
cp .env.example .env
```

Update `.env` with real values (see [Environment variables](#environment-variables)).

Generate secrets:

```bash
openssl rand -base64 48   # AUTH_SECRET
openssl rand -base64 48   # APP_ENCRYPTION_KEY
openssl rand -hex 32      # CRON_SECRET
```

### 4. Set up database (Prisma)

```bash
npx prisma generate
npm run db:migrate      # local/dev migration workflow
npm run db:seed         # optional seed data
```

For production/managed DB deployments use:

```bash
npm run db:deploy
```

### 5. Start the app

Terminal 1 (web app):

```bash
npm run dev
```

Terminal 2 (background worker):

```bash
npm run worker
```

App runs at: `http://localhost:3000`

### 6. (Optional) Start local Postgres/Redis with Docker

```bash
docker compose up -d
```

This starts local Postgres + Redis using `docker-compose.yml`.

### 7. First-run checklist (in UI)

1. Register/login.
2. Complete **Profile** and upload resume details.
3. Open **Settings → Appearance** and choose a theme.
4. Open **Settings → Automation** and set preferences/mode.
5. Add AI key / connect Gmail (if using those features).
6. Use **Run now** on dashboard or run discovery.

---

## Environment variables

Create `.env` from `.env.example`.

### Core (required)

| Variable | Description |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `AUTH_SECRET` | Random secret for auth/session signing |
| `APP_ENCRYPTION_KEY` | Random secret for encrypting stored sensitive tokens/keys |
| `APP_URL` | App base URL (e.g. `http://localhost:3000`) |
| `REDIS_URL` | Redis connection string (required for worker/queues) |

### Scheduler / automation

| Variable | Description |
|---|---|
| `CRON_SECRET` | Secret for `GET /api/cron/autopilot` (`Authorization: Bearer <secret>`). Use a long random string (e.g. `openssl rand -hex 32`). |
| `AUTOPILOT_PREFER_QUEUE` | `true` to queue manual run instead of sync |
| `AUTOPILOT_INLINE` | `true` to run cron discovery+matching inline (no worker; no Playwright) |
| `AUTOMATION_HEADLESS` | Playwright headless mode |
| `AUTOMATION_TIMEOUT_MS` | Playwright timeout |
| `AUTOMATION_ALLOWED_DOMAINS` | Extra allowed domains for website automation |

### AI providers (optional but recommended)

| Variable | Description |
|---|---|
| `AI_PROVIDER` | `google` / `openai` / `anthropic` / `openrouter` |
| `AI_MODEL` | Optional model override |
| `GEMINI_API_KEY` | Google Gemini key |
| `OPENAI_API_KEY` | OpenAI key |
| `ANTHROPIC_API_KEY` | Anthropic key |
| `OPENROUTER_API_KEY` | OpenRouter key |

### Gmail OAuth (optional)

| Variable | Description |
|---|---|
| `GOOGLE_CLIENT_ID` | Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret |
| `GOOGLE_REDIRECT_URI` | e.g. `http://localhost:3000/api/gmail/callback` |

### Discovery / misc

| Variable | Description |
|---|---|
| `RSS_FEEDS` | Comma-separated RSS/Atom feed URLs |
| `CAREERS_URLS` | Comma-separated career page URLs |
| `DISCOVERY_USER_AGENT` | User agent for discovery requests |
| `DEMO_MODE` | Include demo jobs/source |
| `ALLOW_REGISTRATION` | Enable/disable signups |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | Seed admin credentials |

---

## Background automation (production)

To run autopilot when users are logged out:

1. Deploy the **Next.js app** (Vercel).
2. Deploy a **separate worker** process:
   ```bash
   npm run worker
   ```
3. Configure a scheduler to hit:
   ```text
   GET /api/cron/autopilot
   Authorization: Bearer $CRON_SECRET
   ```
4. Use the same env vars across app + worker (`DATABASE_URL`, `REDIS_URL`, `APP_ENCRYPTION_KEY`, etc.).

### Vercel Hobby (free) cron limitation

Vercel Hobby allows only **daily** cron jobs. This repo includes a daily cron in `vercel.json`.

For hourly scheduling on free plans:
- Use GitHub Actions workflow: `.github/workflows/autopilot-cron.yml` (set repo secrets `APP_URL`, `CRON_SECRET`)
- Or use cron-job.org / Upstash QStash / Cloudflare Worker Cron
- Or rely on the always-on worker’s internal hourly BullMQ scheduler (when worker is deployed)

---

## Scripts

```bash
npm run dev          # Start Next.js dev server
npm run build        # Prisma generate + production build
npm run start        # Start production server
npm run worker       # Start background worker
npm run worker:watch # Worker in watch mode

npm run typecheck    # TypeScript checks
npm run test         # Unit tests (Vitest)
npm run test:e2e     # Playwright e2e tests

npm run db:generate  # Prisma client generate
npm run db:migrate   # Dev migration
npm run db:deploy    # Deploy migrations
npm run db:seed      # Seed DB
npm run db:studio    # Prisma Studio
```

---

## Testing

```bash
npm run typecheck
npm run test
npm run build
# optional (requires configured app/db/runtime)
npm run test:e2e
```

---

## Troubleshooting

### `The column AppSettings.theme / automationPaused does not exist`
Your DB has not been migrated to the latest schema.

Run:

```bash
npm run db:deploy
```

Or apply the migration SQL manually:
`prisma/migrations/20261207120000_job_engineer_branding_theming_autopilot/migration.sql`

### `Timed out fetching a new connection from the connection pool (P2024)`
On Vercel + Supabase, use the Supabase **Transaction pooler** URL for app runtime (commonly port `6543`, with `?pgbouncer=true&connection_limit=1`) and keep the **direct** URL (port `5432`) for migrations.

Pages were also changed to run database reads sequentially. With `connection_limit=1`, parallel dashboard queries can queue longer than Prisma's 10s pool timeout; sequential reads avoid that failure mode.

### Cron works but jobs don’t process
`/api/cron/autopilot` enqueues work. You still need a running worker connected to the same `REDIS_URL` and `DATABASE_URL`.

### Gmail not sending
Check Google OAuth env vars, redirect URI, and that the Gmail account is connected in Settings.

---

## Safety & limitations

- No CAPTCHA/2FA/anti-bot bypass.
- Website automation is best-effort and may pause for manual review.
- Domain/URL safety checks and allowlists are enforced.
- Auto-apply respects mode, pause state, daily limits, and matching thresholds.
- External credentials/services (DB/Redis/Gmail/AI/provider hosting) must be configured for full production behavior.

---

## Demo video / GIF

A real demo video/GIF is **not included** in this repository by default. To create one locally after running the app:

1. Start app + DB + Redis + worker.
2. Record your browser session (macOS/Windows screen recorder, or OBS).
3. Convert to GIF (optional):

```bash
# example (requires ffmpeg)
ffmpeg -i demo.mp4 -vf "fps=12,scale=1280:-1:flags=lanczos" demo.gif
```

You can also use Playwright to capture screenshots/video during e2e runs and convert them into a GIF.

---

## License

MIT
