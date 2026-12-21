# QA Workbench

A personal web app for QA / Quality Engineering work. One shared project context (description, platform, requirements, environments, devices, glossary, roles, screenshots) feeds AI-assisted modules: bug reports now, then test scenarios, coverage, requirement review, test code, debugging, API tests, test data and regression selection.

It is also a portfolio piece: the app itself is covered by unit tests, Deno tests for the Edge Function and pytest-playwright E2E tests that run in CI against a local Supabase stack.

Specification and stage status: [`docs/SPEC.md`](docs/SPEC.md).

**Status:** Stage 1. Supabase backend, the `llm` Edge Function (Gemini) and the Bug Report Polisher work end to end. Scenarios, test cases and coverage come in Stage 2.

![Bug Report Polisher](docs/screenshots/refresh/bug-report-desktop.png)

<p>
  <img src="docs/screenshots/refresh/project-mobile.png" alt="Project context on a phone" width="220">
  <img src="docs/screenshots/refresh/settings-mobile.png" alt="Settings on a phone" width="220">
</p>

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    SPA["React SPA<br/>(Cloudflare Workers static assets)"]
  end
  subgraph Supabase
    Auth["Auth<br/>email + password"]
    DB[("Postgres<br/>RLS: owner_id = auth.uid()")]
    Storage[("Storage<br/>private bucket screenshots")]
    Fn["Edge Function llm<br/>task registry, Zod, limits"]
  end
  Gemini["Google Gemini API"]

  SPA -- supabase-js --> Auth
  SPA -- supabase-js --> DB
  SPA -- signed URLs --> Storage
  SPA -- "task + projectId + input<br/>(user JWT)" --> Fn
  Fn -- "RLS as the user" --> DB
  Fn -- images --> Storage
  Fn -- "structured JSON output<br/>(API key in secrets)" --> Gemini
```

- The browser never sees the Gemini key. It sends `{ task, projectId, input, outputLanguage }`; prompts and output schemas live in the function, and unknown tasks are rejected.
- Every table has RLS on `owner_id = auth.uid()`; a trigger also rejects rows that point at another user's project. Screenshots live under `{user_id}/{project_id}/` with matching Storage policies.
- Model output is validated with the same Zod schemas on the server and in the browser. Invalid output gets one automatic retry, Gemini `429`/`503` get exponential backoff, and every call lands in `llm_usage` (local limits: 10 per minute, 200 per 24 hours).
- Projects marked confidential are refused by the function, not only hidden in the UI.

Stack: React 19, TypeScript, Vite, Tailwind CSS 4, shadcn/ui, React Router, TanStack Query, Zod, supabase-js; Supabase (Postgres, Auth, Storage, Edge Functions on Deno); `@google/genai`; pytest + pytest-playwright; GitHub Actions.

## Run locally

Needs Node 22, Docker (for the local Supabase stack), Deno 2 and Python 3.13.

```sh
npm ci
npm run db:start      # local Supabase: migrations + two seed users (supabase/seed.sql)
npx supabase status -o env
```

Create `.env.local` from the status output:

```sh
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_ANON_KEY=sb_publishable_...   # PUBLISHABLE_KEY
```

Serve the `llm` function in mock mode (fixtures, no Gemini key needed) and start the app:

```sh
npx supabase functions serve --env-file supabase/functions/e2e.env
npm run dev           # http://localhost:5173, sign in as e2e@qa-workbench.test / e2e-password-1
```

To use real Gemini locally, put `GEMINI_API_KEY`, `GEMINI_MODEL`, optionally `GEMINI_FALLBACK_MODEL`, and `ALLOWED_EMAILS` in `supabase/functions/.env` (git-ignored) and serve with that file instead.

After changing a migration: `npm run db:reset && npm run db:types`.

## Tests

| Layer | Tool | Where | What |
|---|---|---|---|
| Unit | Vitest | `src/**/*.test.ts` | exporters, test-design calculators, i18n completeness, image sizing, mock data against schemas |
| Function | `deno test` | `supabase/functions/llm/*.test.ts` | auth, allowlist, unknown task, confidential, limits, invalid-output retry, 429/503 backoff, images, prompt-injection wrapping |
| E2E | pytest + pytest-playwright | `tests/e2e/` | sign-in, project CRUD, requirements, screenshots, Bug Report (generate, error + retry, manual, history), Settings, the function's HTTP contract, RLS and Storage isolation between two users, phone viewport |

```sh
npm run lint && npm run typecheck && npm run test && npm run build
(cd supabase/functions/llm && deno task check && deno task test)

pip install -r tests/e2e/requirements.txt && python -m playwright install chromium
npm run build && npx vite preview --port 4173 &
SUPABASE_ANON_KEY=sb_publishable_... SUPABASE_SECRET_KEY=sb_secret_... pytest
```

E2E tests use the local stack only: the secret key there is the CLI's well-known development key, used to reset the test users' usage rows between tests. Locators prefer roles and labels; `data-testid` is used where roles are not unique.

## CI/CD

- **CI** (every PR): lint, typecheck, unit tests, build; Deno fmt, lint, check and tests; E2E on a local Supabase stack with the function in mock mode; a check that `src/lib/database.types.ts` matches the migrations.
- **Frontend**: Cloudflare Workers Builds (`npm run build`, `npx wrangler deploy`), preview builds per branch. The Cloudflare Workers and Pages GitHub app must have access to this repository (github.com → Settings → Applications → Cloudflare Workers and Pages → Repository access); without it, pushes to `main` silently stop building. Each build reports a `Workers Builds: qa-workbench` check on the commit or PR; its log is in Workers & Pages → qa-workbench → Deployments.
- **Backend**: `deploy-supabase.yml` applies migrations and deploys the function on merges to `main`. Its job is the green `deploy` check on `main` commits; it covers Supabase only, not the frontend.
- **Keepalive**: `keepalive.yml` queries the database every 3 days so the free project is not paused.
