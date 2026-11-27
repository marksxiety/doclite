# DocLite

A lightweight collaborative document editor built as a Next.js monolith. Pick a
seeded account, write and format documents, import `.txt`/`.md` files, share
with other users, and keep edits safe with optimistic concurrency.

**Live app:** <https://doclite-liard.vercel.app/> · **Source:**
<https://github.com/marksxiety/doclite>

Companion documents: [`SUBMISSION.md`](./SUBMISSION.md) ·
[`ARCHITECTURE.md`](./ARCHITECTURE.md) · [`AI_WORKFLOW.md`](./AI_WORKFLOW.md)

> **Walkthrough video:** not included. No YouTube/Loom account was available for
> a public upload, so [`Walkthrough`](#walkthrough) below is the written 3–5
> minute demo script and `WALKTHROUGH_VIDEO.txt` records the same note.

## Features

- **Seeded login** — no registration or passwords; choose Alice, Bob, or Charlie.
- **Rich text editing** — bold, italic, underline, H1–H4, bullet lists, ordered
  lists, links, undo/redo (TipTap).
- **Autosave** — 1500 ms debounce, `Saving...` / `Saved` / `View only` status,
  flush on navigation and tab close.
- **Optimistic concurrency** — every save includes a version. A stale save
  returns `409` and the editor pauses with a **Refresh Document** banner.
- **Sharing** — private, public view, public edit; direct shares with per-user
  viewer/editor permissions.
- **Import** — `.txt` and `.md` up to 2 MB, converted into editable TipTap JSON.
- **Dashboard** — My Documents / Shared Documents with access badges, owner,
  last editor, and relative timestamps.

## Stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router, Turbopack), React 19, TypeScript |
| UI | Tailwind CSS v4, Shadcn UI (Base UI), Lucide icons, Sonner toasts |
| Editor | TipTap 3, server-side `@tiptap/html/server` + `happy-dom` for imports |
| Data | PostgreSQL 18 (local) / Neon (Vercel), `pg` (node-postgres) |
| State | Zustand with `localStorage` persistence |
| Tests | Native Node TS API integration suite |

## Architecture

```
app/api/**/route.ts   thin HTTP adapters (params + controller call)
        ↓
controllers           request parsing, validation, status/error mapping
        ↓
services              permissions, concurrency, sharing, import conversion
        ↓
repositories          SQL + row→model mapping (pg)
        ↓
PostgreSQL
```

- `src/app/api/**` — route handlers only.
- `src/controllers` — HTTP concerns (`src/lib/http.ts` errors/body readers).
- `src/services` — business rules: `authService`, `documentService`,
  `shareService`, `importService`, `seedService`.
- `src/repositories` — all SQL lives here; `src/db/mappers.ts` converts
  snake_case rows to camelCase domain models.
- `src/lib/tiptap-extensions.ts` is shared by the editor and the import parser so
  a file can never produce JSON the editor cannot open.

### Data model

- `users(id, name, email unique, created_at)`
- `documents(id, owner_id, created_by, updated_by, title, content jsonb,
  visibility, source_type, version, created_at, updated_at)`
- `shared_documents(id, document_id, shared_with_user_id, shared_by, permission,
  created_at)` with `unique(document_id, shared_with_user_id)`

Enums: `document_visibility` (`private`, `public_view`, `public_edit`),
`share_permission` (`view`, `edit`), `import_file_type` (`txt`, `md`).

## Getting started

### Prerequisites

- Node.js 20+ (Node 24 recommended; the DB scripts use native TypeScript)
- PostgreSQL 13+ (local via pgAdmin/psql, or Neon)

### 1. Install

```bash
npm install
```

### 2. Configure

Copy `.env.example` to `.env.local` (or `.env`) and point it at a database:

```dotenv
# Local PostgreSQL
DATABASE_URL=postgresql://postgres:password@127.0.0.1:5432/doclite

# Comma-separated origins allowed to call /api/*. Unset or * allows any.
CORS_ALLOWED_ORIGINS=*
```

Create the database once:

```bash
psql -U postgres -h 127.0.0.1 -c "CREATE DATABASE doclite"
```

On Vercel, attach Neon Postgres; the integration injects `DATABASE_URL`.

### 3. Apply the schema and seed

```bash
npm run db:setup
```

Both steps are idempotent. You can also bootstrap a deployed database with:

```bash
curl -X POST https://doclite-liard.vercel.app/api/seed
```

### 4. Run

```bash
npm run dev
```

Open <http://localhost:3000>. You will be redirected to `/login`.

> **LAN access:** Next only trusts the hostname it was started with
> (`localhost`). If you open the Network URL (`http://192.168.x.x:3000`), add
> that IP to `allowedDevOrigins` in `next.config.ts` (the repo currently allows
> `192.168.1.10`), otherwise pages load but HMR WebSocket connections are
> rejected.

> **Port 3000 in use?** Next picks the next free port; use the `Local:` URL it
> prints, or stop whatever owns 3000.

## Seeded accounts

| Name | Email |
| --- | --- |
| Alice Johnson | `alice@example.com` |
| Bob Smith | `bob@example.com` |
| Charlie Davis | `charlie@example.com` |

No passwords. Selecting an account stores it in `localStorage`
(`doclite-session`) and sends it as the `X-User-Id` header on every API request.

"Public" visibility means visible to **any signed-in seeded user**, not anonymous
internet access: every `/api/documents/**` route still requires `X-User-Id`.
This is a demo identity boundary, not production authentication.

Seeded documents:

1. **Q3 Product Roadmap** — Alice, private, shared with Bob (editor)
2. **Company Engineering Handbook** — Alice, public view
3. **Design System Notes** — Bob, private, shared with Alice (viewer)
4. **Team Brainstorm Scratchpad** — Charlie, public edit

## Walkthrough

1. Sign in as **Alice Johnson**.
2. **New Document** → rename the inline title → format with the toolbar.
3. Open **Share** → set general access or grant **Bob Smith** editor access.
4. **Log out** in the sidebar footer → sign in as **Bob Smith**.
5. Open **Shared Documents** → find Alice's document with its access badge.
6. Edit and save; the status shows **Saved** and the last editor becomes Bob.
7. To see the conflict path, keep an editor open while another session saves the
   same document, then type: autosave pauses and the **Refresh Document** banner
   appears.

## Import behaviour

- Accepted: `.txt`, `.md`; maximum 2 MB; strict UTF-8; non-empty.
- `.txt`: blank lines become paragraphs, single newlines become `<br>`.
- `.md`: converted with `marked`, then mapped through the same TipTap schema as
  the editor.

Formatting is **lossy** on import:

| Preserved | Dropped or flattened |
| --- | --- |
| Headings H1–H4, bold, italic, underline, links, bullet/ordered lists, blockquotes, code blocks | Inline images, tables, footnotes, embedded HTML, colours/highlights, task lists, arbitrary CSS |

The original file is not stored; only the resulting document JSON is saved.

## API

All `/api/documents/**` routes require `X-User-Id` (a seeded user id). `GET
/api/users` is public.

| Method | Route | Notes |
| --- | --- | --- |
| GET | `/api/users` | Seeded accounts for the login screen |
| POST | `/api/seed` | Idempotent schema + seed bootstrap |
| GET | `/api/documents?scope=mine\|shared\|public` | Document list |
| POST | `/api/documents` | Create (`{ title? }`) |
| GET | `/api/documents/[id]` | Document + caller permission |
| PATCH | `/api/documents/[id]` | Rename (`{ title, version }`) |
| PUT | `/api/documents/[id]/content` | Save (`{ content, version }`) |
| GET | `/api/documents/[id]/share` | List shares (owner only) |
| POST | `/api/documents/[id]/share` | `{ visibility }` or `{ sharedWithUserId, permission }` |
| DELETE | `/api/documents/[id]/share` | `{ sharedWithUserId }` |
| POST | `/api/documents/import` | `multipart/form-data` field `file` |

Errors are `{ "error": "..." }`. A stale version returns `409` with
`Document is outdated. Please refresh before saving.`

CORS is configured in `src/proxy.ts` for `/api/*`, including the `X-User-Id`
header so browser preflights succeed.

## Tests

```bash
npm run test:api
```

The suite is self-contained: it creates a throwaway `<database>_test`, starts
`next dev` against it, exercises seeding, auth, CRUD, version conflicts,
sharing, imports, and cleanup, then drops the database.

> The default run starts its own dev server and uses `.next`. Stop any existing
> `npm run dev` first, or set `API_BASE_URL` to reuse that server instead.

Useful variants:

- `API_BASE_URL=http://localhost:3000 npm run test:api` — reuse a running server.
- `TEST_DATABASE_URL=... npm run test:api` — use a pre-created test database.

Other checks:

```bash
npx tsc --noEmit
npm run lint
npm run build
```

## Deployment (Vercel + Neon)

The app deploys as a standard Next.js project. The build does **not** touch the
database, so a missing `DATABASE_URL` cannot break the build; the first request
that needs data will.

### 1. Push and import

```bash
git add -A
git commit -m "DocLite"
git branch -M main
git remote add origin https://github.com/marksxiety/doclite.git
git push -u origin main
```

In Vercel: **Add New → Project → Import** the repository. Keep the defaults
(Root `.`, Build `next build`, Install `npm install`). Under **Settings →
General**, set **Node.js 22.x** (or 24.x); Next 16 needs 20.9+.

### 2. Add Postgres

Vercel project → **Storage → Create Database → Neon** (or Marketplace → Neon),
pick the region closest to your functions, and connect it to Production,
Preview, and Development.

Confirm in **Settings → Environment Variables** that **`DATABASE_URL`** exists.
The client also accepts **`POSTGRES_URL`** as a fallback for older integrations.
Use Neon's **pooled** connection string (`ep-…-pooler.<region>.aws.neon.tech`);
TLS is enabled automatically for `*.neon.tech`.

Optional: set `CORS_ALLOWED_ORIGINS` (defaults to `*`), and move the function
region to the Neon region under **Settings → Functions**.

### 3. Deploy

Click **Deploy**, or push to `main`. Vercel installs dependencies, runs
`next build`, and deploys all routes plus the CORS proxy.

### 4. Seed once

```bash
curl -X POST https://<your-project>.vercel.app/api/seed
```

Expected:

```json
{ "inserted": { "users": 3, "documents": 4, "shared_documents": 2 }, "totals": { ... } }
```

The endpoint is public by design (an empty database has no accounts to
authenticate with) and idempotent, so re-running it is safe. If it returns 500,
check **Deployments → Functions → Logs**; the route reads `src/db/schema.sql`,
which `outputFileTracingIncludes` in `next.config.ts` keeps in the bundle.

### 5. Verify

The live deployment at <https://doclite-liard.vercel.app/> is already seeded and
can be reviewed directly. For a fresh deployment:

- `GET /api/users` returns Alice, Bob, and Charlie.
- `/login` → sign in, create, format, wait for **Saved**.
- Share, log out, sign back in as the other user, and check **Shared
  Documents**.
- Force a stale save to see the **409** banner and **Refresh Document**.

### CLI deployment

```bash
npm i -g vercel
vercel login
vercel link
vercel env add DATABASE_URL production
vercel env add DATABASE_URL preview
vercel --prod
```

`.vercelignore` excludes `.env*` (except `.env.example`), `tmp-*`,
`opencode.json`, `scripts/`, `.next`, and logs from CLI uploads. Never commit or
upload the real `.env`.

### Notes

- Environment variable changes require a new deployment to take effect.
- Preview deployments use whatever `DATABASE_URL` is set for Preview. Use a
  Neon branch database if you want previews isolated from production.
- Seeding is only needed after the schema changes or for a fresh database.
- Production deployments are public by default; Vercel Authentication will also
  block `POST /api/seed` until disabled or bypassed.

## Trade-offs

- **No real authentication.** The `X-User-Id` header is trivially spoofable.
  This matches the exercise's seeded-account model; production would need
  sessions/OAuth and signed tokens.
- **Client-side session.** `localStorage` keeps the chosen user for convenience
  and refresh persistence; it is not a security boundary.
- **Optimistic concurrency, not real-time collaboration.** Concurrent edits are
  detected and surfaced as a conflict instead of merged; no WebSocket/CRDT
  layer.
- **No file retention.** Imports convert and discard the upload; there is no
  object storage or download of the original.
- **Lossy import.** Only the editor's schema is supported; unsupported
  Markdown/HTML constructs are dropped.
- **Single PostgreSQL driver.** `pg` is used locally and on Vercel so both
  environments run identical database code.
- **No pagination.** Lists return every visible document; fine for the seeded
  data set, not for large accounts.
