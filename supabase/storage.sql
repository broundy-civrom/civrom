-- Civilisation romaine — espace de stockage privé des illustrations (lot 4).
-- À exécuter UNE fois dans le SQL Editor du projet Supabase « civrom » (jamais dans celui de Psycho 304),
-- après supabase/schema.sql. Ré-exécutable sans risque : ne supprime aucun fichier.
--
-- Règles :
--  - espace privé « civrom-images » : rien n'est accessible sans être connecté ;
--  - chaque compte n'accède qu'à son propre dossier (<identifiant du compte>/<empreinte>.<extension>) ;
--  - un fichier déposé n'est jamais modifié (pas de droit de mise à jour) : une image corrigée
--    est un nouveau fichier ;
--  - un compte peut supprimer ses propres fichiers : l'application ne le fait que pour les images
--    remplacées, plus utilisées, déposées depuis plus de 7 jours ;
--  - formats acceptés : WebP, JPEG, PNG ; 1,5 Mo au plus par fichier.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('civrom-images', 'civrom-images', false, 1500000, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "civrom images : lecture de son dossier" on storage.objects;
create policy "civrom images : lecture de son dossier" on storage.objects
  for select to authenticated
  using (bucket_id = 'civrom-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "civrom images : dépôt dans son dossier" on storage.objects;
create policy "civrom images : dépôt dans son dossier" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'civrom-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "civrom images : suppression dans son dossier" on storage.objects;
create policy "civrom images : suppression dans son dossier" on storage.objects
  for delete to authenticated
  using (bucket_id = 'civrom-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
