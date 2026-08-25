-- Live sidebar / pursuit header updates after rename, color, archive, etc.
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'pursuits'
  ) then
    execute 'alter publication supabase_realtime add table public.pursuits';
  end if;
end $$;
