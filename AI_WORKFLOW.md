# AI Tooling & Execution Workflow

AI was used as a force multiplier for research, scaffolding, and refactoring —
not as an autopilot. Every generated layer was read, type-checked, exercised
against a real database, and corrected where it diverged from the product
decisions below.

## Tools used

| Tool | Role |
| --- | --- |
| **Claude** | Architecture research, schema design, API/UX critique |
| **Gemini** | Library benchmarking, deployment-model comparison |
| **OpenCode + DeepSeek** | Primary implementation: full-stack code generation, refactors, test authoring |

## Research & architecture planning (Claude & Gemini)

Used to benchmark rich-text editor libraries, compare cloud deployment models,
design the relational schema, and map out layered backend boundaries before
writing code.

## Implementation & execution (OpenCode + DeepSeek)

Selected DeepSeek inside OpenCode for code generation due to its large context
window and higher prompt allowance within OpenCode's 5-hour usage reset window,
allowing full-phase execution without premature rate-limit interruptions.

## Stack evolution & architectural trade-offs

**Initial plan (Vue / Laravel + SQLite):** Although Laravel and Vue are my
primary day-to-day stack, scaffolding a full Laravel backend and configuring
modules would consume too much of the assessment timebox. I initially pivoted to
React + Express.js + SQLite for faster setup and lightweight local storage.

**Final cloud architecture (Next.js App Router + PostgreSQL on Vercel):** Because
the deliverable required a live, publicly accessible URL, SQLite's local file
storage was unsuitable for serverless infrastructure. I standardized on Vercel
for zero-config hosting and PostgreSQL (Neon) for managed cloud persistence,
consolidating the frontend and API routes into a single Next.js monolith (using
the standard `pg` driver so local pgAdmin 4 development and Vercel Neon share
identical database code) to eliminate multi-service CORS friction and deployment
overhead.

## Feature benchmarking & prioritization

**Google Docs workflow benchmarking:** Before finalizing the data model and UI, I
reviewed Google Docs' core sharing and editing mechanics — specifically its
three-tier access model (Private / Restricted, Direct User Invites, and General
Public Access with Viewer vs. Editor roles) — so my initial schema and sidebar
views (My Documents vs. Shared Documents) mirrored familiar real-world
collaboration patterns rather than ad-hoc flags.

**Sharing-first storage architecture:** Designing the sharing workflow early
directly dictated my storage choice rather than putting everything in
`localStorage`. Because browser storage is isolated per browser session, true
multi-user sharing requires a centralized relational database. Using PostgreSQL
as the single source of truth — paired with lightweight client-side session
persistence (Zustand) — allows two separate browser sessions (both locally across
separate browsers/Incognito windows and on Vercel) to authenticate as different
seeded users, share documents with granular view or edit permissions, and enforce
atomic optimistic version checks (409 Conflict) against concurrent overwrites.

**Rich-text editor & intentional upload scope:** I prioritized integrating the
open-source TipTap Simple Editor first to guarantee reliable bold, italic,
underline, heading, and list formatting within the timebox. Because TipTap's
native `.docx` import depends on a paid conversion extension and every uploaded
file must become an editable rich-text document, file uploads are intentionally
restricted to `.txt` and `.md` (up to 2 MB), validated for strict UTF-8 encoding,
and converted directly into TipTap's JSON document schema.

**Seeded login-only access & one-command bootstrap:** Chose pre-seeded demo
accounts over open registration to prevent spam and uncontrolled account creation
on a public URL, while letting evaluators immediately test ownership, sharing,
and multi-user editing. Database bootstrap is a single idempotent command
(`npm run db:setup`) or endpoint (`POST /api/seed`): schema DDL uses
`IF NOT EXISTS` and every seed insert uses `ON CONFLICT DO NOTHING`, so re-running
it is safe and never duplicates rows. ("Idempotent" here means one run and ten
runs leave the same final state.)

## What AI produced that I changed or rejected

- **Rejected SQLite and the React + Express detour as the final architecture.**
  Both were faster locally but could not satisfy a public, multi-session
  deployment without a rewrite. The Next.js monolith + Neon path replaced them.
- **Rejected `localStorage` as the source of truth.** It cannot back real sharing;
  it survives only as a convenience cache for the selected user.
- **Rejected `.docx` import.** The free editor schema cannot faithfully represent
  Word documents, and the paid conversion path was not justified for this scope.
  Limiting to `.txt`/`.md` and stating it in the UI was the better trade.
- **Corrected an inaccurate AI-drafted claim.** An early version of this note said
  the database initializes automatically on the first request. It does not — the
  code requires `npm run db:setup` or `POST /api/seed`. I changed the wording
  after reading `seedService.ts` and `seedData.ts`.
- **Corrected the meaning of "public."** Public documents are visible to any
  signed-in seeded user, not anonymous visitors, because every API route still
  requires `X-User-Id`. The UI and docs now say so explicitly.
- **Rejected open registration.** Pre-seeded accounts keep a public demo free of
  spam accounts and make the sharing flow reviewable in seconds.

## How I verified correctness, UX, and reliability

- **Real-database integration suite** (`npm run test:api`): creates a throwaway
  PostgreSQL database, seeds it, and asserts idempotent seeding, the user list,
  auth failures, create/rename/save/reopen, version increments, `409` stale
  writes, owner-only sharing, viewer vs. editor enforcement, SQL row state, and
  Markdown import. The database is dropped afterwards.
- **Static gates:** `npx tsc --noEmit`, `npm run lint`, and `npm run build` before
  delivery.
- **Two-session manual test:** separate browsers/incognito windows signed in as
  different seeded users to confirm sharing, permission badges, last-editor
  attribution, and the conflict banner.
- **Live smoke checks:** `GET /api/users` returns the three seeded accounts,
  `POST /api/seed` is idempotent on a second call (0 inserts), and each seeded
  user's `mine`/`shared` lists match the intended access model.
- **Code review of AI output:** layer boundaries were enforced by hand, SQL was
  read for constraints and injection safety, and unused/generated UI surface was
  pruned rather than shipped "because it compiled."

## Where AI did not help

Provisioning the Neon database, setting Vercel environment variables, and
confirming the production alias were manual steps — AI could not hold cloud
credentials or verify the deployment. The first production request returned
`500` until `DATABASE_URL` was attached and `POST /api/seed` was run; diagnosing
that required reading the server logs and the lazy-pool code, not generating more
code.

## Net assessment

AI compressed the work that is mostly mechanical — scaffolding the layered API,
repetitive CRUD, typed DTOs, the TipTap integration, and the first draft of the
test suite. The judgement calls that determined product quality — what to cut,
where permissions live, how to handle conflicts, what "public" means, and what to
verify — stayed human. The most valuable AI habit was not generation speed; it
was using the model to enumerate trade-offs, then checking the result against the
running system.
