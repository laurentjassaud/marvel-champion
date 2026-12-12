# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Table solo Marvel Champions (VF) en Vue 3 + Pinia, construite avec Vite, installable en PWA.
`README.md` est la référence détaillée (maquette Figma, règles automatisées, raccourcis, données) : s'y reporter plutôt que de dupliquer ses explications ici.

## Commandes

Node 20.19+ ou 22.12+ (exigence de Vite 8).

```bash
npm install
npm run dev            # http://localhost:5173
npm test               # Vitest, 259 tests (moteur, cartes attachées, import MarvelCDB et MC4DB, decks sauvegardés, scans cgbuilder, rapport de bug, parties à revoir)
npm run test:watch
npm run build          # PWA dans dist/
npm run preview        # sert dist/ : seul moyen de tester le service worker et le préchargement
npm run build:artifact # dist-artifact/page.html, page unique sans service worker
npm run build:test     # dist-test/ : la copie de test, à servir dans /test/ à côté de la production (clés du navigateur préfixées « test- », noindex, sans service worker, réservée par mot de passe : server/test/gamebox-test.conf dans Apache, server/README.md partie 8)
```

Un seul fichier ou un seul test (la configuration Vitest est dans `vite.config.js` : `environment: 'node'`, `include: src/**/*.test.js`) :

```bash
npx vitest run src/game/engine.test.js
npx vitest run -t "Klaw"        # filtre sur le nom du describe / it
```

Préfixe absolu pour le build : `BASE_PATH=/mc/ npm run build` (en PowerShell : `$env:BASE_PATH='/mc/'; npm run build`).

Adresse publique pour le référencement (adresse canonique, image de partage, `sitemap.xml`) : `SITE_URL`, par défaut `https://www.gameboxheroes.fr/marvel-champions-table/` ; `index.html` contient des marqueurs (`__SITE_URL__`, `__DESCRIPTION__`…) que le plugin `seo` de `vite.config.js` remplit.

Script serveur PHP (`server/`), lancé à part — le proxy `/api` de `vite.config.js` pointe sur le port 8000 :

```bash
GAMEBOX_PRIVATE_DIR=$PWD/server/private php -S 127.0.0.1:8000 -t server/public
php server/tests/api-test.php          # 39 vérifications attendues
php server/tests/mailing-test.php      # 77
php server/tests/confirmation-test.php # 42
php server/tests/bug-report-test.php   # 40
php server/tests/mc4db-test.php        # 52 (relais MC4DB, avec un faux MC4DB)
php server/tests/account-test.php      # 66 (espace connecté : comptes, sessions, liens des e-mails)
php server/tests/player-test.php       # 68 (espace connecté : decks, parties, parties ajoutées d'un navigateur, statistiques, campagnes)
```

Sans PHP sur le poste : `docker run --rm -v "$PWD/server:/srv:ro" -w /srv php:8.3-cli php tests/api-test.php`. Les tests travaillent sur une copie temporaire avec un faux SMTP : ils ne touchent ni la base ni le SMTP réels.

`python scripts/build-data.py` régénère `src/data/cards.json` et `precons.json` (boîte de base seulement) et demande des dépôts externes clonés à côté : voir l'en-tête du script.

`python scripts/cgbuilder-images.py` régénère `src/data/cgbuilder.json` : les scans français de cgbuilder que prennent les cartes lues sur MarvelCDB (`cgbuilderImageUrl`, `useAssets.js`). Ne jamais deviner une adresse cgbuilder sans cette liste : ses dossiers ne suivent pas toujours les préfixes MarvelCDB, et une image absente y redirige vers une autre carte au lieu de répondre 404. Le script demande Pillow (`pip install pillow`) : cgbuilder suit la numérotation imprimée, qui inverse parfois les faces A et B par rapport à MarvelCDB (Tornade, Gambit, Wolverine, Phénix, Cyclope, Colossus, Shadowcat, Groot, Rocket Raccoon : leur carte imprimée « 1A » est l'alter ego) ; il compare donc les deux faces aux images de MarvelCDB et les échange (« 1A=1B 1B=1A »).

`node scripts/marvelcdb-precons.mjs` (Node 20+, sans dépendance) régénère `src/data/precons-marvelcdb.json` : les précons des héros que « Nouvelle partie » lit sur MarvelCDB (`game/precons.js`), pris dans le module OCTGN jusqu'à Sinister Motives, puis dans les cartes de la boîte du héros sur MarvelCDB (voir l'en-tête du script). À relancer quand MarvelCDB ajoute une boîte.

**Texte des cartes** : `docs/textes-des-cartes.json` donne le texte français et anglais, les traits et les valeurs (coût, PV, menaces, seuil…) de toutes les cartes de MarvelCDB, une carte par ligne, avec l'identifiant de sa fiche dans la table (`table`) quand la table l'a ; les cartes de Kraven (fan-made) y sont sans texte. **S'y reporter avant d'écrire ou de vérifier une règle** (quelle carte fait quoi), par exemple `grep -i "seuil de menace" docs/textes-des-cartes.json`, plutôt que de citer une carte de mémoire. Ce n'est pas une donnée de l'appli (rien ne l'importe). `node scripts/card-texts.mjs` (Node 20+, sans dépendance) le régénère depuis l'API de MarvelCDB : à relancer quand MarvelCDB ajoute une boîte ou corrige une carte. `node scripts/card-attachments.mjs` en tire ensuite `src/data/attachments.json`, les cartes de la table qui s'attachent (à quoi, et les PV ou le seuil qu'elles donnent : `game/attachRules.js`, `engine/attachments.js`).

## Architecture

Trois couches, à garder étanches :

1. **Moteur de règles** (`src/game/engine.js`, qui réexporte `src/game/engine/*.js`) : des fonctions pures sur un objet d'état JavaScript ordinaire, **sans aucune dépendance à Vue**. L'état complet d'une partie et d'une carte est documenté en tête de `engine/state.js` — le lire avant de toucher au moteur. L'ordre du tableau `cards` est l'ordre des piles (le dessus d'une pile est sa dernière carte).
2. **Stores Pinia** : `stores/game.js` passe son état réactif au moteur (chaque action est une mince enveloppe autour d'une fonction du moteur, plus la persistance `localStorage`) ; `stores/ui.js` porte l'état d'interface (taille des cartes, sélection, aperçu, fenêtre ouverte, colonne de droite) et jamais l'état de jeu.
3. **Composants** : ils affichent et appellent le store. Pas de règle de jeu dans un composant.

Autres points qui demandent de lire plusieurs fichiers :

- **Fiches des cartes** : les JSON de `src/data/` utilisent des clés courtes (`n`, `t`, `s`, `hp`…) pour rester compacts ; `data.js` les traduit **une seule fois** au chargement (`readDefinition`, table `SHORT_KEYS`) et tout le reste du code n'utilise que les noms lisibles (`name`, `type`, `hitPoints`…). Les index `DEFINITION_BY_ID` et `DEFINITION_BY_CODE` (code MarvelCDB) sont la porte d'entrée.
- **`AVAILABLE_PACKS` vs `PACKS`** (`data.js`) : seuls les scénarios et sets modulaires de la boîte de base, du paquet de scénarios Le Bouffon Vert, de la boîte de campagne L'Avènement de Crâne Rouge (ses 5 scénarios, joués chacun seul), du paquet de scénario Kang le Conquérant, des paquets héros Captain America, Hulk et Thor et du scénario fan-made Kraven le Chasseur sont proposés en « Nouvelle partie » ; les autres boîtes restent connues de la table pour les parties sauvegardées et les decks importés. Les héros : tous ceux de la table avec leur précon (`AVAILABLE_HEROES`, hors ligne), puis tous les autres avec un précon lu sur MarvelCDB (`game/precons.js`, `src/data/precons-marvelcdb.json`), sauf ceux de `UNAVAILABLE_HEROES` (`rules.js`).
- **`src/game/rules.js`** : tout ce qu'un héros ou un scénario demande en plus des règles de base, une entrée par héros (`HERO_RULES` ; `IMPORTED_HERO_RULES` pour un héros lu sur MarvelCDB, ses cartes citées par leur code) et par scénario (`SCENARIO_RULES`), avec les listes en clair `automated` / `byHand` et les réglages que le moteur lit. Un test vérifie qu'aucune entrée ne manque et que chaque identifiant cité existe avec le bon type.
- **Partie enregistrée** : `savedGame.js` porte un numéro de version et convertit les parties des formats précédents à l'ouverture. Toute modification de la forme de l'état passe par là. Clés du navigateur : `mc-table-vue-v1` (partie), `mc-table-history` (son historique, étape par étape : `stores/gameReplay.js`), `mc-table-card-size`, `mc-table-side-tab`, `mc-table-side-width`, `mc-table-deck-tab` (dernier sous-onglet du choix du héros), `mc-table-octgn-keys` (raccourcis OCTGN cochés dans l'aide), `mc-table-decks` (decks sauvegardés, `stores/decks.js`), `mc-table-campaigns` (campagnes, `stores/campaigns.js`), `mc-table-games` (parties finies sans compte, pour la page « Tableau de chasse » : `stores/finishedGames.js`), `gbh-signup` ; les clés `mc-table-*` sont préfixées « test- » dans la copie de test (`STORAGE_PREFIX`, `stores/storagePrefix.js`) : toute nouvelle clé de l'appli doit le prendre.
- **Revoir une partie** : `stores/gameReplay.js`, appelé dans la définition de `stores/game.js`, note chaque enregistrement de la partie comme une étape (`game/replay.js` : ce qui a changé depuis la précédente) ; « Enregistrer » des fenêtres de fin télécharge le début et les étapes en JSON, « Charger une partie » (onglet Journal, `GameLog.vue`) les rejoue : `game` devient la partie chargée, la partie en cours attend hors de l'état réactif. Pendant la lecture (`gameStore.isReplaying`), `run` et `withCard` ne font rien, rien ne s'enregistre, `usePointer`, `useKeyboard` et `useZoneActions` ne laissent que regarder. Une action du store qui modifie l'état sans passer par `run` ou `withCard` doit vérifier `isPlayable()`.
- **Pointeur** : souris, doigt et stylet sont gérés en un seul endroit (`composables/usePointer.js`, écouteurs délégués sur `document`) grâce aux attributs `data-id` (cartes) et `data-zone` (zones), le lasso compris (groupe de cartes de la table, `ui.selectedCardIds` ; ses actions dans `stores/game.js`, `moveGroup`…). Ne pas ajouter de gestionnaires de glisser / appui long dans un composant : les contournements iOS / Android y sont déjà réunis.
- **Hors ligne** : les `globPatterns` du service worker (`vite.config.js`) téléchargent les images des boîtes proposées (boîte de base, Le Bouffon Vert, Crâne Rouge, Kang, Captain America, Hulk, Thor, Kraven) dès l'installation. Une boîte ajoutée à `AVAILABLE_PACKS` doit l'être aussi aux `globPatterns`. Le build `--mode artifact` n'a ni service worker ni inscription ; la copie de test (`--mode staging`) n'a pas de service worker, à cause de son mot de passe (README).
- **Signaler un bug** : `components/modals/BugReportModal.vue` → `src/api/bugReport.js` → `server/public/api/bug-report.php` (+ `server/private/bug-report.php`), qui envoie le rapport par e-mail, la partie en pièce jointe ; rien n'est enregistré. Version artefact ou serveur injoignable : le même rapport par la messagerie du joueur (`buildMailUrl`). Le commit construit vient de `vite.config.js` (`__APP_COMMIT__`). Les mentions légales (`LegalNotice.vue`) décrivent ce traitement : à tenir à jour avec le script.
- **Relais MC4DB** : `server/public/api/mc4db.php` (+ `server/private/mc4db.php`) lit pour l'appli l'API publique de MC4DB, que le navigateur ne peut pas lire depuis gameboxheroes.fr (pas de CORS) : six demandes seulement (`decklist`, `deck`, `card`, `pack`, `author`, `image`), jamais une adresse libre ni les pages de comptes, avec un cache dans `data/mc4db-cache` et des demandes espacées (MC4DB refuse les rafales). Côté appli, `src/game/mc4db.js` : un deck MC4DB se charge par son lien dans « Charger un deck », decklist publiée ou deck privé (`deck`, que MC4DB ne donne que si son auteur partage ses decks : sinon 403, gardé une minute par le relais et jamais resservi) ; ses cartes officielles sont lues sur MarvelCDB, ses cartes de fans sur MC4DB (`mc4db-<code>`, `source: 'mc4db'`, images anglaises par le relais, jamais cgbuilder).
- **Espace connecté** (« Mon compte ») : `components/modals/AccountModal.vue` (+ `modals/account/` : connexion, compte) → `stores/account.js` → `src/api/account.js` → `server/public/api/account.php` (compte, session, et données du joueur : decks, parties, statistiques, campagnes) + `server/public/api/account-email.php` (pages des liens des e-mails) → `server/private/account.php` (comptes, sessions) et `server/private/player.php` (données du joueur). Session dans un cookie `HttpOnly` réservé à `/api/`, que l'appli ne voit pas. Connecté : « Mes decks » et les campagnes se synchronisent (`stores/syncMerge.js` : le plus récent l'emporte, un élément effacé laisse une trace), chaque partie finie part au compte et « Annuler » sur la fenêtre de fin la retire (`stores/game.js`, `game/playerStats.js` : `setup.uid`, `deckKey`) ; sans connexion, elle est gardée dans le navigateur (`stores/finishedGames.js`). Absent de la version artefact (`ACCOUNT_AVAILABLE`) ; fermé côté serveur sans bloc `account` dans `config.php`. Détails, sécurité et API : `server/README.md` partie 9 ; ce qui est gardé est décrit dans `LegalNotice.vue`, à tenir à jour.
- **Campagnes** (sans compte) : `components/modals/CampaignsModal.vue` (« Campagnes » du menu de l'accueil) → `stores/campaigns.js`, gardées dans le navigateur (`mc-table-campaigns`) ; connecté, synchronisées avec le compte comme les decks (`campaign-save`, `campaign-delete`). Une campagne (`data.js` CAMPAIGNS) se commence par « Préparation de la partie » (`ui.openNewGame({ campaign })` : premier scénario imposé, `setup.campaignId`) ; chaque partie finie y est notée par son `setup.uid` (« Continuer la partie » sur la fenêtre de fin la retire, `stores/game.js`), et son état se déduit de ses parties (`game/playerStats.js` campaignResults, campaignProgress).
- **Tableau de chasse** (les statistiques) : `components/modals/StatsModal.vue` (« Tableau de chasse » du menu de l'accueil, sans compte) lit les statistiques du compte (`account.php stats`) si le joueur est connecté, sinon celles des parties gardées dans le navigateur (`game/playerStats.js` statsOfGames, dans la même forme) ; le sélecteur Standard / Expert passe par `statsOfMode`, qui garde les parties d'une difficulté grâce aux `expertPlayed` / `expertWins` de chaque adversaire d'un deck (calculés aussi par le serveur, `player.php stats` ; sans eux, tout compte en standard) ; deux écrans (le choix du héros, puis ses méchants : `heroId` dans la page) : les vignettes des héros, la grille d'un héros contre chaque méchant et le détail par deck (`modals/stats/StatsDecks.vue`) sont calculés par `heroBoard`, `statsScenarios` et `decksAgainst` (`game/playerStats.js`).
- **Inscription aux nouvelles** : `components/SignupForm.vue` → `src/api/signup.js` → `server/public/api/signup.php`. `server/private/config.php` (secrets, jamais versionné — modèle dans `config.sample.php`) doit lister l'origine de l'appli dans `allowed_origins`. Voir `server/README.md` et `server/MEMO NEWSLETTER.md`.

## Ajouter une boîte, un héros ou un scénario

`src/data/<boîte>.json` (identifiants `<préfixe>-<numéro>`) + `public/cards/<boîte>/` (images `<id>.jpg`, `.b.jpg` pour le verso, `.c.jpg` pour une troisième face) → déclarer la boîte dans `PACKS` (`data.js`, avec `cdb` et `codePrefix` pour les imports MarvelCDB) → compléter `HEROES` / `SCENARIOS` / `MODULAR_SETS` → ajouter l'entrée dans `rules.js` → si la boîte est jouable, l'ajouter à `AVAILABLE_PACKS` **et** aux `globPatterns`. Un test vérifie que chaque carte a son image. Une boîte fan-made (Kraven) prend `fanMade: true` sans `marvelCdbName` ni `codePrefix` (absente de `DEFINITION_BY_CODE`), et son scénario / set modulaire `fanMade: true` pour le badge « Fan-made » de « Nouvelle partie ».

Héros lus sur MarvelCDB dont une règle touche la table (mise en place, deck à part, identités multiples, taille de main, défaite) : la liste à traiter, avec les codes MarvelCDB, est dans `docs/heros-a-automatiser.md` ; leurs règles vont dans `IMPORTED_HERO_RULES`, sous le `card_set_code` de leur identité.

## Conventions

- Tout est en français : commentaires, JSDoc, messages du journal, textes d'interface. Les identifiants de code restent en anglais (`cardsInZone`, `heroName`) ; les identifiants de données suivent les noms français des boîtes (`bouffon-vert`, `sorciere-rouge`).
- Chaque fichier s'ouvre sur un commentaire d'intention qui dit son rôle et ses conventions : le tenir à jour en même temps que le code.
- Messages de commit : une phrase descriptive en français, sans préfixe de type.
- Un seul thème sombre, assumé. La mise en page suit la maquette Figma via deux unités d'échelle : `--u` (un pixel de la maquette 1920 × 1080) dans `main.css`, `--su` dans les fenêtres ; `ui.js` expose la même échelle en JS. Réutiliser les classes existantes (`.slant`, `.modal-btn`, `.btn`) plutôt que d'en redéfinir.
- Images des cartes et des dos : © Fantasy Flight Games / Marvel, usage privé, ne pas redistribuer publiquement.
