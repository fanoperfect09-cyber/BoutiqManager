-- =====================================================================
-- Supabase Storage : buckets privés, isolation par espace de travail
-- Convention de chemin : <workspace_id>/<dossier>/<nom>
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit)
values
  ('files', 'files', false, 524288000),          -- 500 Mo max par fichier (le quota du plan s'applique en plus)
  ('ebook-assets', 'ebook-assets', false, 10485760)
on conflict (id) do update set public = false;

-- Lecture : membres de l'espace dont l'identifiant est le premier segment du chemin
create policy "files_read_members" on storage.objects for select to authenticated
  using (
    bucket_id in ('files', 'ebook-assets')
    and public.is_member(((storage.foldername(name))[1])::uuid)
  );

-- Écriture : éditeurs et au-delà (le quota de stockage est contrôlé par le trigger sur public.files
-- et par l'API d'upload serveur, qui vérifie la taille AVANT de délivrer une URL d'envoi)
create policy "files_insert_editors" on storage.objects for insert to authenticated
  with check (
    bucket_id in ('files', 'ebook-assets')
    and public.has_role(((storage.foldername(name))[1])::uuid, array['owner', 'admin', 'editor']::member_role[])
    and public.is_not_suspended()
  );

create policy "files_update_editors" on storage.objects for update to authenticated
  using (
    bucket_id in ('files', 'ebook-assets')
    and public.has_role(((storage.foldername(name))[1])::uuid, array['owner', 'admin', 'editor']::member_role[])
  );

create policy "files_delete_editors" on storage.objects for delete to authenticated
  using (
    bucket_id in ('files', 'ebook-assets')
    and public.has_role(((storage.foldername(name))[1])::uuid, array['owner', 'admin', 'editor']::member_role[])
  );

-- Aucun accès anonyme : les buckets sont privés. Les téléchargements passent par des URL signées
-- de courte durée, émises par le serveur après contrôle des droits.
