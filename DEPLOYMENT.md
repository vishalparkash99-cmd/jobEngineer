# Job Engineer deployment

## What runs where

- **Next.js app (Vercel or any Node host):** UI + API routes. Serverless hosts cannot run the BullMQ worker.
- **PostgreSQL:** primary data store (Prisma).
- **Redis:** BullMQ queues. Required for queued automation/worker.
- **Worker (`npm run worker`):** processes discovery, matching, document generation, and application submission jobs. Run this as a separate always-on process (Railway/Fly/Render/VM/container).

## Required env

- `DATABASE_URL` - PostgreSQL connection string
- `AUTH_SECRET` - random secret (32+ chars)
- `APP_ENCRYPTION_KEY` - random secret used to encrypt Gmail/AI tokens at rest
- `APP_URL` - public app URL
- `REDIS_URL` - Redis connection string (worker/queues)
- `CRON_SECRET` - protects `GET /api/cron/autopilot`
- Optional: AI provider keys, Gmail OAuth keys, `RSS_FEEDS`, `CAREERS_URLS`, `AUTOMATION_ALLOWED_DOMAINS`, `DEMO_MODE`

## Database

```bash
npm run db:deploy   # production
# or
npm run db:migrate  # development
npm run db:seed     # optional demo/seed
```

Migration for this upgrade: `prisma/migrations/20261207120000_job_engineer_branding_theming_autopilot/migration.sql`.

### Serverless connection pooling

Use a pooled PostgreSQL URL for the running app on Vercel/serverless. For Supabase, copy the **Transaction pooler** connection string from the dashboard (host commonly ends in `pooler.supabase.com`, port `6543`) and append:

```text
?pgbouncer=true&connection_limit=1
```

Use the **direct** connection (port `5432`) only for Prisma migrations:

```bash
DATABASE_URL="<direct-url>" npm run db:deploy
```

Do not use the direct `5432` URL for Vercel runtime traffic. The dashboard/pages also execute read queries sequentially so `connection_limit=1` does not trigger `P2024` timeouts from parallel Prisma calls.

## Background automation (important)

For autopilot to run when users are not logged in:

1. Deploy the web app.
2. Deploy a separate worker with the same env:
   ```bash
   npm run worker
   ```
3. Configure a scheduler to call the cron endpoint:
   ```text
   GET /api/cron/autopilot
   Authorization: Bearer $CRON_SECRET
   ```
   The endpoint enqueues due discovery/follow-up work; the worker performs the actual processing.

   **Free-plan options (Vercel Hobby allows only daily cron):**
   - Use `vercel.json` daily cron (included) for a once/day trigger.
   - For hourly runs on free plans, use **GitHub Actions** (`.github/workflows/autopilot-cron.yml`) with repo secrets `APP_URL` and `CRON_SECRET`.
   - Or use any external cron (cron-job.org, Upstash QStash, etc.) to call the same endpoint.
   - If your worker runs 24/7, it also registers an internal hourly BullMQ scheduler (`job-engineer-hourly-tick`) automatically.
4. For serverless-only environments without a worker, use:
   ```text
   GET /api/cron/autopilot?mode=inline
   ```
   Inline mode runs discovery+matching directly (no Playwright website submission). Website/email submission still requires configured channels and, for website automation, a worker/host with Playwright browsers.

## Local dev

```bash
npm install
cp .env.example .env
npm run db:migrate
npm run db:seed
npm run dev
# separate terminal
npm run worker
```

## Safety

- Gmail tokens are encrypted at rest (`APP_ENCRYPTION_KEY`).
- Cron endpoint requires `CRON_SECRET` in production.
- Website automation is domain-allowlisted and never bypasses CAPTCHA/2FA/anti-bot controls.
- Users can pause autopilot from the dashboard or Automation Settings.
