-- Security hardening: no browser may overwrite an existing document object.
-- New versions use new object IDs; trusted system generation uses service_role.
drop policy if exists documents_storage_update on storage.objects;

-- RLS does not govern TRUNCATE. Neither API role needs table-wide deletion.
revoke truncate on all tables in schema public from anon, authenticated;

-- REVOKE FROM PUBLIC does not revoke pre-existing explicit role grants.
revoke all on function public.claim_promo_code(text, text, uuid, uuid, integer)
  from public, anon, authenticated;
grant execute on function public.claim_promo_code(text, text, uuid, uuid, integer)
  to service_role;

-- Enforce an upper bound even if a caller bypasses application-side validation.
-- Do not lower the existing 25 MB employer-upload allowance.
update storage.buckets set file_size_limit = 26214400,
  allowed_mime_types = array[
    'application/pdf', 'application/octet-stream', 'image/jpeg', 'image/jpg',
    'image/png', 'image/heic', 'image/heif', 'image/bmp', 'image/x-ms-bmp',
    'image/tiff', 'image/x-tiff', 'image/gif', 'image/webp'
  ]
where id = 'documents';
update storage.buckets set file_size_limit = 10485760,
  allowed_mime_types = array['application/pdf','image/jpeg','image/png','image/heic']
where id = 'training-ids';
