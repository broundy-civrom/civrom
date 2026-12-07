# Civilisation romaine — Format d'import des contenus pédagogiques (v1.1.0)

Ce document est destiné à **ChatGPT**, responsable de la production pédagogique de l'application **Civilisation romaine**. Il décrit le cours concerné, la méthode de travail et le format exact des fichiers JSON que l'application sait importer.

**Cours** : *Civilisation romaine 1* — **LC01OP3T**, Université Toulouse Jean-Jaurès, SED, année 2026-2027.
**Source principale** : le PDF officiel du cours. Des documents annexes pourront s'y ajouter.
**Examen** : QCM de **20 questions en 30 minutes**.

Fichiers fournis avec ce document :

| Fichier | Rôle |
|---|---|
| `civrom-content.schema.json` | Schéma JSON (draft 2020-12). Fait foi en cas de doute. |
| `exemple-paquet.json` | Exemple complet et valide. Tous les textes sont fictifs (`[EXEMPLE]`) et indiquent ce qu'il faut écrire ; ses identifiants de modules ne préjugent pas du découpage réel. |
| `valider_paquet.py` | Validateur : `python3 valider_paquet.py paquet.json`. À exécuter avant chaque livraison. Contrôle aussi les fichiers des illustrations. |
| `preparer_images.py` | Préparation des illustrations : redimensionne, compresse, nomme les images et complète le paquet (section 11). Nécessite Pillow. |
| `exemple-illustre/` | Exemple de paquet illustré (`exemple-paquet-illustre.json` et ses deux images, fictives) : image au-dessus d'une question, image dans un cours, illustration corrigée en version 2. |

**Version du format : 1.1.0.** Elle ajoute les illustrations (section 11). Un paquet sans illustration peut rester en `1.0.0` ; un paquet qui contient des illustrations doit indiquer `"format_version": "1.1.0"`.

---

## 1. Principes

1. **Un fichier = un « paquet »** (`pack`). Toutes les sections sont facultatives : un paquet peut ne contenir que les questions d'un module.
2. **L'import fusionne par identifiant et ne supprime jamais rien.** Un élément absent d'un nouveau paquet reste dans l'application. Pour retirer une question ou un cours : le renvoyer avec `"review_status": "retired"`.
3. **Les identifiants sont permanents.** Ne jamais réutiliser un identifiant pour un autre contenu, ne jamais renuméroter. La progression de l'étudiant est rattachée aux identifiants.
4. **Toute modification d'une question ou d'un cours incrémente `version`** (et, pour une question, ajouter `revision_note`). Une version inférieure ou égale à celle déjà importée est ignorée (sauf contenu identique).
5. **Seules les questions `"review_status": "validated"`** apparaissent dans les sessions normales.
6. **Ne rien inventer** : chaque notion et chaque question cite une localisation précise dans le cours (`source_id` + `location`). Si l'emplacement exact est inconnu, écrire `"location": "non localisé"` et laisser la notion en `"verification_status": "to_verify"`. Aucune date, aucun nom, aucune loi, aucun terme latin qui ne figure pas dans les sources.
7. Encodage UTF-8, guillemets droits `"` pour le JSON ; les guillemets français « » sont autorisés dans les textes.
8. **Les illustrations viennent uniquement des documents officiels du cours** (section 11). Leurs identifiants sont permanents, comme ceux des questions.

## 2. Méthode de travail (dans cet ordre)

1. **Analyse du cours et découpage** : à partir du PDF, ChatGPT propose **un paquet `structure`** (voir section 4) contenant les sources, les cinq parties (inchangées) et **la liste complète des modules**. Dimitri valide ce découpage ; il est ensuite intégré à l'application. **À partir de là, les identifiants des modules sont définitifs.**
2. **Production module par module** : un paquet par module (ex. `p2-m03`), contenant ses notions, son cours condensé et ses questions.
3. **Contrôle** : chaque paquet passe `valider_paquet.py` (0 erreur), puis est vérifié par Claude (identifiants, références, justifications, affichage). Les remarques sont renvoyées à ChatGPT ; Claude ne modifie jamais le contenu.
4. **Import** par Dimitri sur un appareil ; les autres appareils le reçoivent par synchronisation.

## 3. Structure générale d'un fichier

```json
{
  "format": "civrom-content",
  "format_version": "1.0.0",
  "pack": { … },
  "sources": [ … ],
  "parts": [ … ],
  "modules": [ … ],
  "concepts": [ … ],
  "courses": [ … ],
  "questions": [ … ],
  "assets": [ … ]
}
```

`assets` (format 1.1.0) déclare les illustrations du paquet. Leurs fichiers image sont livrés **dans le même dossier que le JSON**.

Aucun champ non prévu par le schéma n'est accepté (`additionalProperties: false`) : une faute de frappe dans un nom de champ provoque un refus. Le champ `format` doit valoir exactement `civrom-content` (un fichier destiné à une autre application est refusé).

## 4. Architecture du cours et identifiants

### Parties (fixées, déjà présentes dans l'application)

| Partie | Titre |
|---|---|
| `P1` | Introduction et repères chronologiques |
| `P2` | Les institutions romaines sous la République |
| `P3` | La vie économique et les esclaves |
| `P4` | La divination |
| `P5` | Les spectacles |

`P0` est réservé aux données de démonstration. Ne pas modifier les identifiants ni les titres des parties.

### Modules (à proposer par ChatGPT dans le paquet `structure`)

- Numérotation **globale** sur 2 chiffres, continue d'une partie à l'autre : `P1-M01`, `P1-M02`, `P2-M03`, `P2-M04`, … `P5-M14`, etc.
- **Un module indépendant consacré aux repères chronologiques**, dans la partie `P1` (en plus de l'introduction). Les dates utiles restent aussi présentes dans les modules des chapitres (voir section 12).
- Un module = un ensemble cohérent qui se révise en une séance (en général une sous-partie du PDF). Taille indicative : 8 à 25 notions.
- Chaque module indique `source_ids` (au minimum `LC01-COURS`) et `description` (une phrase de périmètre, avec les pages du PDF).
- `status` : `planned` dans le paquet `structure` ; le paquet du module le passe en `active` (voir section 7).
- Un module oublié pourra être ajouté plus tard avec le numéro suivant disponible ; ne jamais renuméroter.

### Conventions d'identifiants

| Élément | Motif | Exemples |
|---|---|---|
| Partie | `P<n>` | `P1` … `P5` |
| Module | `P<n>-M<nn>` (numéro **global** sur 2 chiffres) | `P1-M02`, `P2-M03` |
| Notion | `<module>-C<nnn>` | `P2-M03-C014` |
| Question | `<module>-Q<nnn>` (ou 4 chiffres) | `P2-M03-Q001` |
| Cours | `<module>-COURS` | `P2-M03-COURS` |
| Sous-partie de cours | `<module>-S<nn>` | `P2-M03-S02` |
| Groupe de reformulations | `<module>-V<nnn>` | `P2-M03-V001` |
| Illustration | `<module>-F<nnn>` | `P2-M03-F001` |
| Fichier d'une illustration | `<illustration>_v<version>.webp` (nommé par `preparer_images.py`) | `P2-M03-F001_v1.webp` |
| Source | majuscules, chiffres, tirets | `LC01-COURS`, `LC01-DOC-01` |
| Paquet | minuscules, chiffres, tirets | `structure`, `p2-m03`, `p2-m03-questions-lot2` |

Le préfixe d'une notion, d'une question, d'une illustration, d'un cours ou d'une sous-partie **doit** correspondre à son `module_id`.

## 5. `pack` — métadonnées de version (obligatoire)

| Champ | Obligatoire | Description |
|---|---|---|
| `id` | oui | Identifiant stable du paquet (`structure`, `p2-m03`…). |
| `title` | oui | Titre lisible. |
| `version` | oui | Entier ≥ 1, incrémenté à chaque nouvelle livraison du même paquet. Le paquet `structure` est déjà en version 1 dans l'application : **la proposition de découpage sera la version 2**. |
| `kind` | oui | `content` (vrais contenus) · `demo` (données fictives, identifiants `P0` uniquement) · `example` (illustration du format, **refusé à l'import**). |
| `generated_at` | oui | Date ISO, ex. `2026-12-07`. |
| `generator` | non | Ex. `ChatGPT`. |
| `description` | non | Périmètre du paquet. |
| `changelog` | non | Liste `{version, date, changes}`. |

## 6. `sources` — documents du cours

| Champ | Obligatoire | Description |
|---|---|---|
| `id` | oui | `LC01-COURS` pour le PDF officiel ; `LC01-DOC-01`, `LC01-DOC-02`… pour d'éventuels documents annexes. |
| `kind` | oui | `CM` pour le PDF officiel du cours ; `TD`, `article`, `book` ou `other` pour les annexes. |
| `title` | oui | Intitulé exact du document. |
| `integration_status` | oui | `integrated` (entièrement exploité), `partial` (en cours), `pending` (disponible, non traité), `unavailable` (pas encore fourni). |
| `part_id`, `number` | non | Pour un document annexe rattaché à une partie. |
| `authors`, `year`, `file_name`, `url` | non | Pour retrouver le document. |
| `location_unit` | non | `page` pour le PDF (localisations du type `p. 12` ou `p. 12-14`). |
| `notes` | non | Ex. « chapitres 2 à 4 restant à traiter ». |

Les sources `pending`, `partial` et `unavailable` alimentent la liste « contenus restant à intégrer ». Les sources sont déclarées dans le paquet `structure` ; un paquet de module ne les répète que pour faire évoluer `integration_status` (en recopiant le reste à l'identique).

## 7. `parts` et `modules`

`parts` : `id`, `title`, `order` (obligatoires), `description`. Déjà présentes dans l'application : ne pas les renvoyer, sauf à l'identique.

`modules` : `id`, `part_id`, `number` (= numéro dans l'identifiant), `title` (obligatoires), `description`, `source_ids`, `status` (`active` ou `planned`).

Les parties, modules et sources n'ont pas de numéro de version : **la dernière définition importée remplace la précédente**. Un paquet de module peut donc reprendre son entrée `modules` pour la passer en `"status": "active"`, **en la recopiant à l'identique depuis le paquet `structure`** et en ne changeant que `status`.

## 8. `concepts` — registre des notions (contrôle de couverture)

C'est le **registre indépendant des notions du programme**. Chaque connaissance évaluable doit y figurer, **y compris celles qui paraissent secondaires** : institutions, magistratures, assemblées, lois, personnages, dates, termes latins, pratiques, lieux, catégories sociales, notions économiques, rites et techniques divinatoires, types de spectacles…

| Champ | Obligatoire | Description |
|---|---|---|
| `id`, `module_id`, `title` | oui | Pour un terme latin : `*terme latin* — traduction` ; pour une loi : `*lex …* (année)` ; pour un personnage : nom usuel ; pour un événement : `année — événement`. |
| `sources` | oui | Au moins une référence `{source_id, location}` (document + page). |
| `assessment` | oui | `evaluated`, `not_evaluated`, `to_confirm`. **Dans le doute : `to_confirm`**, jamais `not_evaluated`. |
| `verification_status` | oui | `verified`, `to_verify`, `disputed` (exactitude et localisation contrôlées contre la source). |
| `summary` | recommandé | Définition courte (1 à 3 phrases), affichée dans les corrections et le carnet d'erreurs. |
| `importance` | non | `core`, `standard`, `detail` (sert à l'affichage, n'exclut rien). |
| `authors`, `keywords` | non | `authors` : auteurs antiques ou historiens cités par le cours à propos de la notion. |
| `confusable_with` | recommandé | Notions souvent confondues avec celle-ci (alimente le mode erreurs) : magistratures voisines, assemblées, lois proches, dates rapprochées, termes latins proches. |
| `prerequisites` | non | Notions à connaître d'abord. |
| `version`, `notes` | non | |

Une notion ne peut citer (`confusable_with`, `prerequisites`) que des notions présentes dans le même paquet ou déjà importées.

L'application calcule elle-même : présence d'une explication (une sous-partie de cours cite la notion), nombre de questions associées, notions sans question.

## 9. `courses` — cours condensés

Un seul cours par module (`<module>-COURS`), découpé en sous-parties.

| Champ | Obligatoire | Description |
|---|---|---|
| `id`, `module_id`, `title` | oui | |
| `review_status`, `version` | oui | Comme pour les questions. |
| `introduction` | non | Situer le module dans le chapitre et dans la chronologie. |
| `sections` | oui | Liste de sous-parties. |

Sous-partie (`section`) : `id`, `title`, `concept_ids` (notions expliquées — **c'est ce lien qui permet de renvoyer l'étudiant au bon passage après une erreur**), `sources` (facultatif), `blocks`.

### Types de blocs

| `type` | Champs | Usage dans ce cours |
|---|---|---|
| `text` | `text` | Paragraphe. Mise en forme autorisée : `**gras**`, `*italique*` (termes latins), lignes commençant par `- ` (liste) ou `1. ` (liste numérotée), sauts de ligne `\n`. |
| `key_point` | `text` | Point essentiel à retenir pour le QCM. |
| `definition` | `term`, `definition`, `concept_id`?, `author`?, `source`? | Vocabulaire latin et définitions (index des définitions). `term` : terme latin en italique ; `definition` : traduction puis définition. |
| `table` | `columns` (≥ 2), `rows` (chaque ligne a autant de cellules que de colonnes), `title`?, `caption`? | Comparaisons : magistratures (fonctions, nombre, durée, pouvoirs), assemblées, catégories de personnes, types de spectacles… |
| `diagram` | `kind: "flow"` + `steps: [{label, detail?}]` (≥ 2) | Successions : *cursus honorum*, déroulement d'une procédure ou d'un rite, frise chronologique courte. |
| `diagram` | `kind: "tree"` + `root: {label, detail?, children: [...]}` | Classifications : formes de divination, statuts juridiques, catégories de jeux. |
| `author` | `name`, `contribution`, `dates`?, `key_works: [{title, year?}]`?, `concept_ids`? | **Fiche personnage** (homme politique, magistrat, réformateur) ou **auteur antique** cité (index des personnages). `dates` en toutes lettres, ex. « v. 234-149 av. J.-C. ». |
| `example` | `text`, `title`? | Document : extrait de texte ancien, inscription, cas concret, avec sa référence. |
| `figure` | `asset_id`, `caption`? | **Illustration** (format 1.1.0) : carte, plan, photographie de monument, schéma. `caption` remplace, à cet endroit, la légende de l'illustration. |
| `pitfall` | `text`, `concept_ids`? | Piège fréquent / confusion à éviter. |

## 10. `questions`

| Champ | Obligatoire | Description |
|---|---|---|
| `id`, `module_id` | oui | |
| `concept_ids` | oui | ≥ 1 notion ; **la première est la notion principale** (suivi de maîtrise). |
| `type` | oui | Format de réponse : `single_choice`, `multiple_choice`, `true_false`. |
| `category` | oui | Nature (voir le tableau ci-dessous). |
| `difficulty` | oui | `basic`, `intermediate`, `advanced`. |
| `vignette` | si `clinical_vignette` sans `figure` | Texte du document à étudier (voir ci-dessous). |
| `figure` | si `clinical_vignette` sans `vignette` | `{asset_id, caption?}` : illustration affichée **au-dessus de l'énoncé** (format 1.1.0). Possible dans toutes les catégories. |
| `question` | oui | Énoncé. |
| `options` | oui | `{id, text, confusion_concept_id?}`. Identifiants `a` à `h` dans l'ordre ; pour `true_false`, exactement `vrai` et `faux`. |
| `correct_option_ids` | oui | `single_choice` : exactement 1 · `multiple_choice` : 1 ou plus · `true_false` : `["vrai"]` ou `["faux"]`. |
| `shuffle_options` | non (défaut `true`) | `false` si l'ordre compte (« Aucune des propositions ci-dessus ») ; **obligatoirement `false` pour `true_false`**. |
| `explanation` | oui | Correction détaillée. |
| `option_explanations` | oui | **Une justification pour chaque proposition**, justes comprises (clés = identifiants des propositions). |
| `sources` | oui | ≥ 1 `{source_id, location}` précis. |
| `course_section_ids` | non | Sous-parties à relire en cas d'erreur (sinon déduites des notions). |
| `variant_group` | recommandé | Même valeur pour les reformulations d'une même question (ex. `P2-M03-V001`). L'application ne les pose pas dans la même session et exige des réussites sur des formulations différentes. |
| `tags` | non | |
| `review_status` | oui | `draft`, `to_review`, `validated`, `needs_revision`, `retired`. |
| `version` | oui | Entier ≥ 1. |
| `revision_note` | si `version` > 1 | Ce qui a changé. |

### Catégories (`category`) pour ce cours

Les valeurs sont celles du format ; l'application affiche les intitulés de la colonne du milieu.

| Valeur | Intitulé affiché | Usage |
|---|---|---|
| `knowledge` | Connaissance | Fait du cours : rôle d'une institution, composition, fonctionnement, chiffres. |
| `definition` | Définition | **Vocabulaire latin** (sens d'un terme, terme correspondant à une définition) et notions définies par le cours. |
| `distinction` | Distinction | Notions voisines à ne pas confondre : magistratures, assemblées, lois, statuts, formes de divination, types de spectacles. |
| `author_date` | Personnages et dates | **Dates, lois datées, personnages**, ordre chronologique, auteur antique d'un texte. |
| `application` | Application | Appliquer une règle du cours à une situation (conditions d'accès à une charge, compétence d'une assemblée, procédure, statut d'une personne). |
| `clinical_vignette` | Étude de document | Question à partir d'un **document** : extrait de texte ancien (en traduction) dans `vignette`, **suivi de sa référence** (auteur, œuvre, livre, paragraphe) ; et/ou **illustration** dans `figure` (carte, plan, monument, schéma). Une étude de document contient un texte, une image, ou les deux. N'utiliser que des documents présents dans les sources. |

Le format ne connaît pas de question « à remettre dans l'ordre » : pour la chronologie, poser une question `single_choice` dont chaque proposition est un ordre complet (« A → B → C »), ou demander quel événement est le plus ancien ou le plus récent.

### `confusion_concept_id`

Sur une **proposition incorrecte**, indique la notion que l'étudiant confond s'il la choisit (ex. choisir les attributions du préteur quand on demande celles du consul). Jamais sur une bonne réponse. C'est ce qui permet au carnet d'erreurs d'identifier les confusions.

### Règles de qualité attendues

- Proposer **plusieurs questions par notion**, avec des formulations et des catégories différentes (définition, distinction, date, application, document), regroupées par `variant_group` lorsqu'il s'agit de reformulations directes.
- Distracteurs plausibles, **tirés du cours** (autres magistratures, autres dates du même siècle, autres lois, autres termes latins du chapitre), de longueur comparable à la bonne réponse, sans indice grammatical.
- Questions **difficiles et discriminantes** mais lisibles en moins d'une minute : l'examen compte 20 questions en 30 minutes.
- Couvrir **toutes** les informations importantes du cours, en évitant les répétitions inutiles (une même information n'est reposée que sous un angle réellement différent).
- Éviter « toutes les propositions sont justes » sauf nécessité (et alors `shuffle_options: false`).
- Les questions dont la notion n'est pas `verified` restent en `to_review`.

## 11. Illustrations (format 1.1.0)

Les illustrations permettent de poser des questions sur une carte, un plan, une photographie de monument, un schéma ou un tableau du cours, et de les montrer dans les cours condensés. L'application les conserve sur chaque appareil (consultables hors ligne), les synchronise par l'espace privé du compte et permet de les agrandir et de zoomer.

### Choisir les illustrations (ChatGPT)

- **Uniquement des images des documents officiels du cours** (PDF, documents annexes), jamais d'images trouvées ailleurs ni générées.
- Une illustration doit servir une **notion évaluable** : localiser un lieu, reconnaître un monument ou un objet, lire un plan, interpréter un schéma, comparer des éléments.
- Préférer un bloc `table` ou `diagram` lorsqu'un tableau ou un schéma du cours se retranscrit fidèlement en texte ; garder l'image quand la disposition, le dessin ou la photographie apportent l'information.
- Recadrer au plus près de ce qui est utile ; l'image doit rester **lisible sur un téléphone** (texte de la carte, légendes).
- Ne pas faire figurer la réponse dans l'image d'une question (légende qui nomme le lieu demandé, par exemple) : recadrer, ou poser une autre question.

### Extraire et préparer les images

1. Extraire l'image du PDF : image intégrée telle quelle si possible, sinon rendu de la page à 200 ppp au moins, puis recadrage.
2. Enregistrer chaque image brute dans un dossier `brutes/`, **nommée d'après l'identifiant de l'illustration** : `P2-M03-F001.png` (ou `.jpg`, `.webp`, `.tif`…).
3. Déclarer l'illustration dans `assets` (champs ci-dessous ; pour `file`, `sha256`, `mime`, `bytes`, `width` et `height`, des valeurs provisoires suffisent).
4. Lancer : `python3 preparer_images.py paquet.json --brutes brutes/ --sortie livraison/`. Le script redimensionne (1600 px au plus sur le plus grand côté, jamais d'agrandissement), supprime les métadonnées (EXIF, GPS), compresse en WebP (environ 350 Ko au plus), nomme le fichier `<identifiant>_v<version>.webp`, complète ces six champs dans le paquet, passe `format_version` à `1.1.0`, puis lance `valider_paquet.py`.
5. Livrer **le dossier `livraison/` complet** (le JSON et ses images côte à côte), par exemple en archive ZIP.

### `assets` — déclaration d'une illustration

| Champ | Obligatoire | Description |
|---|---|---|
| `id` | oui | `<module>-F<nnn>`, permanent. |
| `module_id` | oui | Module de l'illustration (même préfixe que `id`). |
| `file`, `sha256`, `mime`, `bytes`, `width`, `height` | oui | Renseignés par `preparer_images.py` : nom du fichier, empreinte SHA-256, format (`image/webp`, `image/jpeg` ou `image/png`), poids (1,5 Mo au plus), dimensions en pixels (4096 au plus). |
| `alt` | oui | **Description de l'image** (ce qu'elle montre, en une ou deux phrases), affichée si l'image n'est pas encore disponible et lue par les lecteurs d'écran. Ne donne jamais la réponse d'une question. |
| `caption` | non | Légende affichée sous l'image. |
| `credit` | non | Provenance : document et page, auteur, musée, d'après le cours. |
| `sources` | oui | Au moins une référence `{source_id, location}` : où l'image figure dans les documents. |
| `version` | oui | Entier ≥ 1, incrémenté à chaque correction de l'image ou de ses textes. |
| `revision_note` | si `version` > 1 | Ce qui a changé. |

**Déclarer une illustration dans un paquet, c'est fournir son fichier.** Une illustration déjà livrée et inchangée n'a pas à être redéclarée : une question ou un cours d'un paquet ultérieur peut y faire référence par son identifiant.

### Utiliser une illustration

- Au-dessus d'une question : `"figure": { "asset_id": "P2-M03-F001" }` (légende propre facultative : `"caption"`). Avec la catégorie `clinical_vignette` (« Étude de document ») lorsque l'image est le document étudié ; possible aussi dans les autres catégories.
- Dans un cours : bloc `{ "type": "figure", "asset_id": "P2-M03-F001" }`.
- Une même illustration peut servir à plusieurs questions et dans le cours.

### Corriger ou remplacer une illustration

1. Garder **le même identifiant**, incrémenter sa `version` et ajouter `revision_note`.
2. Placer la nouvelle image brute dans `brutes/` (même nom : `P2-M03-F001.png`) et relancer `preparer_images.py` : le nouveau fichier s'appelle `P2-M03-F001_v2.webp`.
3. Livrer une nouvelle version du paquet (`pack.version` + 1) contenant l'entrée `assets` modifiée **et son seul nouveau fichier**. Les questions et les cours n'ont pas à être modifiés : ils affichent toujours la version en vigueur.

Effets dans l'application : la nouvelle image remplace l'ancienne partout ; les questions qui l'affichent sont signalées « à revérifier » (leur progression est conservée) ; l'ancienne version reste dans l'historique ; son fichier est supprimé des appareils dès l'import et de l'espace de stockage 7 jours plus tard. Rien ne s'accumule. Les anciennes livraisons restent valides et archivées (dépôt privé `civrom-donnees`) ; réimportées, elles sont simplement ignorées, puisque la version installée est plus récente.

Pour retirer une illustration d'une question : nouvelle version de la question sans `figure`.

## 12. Conventions propres à la civilisation romaine

- **Termes latins** en *italique* (`*imperium*`), dans la graphie du cours ; à la première occurrence d'un module, ajouter la traduction : *imperium* (« pouvoir de commandement »). Pas de macrons sauf si le cours en utilise.
- **Dates** : « 509 av. J.-C. », « IIIe siècle av. J.-C. », « 133-121 av. J.-C. » ; « apr. J.-C. » si nécessaire. Toujours préciser av./apr. J.-C. Respecter strictement les dates du cours, y compris lorsqu'elles sont présentées comme traditionnelles ou approximatives (le dire alors dans le texte : « date traditionnelle », « vers »).
- **Lois** : *lex* + nom au génitif ou adjectif, en italique, suivi de l'année : *lex Hortensia* (287 av. J.-C.), si c'est la forme du cours.
- **Personnages** : nom usuel français du cours (ex. « Tiberius Gracchus »), avec le *praenomen*, le *nomen* et le *cognomen* uniquement si le cours les donne.
- **Institutions** : employer les termes du cours (consul, préteur, censeur, édile, questeur, tribun de la plèbe, Sénat, comices…) et leurs équivalents latins s'il les donne.
- **Chronologie** : le module « Repères chronologiques » regroupe les dates structurantes (une notion par événement ou par période). Dans les modules des chapitres, une date est traitée dans son contexte (cause, conséquence, institution concernée) ; les questions de pure date ou d'ordre chronologique vont dans le module chronologique, pour éviter les doublons.
- **Documents antiques** : citer la traduction donnée par le cours, avec la référence telle qu'elle y figure.

## 13. Comportement de l'application à l'import

| Situation | Résultat |
|---|---|
| JSON illisible, non conforme au schéma, ou incohérence bloquante | Paquet **entièrement refusé**, rapport d'erreurs détaillé, rien n'est modifié. |
| Nouvel identifiant | Ajouté. |
| Identifiant existant, `version` supérieure | Mis à jour ; l'ancienne version est archivée ; la progression est conservée. Si l'énoncé, les propositions ou les bonnes réponses changent, la question est signalée « à revérifier ». |
| Identifiant existant, même `version`, contenu identique | Ignoré silencieusement. |
| Identifiant existant, même `version`, contenu différent | Refusé (avertissement : incrémenter `version`). |
| Identifiant existant, `version` inférieure | Ignoré (avertissement). |
| Élément sans `version` (partie, module, source, notion sans version), contenu différent | Remplacé par la nouvelle définition. |
| Référence vers un élément ni dans le paquet ni dans l'application | Erreur (notion, module, partie) ou avertissement (source, sous-partie). |
| Illustration dont le fichier manque, est altéré (empreinte), n'est pas une image WebP/JPEG/PNG ou dépasse 1,5 Mo | Paquet **entièrement refusé**. |
| Illustration dont le fichier est déjà sur l'appareil | Fichier inutile : il peut être omis. |
| Illustration existante, `version` supérieure, nouveau fichier | Remplacée ; questions qui l'affichent « à revérifier » ; ancien fichier supprimé de l'appareil. |
| Illustrations avec `"format_version": "1.0.0"` | Refusé. |
| `format` différent de `civrom-content` | Refusé. |
| `pack.kind = "example"` | Refusé. |

## 14. Liste de contrôle avant livraison

1. `python3 valider_paquet.py paquet.json` → **0 erreur** (pour un paquet de module, l'importer avec le paquet `structure` : `python3 valider_paquet.py structure.json p2-m03.json`).
2. Chaque notion du passage du PDF couvert figure dans `concepts`, avec sa page.
3. Chaque notion `evaluated` ou `to_confirm` a au moins une question (idéalement 3 ou plus).
4. Chaque question a une justification pour chaque proposition et au moins une source précise.
5. Toute question modifiée a une `version` incrémentée et une `revision_note`.
6. `pack.version` incrémenté si le paquet a déjà été livré.
7. Illustrations : `preparer_images.py` exécuté sans erreur ; chaque illustration a une description (`alt`) et une source ; chacune est utilisée par au moins une question ou un cours ; le dossier livré contient le JSON et toutes ses images.

## 15. Consignes types à transmettre à ChatGPT

### Étape 1 — Découpage du cours

> Tu produis les contenus pédagogiques de l'application Civilisation romaine (cours LC01OP3T) au format décrit dans `FORMAT_CONTENUS.md` et `civrom-content.schema.json` (format `civrom-content` 1.0.0). À partir du PDF officiel que je te fournis, produis **uniquement le paquet `structure`, version 2** (`kind: "content"`) : la source `LC01-COURS` (intitulé exact, `location_unit: "page"`), les cinq parties à l'identique, et la **liste complète des modules** (numérotation globale, un module consacré aux repères chronologiques dans `P1`, `status: "planned"`, `description` avec les pages couvertes). Ne produis encore ni notion, ni cours, ni question. Joins un tableau récapitulatif « module → pages du PDF → principaux contenus ». Exécute `valider_paquet.py` et corrige toutes les erreurs avant de me le livrer.

### Étape 2 — Un module (après validation du découpage)

> À partir du PDF officiel et du paquet `structure` validé, produis le paquet `kind: "content"` du module **<identifiant>** (`pack.id` en minuscules, ex. `p2-m03`) contenant : (1) l'entrée `modules` du module recopiée à l'identique avec `status: "active"`, (2) le registre exhaustif des notions avec leur page exacte, (3) le cours condensé découpé en sous-parties reliées aux notions, (4) les questions, difficiles et variées, couvrant toutes les notions évaluables, (5) les illustrations utiles tirées des documents officiels (cartes, plans, monuments, schémas), déclarées dans `assets`, utilisées dans des questions (`figure`, « Étude de document ») et dans le cours (bloc `figure`), préparées avec `preparer_images.py` (section 11). N'invente aucune information absente du PDF ; signale les incertitudes avec `to_confirm` / `to_verify`. Exécute `python3 valider_paquet.py structure.json <paquet>.json` et corrige toutes les erreurs ; livre le JSON et ses images dans un même dossier (archive ZIP).
