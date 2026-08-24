-- Ki — media storage bucket + RLS
--
-- Canvas images (and capture photos) upload to a private `media` bucket
-- under {user_id}/…. Without these policies the web client gets an immediate
-- RLS / bucket error and tldraw aborts the drop.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'media',
  'media',
  false,
  10485760,
  array['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif']
)
on conflict (id) do update set
  public = false,
  file_size_limit = 10485760,
  allowed_mime_types = array['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif'];

drop policy if exists "Users upload own ki media" on storage.objects;
drop policy if exists "Users read own ki media" on storage.objects;
drop policy if exists "Users update own ki media" on storage.objects;
drop policy if exists "Users delete own ki media" on storage.objects;

create policy "Users upload own ki media"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'media'
  and (storage.foldername(name))[1] = auth.uid()::text
);

create policy "Users read own ki media"
on storage.objects for select
to authenticated
using (
  bucket_id = 'media'
  and (storage.foldername(name))[1] = auth.uid()::text
);

create policy "Users update own ki media"
on storage.objects for update
to authenticated
using (
  bucket_id = 'media'
  and (storage.foldername(name))[1] = auth.uid()::text
);

create policy "Users delete own ki media"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'media'
  and (storage.foldername(name))[1] = auth.uid()::text
);
