# Civilisation romaine — copie indépendante de Psycho 304

## Origine

Code source copié depuis `broundy-sources/psycho304`, branche `main`, commit `ca9a995` (« Lot 1 bis : authentification et synchronisation Supabase »), dont la compilation est identique, octet par octet, au site publié de Psycho 304 (branche `gh-pages`, commit `c5a71a5`).

Le projet Psycho 304 n'a pas été modifié. Il n'est que **lu**, à ces deux versions figées, par les tests de fidélité et de séparation.

## Ce qui est identique

Tout le programme : interface, couleurs, disposition, menus, navigation, QCM (choix unique, multiple, vrai/faux), modes d'entraînement, corrections et explications, carnet d'erreurs, statistiques, historique, sauvegarde, import, barèmes, degré de certitude, synchronisation Supabase et GitHub, fonctionnement hors ligne, format des contenus (mêmes champs, mêmes règles, mêmes identifiants `P<n>-M<nn>-…`).

C'est vérifié à chaque publication : une fois tous les textes masqués, le code compilé de Civilisation romaine est identique octet par octet à celui de Psycho 304, à un renommage cohérent près des variables raccourcies par la compression (voir « Tests »).

## Ce qui a été adapté

### Noms internes (séparation des données)

| Élément | Psycho 304 | Civilisation romaine |
|---|---|---|
| Base locale (IndexedDB) | `psycho304` | `civrom` |
| Préférence de thème (localStorage) | `psycho304-theme` | `civrom-theme` |
| Caches du service worker | `psycho304-<build>` | `civrom-<build>` |
| Format des paquets de contenus | `psycho304-content` | `civrom-content` |
| Schéma du format | `psycho304-content.schema.json` | `civrom-content.schema.json` |
| Sauvegarde | `psycho304-backup` | `civrom-backup` |
| Fichier de progression (synchro GitHub) | `psycho304-progress` | `civrom-progress` |
| Paquet synchronisé (synchro GitHub) | `psycho304-synced-pack` | `civrom-synced-pack` |
| Fichier de sauvegarde exporté | `psycho304-sauvegarde-AAAA-MM-JJ.json` | `civrom-sauvegarde-AAAA-MM-JJ.json` |
| Dépôt privé suggéré (synchro GitHub) | `…/psycho304-donnees` | `…/civrom-donnees` |
| Fonctions SQL Supabase | `psycho304_…` | `civrom_…` |
| Variable de diagnostic | `window.__psycho304Seed` | `window.__civromSeed` |

Conséquence : Psycho 304 refuse tout paquet, sauvegarde ou fichier de progression de Civilisation romaine, et inversement (contrôle déjà présent dans le code d'origine, sur le champ `format`).

### Identité de l'application

- Titre : « Civilisation romaine » ; menu : logo « LC01 » et « Civ. romaine » (même longueur que « Psycho 304 », pour garder exactement la même disposition).
- Manifeste PWA : nom « Civilisation romaine — LC01OP3T », nom court « Civ. romaine », identifiant explicite `/civrom/`.
- Icônes : même dessin et mêmes couleurs, texte « LC01 ».
- Tableau de bord : « LC01OP3T · Civilisation romaine 1 ».

### Catégories de questions

Les catégories internes (`category` dans les paquets) sont inchangées. Seuls deux intitulés affichés changent :

| Catégorie | Psycho 304 | Civilisation romaine |
|---|---|---|
| `author_date` | Auteurs et dates | Personnages et dates |
| `clinical_vignette` | Vignette clinique | Étude de document |

Le champ `vignette` sert au texte du document à étudier.

### Contenus intégrés

- `public/content/00-structure.json` : les cinq parties du cours (P1 Introduction et repères chronologiques, P2 Les institutions romaines sous la République, P3 La vie économique et les esclaves, P4 La divination, P5 Les spectacles). Les modules seront définis avec les contenus pédagogiques.
- Données de démonstration : inchangées (culture générale fictive, partie P0).

### Tests

- Le test de synchronisation utilisait le vrai module P1-M01 de Psycho 304, lu dans un dossier extérieur au projet. Il utilise désormais un module **fictif** (`tests/fixtures/depot-p1-m01_1.json`) : aucun contenu de cours dans ce dépôt public.
- Les tests qui cherchaient « Métapsychologie freudienne » cherchent « La divination ».

### Construction et publication

- Versions exactes : React et React DOM 19.2.8, scheduler 0.27.0 (dépendance de React DOM), TypeScript 6.0.3, Playwright 1.63.0, Bun 1.4.4. Ce sont celles qui recompilent Psycho 304 à l'identique. Toutes les dépendances sont verrouillées par `bun.lock`.
- TypeScript et Playwright sont déclarés dans `package.json` (outils de développement). Dans Psycho 304, ils étaient installés sur la machine de compilation. Ils n'entrent pas dans l'application.
- `dist/` n'est plus versionné : GitHub Actions compile et publie.
- `scripts/deploy-github.sh` est retiré : il publiait sur une branche `gh-pages` et aurait désactivé la publication par GitHub Actions.

## Tests exécutés avant chaque publication

`.github/workflows/publication.yml`, dans l'ordre ; rien n'est publié si une étape échoue :

1. Installation stricte depuis `bun.lock`.
2. Vérification TypeScript.
3. 92 tests automatiques : les 51 de Psycho 304 + 9 tests de séparation et de configuration + 6 tests du format des contenus + 26 tests des illustrations ; 12 vérifications du script de préparation des images (`tests/isolation.test.ts`).
4. Compilation, puis vérification qu'aucun nom `psycho304` ne figure dans le site compilé.
5. Recompilation de Psycho 304 depuis son code source avec les mêmes versions : doit être identique octet par octet au site publié de Psycho 304.
6. ~~Fidélité octet par octet à Psycho 304~~ : retirée au lot 4 (illustrations) ; elle reste valable pour le commit `17553ae`.
7. Tests d'interface dans Chromium : parcours complet (17), Supabase (27), illustrations (41), synchronisation GitHub (18), hors ligne et mise à jour (15), et séparation sur un même site avec Psycho 304 (15) : données, caches, thème et fonctionnement hors ligne de Psycho 304 inchangés après installation, import, refus de fichiers et effacement complet de Civilisation romaine.

En parallèle, le travail `schema-sql` exécute le script Supabase deux fois de suite sur PostgreSQL 16 (il doit être ré-exécutable), puis les 14 tests du schéma : doublons ignorés, version la plus récente gagnante, modifications et suppressions interdites, isolation entre comptes, accès sans connexion refusé. La publication attend la réussite des deux travaux.

## Supabase

Projet distinct de celui de Psycho 304 : organisation `broundy-civrom`, projet `civrom` (`https://ajytejvkeskqjteqpmzb.supabase.co`). Procédure : `docs/SUPABASE.md`.

Le code de synchronisation est inchangé. L'adresse du projet et la clé publique (`sb_publishable_…`, jamais la clé secrète) sont fournies par `public/supabase-config.json`, mécanisme déjà prévu par le code de Psycho 304 mais non utilisé par son site : sur chaque appareil, seuls l'e-mail et le mot de passe sont demandés.

Le test Supabase (`tests/ui/supabase-check.mjs`) passe par *Paramètres du serveur* pour utiliser son faux serveur, bloque toute adresse `*.supabase.co` réelle et vérifie qu'aucune requête n'a atteint le vrai projet (26 vérifications au lieu de 24).

### Vérifications sur le vrai projet (7 décembre 2026)

Sécurité (lecture seule, depuis le site publié) :

- inscriptions fermées (`disable_signup: true`) ;
- les quatre tables refusent tout accès sans connexion (401, permission refusée) ;
- le site publié joint le projet (CORS).

Réglages du projet choisis par Dimitri : attribution automatique des accès API aux nouvelles tables désactivée, RLS activé automatiquement. Les droits nécessaires sont accordés explicitement par `supabase/schema.sql` ; la synchronisation réelle le confirme.

Synchronisation, avec un compte de test créé pour l'occasion puis supprimé :

| Étape | Résultat |
|---|---|
| Appareil 1 (navigateur intégré de l'appli Claude) : connexion, import de la démonstration, 3 réponses (choix unique, choix multiple, vrai/faux), synchronisation | 3 réponses, 1 session, rien en attente |
| Appareil 2 (appareil de Dimitri) : connexion, import de la démonstration | les 3 réponses reçues |
| Appareil 2 : 1 réponse supplémentaire | 4 réponses |
| Appareil 1 : synchronisation | « 1 réponse(s) reçue(s) » ; 4 réponses, 2 sessions |
| Projet civrom, Table Editor | `attempts` : 4, `sessions` : 2, `content_packs` : 0 (la démonstration n'est jamais envoyée) |
| Suppression du compte de test | tables vides (suppression en cascade) |
| Nettoyage | appareils 1 et 2 déconnectés et réinitialisés |

Séparation avec le projet Supabase de Psycho 304 :

- le nombre de lignes du projet Psycho 304 n'avait pas été relevé avant le test : la comparaison avant/après n'a pas été faite ;
- le site de Civilisation romaine ne connaît qu'une seule adresse Supabase réelle, celle du projet civrom (vérifié dans tout le code : les autres adresses sont des exemples ou de faux serveurs de test) ;
- le compte de test n'existait que dans le projet civrom, et toutes les lignes produites par le test (4 réponses, 2 sessions) s'y sont retrouvées, puis en ont disparu avec lui ;
- Psycho 304 tourne sur un autre site (`broundy-sources.github.io`) avec sa propre base locale, inaccessible depuis Civilisation romaine (voir le test de séparation dans le navigateur).

Contrôle complémentaire possible, après coup : dans le projet de Psycho 304, *Authentication → Users* ne doit pas contenir `test@civrom.invalid`, et `attempts`, triée par `created_at`, ne doit contenir aucune ligne créée le 7 décembre 2026 entre 15 h 05 et 15 h 15 (hors révisions de Psycho 304 faites à ce moment-là).

## Illustrations (lot 4) — première fonctionnalité propre à Civilisation romaine

Validé par Dimitri le 7 décembre 2026 : Civilisation romaine dispose désormais d'une fonctionnalité que Psycho 304 n'a pas. **La dernière version strictement identique à Psycho 304 est le commit `17553ae`** (étiquette `copie-fidele-psycho304`). La comparaison octet par octet (`tests/fidelite/`) ne s'applique plus qu'à cette version et a été retirée du workflow ; la recompilation de Psycho 304 avec les versions verrouillées reste vérifiée. Psycho 304 n'a pas été modifié.

Ce qui a été ajouté :

- **Format 1.1.0** (les paquets 1.0.0 restent acceptés) : liste `assets` (illustrations : identifiant `<module>-F<nnn>`, fichier, empreinte SHA-256, format, poids, dimensions, description `alt`, légende, crédit, sources, version) ; champ `figure` des questions (image au-dessus de l'énoncé ; « Étude de document » = texte et/ou image) ; bloc `figure` des cours.
- **Import** : le JSON et ses images se déposent ensemble ; tout paquet dont une image manque, est altérée, n'est pas une image WebP/JPEG/PNG ou dépasse 1,5 Mo est refusé en entier.
- **Base locale v2** : magasins `assets` et `blobs` (fichiers, clé = empreinte). La mise à jour depuis la v1 n'ajoute que ces magasins (testé : réponses et réglages conservés).
- **Affichage** : `src/ui/figure.tsx` (image hors ligne depuis l'appareil, description si le fichier n'est pas encore arrivé, agrandissement plein écran avec pincement, molette, boutons, déplacement, double-tap, Échap).
- **Correction / remplacement** : même identifiant, `version` + 1, nouveau fichier. Les questions et les cours pointent vers l'identifiant et affichent toujours la version en vigueur ; les questions qui affichent une image remplacée sont signalées « à revérifier » ; l'ancienne version reste dans l'historique ; son fichier est supprimé de l'appareil à l'import et de Supabase après 7 jours ; une ancienne livraison réimportée est ignorée.
- **Synchronisation** : espace privé Supabase `civrom-images` (`supabase/storage.sql`), un dossier par compte, un fichier par empreinte ; envoi après les paquets, téléchargement des seules images en vigueur, nettoyage quotidien des fichiers remplacés après un délai de grâce de 7 jours. Sans illustration, l'espace n'est jamais sollicité.
- **Sauvegarde** : l'export contient les images en vigueur (base64) ; la restauration les remet en place.
- **Outils pour ChatGPT** : `preparer_images.py` (redimensionnement à 1600 px, suppression des métadonnées, WebP, nommage `<id>_v<version>.webp`, champs complétés, validation), validateur Python étendu aux fichiers, documentation (section 11 de `FORMAT_CONTENUS.md`), exemple `contenu-format/exemple-illustre/`.
- Limite connue : la *sauvegarde supplémentaire GitHub* (facultative, non configurée) ne transporte pas les fichiers des illustrations ; Supabase et l'export de sauvegarde le font.

Tests ajoutés : 26 tests automatiques (`tests/illustrations.test.ts`), 41 vérifications dans le navigateur (`tests/ui/illustrations-check.mjs` : import, refus, affichage, zoom, hors ligne, remplacement, sauvegarde, synchronisation entre appareils, nettoyage, mise à jour de la base), 12 vérifications du script de préparation (`tests/python/test_preparer.py`), 10 tests SQL de l'espace de stockage (`supabase/tests/storage-test.sql`), et 1 vérification ajoutée au test Supabase (espace jamais sollicité sans illustration). Tous les tests existants sont conservés.

## Format des contenus (lot 3)

- `contenu-format/FORMAT_CONTENUS.md` réécrit pour le cours LC01OP3T : parties du cours, règles de découpage en modules (dont un module de repères chronologiques), source `LC01-COURS`, usage des catégories (dont « Étude de document »), conventions (latin, dates, lois, personnages), méthode de travail et consignes types pour ChatGPT. Le format lui-même (champs, règles, identifiants) est inchangé.
- `contenu-format/exemple-paquet.json` : exemple fictif (`[EXEMPLE]`) sur le thème du cours, couvrant tous les types de questions, toutes les catégories et tous les blocs de cours.
- Contrôles ajoutés : `tests/format.test.ts` (6 tests) et validation Python avec le schéma de l'exemple, de la structure, de la démonstration et des données de test, dans le workflow.
