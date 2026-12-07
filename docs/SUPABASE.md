# Civilisation romaine — Configurer Supabase (compte personnel + synchronisation)

Durée : 15 minutes environ, une seule fois. Rien n'est effacé sur tes appareils : à la première connexion, chaque appareil envoie ce qu'il contient, puis récupère ce que les autres ont envoyé.

**Ce projet est totalement distinct de celui de Psycho 304** : sa propre base de données, ses propres comptes, sa propre adresse et ses propres clés. Rien de ce qui suit ne se fait dans le projet de Psycho 304.

> ⚠️ Les deux projets utilisent les **mêmes noms de tables** (`attempts`, `sessions`, `settings`, `content_packs`). Avant chaque manipulation (surtout l'étape 3), vérifier en haut de l'écran Supabase que le projet ouvert est bien **civrom**.

## Étape 0 — Offre gratuite : vérifier la place disponible

L'offre gratuite de Supabase permet **2 projets actifs** au total, toutes organisations confondues (les projets en pause ne comptent pas). Le projet de Psycho 304 en occupe un.

- Tableau de bord Supabase → liste des projets : s'il y a déjà 2 projets actifs, mettre en pause celui qui ne sert plus (**jamais celui de Psycho 304**), ou ne pas continuer et me prévenir.

## Étape 1 — Créer une organisation dédiée

1. En haut à gauche, cliquer sur le nom de l'organisation actuelle → **New organization**.
2. **Name** : `broundy-civrom` ; **Type** : *Personal* ; **Plan** : **Free** → *Create organization*.

Une organisation séparée isole aussi les réglages et les membres du projet de Psycho 304. Elle reste gratuite.

## Étape 2 — Créer le projet

1. Dans l'organisation `broundy-civrom` : **New project**.
2. Renseigner :
   - **Project name** : `civrom`
   - **Database Password** : *Generate a password*, puis le ranger dans ton gestionnaire de mots de passe (l'appli ne s'en sert pas, mais Supabase peut le redemander).
   - **Region** : *West EU (Paris)* (ou la plus proche).
   - Options de sécurité : laisser les valeurs par défaut (*Data API* activée).
3. *Create new project*, puis attendre 1 à 2 minutes que le projet soit prêt.

## Étape 3 — Créer les tables

1. Vérifier en haut de l'écran : organisation **broundy-civrom**, projet **civrom**.
2. Menu de gauche : **SQL Editor** → *New query*.
3. Coller **tout** le contenu du fichier `supabase/schema.sql` (dépôt GitHub `broundy-civrom/civrom`, branche `main` : https://github.com/broundy-civrom/civrom/blob/main/supabase/schema.sql, bouton *Copy raw file*).
4. Cliquer sur **Run**. Résultat attendu : *Success. No rows returned*.
5. Vérification : **Table Editor** affiche `attempts`, `sessions`, `settings` et `content_packs`, avec la mention RLS activée (cadenas).

Le script peut être relancé sans risque : il ne supprime aucune donnée.

## Étape 3 bis — Créer l'espace de stockage des illustrations (lot 4)

Nécessaire pour les illustrations des cours et des QCM. À faire une seule fois, avant d'importer le premier paquet illustré.

1. Vérifier en haut de l'écran : organisation **broundy-civrom**, projet **civrom**.
2. **SQL Editor** → *New query* → coller **tout** le fichier `supabase/storage.sql` (https://github.com/broundy-civrom/civrom/blob/main/supabase/storage.sql, bouton *Copy raw file*) → **Run**. Résultat attendu : *Success. No rows returned*.
3. Vérification : menu **Storage** → l'espace **civrom-images** apparaît, marqué privé (pas de mention *Public*).

Ce script crée un espace **privé** : chaque compte n'accède qu'à son propre dossier, un fichier déposé n'est jamais modifié, seuls les formats WebP, JPEG et PNG de 1,5 Mo au plus sont acceptés. Il peut être relancé sans risque.

Tant qu'aucune illustration n'est importée, l'application ne sollicite pas cet espace.

## Étape 4 — Créer ton compte (et lui seul)

1. **Authentication** → **Users** → *Add user* → **Create new user**.
2. Saisir ton e-mail et un mot de passe solide ; **cocher *Auto Confirm User*** → *Create user*.
   Tu peux utiliser le même e-mail que pour Psycho 304 : les comptes des deux projets sont indépendants. Un mot de passe différent est préférable.
3. **Authentication** → **Sign In / Providers** (rubrique *User Signups*) : **désactiver *Allow new users to sign up*** → *Save*.
   Ainsi, personne d'autre ne peut créer de compte sur ton projet, même en connaissant son adresse.

## Étape 5 — Récupérer l'adresse et la clé publique

1. Bouton **Connect** en haut du tableau de bord du projet, ou **Project Settings** → **Data API** : copier la **Project URL** (`https://xxxxxxxx.supabase.co`).
2. **Project Settings** → **API Keys** : copier la **Publishable key** (`sb_publishable_…`).
   - Si l'onglet ne montre que des clés *legacy*, la clé **anon public** fonctionne aussi.
   - Ne jamais utiliser la clé **secret** / **service_role** dans l'appli.

Ces deux valeurs ne sont pas secrètes : la sécurité repose sur ton mot de passe et sur les règles créées à l'étape 3. L'adresse doit être **différente** de celle du projet de Psycho 304.

Elles sont intégrées au site dans `public/supabase-config.json` (projet `ajytejvkeskqjteqpmzb`, organisation `broundy-civrom`) : sur chaque appareil, seuls l'e-mail et le mot de passe sont demandés. Le bouton *Paramètres du serveur* permet de les modifier si besoin.

## Étape 6 — Connecter le premier appareil

1. Ouvrir Civilisation romaine (https://broundy-civrom.github.io/civrom/, ou l'icône installée).
2. *Gestion des contenus* → **Compte et synchronisation** → e-mail et mot de passe → **Se connecter** (l'adresse du projet et la clé publique sont déjà renseignées).
3. L'appli envoie tout ce qu'elle contient (modules importés, réponses, sessions, réglages) et affiche *Synchronisation terminée*.
4. Contrôle dans Supabase (projet **civrom**) → **Table Editor** : `content_packs` contient une ligne par module importé ; `attempts` une ligne par réponse.

## Étape 7 — Connecter les autres appareils

Sur l'iPad, l'iPhone et tout autre appareil : ouvrir l'appli **depuis son icône** → *Gestion des contenus* → se connecter avec le même compte. Les modules, la progression et l'historique arrivent automatiquement ; si cet appareil contenait aussi des réponses, elles sont ajoutées au compte, sans doublon.

## Fonctionnement au quotidien

- Synchronisation automatique : à l'ouverture, toutes les 3 minutes, après chaque session ou import, au retour du réseau et à la mise en arrière-plan. Bouton *Synchroniser maintenant* pour forcer.
- Hors ligne : tout continue de fonctionner ; les éléments *en attente d'envoi* partent au retour du réseau.
- Nouveau module produit par ChatGPT : l'importer sur un appareil ; les autres le reçoivent à leur synchronisation suivante.
- Réponses et modules ne sont jamais modifiés ni supprimés dans Supabase ; pour les sessions et les réglages, la version la plus récente l'emporte.
- *Se déconnecter* arrête la synchronisation sur l'appareil sans rien effacer.

## Sauvegardes

| Où | Comment |
|---|---|
| Supabase | automatique (base PostgreSQL du projet `civrom`) |
| Local | *Exporter la sauvegarde* (fichier `civrom-sauvegarde-….json`) — conseillé chaque semaine avant l'examen |
| GitHub (facultatif) | *Sauvegarde supplémentaire GitHub* : copie versionnée dans un dépôt **privé** dédié (par exemple `civrom-donnees`), jamais `psycho304-donnees` |

## À savoir sur l'offre gratuite

- Un projet gratuit **sans activité pendant 7 jours est mis en pause**. En révisant régulièrement, cela n'arrive pas. En cas de pause : bouton *Restore* dans le tableau de bord Supabase. Pendant une pause, l'appli fonctionne normalement hors ligne et synchronise dès la reprise.
- Quota : 500 Mo de base par projet, soit bien plus que nécessaire (une réponse ≈ 1 Ko) ; 1 Go pour les fichiers des illustrations (une illustration ≈ 100 à 350 Ko) ; 5 Go de téléchargements par mois (chaque image n'est téléchargée qu'une fois par appareil).

## En cas de problème

| Message dans l'appli | Solution |
|---|---|
| e-mail ou mot de passe incorrect | vérifier le compte créé à l'étape 4 (dans le projet **civrom**) |
| adresse e-mail non confirmée | recréer le compte en cochant *Auto Confirm User* |
| tables introuvables | relancer `schema.sql` dans le projet **civrom** (étape 3) |
| clé publique invalide | recopier la *Publishable key* du projet **civrom** (pas la clé secrète) |
| espace de stockage des illustrations introuvable | exécuter `supabase/storage.sql` dans le projet **civrom** (étape 3 bis) |
| illustration en attente de synchronisation | l'appareil qui a importé le paquet n'a pas encore envoyé l'image : synchroniser cet appareil, puis celui-ci |
| pas de connexion au serveur | hors ligne, adresse du projet incorrecte, ou projet en pause |
| session expirée : reconnectez-vous | se reconnecter ; aucune donnée n'est perdue |
