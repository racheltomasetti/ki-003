# PURSUIT_MODEL.md
## The Pursuit — Entity Model, Data Schema, and Mechanics
*Locked: May 2026*

> **Superseded Aug 2026** (migration `023_simplify_pursuits.sql`): the three-slot constraint, the curiosity→active promotion lifecycle, and the mandatory core question below are no longer accurate — see "The Entity" and "The Core Question" as rewritten. The Data Schema section's resonance-matching mechanics (embedding, `pursuit_connections`) are still accurate. Curiosity as a status is gone from the model entirely; curiosity-surfacing may return later as a separate explicit tool, not a pursuit lifecycle state.

---

## The Entity

A pursuit is a bucket for whatever you are directing energy toward — a question you are living, a thing you are building, a direction you are moving in. It can be anything. There is no cap on how many a user carries.

A pursuit can optionally grow a **core question**: the guiding light that gives it deeper meaning and makes new information relevant or not, once it has one. This is not required to create or use a pursuit — it is something a pursuit can deepen into, not a gate.

---

## Status Lifecycle

```
active ──→ archived
   ↑            │
   └────────────┘  (can be reactivated any time)
```

### active
The default and only status a pursuit is created with. Receives captures and, if it has a core question, resonance matches.

### archived
A pursuit that has run its course, or been set down. Read-only. Its corpus remains fully accessible. Can be reactivated at any time — there is no slot constraint to work around. Archiving is not failure — it is completion of a phase.

---

## The Core Question

A pursuit's core question is optional, not required. Unset by default.

Where present, it is the guiding light that gives the pursuit its meaning — what makes new information relevant or not, and what powers resonance matching. Where absent, the pursuit is still a fully usable bucket for captures; it just isn't yet an antenna.

**Examples:**
- "What does it look like to build software that is deeply alive?"
- "What is my relationship with risk, and how is it shaping my decisions?"
- "How do I become someone who follows through?"
- "What kind of creator do I actually want to be?"

The core question is:
- Set or edited any time from a pursuit's Settings → Blueprint tab, alongside the other optional blueprint prompts (`what`, `why`, `success_looks_like`, `open_question`)
- Embedded as a vector (1536 dimensions) whenever it's set or changed — the embedding powers resonance matching
- Stored as both text and embedding on the pursuit row
- Setting or changing it re-triggers `match-corpus-to-pursuit`, a retroactive sweep of the existing corpus for resonance matches — same mechanism whether this happens at creation or months later

---

## Data Schema

### `pursuits` table (renamed from `projects`)

Retained from before the rename: `id`, `user_id`, `name`, `description`, `color`, `created_at`, `updated_at`

```sql
status                    text          NOT NULL DEFAULT 'active'
-- 'active' | 'archived'

core_question             text
-- optional at any status — not required to create or use a pursuit

core_question_embedding   vector(1536)
-- generated (OpenAI text-embedding-3-small) when core_question is set or updated
-- null when core_question is null

-- Blueprint fields — added migration 023, all optional, surfaced as guided
-- prompts in Settings → Blueprint, never gate pursuit creation or use
what                      text
why                       text
success_looks_like        text
open_question             text
```

### `capture_pursuits` table (renamed from `capture_projects`)

Structure unchanged. Rename only.

```sql
capture_id   uuid  NOT NULL  REFERENCES captures(id)  ON DELETE CASCADE
pursuit_id   uuid  NOT NULL  REFERENCES pursuits(id)  ON DELETE CASCADE
user_id      uuid  NOT NULL  REFERENCES auth.users(id)
PRIMARY KEY (capture_id, pursuit_id)
```

### `enrichments` table — new column

```sql
pursuit_connections   jsonb
-- [{pursuit_id, reason, confidence, matched_at}]
-- null until enrichment pipeline populates it
-- appended to (not replaced) during retroactive passes
```

**Shape of each connection object:**

```ts
interface PursuitConnection {
  pursuit_id: string   // uuid — which pursuit this capture resonates with
  reason:     string   // "This connects to your pursuit of X because it touches your question around Y"
  confidence: number   // 0–1 float — similarity signal
  matched_at: string   // ISO timestamp
                       // ≈ captured_at → matched at enrichment time (live)
                       // > captured_at → matched during a retroactive pass
}
```

The `matched_at` timestamp is the key signal. It distinguishes a connection made at capture time (the thought arrived and Ki immediately saw where it belonged) from a retroactive connection (a new pursuit crystallized and Ki looked back). Both are valuable. The distinction is meaningful.

---

## Resonance Matching

### At enrichment time (live match)

Every new capture goes through the existing `enrich-capture` Edge Function. As an additional step, after enrichment:

1. The capture's embedding (already generated for pgvector) is compared via cosine similarity to each active pursuit's `core_question_embedding`
2. Matches above a confidence threshold trigger a Haiku call to generate the `reason` explanation
3. The resulting `PursuitConnection` objects are written to `enrichments.pursuit_connections`
4. `matched_at` is set to the enrichment timestamp

This does not block the capture. It runs as part of the same Edge Function invocation, after the primary enrichment is complete.

### Whenever a core question is set or changed (retroactive pass)

Whenever a pursuit's core question is set or edited — at creation, or later from Settings → Blueprint, same mechanism either way:

1. The `core_question_embedding` is generated and stored on the pursuit
2. A background Edge Function (`match-corpus-to-pursuit`) is triggered asynchronously
3. It reads all captures in the user's corpus, computes similarity against the new pursuit's embedding
4. For matches above threshold, generates `reason` via Haiku and writes a `PursuitConnection` into `enrichments.pursuit_connections` for that capture
5. `matched_at` is set to the time the pass ran — later than the captures' `captured_at`, making it identifiable as retroactive

The retroactive pass runs asynchronously and does not block the UI. The past reorganizes around the present — silently, in the background.

### Confidence thresholds

Calibrated at implementation time. Start high (≥ 0.80) to keep connections meaningful, and lower through testing if useful connections are being missed. The `reason` explanation is only generated for matches above threshold — below-threshold matches are discarded, not stored.

---

## What This Renames

The rename from `projects` → `pursuits` touches every layer. The full scope:

| Layer | Before | After |
|---|---|---|
| Database table | `projects` | `pursuits` |
| Database junction | `capture_projects` | `capture_pursuits` |
| RLS policies | reference `projects` | updated to reference `pursuits` |
| Types package | `Project` type | `Pursuit` type |
| Services package | `projects.ts` | `pursuits.ts` |
| Service functions | `getProjects`, `createProject`, etc. | `getPursuits`, `createPursuit`, etc. |
| New service functions | — | `getActivePursuits`, `getCuriosities`, `promoteToPursuit`, `archivePursuit`, `updateCoreQuestion` |
| Web routes | `/projects/[id]` | `/pursuits/[id]` |
| Web components | `ProjectDetailClient`, etc. | `PursuitDetailClient`, etc. |
| Edge functions | `project-agent` | `pursuit-agent` (or renamed internally) |
| CLAUDE.md schema | `projects` table | `pursuits` table |

The rename is complete — no "projects" terminology remains in any user-facing surface or in any code after the migration.

---

## Migration Sequence

One migration covers all schema changes (migration 012 — the next one after current state). Everything below goes in a single file: `supabase/migrations/20260510000000_pursuits.sql` (or whatever timestamp is next).

**Migration 012 — pursuits rename + status + core question + pursuit_connections**
```sql
-- Rename tables
ALTER TABLE public.projects         RENAME TO pursuits;
ALTER TABLE public.capture_projects RENAME TO capture_pursuits;

-- Add status
ALTER TABLE public.pursuits
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active';

-- Add core question fields
ALTER TABLE public.pursuits
  ADD COLUMN IF NOT EXISTS core_question           text,
  ADD COLUMN IF NOT EXISTS core_question_embedding vector(1536);

-- Constraint: active pursuits must have a core_question
-- (enforced at the service layer, not DB level, to allow graceful migration of existing rows)

-- Update RLS policies to reference renamed tables
-- (policy SQL not shown here — regenerate from Supabase dashboard after rename)
```

-- Pursuit connections on enrichments (same migration)
ALTER TABLE public.enrichments
  ADD COLUMN IF NOT EXISTS pursuit_connections jsonb;

After migration: existing `pursuits` rows have `status = 'active'` and `core_question = null`. The three-slot cap is enforced only going forward. Existing rows are grandfathered without core questions — Ki may prompt users to add one when they open a pursuit workspace.

---

## Relationship to Build Plans

**ARTIFACTS_BUILD_PLAN.md** — The artifact surface is pursuit-scoped. `ProjectDetailClient` → `PursuitDetailClient`. `project_artifacts` table stays as-is or renames to `pursuit_artifacts` (decide at migration time). All agent prompts reference "pursuit" and "core question."

**PROJECTS_AS_SYSTEMS.md** — The state synthesis is pursuit-scoped. The `synthesize-state` Edge Function receives the pursuit's core question as a primary input alongside the corpus. The `system_state` jsonb on the `pursuits` table (to be added in that plan's migration) is the cached synthesis output.

**CLAUDE.md** — Data schema section requires a full update to reflect `pursuits`, `capture_pursuits`, the new columns, and the `pursuit_connections` enrichment field.
