# QA Workbench — Specification

Owner: Kamil (GitHub: kamknap). Single-user app for now; designed so it can later be opened to other users.

## 1. Goals

- Cut repetitive QA work: bug reports, test scenarios, requirement review, test code, debugging.
- Practise and demonstrate ISTQB test design techniques and SDET skills (portfolio project: the app itself is covered by automated tests).
- Zero running cost: Cloudflare Workers (static assets), Supabase free plan, Gemini API free tier.

### Non-goals (for now)

- Multi-user collaboration, billing, public sign-up.
- Processing client data under NDA. Confidential projects are blocked from AI calls (see 4.4). A local model provider may be added later.

## 2. Architecture

```
Browser (React SPA on Cloudflare Workers static assets)
  ├── supabase-js ──> Supabase Auth (email login, sign-ups disabled)
  ├── supabase-js ──> Postgres (RLS: owner_id = auth.uid())
  ├── supabase-js ──> Storage bucket "screenshots" (private, path {uid}/{projectId}/...)
  └── fetch + user JWT ──> Edge Function "llm" ──> Gemini API (key in Supabase secret)
```

### 2.1 Edge Function `llm`

Request (POST, `Authorization: Bearer <user JWT>`):

```json
{
  "task": "bug_report.polish",
  "projectId": "uuid",
  "input": { "...task-specific, validated by Zod..." },
  "outputLanguage": "en"
}
```

Behaviour:

1. Verify JWT; reject if the user's email is not in the `ALLOWED_EMAILS` secret (comma-separated).
2. Validate `task` against the registry in `supabase/functions/llm/tasks/` and `input` against that task's Zod schema.
3. Load the project with the user's JWT (RLS applies). Reject with `403 confidential_project` if `is_confidential`.
4. Build the prompt server-side: task instructions + compact project context (description, platform, glossary, roles) + input.
5. Images: the client sends Storage paths; the function downloads them with the user's JWT and sends them to Gemini as inline image data. Limit: max 5 images, max 4 MB each (resize client-side before upload).
6. Call Gemini `generateContent` with JSON output (`responseMimeType: application/json` + response schema derived from the task's Zod schema). Model from secret `GEMINI_MODEL`; it must support image input and structured output. Check current model names in Google's docs.
7. Validate the response with Zod; on failure retry once, then return `422 invalid_model_output`.
8. On `429`/`503` from Gemini: up to 2 retries with exponential backoff; then return `429 rate_limited` with `retryAfter` if known.
9. Record a row in `llm_usage` (task, status, token counts if returned, duration).
10. Per-user safety limit: reject with `429 local_limit` above 10 calls/minute and 200 calls/day (constants in config, shown in Settings).

Response: `{ "data": <validated task output>, "usage": { ... } }` or `{ "error": { "code", "message" } }`.

Mock mode: if secret `LLM_MOCK=true`, return fixtures from `supabase/functions/llm/fixtures/<task>.json` (keyed by output language); every response carries `usage.mock`, which Settings shows. Test hooks in the user's text: `#fail` returns invalid output, `#ratelimit` behaves like a Gemini 429. E2E tests use mock mode: deterministic and no quota used.

Secrets: `GEMINI_API_KEY`, `GEMINI_MODEL`, `ALLOWED_EMAILS`, optional `GEMINI_FALLBACK_MODEL` (a second model tried once `GEMINI_MODEL` stays at 429/503 after one retry) and `LLM_MOCK`.

### 2.2 Provider abstraction

Inside the function, `LLMProvider` interface: `generate({ system, parts, schema }) -> { json, usage }`. Implement `GeminiProvider` only. The interface allows adding an OpenAI-compatible (LM Studio) or Anthropic provider later without touching tasks.

## 3. Data model (Postgres)

All tables: `id uuid pk default gen_random_uuid()`, `owner_id uuid not null default auth.uid() references auth.users`, `created_at`, `updated_at`; RLS enabled with select/insert/update/delete policies on `owner_id = auth.uid()`. Create a table in the stage that first needs it.

| Table | Key columns | Stage |
|---|---|---|
| `projects` | `name`, `description text`, `platform enum(web, desktop, mobile)`, `glossary jsonb [{term, definition}]`, `roles jsonb [{name, description}]`, `environments jsonb [{name, details}]`, `devices jsonb [{name, details}]` (devices, browsers, OS versions), `is_confidential bool default false` | 1 |
| `project_assets` | `project_id fk`, `storage_path`, `caption` | 1 |
| `bug_reports` | `project_id`, `key` (BUG-n, stage 2), `status` (stage 2), `raw_notes`, `title`, `steps jsonb [string]`, `expected`, `actual`, `environment`, `severity enum(critical, major, minor, trivial)`, `priority enum(highest, high, medium, low, lowest)`, `asset_ids uuid[]`, `markdown` | 1 |
| `llm_usage` | `project_id` nullable (null for `system.ping`), `task`, `status`, `input_tokens`, `output_tokens`, `duration_ms` | 1 |
| `requirements` | `project_id`, `key` (e.g. REQ-1 or Jira key; unique per project), `title`, `body` | 1 |
| `test_cases` | `project_id`, `key` (TC-001; unique per project, next free number assigned in code on save, never by the model), `title`, `preconditions`, `steps jsonb [{action, data, expected}]`, `type enum(positive, negative, boundary)`, `technique enum(equivalence_partitioning, boundary_value_analysis, decision_table, state_transition, error_guessing, other)`, `priority enum(highest, high, medium, low, lowest)`, `tags text[]`, `status enum(draft, approved)`, `generated bool`, `rationale text` (how the technique was applied) | 2 |
| `requirement_test_links` | `requirement_id`, `test_case_id` (pk on both) | 2 |
| `requirement_reviews` | `project_id`, `requirement_id` nullable, `input_text`, `result jsonb` | 3 |
| `generated_code` | `project_id`, `test_case_ids uuid[]` (up to 5, checked on insert, no FK), `scenario_text`, `platform`, `framework`, `target` (web, windows, electron, android, ios; must match platform and framework), `structure_text`, `files jsonb [{path, content}]`, `result jsonb` (assumptions, locator warnings), `output_language` | 4 |
| `debug_sessions` | `project_id`, `platform`, `input jsonb` (code, error, logs, assetId; sizes checked), `result jsonb`, `category`, `output_language` | 4 |

Storage: private bucket `screenshots`, objects at `{uid}/{projectId}/{uuid}.{ext}`; policies restrict to `(storage.foldername(name))[1] = auth.uid()::text`.

Deleting a project: every table that has `project_id` references `projects` with `on delete cascade`; link tables cascade from both sides. The client first removes the project's Storage objects (`{uid}/{projectId}/`), then deletes the row, and shows a confirmation that names what will be deleted.

## 4. Cross-cutting features

### 4.1 Auth
Supabase email + password (no magic link: E2E tests sign in with a password). Sign-ups disabled in Supabase Auth settings; the owner's account is created manually. All routes except `/login` require a session.

### 4.2 Project context
Create/edit/delete projects. A project switcher is always visible. Context editor: description, platform, requirements (compact list with add / edit / delete, see 5.0), environments (name + URL, build, test data notes), devices and browsers (name + OS, version, resolution), glossary, roles, screenshots (upload, caption, delete, client-side resize). Requirements and environments come first so they can be set up when the project is created. All AI modules read the active project's context.

### 4.3 Interface and output language
- Global toggle EN/PL in the top bar (also on the login page and in Settings) switches the **whole interface**: labels, messages, toasts, accessible names, dates and numbers. Stored per user (localStorage is fine); `<html lang>` follows it.
- Translations live in `src/i18n/` as flat typed dictionaries (`en.ts` is the source; `pl.ts` must define every key, checked by the type system and a unit test). Plurals use `Intl.PluralRules` (Polish needs one / few / many).
- AI output language follows the interface language by default. Settings can override it ("Same as interface" / English / Polski). The effective value is sent as `outputLanguage` with every AI request.
- Exports (Jira markup, plain text, later CSV / Gherkin) use headings and enum labels in the output language, because the exported content is written in it.
- User content (project context, requirements, saved reports and test cases) is never translated.

### 4.4 Confidential flag
Project setting "Contains confidential data". When on: a visible badge, all AI actions disabled with an explanation tooltip, and server-side rejection (2.1 step 3). Manual features still work: every AI module that produces an artifact also offers manual entry ("Write manually" in Bug Report, "Add manually" in Scenarios), and editing, saving, copy and export work on manually entered content exactly as on generated content.

### 4.5 Settings
AI connection status ("Test connection" calls a cheap `system.ping` task), today's usage from `llm_usage`, mock mode indicator, sign out.

### 4.6 History
Every module saves its results to its table; each module page shows recent items for the active project, with reopen, duplicate, delete. Generated test cases are saved right away as `status = draft, generated = true`, so a review in progress survives a reload; the Scenarios review list shows the drafts of the last generation, "Discard" deletes a draft, "Accept" sets `approved`.

## 5. Modules

### 5.0 Requirements (stage 1)
Requirements and user stories of the active project, the shared input for Scenarios, Coverage, Requirement Review and Regression.
- Own page in the navigation (full list with key, title, description preview, linked test case count) and a compact list in the Project context editor.
- Add / edit in a dialog: `key` (defaults to the next free `REQ-n`, computed in code; a Jira key can be typed instead; unique per project, case-insensitive), `title`, `body` (description and acceptance criteria).
- Delete removes its `requirement_test_links` rows; the test cases stay.
- Actions: "Generate scenarios" (opens 5.2 with this requirement preselected).
- Requirements with zero linked test cases are flagged (same signal as 5.3).

### 5.0a Requirement suggestions (stage 2)
AI proposes requirements (user stories) from the project context; the owner keeps the good ones. Added by the owner on 2026-12-21.
- Started from the Requirements page (and the compact list in Project context): "Suggest requirements".
- Input: project description, platform, roles, glossary, existing requirement titles (to avoid duplicates), suggestions already rejected in this session, optional selected screenshots, optional free-text hint.
- Task `requirements.suggest` output: user-story `title` and `body` (story + acceptance criteria), never a key.
- Dialog shows one suggestion at a time with an editable "details" field next to it and the actions: "Add to requirements" (saves with the next free `REQ-n`, computed in code, then shows the next one), "Next suggestion" (drops it), "Rewrite" (same idea again, using the details text), "Finish".
- Disabled for confidential projects like every AI action.

### 5.1 Bug Report Polisher (stage 1)
Input: raw notes (free text, any language), optional screenshots from project assets or new upload, optional environment and device/browser (picked from the project context).
Task `bug_report.polish` output: `title`, `steps[]`, `expected`, `actual`, `environment`, `severity`, `priority`, `notes_for_reporter[]` (missing info the tester should add).
UI: editable fields after generation, "Copy as Markdown (Jira)" and "Copy as plain text", save. "Write manually" opens the same editor empty (prefilled with the chosen environment and device), with no AI call.
Acceptance: title ≤ 120 chars, imperative-free factual style; steps numbered and reproducible; expected ≠ actual; missing info listed instead of invented.

### 5.1a Bug tracker (stage 2)
Saved bug reports become tracked bugs with a status, like a small Jira. Added by the owner on 2026-12-21.
- Own "Bugs" page in the navigation: list of the active project's bugs with key (`BUG-n`, next free number computed in code), title, severity, priority, status, last change; filter by status, severity and priority; search by key or title. Table on desktop, cards on a phone.
- Open a bug in a side panel (URL `?bug=<id>`): edit every field, change status, copy as Markdown (Jira) or text, see when the status changed.
- Statuses and their transitions are decided in the Stage 2 plan.
- Saving in the Bug Report Polisher (5.1) creates a bug in the first status; reopening from the tracker opens it in the Polisher editor.

### 5.2 Test Scenario Generator (stage 2)
Input: user story / requirement text (or pick saved requirements), optional screenshots, chosen techniques (multi-select), depth (smoke / standard / thorough).
Task `scenarios.generate` output: list of test cases (fields as in `test_cases`), each with `technique`, `type`, linked requirement keys, and a one-line rationale of how the technique was applied.
Code, not LLM: when the user provides field rules (type, min, max, allowed values), BVA and equivalence partition values are computed in TypeScript and passed to the model as fixed input.
UI: review list (accept / edit / discard per case), bulk approve, save to `test_cases`, copy accepted cases as Markdown (Jira). "Add manually" appends an empty case in edit mode (key = next free `TC-nnn` in the project, computed in code), with no AI call.

### 5.3 Coverage matrix (stage 2)
Requirements × test cases. Shows per-requirement count, highlights uncovered requirements, filter by technique/type/status. Click to link/unlink.

### 5.3a Test case library (stage 2)
All saved test cases of the active project: table on desktop, cards on a phone; filter by requirement, technique, type, status and tag; search by key or title. Open a case to edit all fields and steps, change status, link requirements. Bulk select for status change, delete and export (5.4). This page is where exports start. The case opens in a side panel (URL `?tc=<id>`); clicking a test case number in Coverage (5.3) opens the same panel.

### 5.4 Exports (stage 2, extended later)
Pure functions in `src/lib/exporters/` with unit tests:
- Generic CSV (one row per step, test fields repeated on every row).
- Xray CSV and TestRail CSV: backlog (7b). When added, verify current import column conventions in their docs and keep the column mapping in one config object.
- Gherkin `.feature`: one Feature per requirement, Scenario per test case; Scenario Outline + Examples for BVA/EP data.
- Markdown for Jira (single case and full list).
Stage 4–5 add: pytest files, Postman Collection v2.1.

### 5.5 Requirement Reviewer (stage 3)
Input: user story / requirement text.
Task `requirements.review` output: `issues[]` (`type: ambiguity | missing_acceptance_criteria | contradiction | untestable | missing_non_functional | unhandled_edge_case`, `quote`, `explanation`, `question_for_client`), `suggested_acceptance_criteria[]` (Given/When/Then), `testability_score 1–5` with justification.
UI: "Copy questions for client" (numbered, in the output language), "Save as requirement", "Generate scenarios from this".

### 5.6 Test Code Generator (stage 4; web → desktop → mobile)
Input: one or more saved test cases (or free scenario text), platform from project (overridable), structural input:
- Web: HTML/DOM snippet → Playwright Python (pytest-playwright), Page Object Model, locators preferring `get_by_role`, `get_by_label`, `get_by_test_id`.
- Desktop (Windows): UI tree from pywinauto `print_control_identifiers()` or Accessibility Insights (AutomationId, Name, ControlType) → pywinauto (UIA backend), page/window objects. Electron apps: Playwright.
- Mobile: Appium page source XML → Appium Python client (UiAutomator2 / XCUITest), accessibility id preferred.
Task `codegen.generate` output: `files[{path, content}]` (page objects, test file, `conftest.py`, `requirements.txt`), `assumptions[]`, `locator_warnings[]` (fragile locators, missing ids). Without structural input the generator must mark locators as placeholders, not guess silently.
UI: file tabs with syntax highlighting, copy per file, download ZIP.

### 5.7 Debug Assistant (stage 4)
Input: platform, failing test code, error/stack trace, optional screenshot, optional logs.
Task `debug.analyze` output: `category: timing_flaky | locator | test_data | environment | product_bug | test_logic`, `confidence 0–1`, `explanation`, `evidence[]` (quotes from input), `fix` (code or steps), `how_to_verify`, `prevention` (e.g. web-first assertions, explicit waits on window in pywinauto).

### 5.8 API Helper (stage 5)
Input: OpenAPI (JSON/YAML) or curl command(s). Output: test cases (status codes, validation, auth, boundary values), Postman Collection v2.1 export, pytest + requests file.

### 5.9 Test Data Generator (stage 5)
Input: field definitions and rules. Valid / invalid / boundary sets computed in code where possible; LLM only for realistic values. Export JSON/CSV. Synthetic data only.

### 5.10 Regression Selector (stage 5)
Input: changelog / release notes / change description. Uses project test cases. Output: ranked test cases and areas to retest, each with rationale and risk level, plus "untested areas" suggestions.

## 6. UI

- Layout: left sidebar (project switcher on top; nav: Project context, Bug Report, Requirements, Scenarios, Test cases, Coverage, Requirement Review, Test Code, Debug, API, Test Data, Regression, Settings). Not-yet-built modules visible but disabled with a "Stage N" badge.
- Top bar: active project name, confidential badge, EN/PL interface language toggle, user menu.
- Module page pattern: input panel (left) → output panel (right); stacked on mobile. Primary action button "Generate", loading state with cancel, results as editable cards, actions Save / Copy / Export.
- Mobile: sidebar becomes a drawer; all modules usable on a 390 px wide screen.
- Visual direction (see decision log, 2026-12-21): a notebook for the structure, a native desktop app for the finish. Input sits in a recessed grey tray, output is a raised white document edited in place, hairlines replace boxes, one filled blue action at a time; light and dark theme.

## 7. Testing and quality

- Unit (Vitest): exporters, BVA/EP calculators, Zod schemas, prompt builders.
- E2E (pytest-playwright, `tests/e2e`): login, project CRUD, each module happy path + one error path, confidential blocking, RLS isolation between two users, mobile viewport smoke. LLM in mock mode. CI runs them against a local Supabase stack (`supabase start`) whose test users come from `supabase/seed.sql`, so no credentials are needed in CI and production data is never touched.
- CI (GitHub Actions): lint, typecheck, unit, build, E2E on every PR. Deploy of migrations and functions on merge to `main` via Supabase CLI with `SUPABASE_ACCESS_TOKEN` and `SUPABASE_PROJECT_REF` repo secrets.
- README: what it is, screenshots, architecture diagram, how to run locally, test strategy. It is a portfolio piece.

## 7a. Known constraints of the free plans

Checked on 2026-12-20; re-check before relying on them.
- **Gemini API free tier**: Google's pricing page marks free-tier content as "Used to improve our products: Yes" (paid tier: No). See https://ai.google.dev/gemini-api/docs/pricing and https://ai.google.dev/gemini-api/docs/logs-policy. Consequence: even non-confidential projects must not contain personal data, credentials or client secrets. The Project context page states this next to the confidential switch. A paid key or a local model (2.2) lifts it.
- **Supabase free plan**: a project is paused after 7 days of low activity and can be restored for up to a year (https://supabase.com/docs/guides/platform/free-project-pausing). Decided in Stage 1: a scheduled GitHub Actions workflow makes a small request every 3 days.

## 7b. Backlog (not scheduled)

- Export and import of a whole project as JSON (backup, since the free database can be paused or lost).
- Xray CSV and TestRail CSV exports (5.4): postponed by the owner on 2026-12-21; Stage 2 ships generic CSV, Gherkin and Markdown.
- Stale-test signal: flag test cases linked to a requirement that changed after the test case was last updated.

## 8. Manual setup (owner)

- [ ] GitHub repo `kamknap/qa-workbench`; Claude GitHub App installed on it.
- [x] Cloudflare Worker `qa-workbench` connected to the repo via Workers Builds (build `npm run build`, deploy `npx wrangler deploy`, assets from `dist` per `wrangler.jsonc`).
- [ ] Workers Builds: enable preview builds for non-production branches (Settings > Build > Branch control). Build variables `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (Stage 1).
- [x] Supabase project (free). Auth: disable new sign-ups; create owner user; add the Worker's production and preview URLs to allowed redirect URLs.
- [x] Gemini API key from Google AI Studio, restricted to the Generative Language API.
- [x] Supabase secrets: `GEMINI_API_KEY`, `GEMINI_MODEL`, `ALLOWED_EMAILS`, `GEMINI_FALLBACK_MODEL`.
- [x] GitHub repo secrets: `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF`, `SUPABASE_DB_PASSWORD` (if the CLI needs it), E2E test user credentials.

## 9. Stages

### Stage 0 — UI prototype (no backend)
- [x] Vite + React + TS + Tailwind + shadcn/ui scaffold, routing, layout, theme.
- [x] All screens from section 6 with mock data from `src/mocks/`: login, project context editor, Bug Report (input + generated result), Scenarios (review list), Coverage matrix, Settings; remaining modules as disabled nav items with a placeholder page.
- [x] Responsive (desktop + 390 px phone) and light/dark.
- [x] PR with Cloudflare preview URL and screenshots (desktop + mobile) of each screen in the PR description.
- [x] Interface translated EN/PL (4.3), test case library (5.3a) with open-from-Coverage.
- [x] **Stop. Owner reviews the prototype and requests changes. Iterate until approved.** Accepted by the owner on 2026-12-20 (PRs #1–#4).

### Stage 1 — Foundation + Bug Report Polisher
- [x] Supabase migrations: `projects`, `project_assets`, `requirements`, `bug_reports`, `llm_usage`, RLS, storage bucket + policies.
- [x] Auth flow, protected routes.
- [x] Project context CRUD (incl. environments, devices) + screenshot upload.
- [x] Requirements (5.0): page + compact list in Project context.
- [x] Edge Function `llm`: auth + allowlist, task registry, confidential check, Gemini provider, Zod validation, retries, usage logging, limits, mock mode; tasks `system.ping`, `bug_report.polish`.
- [x] Settings: test connection, usage, sign out. EN/PL toggle. Confidential flag end to end.
- [x] Bug Report Polisher module (5.1) with history and manual entry.
- [x] Unit tests, E2E tests, CI workflows, README first version.
- [x] Accepted by the owner on 2026-12-21 after the production test (PRs #5–#9).

### Stage 2 — Bug tracker, requirement suggestions, scenarios, coverage, exports
- [x] Bug tracker (5.1a) and requirement suggestions (5.0a) first (owner, 2026-12-21).
- [x] `test_cases`, `requirement_test_links`; modules 5.2 (incl. manual entry), 5.3, 5.3a, 5.4 (PRs #11, #12, B3; Xray/TestRail CSV in the backlog).

### Stage 3 — Requirement Reviewer
- [x] Module 5.5 (built 2026-12-22, accepted by the owner 2026-12-22).

### Stage 4 — Test Code Generator + Debug Assistant
- [x] 4A: module 5.6 for web (Playwright Python, page objects), `generated_code`, pytest skeleton export (built 2026-12-22).
- [x] 4B: desktop (pywinauto UIA, Electron via Playwright over CDP) and mobile (Appium UiAutomator2 / XCUITest) (built 2026-12-22).
- [x] 4C: module 5.7 Debug Assistant, `debug_sessions` (built 2026-12-22).
- [x] Stage 4 accepted by the owner (2026-12-22).

### Stage 5 — API Helper, Test Data, Regression Selector
- [x] 5A: module 5.8 API Helper, `api_suites`, Postman Collection v2.1 and pytest + requests exports (built 2026-12-22).
- [x] 5B: module 5.9 Test Data Generator, `test_data_sets`, JSON and CSV exports (built 2026-12-22).
- [x] 5C: module 5.10 Regression Selector, `regression_runs`, checklist and CSV exports (built 2026-12-22).

## 10. Decision log

(Add entries: date, decision, reason.)

- 2026-12-20 · Hosting is Cloudflare **Workers** with static assets, not Pages. · The owner connected the repo through Workers Builds. SPA fallback lives in `wrangler.jsonc` instead of `public/_redirects`.
- 2026-12-20 · Visual direction "Graphite": zinc neutrals, one indigo accent, Inter + JetBrains Mono (self-hosted via @fontsource), 32 px controls. · Chosen by the owner from three options; dense, tool-like, equal in light and dark.
- 2026-12-20 · TypeScript pinned to 6.0.x. · npm `latest` is 7.x, but typescript-eslint supports `<6.1`.
- 2026-12-20 · React Router 8 in data mode (`createBrowserRouter`), pages lazy-loaded. · Plain SPA, no framework mode needed for Workers static assets.
- 2026-12-20 · shadcn/ui components copied from the official registry source (new-york-v4) into `src/components/ui`, with controls tightened to 32 px. · Matches the chosen density; CLI registry host was not reachable from the build sandbox, the code is identical.
- 2026-12-20 · Domain types defined as Zod schemas in `src/lib/schemas.ts` already in Stage 0; mocks are validated against them in a unit test. · They become the contract for Supabase rows and LLM task output in Stage 1.
- 2026-12-20 · Stage 0 mock API (`src/lib/mock-api.ts`) has the same async shape as the Stage 1 API; screens use TanStack Query hooks from `src/lib/queries.ts`. · Stage 1 swaps the query functions, not the screens.
- 2026-12-20 · CI from Stage 0: lint, typecheck, unit tests, build. E2E (pytest-playwright) is added in Stage 1. · Approved by the owner.
- 2026-12-20 · Prototype hooks: any email signs in; raw notes containing `#fail` show the invalid-output error path. · Lets the owner review the error and retry UI before a real backend exists.
- 2026-12-20 · Requirements get their own page and a section in Project context (new 5.0), and move to Stage 1. · Owner: requirements must be definable when a project is set up, not only through the Reviewer.
- 2026-12-20 · Projects get a `devices` list; environments and devices are picked in Bug Report. · Owner: environments and devices belong to the project context.
- 2026-12-20 · Manual entry in every AI module that produces an artifact. · Owner: in a confidential project nothing could be written or exported, which contradicted 4.4.
- 2026-12-20 · Gaps found in the SPEC review added: test case library (5.3a), `rationale` / `priority` / key rules on `test_cases`, `project_id` on `llm_usage` and `requirement_reviews`, drafts persisted during review, cascade delete incl. Storage, password-only auth, limits 10/min and 200/day, free-plan constraints (7a), backlog (7b). · Approved by the owner.
- 2026-12-20 · Visual direction changed from "Graphite" to "Notebook": Google Sans Flex + Google Sans Code (OFL, via @fontsource), flat chrome with an inset rounded workspace sheet, panels as notebook cells with a run marker gutter, pill buttons, Google-style blue. · Owner: Graphite looked like every AI-made project; wanted a technical, minimal look like Google Colab.
- 2026-12-20 · The EN/PL toggle translates the whole interface, not only AI output. Own typed flat-key dictionaries in `src/i18n/` (no i18n library); AI output follows the interface language unless overridden in Settings; exports use the output language. · Owner: switching only the AI output language felt broken; the interface should switch too. A ~300-key app does not need a library, and typed keys catch missing translations at build time.
- 2026-12-20 · Stage 0 prototype accepted; Stage 1 started. · Owner approved after PRs #1–#4.
- 2026-12-20 · Stage 1 plan: 4 PRs (Supabase foundation; `llm` function + Settings; Bug Report end to end; deploy, keepalive, README). · Approved by the owner with all recommendations below.
- 2026-12-20 · E2E in CI run against a local Supabase stack with seeded test users, not the hosted project. · No credentials in CI, no test rows in production, deterministic data.
- 2026-12-20 · Free-plan pausing: keepalive GitHub Actions workflow every 3 days (PR 4). · Owner prefers no manual restores.
- 2026-12-20 · Scenarios, Test cases and Coverage are disabled with a "Stage 2" badge until `test_cases` exists; requirement lists hide the linked count and "Generate scenarios" (`src/app/features.ts`). · Owner: prototype data must not mix with real data.
- 2026-12-20 · Migrations and functions deploy automatically on merge to `main`. · Confirmed by the owner.
- 2026-12-20 · Frontend uses the Supabase publishable key (`sb_publishable_...`) in `VITE_SUPABASE_ANON_KEY`. · Supabase replaces the legacy anon key; the variable name stays as in CLAUDE.md.
- 2026-12-20 · A trigger (`check_project_owner`) rejects child rows that point at another user's project. · RLS checks `owner_id` only; without it a user could attach rows to a foreign project id.
- 2026-12-20 · LLM limits use rolling windows (last 60 s, last 24 h), counted from `llm_usage`; Settings shows the same windows. · No extra table and no time-zone question for "today".
- 2026-12-20 · Screenshots are resized in the browser to 2048 px on the longer edge (WebP, JPEG fallback) and kept under 4 MB; the bucket enforces 4 MB and PNG/JPEG/WebP. · Fits the function's per-image limit and the 1 GB free Storage.
- 2026-12-20 · `src/lib/api.ts` replaces the Stage 0 mock API with the same signatures; `src/lib/prototype-api.ts` keeps fixtures only for the AI calls (until the `llm` function) and the disabled Stage 2 screens. · Screens did not need to change.
- 2026-12-20 · The `llm` function calls Gemini through the official `@google/genai` SDK (`responseMimeType: application/json` + `responseJsonSchema` from `z.toJSONSchema`), with SDK retries off and our own backoff. · Google's REST docs for structured output currently show two different request shapes (`generateContent` is labelled legacy next to the Interactions API); the SDK keeps the wire format Google's problem.
- 2026-12-20 · The function's pipeline lives in `handler.ts` behind small interfaces (auth, RLS data access, provider, clock); `index.ts` only wires Supabase and Gemini. 19 Deno tests cover auth, allowlist, unknown task, confidential, limits, invalid-output retry, 429/503 backoff, images and prompt-injection wrapping. · The pipeline is testable without Supabase or Gemini.
- 2026-12-20 · No `VITE_LLM_MOCK`: the client learns mock mode from `usage.mock` in the function's answer. Optional `VITE_LLM_URL` points the client at a function running outside Supabase (local development). · One source of truth for mock mode.
- 2026-12-20 · `deploy-supabase.yml` runs `supabase db push` and `supabase functions deploy llm` on merges to `main` touching `supabase/`, and skips with a notice until the repo secrets exist. `deno.lock` is not committed. · The hosted edge runtime is older than local Deno and may not read a newer lockfile.
- 2026-12-20 · Saved bug reports keep `asset_ids`, `generated` (model vs manual) and the Jira Markdown in the output language. Reopening a report from history and saving updates that row; Duplicate and new generations insert a new one. Only the title is required to save, so manual entries can be partial. · Matches 4.4 and 4.6 without a separate draft table.
- 2026-12-20 · Keepalive: `keepalive.yml` runs every 3 days and makes one anonymous REST query (`projects?select=id&limit=1`); it needs the `SUPABASE_PROJECT_REF` secret and the `SUPABASE_PUBLISHABLE_KEY` repository variable, and skips with a notice without them. · The publishable key is public by design, so it is a variable, not a secret.
- 2026-12-21 · Explicit Data API grants (`20261221130000_data_api_grants.sql`): revoke the default table privileges from `anon`/`authenticated`, then grant `authenticated` exactly what the app uses (`llm_usage` is select/insert only) and `anon` only `select (id)` on `projects` for the keepalive. · New Supabase projects no longer expose tables automatically, so production returned "permission denied" while the local stack still had the old defaults; this makes local, CI and production identical.
- 2026-12-21 · Deploy workflow extracts the 20-letter ref from `SUPABASE_PROJECT_REF` (also from a pasted URL). The CI token is scoped to the project: Edge Functions read/write, Connection pooling, Project settings, API keys and API key secrets read only. · GitHub runners have no IPv6, so the CLI reaches the database through the IPv4 pooler, whose address it reads with the token.
- 2026-12-21 · Fallback model: optional secret `GEMINI_FALLBACK_MODEL` (production: `gemini-3.5-flash-lite`, main `gemini-3.8-flash`). When the main model still answers 429/503 after one backed-off retry, the function switches to the fallback for the rest of the request; usage reports the model that answered. · Asked by the owner after the free-tier main model returned 503 "overloaded" on the first production test.
- 2026-12-21 · Model call timeout 25 s (reported as 504 and handled like 503), one retry per model when a fallback is set, and a 5-minute per-isolate breaker that starts with the fallback after the main model failed. Each model call is logged with its duration (`llm call model=… ms=…`) in the function logs. · Production pings took 56–99 s while the main model was overloaded; the cause is to be confirmed from these logs.
- 2026-12-21 · Stage 1 accepted; the bug tracker (5.1a) and AI requirement suggestions (5.0a) are added at the start of Stage 2. · Owner's choice after testing Stage 1 on production.
- 2026-12-21 · Bug tracker (5.1a): enum `bug_status` (new, in_progress, ready_for_retest, closed, reopened, rejected) with free transitions; `bug_reports.key` (`BUG-n`, unique per project, computed in code like requirement keys, one retry on a unique violation); history in `bug_status_changes`, written only by an `AFTER INSERT OR UPDATE OF status` trigger (clients may read, insert is allowed by RLS but never needed). Existing reports were backfilled with keys and a "created as New" history row. "Open in Bug Report" passes the report through router navigation state, not the URL. · Owner's answers to the Stage 2 plan: full history, Jira-like statuses.
- 2026-12-21 · Requirement suggestions (5.0a): task `requirements.suggest` returns 3 suggestions per call (1 for a rewrite); the function loads the existing requirement titles through RLS and the client sends the titles shown in this session as `exclude`; all of them, the hint and the details are wrapped as `<input>` data. The client still drops duplicates in code (case and punctuation ignored) and fetches the next batch when the last queued suggestion is shown. Added suggestions get the next free `REQ-n` with one retry on a key race; the title and body can be edited before adding. The screenshot picker is shared with Bug Report. · Owner's answers to the Stage 2 plan: 3 per call, screenshots optional.
- 2026-12-21 · Stage 2 part B plan (https://claude.ai/artifact/8DD2CkYH8GMnhhnEADaFPc) approved: B1 library on the database, B2 scenario generator, B3 coverage and exports, one PR each. Depth smoke 3–5 / standard 6–10 / thorough 10–20 cases per call; at most 5 requirements per generation; test case statuses stay draft/approved; Xray and TestRail exports go to the backlog. · Owner's answers.
- 2026-12-21 · B1: `test_cases` (enums `test_type`, `test_technique`, `test_status`; key `TC-nnn` checked by a constraint and unique per project; steps as a jsonb array) and `requirement_test_links` (primary key on both ids, with `project_id` and `owner_id` so RLS and one-query loading work; a trigger refuses links whose requirement or test case is in another project). Links are inserted and deleted, never updated. New cases get keys in code (`createTestCases`, one retry on a key race), shared by "Add test case" and the coming generator. Test cases and Coverage are enabled; Scenarios stays a disabled prototype until B2 (`SCENARIOS_ENABLED`). · Keeps the Stage 1 patterns (keys in code, RLS by owner, explicit grants).
- 2026-12-21 · B2: task `scenarios.generate` takes saved requirement ids (up to 5, loaded by the function through RLS; an id outside the project is a 400) or a pasted story, techniques, depth, field rules and optional screenshots. Field rules are a numeric range or a list of allowed values; BVA and EP values are computed in `supabase/functions/_shared/test-design.ts` (shared by the browser and the function) and sent to the model as fixed input. After the schema, the task checks in code that the count fits the depth (too few is invalid and retried once, too many is trimmed), that every case links only input requirement keys (at least one when requirements were picked) and uses a requested technique. Generated cases are saved right away as `draft` with `generated = true`; the review lists generated drafts plus cases accepted or added by hand in this visit. Accept sets `approved`, Discard deletes the draft, Edit opens the test case panel. "Add manually" opens the same panel prefilled with the selected requirements. The prototype-only flags (`src/app/features.ts`) and mock generator are removed. · Approved plan; review survives a reload.
- 2026-12-21 · B3 exports: pure functions in `src/lib/exporters/` (CSV, Gherkin, Markdown) run from an Export menu in the test case library, on the selected cases or, with no selection, on the cases the filters show; the file downloads with the name `<project>-test-cases-<local date>.<ext>`. CSV: one row per step with the case fields repeated on every row (simplest to filter in a spreadsheet; no blank-fields option), UTF-8 BOM and CRLF. Gherkin: a case linked to several requirements goes under the first and is tagged with all; boundary value / equivalence partition cases in one Feature with the same preconditions and actions become one Scenario Outline whose Examples have columns only for the data and expected results that differ; Polish output uses the official Polish keywords (cucumber/gherkin `gherkin-languages.json`) with `# language: pl`. Markdown: a GitHub-flavoured `.md` file; Jira wiki markup stays as copy to clipboard. Coverage (5.3) already had per-requirement counts, uncovered highlighting, filters, click to link and the shared test case panel from B1, so B3 adds no Coverage changes. · Approved plan; keeps the UI change small while the new look lands.
- 2026-12-21 · "Notebook" look refined and replaced, with no switch back: recessed input trays, a raised report document with fields edited in place, quieter severity and status marks, a segmented quick filter on Bugs, upcoming modules folded in the navigation, a theme button in the corner. Same fonts, colours tuned. · Owner: wanted a refined, premium feel, "Google Colab meets Apple"; accepted from a clickable mockup.
- 2026-12-22 · Stage 3 plan (https://claude.ai/artifact/PxoGogyTxKpP68AvJ1j4GD) approved with all recommendations. Task `requirements.review` takes the requirement text (a saved requirement is sent as its title and body) and optional screenshots. Client questions were always in English, the rest followed the output language (changed later the same day, see below). Every non-empty quote must be found in the text by `supabase/functions/_shared/quotes.ts` (whitespace, case and typographic quotes ignored), otherwise the answer is invalid and retried once; the browser uses the same code to highlight quotes. Acceptance criteria come as given/when/then parts and are written with the Gherkin keywords of the output language. Every review is saved by the client in `requirement_reviews` (`requirement_id` on delete set null, a trigger keeps it in the review's project, `testability_score` copied for the badge); the page shows the last 20 and can delete them. "Save as requirement" uses the first line as the title and links the review to the new requirement; "Add selected to REQ-n" appends the criteria under an "Acceptance criteria:" heading; "Generate scenarios from this" opens the generator with the requirement or the pasted text (router state). The requirement list shows the latest testability score. · Owner's answers to the Stage 3 plan.
- 2026-12-22 · The JSON Schema sent to Gemini keeps only types, properties, required fields and enums; length, size, pattern and range bounds are left out (`modelSchema` in the llm handler). The full Zod schema still validates every answer, with the one retry. · In production `scenarios.generate` failed with Gemini 400 "The specified schema produces a constraint that has too many states for serving"; bounds multiply the states of the compiled schema. Provider error bodies are reduced to their message so the UI shows no raw JSON.
- 2026-12-22 · `rate_limited` failures carry a `reason` (`minute`, `daily`, `unknown`, `overloaded`, `timeout`), Gemini's `retryAfter` and its own message (`detail`); the UI shows a separate explanation for each and the function logs Gemini's message per call. A 429 whose QuotaFailure names a per-day quota is not retried on the same model. · One message for 429, 503 and timeouts hid which limit was hit; each retry also counts against Gemini's per-minute quota. Some free-tier 429s carry no quota details, hence `unknown`.
- 2026-12-22 · Client questions in Requirement Review follow the output language like every other field (replaces "always in English" from the Stage 3 plan). Bug Report, Scenarios, Requirement Review and the requirement suggestions show an EN/PL output language switch next to Generate; it writes the same stored setting as Settings. Test cases get a "Text" (plain text) copy next to the Jira copy. · Owner's feedback after trying Stage 3 in production.
- 2026-12-22 · Stage 4 plan (https://claude.ai/artifact/FVBv7w41YaqkduoxLxLtR9) approved with all recommendations; 4A built. `codegen.generate` takes up to 5 saved test cases (loaded through RLS like requirements) or scenario text, the target (`web` only until 4B), cleaned HTML (client-side `cleanHtml`: no scripts, styles, comments, SVG paths, inline styles, handlers or non-test data attributes; limit 30 000 characters) and an optional base URL. The model returns `.py` files only; code adds `requirements.txt` (minimum versions checked on PyPI: pytest 9.2, pytest-playwright 0.10). Server checks, each failure retried once: snake_case relative `.py` paths, at least one `test_*.py`, every selected test case key in a test file, and without HTML a `TODO_LOCATOR` placeholder plus a locator warning. Test ids used with HTML but missing from it become warnings. Code and comments are always English; assumptions and warnings follow the output language. The client shows the files with prism-react-renderer (React elements, never HTML), copy per file and a ZIP (fflate). Every generation is saved; the last 20 are listed. The route is `/code`; "Generate code" in the test case library passes the selection. The pytest skeleton export writes one test per case (steps as comments, `pytest.skip`), grouped in a class per first requirement, file `test_<project>.py`. · Owner approved the plan ("akceptuję te rekomendowane").
- 2026-12-22 · Stage 4B built. `codegen.generate` takes a `target`: web and Electron (Playwright), Windows (pywinauto, UIA backend), Android (Appium UiAutomator2), iOS (Appium XCUITest); the project's platform picks the default (desktop → Windows, mobile → Android). Playwright for Python has no Electron API (checked in playwright 1.66.1), so the Electron conftest starts the app with `--remote-debugging-port=9222` and uses `chromium.connect_over_cdp`. Appium code uses `UiAutomator2Options` / `XCUITestOptions` and `AppiumBy` (checked in Appium-Python-Client 6.7.12; the UiSelector strategy is deprecated there, so prompts prefer accessibility id, resource-id, predicates and class chains). Desktop and mobile take an app field (executable, package/activity, bundle id) instead of the URL. Structure inputs: HTML (web, Electron; cleaned), `print_control_identifiers()` dump or Accessibility Insights export (Windows), page source XML (mobile); ids used in code (`auto_id=`, `AppiumBy.ACCESSIBILITY_ID` / `AppiumBy.ID`) but missing from the structure become warnings. `generated_code.target` column added, with a check that it matches platform and framework. "How to run" steps follow the target.
- 2026-12-22 · Fixes after the owner tried Test Code in production (every generation failed as invalid output; a whole page's HTML was 115 897 characters after the old cleanup). An empty `pages/__init__.py` is now valid output (it broke the old `min(1)`). Without a structure, role, label and text locators taken from the step wording are accepted; only id-based locators that are not `TODO_LOCATOR` count as invented, and a warning is added when the model gave none. A test case key also counts when written `tc_003`. The reason the last answer was refused is logged by the function and shown under the error ("Reason"). `cleanHtml` now keeps only attributes a locator can use (no classes), unwraps bare wrappers, shortens long texts and keeps the first 3 items of repeated lists, so a whole page fits the 30 000 limit; a URL pasted as HTML or XML is caught in the form. The structure field scrolls instead of growing. Scenarios: "Discard all" next to "Approve all" deletes every draft still waiting for review, after a confirmation.
- 2026-12-22 · Stage 4C built. `debug.analyze` takes the platform, the error (required, 10 000), test code (20 000), logs (10 000) and one optional screenshot (a project screenshot, or one uploaded on the page into the project's screenshots). It returns a category (timing_flaky, locator, test_data, environment, product_bug, test_logic), confidence, explanation, 1–6 evidence quotes, a fix as `code` (English Python, shown in the code view) or `steps`, how to verify and how to prevent. Every evidence quote must be found in the code, error or logs with the Requirement Review matcher (else one retry); the page highlights them in the pasted text. A product_bug offers "Create bug report", which opens Bug Report with notes built in code (diagnosis, error head, evidence, how to verify). "Debug this" on a generated `.py` file opens Debug with its code and platform. Every analysis is saved; the last 20 are listed with reopen and delete. Route `/debug`.
- 2026-12-22 · Stage 5 plan (https://claude.ai/artifact/Qm5iqqxoUPr9opPQzvneVU) approved with all recommendations; split into 5A (API), 5B (test data), 5C (regression). · Owner: "zgadzam się na rekomendowane".
- 2026-12-22 · Stage 5A built. OpenAPI 3.x (JSON or YAML, `yaml` package; local `$ref`s resolved, cycles marked `recursive`; Swagger 2.0 refused with a clear message) and curl commands (shell-style tokenizer: quotes, `$''`, `\` and `^` continuations, `-X -H -d --data-* --json -u -b -G -I --url`) are parsed in the browser into operations. Secrets are replaced in code before anything is sent or saved: Authorization (`Bearer {{token}}`, `Basic {{basicAuth}}`), Cookie, API-key and token headers and query parameters, URL user info, and JSON or form body fields named like password, secret, token or api key; the saved source has them removed too. For each picked operation (max 10) code sends a summary: parameters, body fields, documented responses and success-response fields, security, and two-value boundary values computed from `minimum`/`maximum` (3.0 and 3.1 exclusive forms), `minLength`/`maxLength` and `minItems`/`maxItems`. `api.generate` returns up to 60 cases (category positive, validation, auth, boundary, not_found, other; path params, query, headers, JSON body text, expected status, 0–5 assertions as dot path + exists/equals/type). Server checks, retried once: method and path among the picked operations, body is JSON, valid header names, assertion paths, equals values are JSON literals, known JSON types. The UI flags a status the documentation does not list. Exports are pure code: Postman v2.1 (folders per operation, `{{baseUrl}}` and every placeholder as collection variables, `pm.test` status and assertion scripts; loaded through Postman's official `postman-collection` SDK 5.3.1 in a unit test, because schema.getpostman.com is not reachable from the build sandbox, and run once with newman 6.2.3 against a local server) and pytest + requests (`BASE_URL` env, `{{name}}` filled from `NAME` env vars or the test is skipped; `requirements.txt`: pytest>=9.2, requests>=2.34, checked on PyPI). "Add to test case library" saves the cases as draft test cases tagged `api` and the category. Every suite is saved (`api_suites`); the last 20 are listed with reopen and delete. Route `/api`.
- 2026-12-22 · Stage 5B built. Fields have a type (text, integer, decimal, date, email, phone, list of values, yes/no) and rules (required, unique, min/max length, min/max value, date range, full-match regex pattern, allowed values); the editor shows only the rules a type uses and flags impossible definitions. Code (`_shared/testdata.ts`, shared with the function) checks values, builds the boundary set (two-value BVA per length, range and date limit, each row valid except the changed field) and the invalid set (one row per rule, each breaking only that rule: required, type, min/max length, min/max, pattern, allowed values), around the first valid row. `testdata.generate` writes only valid rows (up to 50, values as text in field order, field rules also sent as JSON); the server drops rows that break a rule, repeat a unique value or use an email outside reserved domains (example.com/org/net, .test, .example, .invalid), and retries once when fewer than 80 % of the asked rows remain. For a confidential project the page offers "Generate without AI": code builds simple valid values (a regex it cannot meet leaves that field empty, and the page says so). Exports: JSON (typed: numbers, booleans, empty as null) and CSV (UTF-8 BOM, CRLF; boundary and invalid sets lead with case, valid, broken_rule) per set, plus all sets as one JSON. Every set is saved (`test_data_sets`, with `ai_used`); the last 20 are listed with reopen (which also restores the fields) and delete. Route `/test-data`.
- 2026-12-22 · Stage 5C built. `regression.select` takes the change description (up to 10 000 characters) and optional requirement ids (up to 20, loaded through RLS). The function loads the project's test cases through RLS (newest first, up to 2 000, with tags and linked requirement keys) and sends at most 300: those linked to the picked requirements first, then the newest. The model returns ranked cases (key, risk high/medium/low, one-sentence rationale; at most 50), areas to retest and untested areas with a suggestion. Server check: every key must be among the cases sent (else one retry); code removes repeats, sorts by risk, marks linked cases and adds any linked case the model left out as high risk with a fixed rationale. The page says how many cases are considered (and when the 300 cap applies), disables the run with no saved test cases (link to Scenarios), filters by risk, links each case to its sheet (`/test-cases?tc=`), copies a Markdown checklist, downloads CSV (BOM, CRLF), and "Generate scenarios" on an untested area opens Scenarios with the area as text. Every run is saved (`regression_runs`); the last 20 are listed with reopen and delete. Route `/regression`. With 5C every module of the specification is built; the "Coming later" group in the navigation is gone.
