-- Migration 025: persist sidebar pursuit order
--
-- Users can drag-reorder pursuits in the web sidebar. sort_order is the
-- explicit rank (0 = top). Existing rows are numbered from created_at so
-- current lists don't jump on first deploy.

ALTER TABLE public.pursuits
  ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0;

WITH numbered AS (
  SELECT
    id,
    (ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY created_at ASC) - 1)::integer AS rn
  FROM public.pursuits
)
UPDATE public.pursuits p
SET sort_order = numbered.rn
FROM numbered
WHERE p.id = numbered.id;

CREATE INDEX IF NOT EXISTS idx_pursuits_user_id_status_sort
  ON public.pursuits (user_id, status, sort_order);
