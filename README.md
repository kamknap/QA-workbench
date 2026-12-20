# QA Workbench

Personal web app for QA / Quality Engineering work: one shared project context feeding several AI-assisted modules (bug reports, test scenarios, coverage, requirement review, test code, debugging). Specification: [`docs/SPEC.md`](docs/SPEC.md).

**Status:** Stage 1 in progress: Supabase backend (auth, projects, requirements, screenshots). AI calls still use prototype fixtures until the `llm` Edge Function lands.

![Bug Report Polisher](docs/screenshots/stage-0/bug-report-desktop-light.png)

## Run locally

Needs Node 22, Docker (for the local Supabase stack) and Python 3.13 for E2E tests.

```sh
npm ci
npm run db:start   # local Supabase: migrations + seed users (see supabase/seed.sql)
npx supabase status -o env   # copy API_URL and PUBLISHABLE_KEY into .env.local:
#   VITE_SUPABASE_URL=http://127.0.0.1:54321
#   VITE_SUPABASE_ANON_KEY=sb_publishable_...
npm run dev        # http://localhost:5173, sign in as e2e@qa-workbench.test / e2e-password-1
npm run lint && npm run typecheck && npm run test && npm run build
```

E2E tests (pytest-playwright) run against the built app and the same local stack:

```sh
pip install -r tests/e2e/requirements.txt && python -m playwright install chromium
npm run build && npx vite preview --port 4173 &
SUPABASE_ANON_KEY=sb_publishable_... pytest
```

After changing a migration: `npm run db:reset && npm run db:types`.

Stack: React 19, TypeScript, Vite, Tailwind CSS 4, shadcn/ui, React Router, TanStack Query, Zod. Hosted on Cloudflare Workers (static assets, see `wrangler.jsonc`).
