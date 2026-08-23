-- Ki — simplify the pursuit model
--
-- Pursuits are lightweight buckets for whatever someone is directing energy
-- toward — not every one needs a formally-required "core question" up front.
-- This migration:
--   1. Adds optional "blueprint" fields (what/why/success_looks_like/
--      open_question), surfaced later as guided prompts in Settings rather
--      than gating pursuit creation.
--   2. Drops 'curiosity' from the status lifecycle — the curiosity->active
--      promotion flow was already dead code (zero callers), and the concept
--      is being cut from the core model. Curiosity-surfacing may return as
--      a separate, explicit corpus-audit tool later, but not as a pursuit
--      status.

-- ─── Blueprint fields — optional prompts, not requirements ────────────────────

alter table public.pursuits
  add column if not exists what text,
  add column if not exists why text,
  add column if not exists success_looks_like text,
  add column if not exists open_question text;

-- ─── Drop 'curiosity' from the status lifecycle ────────────────────────────────

-- Defensive: fold any existing curiosity rows into active before tightening
-- the constraint. In practice none should exist — the creation wizard has
-- always created pursuits directly as 'active'.
update public.pursuits set status = 'active' where status = 'curiosity';

alter table public.pursuits drop constraint if exists pursuits_status_check;

alter table public.pursuits
  add constraint pursuits_status_check check (status in ('active', 'archived'));
