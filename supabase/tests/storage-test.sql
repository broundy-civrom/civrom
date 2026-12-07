-- Tests de l'espace de stockage des illustrations (storage.sql), en tant que rôle « authenticated ».
\set ON_ERROR_STOP on
create temp table results (name text, ok boolean);
grant all on results to authenticated, anon;

insert into results select 'espace privé, formats et taille limités',
  (select not public and file_size_limit = 1500000 and allowed_mime_types = array['image/webp','image/jpeg','image/png'] from storage.buckets where id = 'civrom-images');

set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);

-- 1. Dépôt dans son propre dossier
insert into storage.objects (bucket_id, name) values ('civrom-images', '11111111-1111-1111-1111-111111111111/aaaa.webp');
insert into results select 'dépôt dans son dossier autorisé', (select count(*) from storage.objects) = 1;

-- 2. Dépôt dans le dossier d'un autre compte, ou à la racine : refusé
do $$ begin
  begin insert into storage.objects (bucket_id, name) values ('civrom-images', '22222222-2222-2222-2222-222222222222/pirate.webp');
    insert into results values ('dépôt dans le dossier d''un autre refusé', false);
  exception when insufficient_privilege then insert into results values ('dépôt dans le dossier d''un autre refusé', true); end;
  begin insert into storage.objects (bucket_id, name) values ('civrom-images', 'racine.webp');
    insert into results values ('dépôt hors de son dossier refusé', false);
  exception when insufficient_privilege then insert into results values ('dépôt hors de son dossier refusé', true); end;
  begin insert into storage.objects (bucket_id, name) values ('autre-espace', '11111111-1111-1111-1111-111111111111/x.webp');
    insert into results values ('dépôt dans un autre espace refusé', false);
  exception when insufficient_privilege or foreign_key_violation then insert into results values ('dépôt dans un autre espace refusé', true); end;
end $$;

-- 3. Un fichier déposé n'est jamais modifié
update storage.objects set name = '11111111-1111-1111-1111-111111111111/modifie.webp';
insert into results select 'modification d''un fichier impossible', (select name from storage.objects) = '11111111-1111-1111-1111-111111111111/aaaa.webp';

-- 4. Isolation : un autre compte ne voit ni ne supprime rien
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
insert into results select 'isolation : autre compte ne voit aucun fichier', (select count(*) from storage.objects) = 0;
delete from storage.objects;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
insert into results select 'isolation : autre compte ne peut rien supprimer', (select count(*) from storage.objects) = 1;

-- 5. Suppression de ses propres fichiers (images remplacées)
delete from storage.objects where name = '11111111-1111-1111-1111-111111111111/aaaa.webp';
insert into results select 'suppression de ses propres fichiers autorisée', (select count(*) from storage.objects) = 0;

-- 6. Sans connexion (anon) : aucun accès
reset role;
set role anon;
do $$ begin
  begin perform count(*) from storage.objects; insert into results values ('sans connexion : accès refusé', false);
  exception when insufficient_privilege then insert into results values ('sans connexion : accès refusé', true); end;
end $$;
reset role;
select (case when ok then '✓ ' else '✗ ' end) || name from results;
select case when bool_and(ok) then 'TOUS LES TESTS DE STOCKAGE RÉUSSIS (' || count(*) || ')' else 'ÉCHEC' end from results;
