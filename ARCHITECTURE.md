# Architecture Note

DocLite is a deliberately small full-stack slice of a collaborative editor. The
goal was depth in four areas — editing, import, sharing, and safe persistence —
rather than breadth across every Google Docs feature.

## Constraints that shaped the design

- **Live URL required.** SQLite or a local file store would not survive
  serverless deployment, so PostgreSQL was the baseline rather than a later
  migration.
- **Sharing must be demonstrable across two sessions.** Browser storage is
  per-origin and per-browser, so `localStorage` cannot be the source of truth for
  ownership or access. A centralized database was mandatory.
- **One deployable unit.** A separate frontend and API would add hosting, CORS,
  and secret-management overhead without improving the product slice. A Next.js
  monolith on Vercel plus Neon Postgres was the shortest path to a testable
  build.

## System shape

```
Browser (React 19 / TipTap)
  │  fetch + X-User-Id
  ▼
Next.js App Router
  ├─ app/(dashboard)          server-rendered shell, client editor
  └─ app/api/**/route.ts      thin HTTP adapters
        ▼
     controllers              parse params/body, validate, map errors → status
        ▼
     services                 permissions, concurrency, sharing, import
        ▼
     repositories             parameterized SQL, row → domain mapping
        ▼
     PostgreSQL (Neon / local)
```

The dependency rule is one-way: routes import controllers, controllers import
services, services import repositories. Services never import Next.js types, so
business rules stay framework-agnostic and testable. All SQL lives in
`src/repositories`; `src/db/mappers.ts` is the only place snake_case rows become
camelCase models.

`src/lib/http.ts` defines `HttpError` and its subclasses (`ValidationError`,
`UnauthorizedError`, `ForbiddenError`, `NotFoundError`, `ConflictError`).
Controllers validate at the edge with `src/lib/validation.ts`; unexpected errors
are logged server-side and returned as a generic `500` so internals do not leak.

## Data model

Three tables, two enums, and one join table with a uniqueness constraint:

| Table | Purpose | Key columns |
| --- | --- | --- |
| `users` | Seeded identities | `id`, `name`, `email UNIQUE` |
| `documents` | Content + ownership | `owner_id`, `content jsonb`, `visibility`, `source_type`, `version` |
| `shared_documents` | Direct grants | `document_id`, `shared_with_user_id`, `permission` |

- `content` is stored as TipTap's `JSONContent`, not HTML. This preserves the
  editor's structure exactly and avoids sanitizing HTML on every read.
- `version` starts at 1 and increments on every successful title or content
  change; this is the basis of optimistic concurrency.
- `shared_documents` has `UNIQUE (document_id, shared_with_user_id)`, so a grant
  is naturally an upsert rather than a duplicate row.
- Enum types (`document_visibility`, `share_permission`, `import_file_type`) keep
  invalid states out of the database.
- `ON DELETE CASCADE` on shares means removing a document cannot orphan grants.

## Permission resolution

`documentService.resolvePermission` applies a fixed precedence:

```
owner  >  edit (explicit edit share, or public_edit)
       >  view (explicit view share, or public_view)
       >  none
```

Every document read by id and every write funnels through this function; the list
scopes (`mine`, `shared`, `public`) are enforced directly in the repository SQL.

- `GET /api/documents/[id]` returns `403` when the result is `none`.
- Content saves and renames call `assertCanEdit`; a viewer's request is rejected
  with `403` even if the client UI were bypassed.
- Sharing mutations call `assertOwner`; only the owner can change visibility or
  grants, and sharing with the owner is rejected.
- The dashboard's `scope=mine` is strictly `owner_id = caller`; `scope=shared`
  unions direct grants and public documents owned by someone else, which is what
  produces the **My Documents / Shared Documents** split.

`X-User-Id` is resolved by `authService.requireUser`, which rejects missing or
unknown IDs with `401`. It is a demo identity boundary, not authentication — see
the trade-offs in `SUBMISSION.md`.

## Editing and concurrency

The editor is TipTap's Simple Editor with a small toolbar (bold, italic,
underline, headings, lists, links, undo/redo).

Autosave behaviour in `src/components/DocumentEditor.tsx`:

1. Every update increments a change serial and schedules a save after **1500 ms**
   of inactivity.
2. Saves run through a serial promise queue, so two in-flight requests can never
   race and apply out of order.
3. If the content reverts to the last saved JSON, the pending timer is cancelled
   and the status returns to **Saved** without a request.
4. Saves are flushed on unmount and `beforeunload`; the title saves on blur.
5. Status is explicit: `Saving...`, `Saved`, `View only`, `Not saved`.

Each save sends `{ content, version }`. The repository performs an atomic update
guarded by the current version:

```sql
UPDATE documents
SET content = $1, version = version + 1, updated_by = $2, updated_at = now()
WHERE id = $3 AND version = $4
```

Zero affected rows means another session wrote first; the service throws
`ConflictError`, the API returns `409`, and the editor **stops autosaving** and
shows a **Refresh Document** banner. This is intentional: silently merging
rich-text JSON without a CRDT is unsafe, so the product prefers a visible
conflict over lost work.

## Import pipeline

`POST /api/documents/import` accepts multipart form data and enforces, in order:

- a filename and an extension of `.txt` or `.md`;
- a non-empty payload of at most **2 MB**;
- strict UTF-8 decoding (`TextDecoder` with `fatal: true`), so binary files with
  a misleading extension are rejected;
- non-empty text after decoding.

Markdown is rendered with `marked`, then converted to TipTap JSON with
`generateJSON` from `@tiptap/html/server` running against `happy-dom`. Crucially,
the editor and the importer share `src/lib/tiptap-extensions.ts`, so a file
cannot produce a document the editor is unable to open. `.txt` maps blank lines
to paragraphs and single newlines to hard breaks.

The conversion is deliberately lossy: only schema-supported marks and nodes
survive. Images, tables, raw HTML, colours, and task lists are dropped rather
than smuggled through as unsupported JSON. The accepted types and the loss table
are stated in the UI and README.

## Frontend state

- **Session:** Zustand with `persist` under `doclite-session`. It holds only the
  chosen user and is sent as `X-User-Id`; the server owns every permission
  decision.
- **Document list/detail:** fetched per view from the API; no global cache to
  invalidate. The dashboard refetches after create/import.
- **Editor:** local refs for content, version, dirty state, and a serial queue.
  This avoids stale-closure bugs that a naive `useEffect` autosave would
  introduce.

## Deployment and operations

- **Vercel + Neon Postgres**, one Next.js project. `DATABASE_URL` is preferred,
  with `POSTGRES_URL` as a fallback for older integrations.
- `src/db/client.ts` creates the pool lazily, so `next build` never needs a
  database. The first data request reports a clear error if the URL is missing.
- TLS is enabled when the connection string contains `neon.tech`; local
  PostgreSQL connects without it.
- `POST /api/seed` applies the schema and inserts deterministic seed rows. It is
  public by design (an empty database has no account to authenticate with) and
  idempotent: DDL uses `IF NOT EXISTS`, enums are created in guarded `DO` blocks,
  and every insert uses `ON CONFLICT DO NOTHING`. Re-running it is a no-op.
- `next.config.ts` uses `outputFileTracingIncludes` so `src/db/schema.sql` ships
  inside the `/api/seed` serverless function.
- `src/proxy.ts` adds CORS headers for `/api/:path*`, including `X-User-Id` in
  `Access-Control-Allow-Headers` so browser preflights succeed.
- `.env*` is gitignored and excluded from CLI uploads.

## Testing and verification

- `scripts/test-api.ts` is an integration suite against **real PostgreSQL**. It
  creates a throwaway `<database>_test`, starts a dev server, and asserts:
  idempotent seeding, the seeded user list, auth failures, create/rename/save/
  reopen, version increments, `409` on stale writes, owner-only sharing, viewer
  vs editor enforcement, SQL row state, Markdown import, and cleanup. The test
  database is dropped at the end.
- `npx tsc --noEmit`, `npm run lint`, and `npm run build` are the static gates.
- Manual verification uses two separate browsers/incognito profiles to prove that
  ownership, sharing, and conflict handling work across sessions.

## Trade-offs and what changes at scale

| Decision | Why | At scale |
| --- | --- | --- |
| `X-User-Id` header | Zero-friction seeded review | Real sessions/OAuth; never trust a client header |
| JSONB document blob | Exact editor round-trip, simple writes | CRDT/OT for live collaboration; snapshots for history |
| Version-number concurrency | Cheap, correct conflict detection | Mergeable ops or presence indicators |
| Full-list dashboard queries | Dataset is tiny | Pagination, indexes, search |
| No file retention | Avoids object storage | Store originals in S3/R2, link to document |
| Text-only import | Avoids paid conversion dependency | DOCX service + richer schema |
| Public = authenticated users | Matches seeded login model | Scoped share tokens for anonymous links |
| Owner-only sharing | Clear, minimal authorization surface | Roles (commenter), transfer ownership, audit log |

The result is intentionally a coherent product slice: a user can create, format,
import, share, and safely co-edit a document, and every access decision is
enforced in one place on the server.
