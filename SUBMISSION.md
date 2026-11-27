# DocLite — Submission

A lightweight collaborative document editor: create and format documents, import
`.txt`/`.md` files, share with other users, and keep edits safe with optimistic
concurrency.

| | |
| --- | --- |
| **Live app** | <https://doclite-liard.vercel.app/> |
| **Source code** | <https://github.com/marksxiety/doclite> |
| **Architecture note** | [`ARCHITECTURE.md`](./ARCHITECTURE.md) |
| **AI workflow note** | [`AI_WORKFLOW.md`](./AI_WORKFLOW.md) |
| **Walkthrough video** | Not included — see [Walkthrough video](#walkthrough-video) |
| **Screenshots** | In the shared Drive folder |
| **Drive folder** | `[ADD GOOGLE DRIVE FOLDER LINK]` |

---

## Deliverables

| Deliverable | Status | Where |
| --- | --- | --- |
| Source code | Included | GitHub repository above |
| `README.md` with local setup | Included | [`README.md`](./README.md) |
| Architecture note | Included | [`ARCHITECTURE.md`](./ARCHITECTURE.md) |
| AI workflow note | Included | [`AI_WORKFLOW.md`](./AI_WORKFLOW.md) |
| `SUBMISSION.md` | Included | This file |
| Live product URL | Included | <https://doclite-liard.vercel.app/> |
| Seeded test accounts | Included | [Test accounts](#test-accounts) |
| Walkthrough video URL | **Not included** | Reason in [Walkthrough video](#walkthrough-video) |
| Screenshots / demo GIF | In Drive folder | Provided separately |

---

## Test accounts

There is **no registration and no password**. Pick one of three seeded accounts
on the login screen; the choice is stored in `localStorage` and sent as
`X-User-Id` on every API request.

| Name | Email | User ID | Seeded role |
| --- | --- | --- | --- |
| Alice Johnson | `alice@example.com` | `11111111-1111-4111-8111-111111111111` | Owns *Q3 Product Roadmap* and *Company Engineering Handbook* |
| Bob Smith | `bob@example.com` | `22222222-2222-4222-8222-222222222222` | Has **editor** access to Alice's roadmap; sees the public handbook |
| Charlie Davis | `charlie@example.com` | `33333333-3333-4333-8333-333333333333` | Owns the public-edit *Team Brainstorm Scratchpad* |

Seeded documents:

| Document | Owner | Visibility |
| --- | --- | --- |
| Q3 Product Roadmap | Alice | Private, shared with Bob as editor |
| Company Engineering Handbook | Alice | Public (view) |
| Design System Notes | Bob | Private, shared with Alice as viewer |
| Team Brainstorm Scratchpad | Charlie | Public (edit) |

> **What "public" means here:** any **signed-in seeded user** can see or edit a
> public document. It is not anonymous internet access — every API route still
> requires an `X-User-Id`. This is documented so reviewers do not test an
> incognito link and conclude that sharing is broken.

---

## Review in five minutes

1. Open <https://doclite-liard.vercel.app/> and sign in as **Alice Johnson**.
2. **New Document** → rename the title inline → apply bold/italic/underline,
   headings, and lists → wait for **Saved** → refresh; content and formatting
   persist.
3. Click **Import** → upload a `.md` or `.txt` file (≤ 2 MB) → it opens as an
   editable rich-text document.
4. Open **Share** → set general access, and grant **Bob Smith** editor access.
5. **Log out** (sidebar footer) → sign in as **Bob Smith** → open **Shared
   Documents** → edit Alice's document → the badge shows *Editor* and Alice's
   copy shows Bob as the last editor.
6. For the conflict path: keep the same document open in two browser sessions,
   save in one, then type in the other. Autosave pauses and a **Refresh
   Document** banner appears (HTTP 409).

Screenshots of this flow are in the Drive folder.

---

## What works end to end

- Seeded sign-in with session persistence across refresh.
- Create, rename, edit, save, and reopen documents.
- Rich text: bold, italic, underline, H1–H4, bullet and ordered lists, links,
  undo/redo (TipTap).
- Autosave with `Saving...` / `Saved` / `View only` status; flushes on navigation
  and tab close.
- Import `.txt` and `.md` (≤ 2 MB, strict UTF-8) into editable TipTap JSON.
- Owner-only sharing: direct viewer/editor grants, remove access, and general
  access (`private`, `public_view`, `public_edit`).
- Dashboard split into **My Documents** and **Shared Documents**, with owner,
  last editor, permission badge, and relative timestamps.
- Optimistic concurrency: stale saves return `409` and pause editing instead of
  overwriting another user's work.
- Real PostgreSQL persistence with idempotent schema + seed bootstrap.

---

## Deliberate scope cuts and trade-offs

### Login-only, no registration (intentional)

The deployment is **public**, and the assessment is about editing, upload, and
sharing — not account lifecycle. Open registration on a public URL without email
verification, CAPTCHA, or rate limiting invites spam accounts and abuse, and it
pulls in password reset, session hardening, and account isolation work that does
not demonstrate the product slice being evaluated.

Seeded accounts therefore do double duty: they remove abuse surface and let a
reviewer test multi-user ownership and sharing in seconds. The API trusts the
`X-User-Id` header, so this is **explicitly not production authentication** — it
is a demo identity boundary. Registration with real sessions (Auth.js/Clerk or
email + password with httpOnly cookies), plus rate limiting and verification, is
the first thing I would add for production.

### Other cuts

- **Import is text-only.** `.docx` is not supported: reliable DOCX conversion
  requires a paid editor/cloud conversion extension or a separate service, and
  the requirement is that every upload becomes an editable document. Supported
  types are stated in the UI and README.
- **Concurrency safety, not real-time collaboration.** Saves carry a version;
  conflicts return `409` instead of merging. No WebSocket/CRDT layer within the
  timebox.
- **No file retention.** Imports are converted and discarded; the resulting
  document JSON is stored, not the original upload.
- **Lossy Markdown import.** Only constructs the editor schema supports are
  preserved; images, tables, embedded HTML, colours, and task lists are dropped.
- **No pagination, comments, or version history.** Fine for the seeded data set
  and the evaluation flow; out of scope.
- **Public visibility is authenticated-public.** See the note under
  [Test accounts](#test-accounts).

---

## What is incomplete

- Walkthrough video (see below).
- Screenshots are supplied outside the repository, in the Drive folder.
- No real authentication, so access control is demonstrable but not secure
  against header spoofing.
- No `.docx` import and no retention of uploaded originals.
- No pagination or document search.

## What I would build next (2–4 hours)

1. **Real sessions** — email/password or OAuth via Auth.js, httpOnly cookies,
   server-side session lookup replacing `X-User-Id`, and per-user rate limits on
   signup/login.
2. **`.docx` import** — a conversion endpoint (e.g. LibreOffice, Mammoth, or
   Tiptap's conversion service) mapped into the same TipTap schema, with the
   original file stored in object storage and linked to the document.
3. **Share-link tokens** — a revocable, scoped link for truly anonymous public
   viewing, rather than requiring a seeded login.
4. **Version history** — snapshot documents on each save and let the owner
   restore a version; the existing `version` column is the starting point.
5. **Pagination + search** on the dashboard once accounts exceed a few dozen
   documents.

---

## Run locally

Full instructions, environment variables, and deployment steps are in
[`README.md`](./README.md). Short version:

```bash
npm install
cp .env.example .env.local     # point DATABASE_URL at PostgreSQL or Neon
npm run db:setup               # idempotent schema + seed
npm run dev                    # http://localhost:3000
npm run test:api               # integration suite (uses a throwaway database)
```

Requirements: Node.js 20+ and PostgreSQL 13+ (local or Neon). No paid services
are required.

---

## Walkthrough video

**Status: not included.**

I could not create a YouTube (or Loom) account solely to host a public
walkthrough video, so there is no video URL to submit. In place of a recording:

- [`README.md` § Walkthrough](./README.md#walkthrough) is a written 3–5 minute
  demo script covering every flow the video would have shown — login,
  create/rename/format, import, share, switch accounts, and the conflict banner.
- Screenshots of the same flow are in the shared Drive folder.
- [`WALKTHROUGH_VIDEO.txt`](./WALKTHROUGH_VIDEO.txt) records the same
  explanation, so the missing deliverable is explicit rather than silently
  omitted.
  
---

## AI usage

Tools used, where AI accelerated the work, what was rejected, and how the result
was verified are documented in [`AI_WORKFLOW.md`](./AI_WORKFLOW.md).
