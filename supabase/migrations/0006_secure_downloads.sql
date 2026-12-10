-- Atomically consume a private digital-delivery link before issuing a short-lived Storage URL.
create or replace function public.consume_download_link(p_token_hash text)
returns table(storage_path text, file_name text, mime_type text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_link public.download_links%rowtype;
  v_file public.files%rowtype;
begin
  select * into v_link
  from public.download_links
  where token_hash = p_token_hash
  for update;

  if not found or v_link.expires_at <= now() or v_link.download_count >= v_link.max_downloads then
    return;
  end if;

  select * into v_file from public.files where id = v_link.file_id;
  if not found then return; end if;

  update public.download_links
  set download_count = download_count + 1
  where id = v_link.id;

  return query select v_file.storage_path, v_file.name, v_file.mime_type;
end;
$$;

revoke all on function public.consume_download_link(text) from public, anon, authenticated;
grant execute on function public.consume_download_link(text) to service_role;
