# QA Workbench — instructions for Claude

QA Workbench is a personal web app for QA / Quality Engineering work: one shared project context (app description, screenshots, glossary, user roles, platform) feeding several AI-assisted modules (bug reports, test scenarios, requirement review, test code generation, debugging, API tests, test data, regression selection).

The full specification is in `docs/SPEC.md`. Read it before any task. It is the source of truth for scope, data model, modules, acceptance criteria and stage status.

## Working rules

- Work **one stage at a time** (see "Stages" in SPEC). Never start the next stage without the owner's explicit approval.
- Start every stage in **plan mode**: propose the plan (files, migrations, components, tests, open questions), wait for approval, then implement.
- Small, reviewable PRs. One PR per stage or per clearly separable part of a stage. Conventional Commits (`feat:`, `fix:`, `test:`, `chore:`, `docs:`).
- When a stage is done, tick its checkboxes in `docs/SPEC.md` and add short notes on decisions taken.
- If something needed is missing (a secret, an account, network access, a model name), say exactly what is missing and stop. Do not mock, stub or guess silently.
- Do not invent current external facts (Gemini model names, Xray/TestRail CSV columns, Supabase CLI flags). Check the official docs; if you cannot, ask.

## Stack

- Frontend: React + TypeScript (strict; 6.0.x until typescript-eslint supports 7) + Vite, React Router, TanStack Query, Tailwind CSS + shadcn/ui, Zod, supabase-js. Use current stable versions.
- Hosting: Cloudflare Workers with static assets (Workers Builds Git integration: build `npm run build`, deploy `npx wrangler deploy`; preview builds per branch/PR). SPA fallback via `wrangler.jsonc` (`assets.not_found_handling: "single-page-application"`).
- Backend: Supabase (free plan) — Auth (email login, sign-ups disabled), Postgres with RLS, Storage (private bucket), Edge Functions (Deno).
- AI: Google Gemini API, called **only** from the Supabase Edge Function `llm`. The browser never sees the API key.
- Generated test code and this repo's own E2E tests: Python (pytest, pytest-playwright).
- CI/CD: GitHub Actions.

## Repository layout

```
src/
  app/                 # routing, layout, providers
  features/<module>/   # one folder per module (bug-report, scenarios, coverage, ...)
  components/          # shared UI
  lib/                 # supabase client, llm client, exporters, utils
  mocks/               # mock data (UI prototype, tests)
supabase/
  migrations/          # SQL migrations only, never edit the DB by hand
  functions/
    llm/               # Gemini proxy; one handler per task in tasks/
    _shared/           # Zod schemas shared by function and client
tests/
  e2e/                 # pytest + pytest-playwright
docs/
  SPEC.md
```

## Commands

- `npm run dev` / `npm run build` / `npm run preview`
- `npm run lint` / `npm run typecheck`
- `npm run test` (Vitest, unit)
- `pytest tests/e2e` (E2E, runs against `BASE_URL`, LLM in mock mode)
- `npm run db:start` / `npm run db:reset` / `npm run db:types` (local Supabase stack, regenerate DB types after a migration)
- `cd supabase/functions/llm && deno task check && deno task test` (Edge Function)

Keep these working; CI runs lint, typecheck, unit tests, build and E2E (mock LLM) on every PR.

## Hard rules

- **No secrets in the repo.** Only `.env.example` with placeholder names. Frontend env vars: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (public by design). Gemini key, allowed emails and model name live only in Supabase secrets.
- **Every table has RLS** limiting rows to `owner_id = auth.uid()`. Storage paths start with `{user_id}/` and policies enforce it. Use signed URLs to display screenshots.
- **The `llm` function is not a generic proxy.** The client sends `{ task, projectId, input, outputLanguage }`; prompts and output schemas live server-side per task. Unknown tasks are rejected.
- **Confidential projects:** if `projects.is_confidential = true`, the UI disables AI actions *and* the `llm` function rejects the request server-side.
- **Validate all LLM output** with Zod (server and client). On invalid output: one automatic retry, then a clear error with a "Try again" action. Never render unvalidated model output as HTML.
- Handle Gemini `429`/`503` with limited exponential backoff in the function; surface remaining limits/errors in the UI clearly.
- Pure logic (exporters, BVA/equivalence calculations, CSV/Gherkin builders) goes in plain TypeScript functions with unit tests. Do with code what code can do; use the LLM only where judgment is needed.
- Code, comments and docs in English. The UI is translated EN/PL: every user-facing string (labels, toasts, `aria-label`s) goes through `t()` from `useI18n()` with keys in `src/i18n/en.ts` and `src/i18n/pl.ts`; never hard-code UI text. Model output language follows the per-request `outputLanguage`, which defaults to the interface language and can be overridden in Settings.
- Responsive UI: must be usable on a phone (inputs and outputs stack vertically, navigation in a drawer).
- Accessibility: semantic roles and labels on all interactive elements. Add `data-testid` where roles are not unique — this app is tested with Playwright and should show good testability practice.
