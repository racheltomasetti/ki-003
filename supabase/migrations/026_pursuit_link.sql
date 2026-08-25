-- Ki — attachable link on a pursuit
--
-- An optional external link a pursuit can carry (e.g. a repo, a doc, a site)
-- surfaced via a small icon on its sidebar card. Purely metadata — never
-- required, never gates anything.

alter table public.pursuits
  add column if not exists link_url text,
  add column if not exists link_title text;
