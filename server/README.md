# Inscription des visiteurs et mailing list

Rubrique « Restez informé » pour l'appli Marvel Champions de Gamebox Hero.
Le visiteur laisse son nom et son e-mail, un script PHP les enregistre dans une base SQLite sur le VPS.
Un second script envoie ensuite la mailing list à partir d'un template HTML (voir la partie 4).
Le même dossier reçoit aussi les rapports de bug de l'appli, envoyés par e-mail (« Signaler un bug », partie 6), relaie l'API de MC4DB pour l'appli (partie 7), et porte le back de l'espace connecté, les comptes des joueurs (partie 9).

Version courte, pour l'usage courant (réglages, newsletter, commandes, dépannage) : [MEMO NEWSLETTER.md](<MEMO NEWSLETTER.md>).

```
server/
  public/api/
    signup.php               → à copier dans la racine web (DocumentRoot)/api/
    unsubscribe.php          → idem : page de désinscription
    bug-report.php           → idem : rapports de bug (« Signaler un bug », partie 6)
    mc4db.php                → idem : relais vers MC4DB, données et images (partie 7)
    account.php              → idem : espace connecté, l'API JSON de l'appli (partie 9)
    account-email.php        → idem : pages des liens des e-mails du compte (partie 9)
  private/                   → à copier HORS de la racine web
    lib.php                  validation, anti-spam, base, liens de désinscription
    mail.php                 envoi des e-mails (mailing list et mail de confirmation)
    bug-report.php           rapports de bug : validation, envoi par e-mail avec la partie jointe
    mc4db.php                relais MC4DB : demandes acceptées, cache, appel à l'API
    account.php              espace connecté : comptes, sessions, liens des e-mails, anti-abus
    player.php               espace connecté : decks, parties, statistiques et campagnes du joueur
    config.sample.php        à copier en config.php
    bin/signups.php          outil d'admin (liste, export, suppression, suivi des campagnes)
    bin/mailing.php          envoi de la mailing list
    bin/accounts.php         outil d'admin des comptes (liste, confirmation, déconnexion, suppression)
    templates/               confirmation.html (mail de confirmation), template d'exemple
    vendor/                  PHPMailer 7.2 (déjà installé)
    composer.json / .lock
    .htaccess                filet de sécurité (Require all denied)
  test/gamebox-test.conf     mot de passe de la copie de test de l'appli (/test/), règle à installer dans Apache (partie 8)
  test/.htaccess             la même règle, posée dans dist-test/ par npm run build:test (seconde ligne de défense)
  tests/
    api-test.php             test de l'inscription (39 vérifications)
    mailing-test.php         test de la mailing list (77 vérifications)
    confirmation-test.php    test du mail de confirmation et de l’avis (42 vérifications)
    bug-report-test.php      test des rapports de bug (40 vérifications)
    mc4db-test.php           test du relais MC4DB (56 vérifications), avec un faux MC4DB (mc4db-fake.php)
    account-test.php         test de l'espace connecté (66 vérifications)
    player-test.php          test des données du joueur : decks, parties, statistiques, campagnes (68 vérifications)
    smtp-sink.php            faux serveur SMTP utilisé par le test
```

Le formulaire (côté appli) est déjà intégré : `src/components/SignupForm.vue`, `src/api/signup.js`, fenêtre `SignupModal`.

**Sur le VPS actuel** : dossier privé `/home/prod/gamebox-private` (c'est le chemin par défaut des deux pages publiques), pages publiques dans `/home/prod/WWW/base/api/` (`DocumentRoot` de gameboxheroes.fr). Apache tourne sous `www-data` : `data/` en 770 et `config.php` en 640, groupe `www-data`. PHP a besoin de `php-sqlite3` et `php-mbstring`.

## 1. Installer le script sur le VPS

Prérequis : PHP 8.1 ou plus, avec `pdo_sqlite` et `mbstring`. L'extension `intl` est utile pour les domaines accentués, mais pas obligatoire.

```bash
sudo apt install php-sqlite3 php-mbstring        # si besoin, puis redémarrer Apache ou PHP-FPM

# Dossier privé, hors de la racine web
sudo cp -r server/private /home/prod/gamebox-private
cd /home/prod/gamebox-private
sudo cp config.sample.php config.php
php -r "echo bin2hex(random_bytes(32)), PHP_EOL;"   # à lancer deux fois : ip_salt et unsubscribe_secret
sudo nano config.php                                # ip_salt, allowed_origins, puis le bloc mailing (partie 4)
sudo chown prod:www-data config.php && sudo chmod 640 config.php   # il contiendra le mot de passe SMTP

# Dossier de la base : Apache doit pouvoir y écrire
sudo mkdir data && sudo chown www-data:www-data data && sudo chmod 770 data

# Points d'entrée publics
sudo mkdir -p /home/prod/WWW/base/api
sudo cp server/public/api/signup.php server/public/api/unsubscribe.php server/public/api/bug-report.php server/public/api/mc4db.php /home/prod/WWW/base/api/
```

Adapte `/home/prod/WWW/base` à ton DocumentRoot. Si le dossier privé n'est pas `/home/prod/gamebox-private`, indique-le dans le vhost :

```apache
SetEnv GAMEBOX_PRIVATE_DIR /chemin/vers/gamebox-private
```

Vérification rapide (doit répondre `Envoi trop rapide`, preuve que la chaîne complète fonctionne) :

```bash
curl -s -X POST https://gameboxheroes.fr/api/signup.php \
  -H 'Origin: https://gameboxheroes.fr' -H 'Content-Type: application/json' -d '{}'
```

En cas de réponse 500, le détail est dans le journal d'erreurs Apache, préfixé `[gamebox-signup]`.

## 2. Ajouter la rubrique dans l'appli Marvel Champions

Copie `vue/src/components/SignupForm.vue` dans `src/components/` et `vue/src/api/signup.js` dans `src/api/`.
Puis place le composant là où tu veux la rubrique, par exemple dans une fenêtre ouverte depuis la barre d'outils :

```vue
<script setup>
import SignupForm from './SignupForm.vue'
</script>

<template>
  <SignupForm source="marvel-champions" privacy-url="/confidentialite" />
</template>
```

Props : `source` (enregistrée avec l'adresse, utile si d'autres modules réutilisent le script), `title`, `intro`, `privacy-url`.
Slot `privacy` : un autre lien à la place de celui de `privacy-url` (l'appli Marvel y met « Vos données et vos droits », qui affiche les mentions légales dans la fenêtre même).
Événement : `@success="({ name, email }) => …"`.

Le composant reprend la police et la couleur de texte de l'appli. Pour l'accorder au thème, surcharge ses variables :

```css
.signup { --signup-accent: #c8102e; --signup-error: #ff8a80; --signup-focus: #ffd54f; }
```

Après une inscription, le navigateur garde le nom du visiteur (clé `gbh-signup` du localStorage) et la rubrique affiche « Merci …, votre adresse est bien enregistrée » aux visites suivantes, avec un bouton pour en inscrire une autre.

### En développement

Lance le script PHP en local et laisse Vite lui transmettre `/api` :

```bash
GAMEBOX_PRIVATE_DIR=$PWD/server/private php -S 127.0.0.1:8000 -t server/public
```

```js
// vite.config.js
export default defineConfig({
  // …
  server: { proxy: { '/api': 'http://127.0.0.1:8000' } },
})
```

Dans le `config.php` de dev, ajoute `http://localhost:5173` à `allowed_origins` et passe `check_mx` à `false` si tu es hors ligne.

Si l'API est ailleurs que `/api/signup.php` à la racine du site, règle `VITE_SIGNUP_URL` dans `.env`.

## 3. Consulter et gérer les inscriptions

En SSH, depuis `/home/prod/gamebox-private` :

```bash
sudo -u www-data php bin/signups.php liste                       # les plus récentes d'abord
sudo -u www-data php bin/signups.php liste --source=marvel-champions
sudo -u www-data php bin/signups.php compte                      # total par source
sudo -u www-data php bin/signups.php export inscriptions.csv     # CSV pour Excel / LibreOffice
sudo -u www-data php bin/signups.php supprimer adresse@exemple.fr   # efface aussi son historique d'envoi
sudo -u www-data php bin/signups.php campagnes                   # suivi des envois de la mailing list
sudo -u www-data php bin/signups.php echecs exemple-nouveautes   # adresses en échec et raison
```

L'export est en UTF-8 avec BOM et séparateur `;`, pour qu'Excel l'ouvre directement avec les accents. Les cellules qui commencent par `=`, `+`, `-` ou `@` sont neutralisées pour éviter l'injection de formules.

Pour sauvegarder, il suffit de copier `data/signups.sqlite`.

## 4. Envoyer la mailing list

### Configurer l'envoi

Dans `config.php`, renseigne `site_url`, `unsubscribe_secret` et le bloc `mail` (voir `config.sample.php`).

Le plus simple et le plus fiable : passer par le SMTP d'un service d'envoi ou de ton hébergeur de mails (`transport => 'smtp'`, port 587, `encryption => 'tls'`). L'adresse `from_email` doit appartenir à `gameboxheroes.fr`, et le domaine doit déclarer ce service dans ses enregistrements DNS **SPF**, **DKIM** et **DMARC**. Sans eux, Gmail et Outlook classent les messages en spam, voire les refusent. Ton fournisseur SMTP indique les enregistrements à ajouter.

`transport => 'sendmail'` passe par le Postfix du VPS. Ça marche, mais il faut alors configurer SPF et DKIM pour le VPS toi-même (clé `dkim` de la config si Postfix ne signe pas déjà).

PHPMailer 7.2 est déjà dans `vendor/`. Pour le mettre à jour plus tard : `composer update` dans le dossier privé.

### Préparer le template

Un fichier HTML en UTF-8, comme `templates/exemple-nouveautes.html` :

- `<title>` devient le **sujet** du message (ou passe `--sujet="…"`, qui accepte aussi les variables) ;
- variables disponibles : `{{nom}}`, `{{prenom}}` (premier mot du nom), `{{email}}`, `{{desinscription}}` (lien personnel). Une variable mal orthographiée bloque l'envoi avant le premier message ;
- s'il manque `{{desinscription}}`, le script ajoute un pied de page avec le lien et le signale ;
- les images en chemin relatif (`<img src="images/logo.png">`, à côté du template) sont **jointes** au message. Les images en `https://…` restent hébergées, ce qui donne des messages plus légers ;
- la version texte est générée à partir du HTML (liens conservés). Pour l'écrire toi-même, crée un `.txt` du même nom à côté du template, ou passe `--texte=fichier.txt`.

Pour un e-mail, garde une mise en page en tableaux, des styles en ligne et 600 px de large : c'est ce que fait l'exemple.

### Envoyer

```bash
cd /home/prod/gamebox-private

# 1. Simulation : vérifie le SMTP, compte les destinataires, écrit un aperçu à côté du template
sudo -u www-data php bin/mailing.php templates/ma-campagne.html --simulation

# 2. Un exemplaire pour toi, sujet préfixé [Test], rien n'est enregistré
sudo -u www-data php bin/mailing.php templates/ma-campagne.html --test=laurent@exemple.fr

# 3. L'envoi : affiche le résumé et demande confirmation
sudo -u www-data php bin/mailing.php templates/ma-campagne.html
```

Options utiles : `--source=marvel-champions` (seulement les inscrits de l'appli Marvel), `--limite=200` (pour un quota journalier), `--par-minute=20`, `--oui` (sans confirmation).

Pour une longue liste, lance l'envoi détaché de la session SSH :

```bash
sudo -v                                   # le mot de passe d'abord : une commande en arrière-plan ne peut pas le demander
sudo -u www-data nohup php bin/mailing.php templates/ma-campagne.html --oui > envoi.log 2>&1 &
tail -f envoi.log                         # Ctrl+C arrête l'affichage, pas l'envoi
```

**Reprise** : chaque envoi est enregistré dès qu'il part. Si l'envoi est coupé (Ctrl+C, SSH perdu, quota atteint), relance la même commande : le script saute les destinataires déjà servis et retente les échecs. La campagne est identifiée par le nom du fichier template. Pour renvoyer le même template à tout le monde, donne-lui un autre nom avec `--campagne=autre-nom`.

**Sécurités** :
- un seul envoi à la fois sur le serveur ;
- arrêt automatique après 5 échecs de suite (SMTP en panne, mot de passe faux, quota dépassé) ;
- code de sortie 0 si tout est parti, 2 s'il reste des échecs, 1 si rien n'a été envoyé à cause d'une erreur.

### Désinscription

Chaque message porte un lien personnel et signé vers `api/unsubscribe.php`. Ce lien ouvre une page de confirmation avec un bouton : le simple clic dans le mail ne suffit pas, pour que les antivirus de messagerie, qui ouvrent les liens, ne désinscrivent personne par erreur. Le bouton « Se désabonner » de Gmail, Outlook ou Apple Mail fonctionne aussi, grâce aux en-têtes `List-Unsubscribe` (RFC 8058).

À la désinscription, le nom, l'adresse et l'historique d'envoi sont effacés.

Ne change plus `unsubscribe_secret` après le premier envoi : les liens des messages déjà partis ne fonctionneraient plus.

## 5. Mail de confirmation

À chaque **nouvelle** inscription, `api/signup.php` envoie un mail de confirmation, avec le lien personnel de désinscription et les en-têtes `List-Unsubscribe` (désabonnement en un clic dans les messageries), comme la mailing list.

- **Template** : `templates/confirmation.html` (mêmes règles que pour la mailing list : `<title>` = sujet, variables `{{nom}}`, `{{prenom}}`, `{{email}}`, `{{desinscription}}`). Un autre fichier, ou `false` pour ne rien envoyer : réglage `confirmation` de `config.php`.
- **Quand** : seulement pour une adresse nouvelle. Une adresse déjà inscrite qui se réinscrit ne reçoit rien : le formulaire ne peut pas servir à inonder la boîte de quelqu'un. Une adresse désinscrite puis réinscrite reçoit un nouveau mail.
- **Sans faire attendre** : le script répond au visiteur, ferme la connexion, puis envoie (délai SMTP de 10 s au plus).
- **Jamais bloquant** : si l'envoi échoue, l'inscription reste enregistrée et l'échec est noté. Rien n'est envoyé tant que le bloc `mail` n'est pas rempli (un serveur SMTP autre que `smtp.exemple.fr`) et que `unsubscribe_secret` n'est pas renseigné.
- **Suivi** : les confirmations sont suivies comme une campagne nommée `confirmation-inscription` :

```bash
sudo -u www-data php bin/signups.php campagnes                         # compte des envois et des échecs
sudo -u www-data php bin/signups.php echecs confirmation-inscription   # adresses en échec et raison
```

  Les autres erreurs (template illisible, PHPMailer absent) vont dans le journal d'erreurs du site (`/var/log/apache2/base-error.log`), préfixées `[gamebox-signup]`.

### Avis de nouvelle inscription

À chaque **nouvelle** inscription, un court mail part aussi vers l'adresse du réglage `notify` de `config.php` (par exemple `'notify' => 'contact@gameboxheroes.fr'`, ou une liste `['a@…', 'b@…']`, ou `''` pour ne rien recevoir). Il contient le nom, l'adresse, la source, l'heure (heure de Paris), le sort du mail de confirmation (envoyé, pas envoyé, ou échec avec la raison) et le nombre d'inscrits. « Répondre » écrit directement à la personne inscrite.

Comme la confirmation : rien pour une réinscription, envoi après la réponse au visiteur, et un échec ne touche pas à l'inscription (il est noté dans le journal d'erreurs, préfixé `[gamebox-signup]`). Chaque nouvelle inscription compte alors pour deux mails dans le quota horaire du fournisseur SMTP.

## 6. Rapports de bug

L'onglet « Signaler un bug » de l'appli (`src/components/modals/BugReportModal.vue`, `src/api/bugReport.js`) envoie le rapport à `api/bug-report.php`, qui le transmet **par e-mail**, la partie en cours en pièce jointe. Le joueur n'a besoin d'aucun compte, et **rien n'est enregistré** sur le serveur (sauf l'empreinte de l'IP, une heure, pour l'anti-spam).

Le mail, en texte : sujet `[Bug] <titre du joueur>`, puis le titre, l'e-mail du joueur s'il l'a laissé (« Répondre » lui écrit alors directement), la date, la description, le contexte (partie, situation, table, écran, page, version de l'appli, navigateur), les 50 derniers messages du journal, et en pièce jointe `bug-report_mc-table_<date>_<heure>.json`, la partie telle qu'elle était enregistrée dans le navigateur. Pour la rouvrir : dans la console du navigateur, sur l'appli, `localStorage.setItem('mc-table-vue-v1', <contenu du fichier>)`, puis recharger la page. Pour en faire un ticket GitHub, le mail rappelle l'adresse du dépôt.

Réglages de `config.php` (bloc facultatif, voir `config.sample.php`) :

```php
'bug_report' => [
    'to' => 'contact@gameboxheroes.fr',               // qui reçoit les rapports (absent : les adresses de « notify »)
    'rate_limit' => ['max' => 5, 'window' => 3600],   // par connexion ; même fenêtre que rate_limit
],
```

Il faut aussi le bloc `mail` rempli (partie 4). Sinon, ou sans adresse de réception, le service est fermé : l'appli le dit au joueur (503) et lui propose d'envoyer le rapport depuis sa messagerie. Chaque rapport compte pour un mail dans le quota du fournisseur SMTP.

**Sur une installation existante**, il suffit de copier les deux fichiers et, si besoin, d'ajouter le bloc `bug_report` :

```bash
sudo cp server/private/bug-report.php /home/prod/gamebox-private/
sudo cp server/public/api/bug-report.php /home/prod/WWW/base/api/
```

Vérification rapide (doit répondre `Envoi trop rapide`) :

```bash
curl -s -X POST https://gameboxheroes.fr/api/bug-report.php   -H 'Origin: https://gameboxheroes.fr' -H 'Content-Type: application/json' -d '{}'
```

`L'envoi des rapports n'est pas disponible` signale un bloc `mail` incomplet ou une adresse de réception manquante. Les erreurs (dont un mail qui n'a pas pu partir) sont dans le journal d'erreurs Apache, préfixées `[gamebox-bug-report]`.

Le script vérifie l'origine et le format comme l'inscription, refuse un rapport sans titre ou avec une adresse invalide, limite les envois par connexion (compteur à part de celui de l'inscription), ignore les robots (champ piège, délai minimal) et coupe les textes trop longs. Une partie illisible ou trop volumineuse (plus de 900 Ko) n'empêche pas l'envoi : le mail part sans pièce jointe, en le disant. Il envoie le mail avant de répondre : le joueur sait si son rapport est bien parti.

## 7. Relais MC4DB

[MC4DB](https://mc4db.merlindumesnil.net) (dérivé de MarvelCDB, avec des héros créés par des fans) a la même API publique que MarvelCDB, mais n'autorise pas un autre site à la lire depuis le navigateur (pas d'en-tête `Access-Control-Allow-Origin`). `api/mc4db.php` la lit à la place de l'appli, côté serveur, et lui renvoie le JSON (ou l'image) tel quel. L'appli s'en sert pour « Charger un deck » avec un lien MC4DB (`src/game/mc4db.js`), et pour lire en français les boîtes officielles que MarvelCDB n'a qu'en anglais (`MC4DB_FRENCH_PACKS` de `src/game/mc4dbRelay.js` : Elektra, Iron Fist). Il n'accepte que six demandes, aux paramètres vérifiés :

| Demande | Ce qu'il demande à MC4DB | Gardée en cache |
| --- | --- | --- |
| `?decklist=58` | `/api/public/decklist/58.json` | 5 min |
| `?deck=123` | `/api/public/deck/123.json` (un deck privé, que MC4DB ne donne que si son auteur partage ses decks ; sinon 403, même pour un deck qui n'existe pas) | 1 min, jamais resservi quand MC4DB tombe ou refuse (sa copie est alors effacée) |
| `?card=70302` | `/api/public/card/70302.json?locale=fr` | 1 jour |
| `?pack=mystique_by_merlin` | `/api/public/cards/mystique_by_merlin.json?locale=fr` (obligation et Némésis d'un héros) | 1 jour |
| `?author=pseudo` | `/api/public/decks?page=1&limit=100&author=pseudo` (les decks publics d'un joueur) | 10 min |
| `?image=mystique_by_merlin/70302` | `/bundles/cards/EN/mystique_by_merlin/70302.webp` (l'image anglaise d'une carte de fans) | 30 jours |
| `?image=fr/iron_fist/64002` | `/bundles/cards/FR/iron_fist/64002.webp` (le scan français d'une carte officielle que MarvelCDB n'a qu'en anglais) | 30 jours |

- **Jamais une adresse libre** (le serveur servirait à d'autres pour attaquer des sites), **jamais les pages de comptes de MC4DB** : `/api/public/user/<n>` y renvoie l'e-mail des inscrits sans connexion.
- **Ménager MC4DB**, qui refuse les rafales (« 429 Too Many Requests », constaté avec un deck de fans dont les images étaient demandées d'un coup) :
  - **cache** dans `data/mc4db-cache` (à côté de la base), pour tous les joueurs : une carte n'est demandée à MC4DB qu'une fois par jour, une image une fois par mois ; si MC4DB ne répond pas, la dernière réponse gardée sert encore (en-tête `X-Cache: STALE`), sauf pour un deck privé. Les fichiers de plus de 45 jours sont effacés de temps en temps ;
  - **une demande à la fois** pour tout le serveur, au moins 0,25 s après la précédente (verrou `data/mc4db-cache/.verrou`) ;
  - un **refus « 429 » est retenté une fois**, après 2 s au plus (son `Retry-After`) ; s'il revient, le relais répond 503 avec `Retry-After`, sans insister.
- **Limite par connexion** : 300 demandes envoyées à MC4DB par heure (réglage `mc4db.rate_limit`), sur la table `rate_hits` sous une clé à part ; les réponses en cache ne comptent pas. Un deck de fans de 46 cartes en demande une quarantaine la première fois (cartes, puis images).
- **Nom d'appli** dans chaque demande (`MarvelChampionsTable (gameboxheroes.fr)`) : MC4DB voit d'où viennent les appels.
- **Pas d'en-tête `Access-Control-Allow-Origin`** : seules les pages de gameboxheroes.fr peuvent lire le relais.
- Réponses : 200 (le JSON ou l'image de MC4DB), 400 (demande inconnue), 403 (deck privé que MC4DB refuse), 404 (inconnu de MC4DB), 405, 429, 500, 502 (MC4DB injoignable, réponse illisible ou de plus de 4 Mo), 503 (MC4DB demande de ralentir).

**Prérequis** : l'extension PHP `curl` (`php -m | grep curl` ; sinon `sudo apt install php-curl` puis redémarrer PHP), à défaut `allow_url_fopen`. **Installation** : copier les deux fichiers ; le bloc `mc4db` de `config.php` est facultatif :

```bash
sudo cp server/private/mc4db.php /home/prod/gamebox-private/
sudo cp server/public/api/mc4db.php /home/prod/WWW/base/api/
curl -s "https://gameboxheroes.fr/api/mc4db.php?decklist=58" | head -c 200   # le deck « Mystique »
```

Les erreurs sont dans le journal d'erreurs Apache, préfixées `[gamebox-mc4db]`. La version artefact de l'appli, sans serveur, ne peut pas lire MC4DB.

## 8. Copie de test protégée par un mot de passe

La copie de test de l'appli (`npm run build:test`, envoyée dans `/home/prod/WWW/base/test/`) est réservée aux personnes qui ont un identifiant et son mot de passe. C'est Apache qui les demande (authentification HTTP de base) : le navigateur ouvre sa propre fenêtre de connexion, puis les joint à chaque demande du dossier. Tout le dossier est protégé (la page, le code, les images), pas seulement la page. Le site n'est servi qu'en https : ils ne circulent jamais en clair. Il n'y a pas de déconnexion : le navigateur les oublie quand on le ferme.

La règle est dans la configuration d'Apache : `/etc/apache2/conf-available/gamebox-test.conf` (source : `server/test/gamebox-test.conf`). Elle ne dépend donc pas de ce qu'on envoie dans `/test/`. Le `.htaccess` que `npm run build:test` pose aussi dans `dist-test/` (source : `server/test/.htaccess`) n'est qu'une seconde ligne de défense : sur le VPS, il n'a pas été appliqué. Envoyé avec le reste, son effet dépend du réglage `AllowOverride` de la racine web (pour le voir : `grep -ri allowoverride /etc/apache2/sites-enabled/ /etc/apache2/apache2.conf`) :
- `None` : Apache ne le lit pas, il est sans effet ;
- `All`, ou une liste qui contient `AuthConfig` : il s'applique, en double de `gamebox-test.conf` ;
- une liste **sans** `AuthConfig` (par exemple `FileInfo`, ajouté un jour pour des réécritures d'adresses) : Apache le lit, refuse ses directives et répond **500 sur toute la copie de test**, même avec le bon mot de passe (voir les pannes, plus bas).

Les mots de passe sont dans `/home/prod/gamebox-private/test.htpasswd`, hors de la racine web, jamais dans le dépôt. On n'y garde que leur empreinte (bcrypt).

**Les deux chemins de `gamebox-test.conf` sont écrits en dur** : ceux du VPS actuel, `/home/prod/WWW/base/test` (le bloc `<Directory>`) et `/home/prod/gamebox-private/test.htpasswd` (`AuthUserFile`). Sur un autre serveur, ou si le site change de dossier, adapte-les à ton DocumentRoot et à ton dossier privé avant de copier le fichier. `<Directory>` désigne un dossier du disque : Apache le compare lettre par lettre au chemin qu'il construit pour chaque demande (DocumentRoot + adresse), sans suivre les liens symboliques. Si les deux ne correspondent pas (autre DocumentRoot, dossier renommé, DocumentRoot qui passe par un lien), la règle ne s'applique à rien et `/test/` est ouvert à tous, **sans aucune erreur** : `configtest` répond quand même `Syntax OK`, et le rechargement ne dit rien. Seul le test `curl` de « Vérifier », plus bas, le montre : le refaire après tout changement sur le serveur (nouveau VPS, DocumentRoot modifié, dossier renommé).

**À faire une fois**, en SSH (déjà fait sur le VPS actuel ; `htpasswd` vient du paquet `apache2-utils`, installé avec Apache) :

```bash
# 0. le vrai DocumentRoot du site, et donc le chemin à mettre dans <Directory> (DocumentRoot + /test)
grep -ri documentroot /etc/apache2/sites-enabled/
sudo apache2ctl -S                      # les sites actifs et leurs fichiers de configuration

# 1. les mots de passe : -c crée le fichier (et efface l'ancien) ; htpasswd demande le mot de passe deux fois, sans l'afficher
sudo htpasswd -cB /home/prod/gamebox-private/test.htpasswd <identifiant>
sudo chown prod:www-data /home/prod/gamebox-private/test.htpasswd && sudo chmod 640 /home/prod/gamebox-private/test.htpasswd

# 2. la règle d'Apache (copier server/test/gamebox-test.conf sur le serveur, ou coller son bloc <Directory> avec sudo nano),
#    ses deux chemins adaptés à ceux trouvés en 0 et en 1
sudo cp gamebox-test.conf /etc/apache2/conf-available/
sudo a2enconf gamebox-test
sudo apache2ctl configtest              # attendu : Syntax OK
sudo systemctl reload apache2
```

Les personnes, ensuite (un changement dans `test.htpasswd` vaut aussitôt, sans recharger Apache) :

```bash
sudo htpasswd -B /home/prod/gamebox-private/test.htpasswd <autre-identifiant>   # ajouter quelqu'un (sans -c)
sudo htpasswd -B /home/prod/gamebox-private/test.htpasswd <identifiant>         # changer un mot de passe
sudo htpasswd -D /home/prod/gamebox-private/test.htpasswd <identifiant>         # retirer quelqu'un
sudo htpasswd -v /home/prod/gamebox-private/test.htpasswd <identifiant>         # vérifier un mot de passe
```

**Vérifier** que la protection tient, après l'installation et après tout changement sur le serveur (le serveur répond 404 à toute adresse en `/.` : on ne peut pas savoir de l'extérieur si un `.htaccess` est là) :

```bash
curl -sI https://www.gameboxheroes.fr/test/ | head -1                    # attendu : HTTP/1.1 401 Unauthorized
curl -sI -u <identifiant> https://www.gameboxheroes.fr/test/ | head -1   # demande le mot de passe ; attendu : 200 OK
```

- **200 sans mot de passe** : la règle n'est pas active (`sudo a2enconf gamebox-test`, puis recharger Apache), ou le chemin de son bloc `<Directory>` n'est pas celui des fichiers (DocumentRoot autre que `/home/prod/WWW/base`, dossier renommé, DocumentRoot qui passe par un lien symbolique) : le corriger d'après `grep -ri documentroot /etc/apache2/sites-enabled/`, puis recharger Apache.
- **500** : le journal dit laquelle des deux causes (`sudo tail -n 20 /var/log/apache2/base-error.log`).
  - `/home/prod/WWW/base/test/.htaccess: AuthType not allowed here` (ou une autre de ses directives) : le `.htaccess` de la copie de test est lu, mais `AllowOverride` n'autorise pas `AuthConfig`. Le plus simple : le supprimer (`sudo rm /home/prod/WWW/base/test/.htaccess`), la règle d'Apache suffit ; il revient à chaque envoi de `dist-test/` en entier, à supprimer de nouveau ou à ne pas envoyer. Sinon, ajouter `AuthConfig` à la ligne `AllowOverride` de la racine web, puis `sudo apache2ctl configtest && sudo systemctl reload apache2`.
  - `Could not open password file` : Apache ne peut pas lire `test.htpasswd` (chemin d'`AuthUserFile`, ou droits ci-dessus, groupe `www-data`).
- **401 même avec le bon mot de passe** : le journal le dit (`sudo grep -i auth /var/log/apache2/base-error.log | tail -n 5`). `Password Mismatch` : le mot de passe enregistré est autre (le refaire avec `htpasswd -B`) ; `not found` : l'identifiant est autre (les majuscules comptent).

La copie de test n'a pas de service worker. Il servirait la page depuis son cache sans que le navigateur redemande le mot de passe, et ses propres demandes (nouvelle version, images) seraient alors refusées. Elle se recharge donc toujours depuis le serveur. Les scripts `/api/…` de la racine, qu'elle appelle comme la production, ne sont pas protégés : ils doivent rester ouverts pour la production.

## 9. Espace connecté (comptes des joueurs)

L'appli s'en sert depuis « Mon compte » (l'onglet de la barre de l'accueil) : voir le README de l'appli. Un joueur crée un compte avec son adresse e-mail, un nom affiché et un mot de passe ; il confirme son adresse par un lien reçu par e-mail ; il se connecte, et une session s'ouvre, gardée dans un cookie. Il peut ensuite changer son nom et son mot de passe, se déconnecter, ou effacer son compte. Mot de passe oublié : un lien par e-mail.

Quatre fichiers, plus l'outil d'administration :

- `private/account.php` : les règles (validation, comptes, sessions, liens des e-mails, anti-abus, e-mails) ; les tables `accounts`, `account_sessions` et `account_tokens`, créées d'elles-mêmes dans la base de l'inscription (`data/signups.sqlite`) ;
- `private/player.php` : les données du joueur (decks, parties, statistiques, campagnes : plus bas) ;
- `public/api/account.php` : l'API JSON de l'appli ;
- `public/api/account-email.php` : les pages ouvertes par les liens des e-mails (confirmer l'adresse, choisir un nouveau mot de passe), à l'allure de la page de désinscription ;
- `private/bin/accounts.php` : liste, nombre, confirmation à la main, déconnexion, suppression.

### Installer

```bash
sudo cp server/private/account.php server/private/player.php /home/prod/gamebox-private/
sudo cp server/private/bin/accounts.php /home/prod/gamebox-private/bin/
sudo cp server/public/api/account.php server/public/api/account-email.php /home/prod/WWW/base/api/
sudo nano /home/prod/gamebox-private/config.php   # ajouter le bloc « account » (voir config.sample.php)
curl -s "https://gameboxheroes.fr/api/account.php?action=me"   # {"ok":false,"message":"Vous n’êtes pas connecté."}
```

**Sans bloc `account` dans `config.php`, l'espace est fermé** (503) : copier les fichiers ne l'ouvre pas. Le bloc et ses réglages, tous facultatifs, sont décrits dans `config.sample.php` : durée des sessions (30 jours depuis la dernière visite), cookie (`gbh_session`, réservé à `/api/`), confirmation de l'adresse obligatoire, longueur minimale du mot de passe (10), validité des liens (48 h pour confirmer, 1 h pour un nouveau mot de passe), limites anti-abus, et `app_url`, l'adresse de l'appli où mènent les pages des liens. Les e-mails du compte demandent le bloc `mail` rempli et `site_url` (leurs liens ouvrent `site_url/api/account-email.php`) ; sans eux, la création de compte, le renvoi du lien et le mot de passe oublié répondent 503, la connexion marche toujours.

PHP hache les mots de passe en Argon2id s'il l'a (`php -r "var_dump(defined('PASSWORD_ARGON2ID'));"`), sinon en bcrypt ; un hachage plus ancien est refait à la connexion suivante.

### L'API (`/api/account.php?action=…`)

| Action | Corps (JSON) | Réponse |
| --- | --- | --- |
| `GET me` | | 200 `{ ok, account }`, ou 401 |
| `POST register` | `{ name, email, password, consent: true, website: "", elapsedMs }` | 200 `{ ok, verification }` (un e-mail part), 422, 503 |
| `POST login` | `{ email, password }` | 200 `{ ok, account }` et le cookie, 401, 403 `{ code: "unverified" }`, 429 |
| `POST logout` | `{}` | 200, cookie effacé |
| `POST resend` | `{ email }` | 200 : renvoie le lien de confirmation, si le compte attend sa confirmation |
| `POST forgot` | `{ email }` | 200 : envoie le lien d'un nouveau mot de passe |
| `POST profile` | `{ name }` | 200 `{ ok, account }`, 401, 422 |
| `POST password` | `{ current, password }` | 200 (les autres sessions sont fermées), 401, 422 |
| `POST delete` | `{ password }` | 200 (compte, sessions et liens effacés), 401, 422 |

`account` vaut `{ id, email, name, verified, createdAt }`, jamais le hachage du mot de passe. Les erreurs ont un `message` en français à montrer tel quel, et 422 donne `errors` par champ (`name`, `email`, `password`, `consent`, `current`). Un `POST` doit venir de `allowed_origins`, en JSON (sinon 403 ou 415). L'appli appellera l'API avec `fetch(…, { credentials: 'include' })` ; en développement, le proxy `/api` de Vite garde tout sur la même origine (ajouter `http://localhost:5173` à `allowed_origins`, et `'cookie_secure' => false` dans le bloc `account`).

### Les liens des e-mails (`/api/account-email.php`)

- **Confirmer l'adresse** (`?action=confirm&t=…`) : une page avec un bouton « Confirmer mon adresse » ; seul le bouton confirme, car les antivirus de messagerie ouvrent les liens.
- **Nouveau mot de passe** (`?action=reset&t=…`) : un formulaire (le mot de passe deux fois). Changé, toutes les sessions du compte sont fermées, et l'adresse est confirmée par la même occasion.
- Un lien sert une fois ; un nouveau lien du même genre annule le précédent ; expiré, déjà utilisé ou faux, il donne la même page « Lien expiré » (410).

### Sécurité

- Mots de passe hachés (Argon2id, sinon bcrypt), jamais gardés en clair ; une connexion avec une adresse inconnue vérifie un hachage factice, pour durer autant.
- Session : un jeton aléatoire de 32 octets dans un cookie `HttpOnly`, `SameSite=Lax`, `Secure`, dont la base ne garde que l'empreinte SHA-256 (une copie de la base n'ouvre aucune session). Liens des e-mails : même principe.
- **Aucune réponse ne dit si une adresse a un compte** : création, renvoi du lien et mot de passe oublié répondent pareil ; l'e-mail dit la différence à son seul propriétaire (« Vous avez déjà un compte », avec un lien de nouveau mot de passe).
- Pas de connexion avant la confirmation de l'adresse. Un compte jamais confirmé qu'on recrée prend le nouveau mot de passe : celui qui confirme l'adresse ne trouve pas celui d'un autre. Un compte jamais confirmé est effacé au bout de 30 jours.
- Anti-abus, dans la table `rate_hits` de l'inscription sous des clés à part (IP et adresses hachées avec `ip_salt`) : 30 demandes par heure et par connexion ; 10 échecs de connexion par heure et par adresse, après quoi même le bon mot de passe attend ; 3 e-mails par heure à une même adresse (le formulaire ne peut pas inonder une boîte). La création de compte a aussi le champ piège et le délai minimal de l'inscription.
- Changer de mot de passe ferme les sessions des autres appareils ; un nouveau mot de passe par e-mail les ferme toutes.

### Les données du joueur : decks, parties, statistiques, campagnes

`private/player.php` garde, pour chaque compte, ses decks (ceux de « Mes decks »), ses parties finies et ses campagnes, dans les tables `player_decks`, `player_games` et `player_campaigns` (créées avec celles du compte, effacées avec lui). L'appli s'en sert depuis « Mon compte » et « Campagnes ». Les campagnes se jouent sans compte, gardées dans le navigateur (`src/stores/campaigns.js`) ; connecté, elles se synchronisent ici, comme les decks.

| Action | Corps (JSON) | Réponse |
| --- | --- | --- |
| `GET decks` | | 200 `{ ok, decks, deleted }` : les decks, et les clés de ceux qui ont été supprimés |
| `POST deck-save` | `{ deck: { key, label, hero, deckList, importedDefinitions, savedAt } }` | 200 `{ ok, status: "saved" \| "older" }`, 409 au-delà de 200 decks, 413 au-delà de 256 Ko |
| `POST deck-delete` | `{ key, deletedAt }` | 200 |
| `POST game` | `{ uid, hero, deckKey, deckLabel, aspects, scenario, modulars, expert, result: "victory" \| "defeat", turns }` | 200, 409 au-delà de 20 000 parties, 422 |
| `POST game-cancel` | `{ uid }` | 200 : la partie est retirée (« Annuler » sur la fenêtre de fin) |
| `POST games-import` | `{ games: [{ …comme game, finishedAt }] }` (1 à 200 parties) | 200 `{ ok, added, invalid, full }` : les parties jouées sans compte dans un navigateur, ajoutées au compte à la demande du joueur ; 413 au-delà de 256 Ko, 422 |
| `GET stats` | | 200 `{ ok, totals, decks, opponents }` |
| `GET campaigns` | | 200 `{ ok, campaigns, deleted }` : les campagnes, et celles qui ont été effacées |
| `POST campaign-save` | `{ campaign: { id, campaign, hero, deckKey, deckLabel, expert, startedAt, abandonedAt, updatedAt, games: [{ uid, scenario, result, finishedAt }] } }` | 200 `{ ok, status: "saved" \| "older" }`, 409 au-delà de 200 campagnes, 413 au-delà de 128 Ko |
| `POST campaign-delete` | `{ id, deletedAt }` | 200 |

- **Decks** : gardés tels quels (les fiches des cartes lues sur MarvelCDB comprises) ; `savedAt` (l'heure du navigateur) départage deux versions : la plus récente reste. Un deck supprimé laisse une trace (`deleted_at`, sans ses cartes), pour qu'un autre appareil le supprime aussi au lieu de le renvoyer ; gardé de nouveau plus tard, il revient.
- **Parties** : une ligne par partie finie (victoire, héros battu, manigance achevée), reconnue par l'identifiant que l'appli lui donne (`uid`) : la même partie finie deux fois garde son dernier résultat. Elle garde le héros, le deck (clé, nom, affinités), le scénario, les sets modulaires, la difficulté et le nombre de tours. Les parties jouées sans compte, que le joueur ajoute ensuite (`games-import`), gardent l'heure de leur fin (`finishedAt` ; dans le futur ou illisible, l'heure de l'envoi) ; une partie que le compte a déjà garde sa version, si bien qu'un envoi répété ou interrompu n'ajoute rien en double. Les parties illisibles sont sautées et comptées (`invalid`), comme celles au-delà de 20 000 (`full`).
- **Campagnes** : gardées telles que l'appli les envoie (une campagne et ses parties : `{ uid, scenario, result, finishedAt }`), comme les decks : `updatedAt` (l'heure du navigateur) départage deux versions, la plus récente reste ; une campagne effacée laisse une trace (`deleted_at`) pour que les autres appareils l'effacent aussi. Le serveur ne calcule rien : l'appli déduit l'état d'une campagne de ses parties et de l'ordre de ses scénarios (`CAMPAIGNS` de `src/game/data.js`).
- **Statistiques** : calculées à chaque demande. `totals` `{ played, wins }` ; `decks` : par deck, du plus récemment joué au plus ancien, `{ key, label, hero, aspects, played, wins, lastPlayedAt, opponents: [{ scenario, played, wins, expertPlayed, expertWins }] }` (dont les parties en expert, pour le choix Standard / Expert de la page « Statistiques ») ; `opponents` : par adversaire, du plus joué au moins joué, `{ scenario, played, wins, byAspects: [{ aspects, played, wins }] }` (par affinité du deck joué).
- Ces actions demandent une session (sinon 401) ; elles ne comptent pas dans la limite par connexion, mais chaque compte est plafonné (200 decks, 20 000 parties, 200 campagnes de 500 parties). Un compte ne voit jamais les données d'un autre.

### Administrer

```bash
sudo -u www-data php bin/accounts.php liste
sudo -u www-data php bin/accounts.php compte
sudo -u www-data php bin/accounts.php confirmer adresse@exemple.fr     # e-mail de confirmation perdu
sudo -u www-data php bin/accounts.php deconnecter adresse@exemple.fr   # ferme toutes ses sessions
sudo -u www-data php bin/accounts.php supprimer adresse@exemple.fr     # droit à l'effacement
```

Les erreurs sont dans le journal d'erreurs Apache, préfixées `[gamebox-account]`.

## Ce que fait le script d'inscription

- **Validation** : nom de 1 à 80 caractères, sans lien ni balise ; e-mail valide, mis en minuscules ; domaine qui reçoit du courrier (`check_mx`) ; case de consentement cochée.
- **Doublons** : une adresse déjà connue met à jour le nom et la date de consentement, sans nouvelle ligne. La réponse est la même dans les deux cas, pour ne pas révéler qui est inscrit.
- **Anti-spam, sans captcha** :
  - champ piège invisible : un robot qui le remplit reçoit un faux succès, et rien n'est enregistré ;
  - envoi refusé s'il arrive moins de 1,5 s après l'affichage du formulaire ;
  - au plus 5 envois par heure et par IP (l'IP est hachée avec le sel, jamais stockée en clair) ;
  - seules les requêtes JSON venant de `allowed_origins` sont acceptées.
- **Erreurs** : réponses JSON propres (400, 403, 405, 413, 415, 422, 429, 500). Le visiteur ne voit jamais de message PHP.

Si le site passe derrière Cloudflare ou un reverse proxy, active `mod_remoteip`. Sinon tous les visiteurs partagent l'IP du proxy et la limite par IP les bloque ensemble.

## RGPD : ce qui reste à ta charge

- **Politique de confidentialité** : rédigée dans l'appli Marvel (`src/components/LegalNotice.vue`), montrée par « Mentions légales » en bas de l'accueil, par « Vos données et vos droits » sous le formulaire et par « Ce que devient votre rapport » dans « Signaler un bug ». La tenir à jour si ce qui est collecté, les prestataires ou la durée de conservation changent.
- **Rapports de bug** : les mentions légales annoncent que l'éditeur garde un rapport « le temps de traiter le problème » : supprime les mails de rapports (et leur pièce jointe) une fois le bug réglé.
- **Désinscription** : gérée par `bin/mailing.php` et `api/unsubscribe.php` (partie 4). Si tu envoies un jour depuis un autre outil, il faudra y mettre un lien de désinscription.
- **Espace connecté** (partie 9) : les mentions légales (« Espace joueur », « Cookies ») disent ce qu'un compte garde (adresse, nom, empreinte du mot de passe, dates, decks, parties, campagnes), combien de temps (jusqu'à sa suppression ; un compte jamais confirmé, 30 jours), et comment l'effacer (« Mon compte », ou `bin/accounts.php supprimer`). À tenir à jour si ce qui est gardé change.
- **Durée de conservation** : les mentions légales annoncent « jusqu'à la désinscription, ou 3 ans après le dernier contact », ce que recommande la CNIL pour ce type de liste. Le script ne purge rien de lui-même : supprime à la main les inscrits de plus de 3 ans avec `bin/signups.php supprimer`.

## Tests

```bash
php server/tests/api-test.php            # inscription
php server/tests/mailing-test.php        # mailing list et désinscription
php server/tests/confirmation-test.php   # mail de confirmation et avis de nouvelle inscription
php server/tests/bug-report-test.php     # rapports de bug
php server/tests/mc4db-test.php          # relais MC4DB
php server/tests/account-test.php        # espace connecté
php server/tests/player-test.php         # decks, parties, statistiques et campagnes du joueur
```

Sans PHP sur le poste : `docker run --rm -v "$PWD/server:/srv:ro" -w /srv php:8.3-cli php tests/confirmation-test.php` (idem pour les autres).

Les tests lancent des serveurs locaux sur une copie temporaire, dont un faux serveur SMTP qui garde les messages pour les inspecter. Ils ne touchent ni à ta vraie base ni à ton SMTP.

- **Inscription** : cas valides et invalides, anti-spam, doublons, codes HTTP, outil en ligne de commande.
- **Mailing list** : personnalisation, échappement, en-têtes, version texte, images jointes, reprise, échecs, cadence, verrou, panne SMTP et page de désinscription.
- **Rapports de bug** : mail reçu (destinataires, sujet, « Répondre », texte, partie jointe), champs invalides, anti-spam, codes HTTP, service fermé, panne SMTP, limite par connexion à part de celle de l'inscription.
- **Espace connecté** : création (validation, champ piège, délai, adresse déjà prise sans rien révéler), confirmation par le lien (la page seule ne confirme rien), connexion et cookie (attributs, empreinte seule en base), compte non confirmé recréé, mot de passe oublié, nom et mot de passe changés, sessions fermées, déconnexion, échecs de connexion, suppression complète, outil d'administration, limites par adresse et par connexion, e-mails non configurés.
- **Relais MC4DB** : les six demandes et les adresses demandées (le deck privé : partagé, refusé, jamais resservi), images anglaises et françaises, cache (puis ancienne réponse quand MC4DB tombe), demandes espacées et « 429 » retenté une fois, valeurs piégées refusées sans rien demander à MC4DB, erreurs de MC4DB, limite par connexion. Un faux MC4DB local : le vrai n'est jamais contacté.
