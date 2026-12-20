# QA Workbench

Personal web app for QA / Quality Engineering work: one shared project context feeding several AI-assisted modules (bug reports, test scenarios, coverage, requirement review, test code, debugging). Specification: [`docs/SPEC.md`](docs/SPEC.md).

**Status:** Stage 0, a clickable UI prototype with mock data (no backend, no AI calls).

![Bug Report Polisher](docs/screenshots/stage-0/bug-report-desktop-light.png)

## Run locally

```sh
npm ci
npm run dev        # http://localhost:5173, any email signs in
npm run lint && npm run typecheck && npm run test && npm run build
```

Stack: React 19, TypeScript, Vite, Tailwind CSS 4, shadcn/ui, React Router, TanStack Query, Zod. Hosted on Cloudflare Workers (static assets, see `wrangler.jsonc`).
