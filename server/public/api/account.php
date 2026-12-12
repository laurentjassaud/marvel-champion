<?php
/**
 * /api/account.php?action=… — l'espace connecté de l'appli (comptes des joueurs), en JSON. Les règles et la sécurité
 * sont décrites dans private/account.php ; les liens des e-mails ouvrent public/api/account-email.php.
 *
 *   GET  me        le compte connecté                                  200 { ok, account } | 401
 *   POST register  { name, email, password, consent: true, website: "", elapsedMs }
 *                  crée le compte ; l'adresse se confirme par le lien de l'e-mail
 *                                                                      200 { ok, verification } | 422 | 503
 *   POST login     { email, password }   ouvre une session (cookie)    200 { ok, account } | 401 | 403 (code: unverified)
 *   POST logout    ferme la session de ce navigateur                   200 { ok }
 *   POST resend    { email }             renvoie le lien de confirmation, si le compte attend sa confirmation
 *                                                                      200 { ok }
 *   POST forgot    { email }             envoie un lien pour choisir un nouveau mot de passe
 *                                                                      200 { ok }
 *   POST profile   { name }              change le nom affiché        200 { ok, account } | 401 | 422
 *   POST password  { current, password } change le mot de passe ; les autres sessions sont fermées
 *                                                                      200 { ok } | 401 | 422
 *   POST delete    { password }          efface le compte, ses sessions et ses données
 *                                                                      200 { ok } | 401 | 422
 *
 * Les données du joueur connecté (private/player.php) ; sans session : 401.
 *   GET  decks             ses decks, et les clés de ceux qu'il a supprimés      200 { ok, decks, deleted }
 *   POST deck-save         { deck: {key, label, hero, deckList, importedDefinitions, savedAt} }
 *                                                     200 { ok, status: 'saved' | 'older' } | 409 (trop de decks) | 422
 *   POST deck-delete       { key, deletedAt }                                     200 { ok }
 *   POST game              { uid, hero, deckKey, deckLabel, aspects, scenario, modulars, expert, result, turns }
 *                          une partie finie                                       200 { ok } | 409 | 422
 *   POST game-cancel       { uid }               la retire (« Annuler »)          200 { ok }
 *   POST games-import      { games: [{…comme game, finishedAt}] }  les parties jouées sans compte dans ce navigateur,
 *                          ajoutées au compte (200 au plus par envoi)  200 { ok, added, invalid, full } | 422
 *   GET  stats             { ok, totals, decks, opponents }
 *   GET  campaigns         ses campagnes, et celles qu'il a effacées              200 { ok, campaigns, deleted }
 *   POST campaign-save     { campaign: {id, campaign, hero, deckKey, deckLabel, expert, startedAt, abandonedAt, updatedAt, games} }
 *                                                     200 { ok, status: 'saved' | 'older' } | 409 (trop de campagnes) | 422
 *   POST campaign-delete   { id, deletedAt }                                      200 { ok }
 * (Les campagnes se jouent sans compte, gardées dans le navigateur, src/stores/campaigns.js : connecté, elles se
 * synchronisent ici, comme les decks.)
 *
 * La création, le renvoi du lien et le mot de passe oublié répondent pareil qu'un compte existe ou non. Un
 * POST doit venir d'une origine autorisée (allowed_origins de config.php), en JSON : avec le cookie SameSite=Lax,
 * un autre site ne peut agir à la place du joueur. Les réponses d'erreur ont un `message` en français, à montrer
 * tel quel ; 422 donne aussi `errors`, par champ.
 *   400 / 403 / 404 / 405 / 413 / 415 / 429 / 500 / 503 { ok: false, message }
 */
declare(strict_types=1);

use GameboxHero\Account;
use GameboxHero\Player;
use function GameboxHero\Signup\{config, ip_hash};

// Dossier privé (lib.php, account.php, config.php, base) : à côté de la racine web sur le VPS. Réglable par
// « SetEnv GAMEBOX_PRIVATE_DIR … » dans le vhost Apache.
$privateDir = $_SERVER['GAMEBOX_PRIVATE_DIR'] ?? getenv('GAMEBOX_PRIVATE_DIR') ?: '/home/prod/gamebox-private';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function respond(int $status, array $body, array $headers = []): never
{
    http_response_code($status);
    foreach ($headers as $header) {
        header($header);
    }
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function fail(int $status, string $message, array $extra = [], array $headers = []): never
{
    respond($status, ['ok' => false, 'message' => $message] + $extra, $headers);
}

/** Pose le cookie de session (jeton), ou l'efface (null). */
function session_cookie(?string $token, array $settings, int $now): void
{
    setcookie((string) $settings['cookie_name'], $token ?? '', [
        'expires' => $token === null ? 1 : $now + (int) $settings['session_days'] * 86400,
        'path' => (string) $settings['cookie_path'],
        'secure' => (bool) $settings['cookie_secure'],
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

/** Le corps JSON d'un POST, en tableau ($max octets au plus) ; répond 413, 415 ou 400 sinon. */
function json_body(int $max): array
{
    $type = strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0]));
    if ($type !== 'application/json') {
        fail(415, 'Format attendu : JSON.');
    }
    $raw = file_get_contents('php://input', false, null, 0, $max + 1);
    if ($raw === false || strlen($raw) > $max) {
        fail(413, 'Requête trop volumineuse.');
    }
    try {
        // profondeur 16 : un deck porte les fiches de ses cartes lues sur MarvelCDB (objets dans une liste)
        $in = json_decode($raw === '' ? '{}' : $raw, true, 16, JSON_THROW_ON_ERROR);
    } catch (JsonException) {
        $in = null;
    }
    if (!is_array($in)) {
        fail(400, 'Requête mal formée.');
    }
    return $in;
}

const ACTIONS = ['me' => 'GET', 'register' => 'POST', 'login' => 'POST', 'logout' => 'POST', 'resend' => 'POST',
    'forgot' => 'POST', 'profile' => 'POST', 'password' => 'POST', 'delete' => 'POST',
    'decks' => 'GET', 'deck-save' => 'POST', 'deck-delete' => 'POST', 'game' => 'POST', 'game-cancel' => 'POST',
    'games-import' => 'POST', 'stats' => 'GET', 'campaigns' => 'GET', 'campaign-save' => 'POST', 'campaign-delete' => 'POST'];
/** Les actions qui écrivent ou envoient un e-mail : comptées par connexion (rate_limit). */
const COUNTED = ['register', 'login', 'resend', 'forgot', 'profile', 'password', 'delete'];
const UNAVAILABLE = 'Le service est momentanément indisponible. Réessayez plus tard.';

try {
    if (!is_file($privateDir . '/player.php')) {
        throw new RuntimeException("player.php introuvable dans $privateDir (vérifier GAMEBOX_PRIVATE_DIR)");
    }
    require $privateDir . '/player.php'; // et account.php, lib.php
    $config = config();
    if (!Account\enabled()) {
        fail(503, 'L’espace connecté n’est pas encore ouvert.');
    }
    $settings = Account\settings();
    $now = time();

    $action = $_GET['action'] ?? '';
    $method = $_SERVER['REQUEST_METHOD'] ?? '';
    if (!is_string($action) || !isset(ACTIONS[$action])) {
        fail(404, 'Action inconnue.');
    }
    if ($method !== ACTIONS[$action]) {
        fail(405, 'Méthode non autorisée.', [], ['Allow: ' . ACTIONS[$action]]);
    }

    $pdo = Account\db();
    $cookie = $_COOKIE[(string) $settings['cookie_name']] ?? null;

    // les lectures : le compte connecté et ses données
    if ($method === 'GET') {
        $account = Account\session_account($pdo, $cookie, $settings, $now);
        if ($account === null) {
            fail(401, 'Vous n’êtes pas connecté.');
        }
        $id = (int) $account['id'];
        match ($action) {
            'me' => respond(200, ['ok' => true, 'account' => Account\public_account($account)]),
            'decks' => respond(200, ['ok' => true] + Player\list_decks($pdo, $id)),
            'stats' => respond(200, ['ok' => true] + Player\stats($pdo, $id)),
            'campaigns' => respond(200, ['ok' => true] + Player\list_campaigns($pdo, $id)),
        };
    }

    // Les navigateurs envoient toujours Origin sur un POST : on refuse ce qui ne vient pas du site.
    if (!in_array($_SERVER['HTTP_ORIGIN'] ?? '', $config['allowed_origins'], true)) {
        fail(403, 'Origine non autorisée.');
    }
    $in = json_body(match ($action) {
        'deck-save' => Player\DECK_BODY_MAX,
        'campaign-save' => Player\CAMPAIGN_BODY_MAX,
        'games-import' => Player\GAMES_IMPORT_BODY_MAX,
        default => Account\BODY_MAX,
    });

    if (in_array($action, COUNTED, true)) {
        $wait = Account\take($pdo, Account\rate_key('ip', ip_hash($_SERVER['REMOTE_ADDR'] ?? '', (string) $config['ip_salt'])), $settings['rate_limit'], $now);
        if ($wait > 0) {
            fail(429, 'Trop de demandes depuis votre connexion. Réessayez plus tard.', [], ["Retry-After: $wait"]);
        }
    }
    // les e-mails du compte (confirmation, mot de passe oublié) : demandent le bloc « mail » et site_url
    $mailReady = Account\mail_ready($config);

    switch ($action) {
        case 'register':
            // Anti-spam, comme l'inscription aux nouvelles : un champ piège invisible (faux succès pour le robot),
            // et un formulaire rempli en plus d'une seconde et demie.
            $honeypot = $in['website'] ?? '';
            if ($honeypot !== '' && $honeypot !== null) {
                respond(200, ['ok' => true, 'verification' => (bool) $settings['require_verification']]);
            }
            $elapsed = $in['elapsedMs'] ?? null;
            if (!(is_int($elapsed) || is_float($elapsed)) || $elapsed < (int) ($config['min_elapsed_ms'] ?? 1500)) {
                fail(422, 'Envoi trop rapide : patientez une seconde puis réessayez.');
            }
            if ($settings['require_verification'] && !$mailReady) {
                fail(503, 'La création de compte est momentanément fermée.');
            }
            [$data, $errors] = Account\validate_registration($in, $config, $settings);
            if ($errors) {
                fail(422, 'Certains champs sont à corriger.', ['errors' => $errors]);
            }
            Account\purge($pdo, $now);
            $id = Account\create_account($pdo, $data, !$settings['require_verification'], $now);
            $existing = $id === null ? Account\find_by_email($pdo, $data['email']) : null;
            if ($existing !== null && $existing['verified_at'] === null) {
                // pas encore confirmé : la nouvelle demande le remplace, un nouveau lien part
                Account\replace_unverified($pdo, (int) $existing['id'], $data, $now);
                $id = (int) $existing['id'];
                $existing = null;
            }
            // Même réponse que l'adresse soit nouvelle ou déjà prise ; l'e-mail dit la différence à son propriétaire.
            $account = $id !== null ? Account\find_by_id($pdo, $id) : $existing;
            if ($mailReady && $account !== null && ($settings['require_verification'] || $existing !== null)
                && Account\mail_allowed($pdo, $data['email'], $settings, $now)) {
                try {
                    $existing !== null
                        ? Account\send_already_registered($pdo, $account, $settings, $now)
                        : Account\send_verification($pdo, $account, $settings, $now);
                } catch (Throwable $e) {
                    error_log('[gamebox-account] e-mail non envoyé : ' . $e->getMessage());
                    if ($existing === null) {
                        fail(502, 'L’e-mail de confirmation n’a pas pu partir. Réessayez dans quelques minutes.');
                    }
                }
            }
            respond(200, ['ok' => true, 'verification' => (bool) $settings['require_verification']]);

        case 'login':
            [$email] = Account\validate_email($in['email'] ?? null, ['check_mx' => false]);
            $password = $in['password'] ?? null;
            if ($email === '' || !is_string($password) || $password === '' || mb_strlen($password) > Account\PASSWORD_MAX) {
                fail(401, 'Adresse ou mot de passe incorrect.');
            }
            // trop d'échecs pour cette adresse : on n'essaie même plus (deviner un mot de passe)
            $failures = $settings['login_failures'];
            $failureKey = Account\rate_key('login', $email);
            if (Account\hits($pdo, $failureKey, (int) $failures['window'], $now) >= (int) $failures['max']) {
                fail(429, 'Trop d’essais pour cette adresse. Réessayez dans une heure, ou choisissez un nouveau mot de passe.');
            }
            $account = Account\check_credentials($pdo, $email, $password, $now);
            if ($account === null) {
                Account\add_hit($pdo, $failureKey, $now);
                fail(401, 'Adresse ou mot de passe incorrect.');
            }
            if ($settings['require_verification'] && $account['verified_at'] === null) {
                fail(403, 'Confirmez d’abord votre adresse, avec le lien de l’e-mail reçu à la création du compte.', ['code' => 'unverified']);
            }
            Account\purge($pdo, $now);
            session_cookie(Account\open_session($pdo, (int) $account['id'], $settings, $now), $settings, $now);
            respond(200, ['ok' => true, 'account' => Account\public_account(Account\find_by_id($pdo, (int) $account['id']))]);

        case 'logout':
            Account\close_session($pdo, $cookie);
            session_cookie(null, $settings, $now);
            respond(200, ['ok' => true]);

        case 'resend':
        case 'forgot':
            if (!$mailReady) {
                fail(503, 'L’envoi d’e-mails est momentanément fermé.');
            }
            [$email, $error] = Account\validate_email($in['email'] ?? null, ['check_mx' => false]);
            if ($error !== null) {
                fail(422, 'Certains champs sont à corriger.', ['errors' => ['email' => $error]]);
            }
            $account = Account\find_by_email($pdo, $email);
            // resend : seulement un compte qui attend sa confirmation ; forgot : tout compte (il confirme aussi l'adresse)
            $wanted = $account !== null && ($action === 'forgot' || $account['verified_at'] === null);
            if ($wanted && Account\mail_allowed($pdo, $email, $settings, $now)) {
                try {
                    $action === 'forgot'
                        ? Account\send_reset($pdo, $account, $settings, $now)
                        : Account\send_verification($pdo, $account, $settings, $now);
                } catch (Throwable $e) {
                    error_log('[gamebox-account] e-mail non envoyé : ' . $e->getMessage());
                }
            }
            respond(200, ['ok' => true]);
    }

    // la suite demande d'être connecté
    $account = Account\session_account($pdo, $cookie, $settings, $now);
    if ($account === null) {
        fail(401, 'Vous n’êtes pas connecté.');
    }
    $id = (int) $account['id'];

    switch ($action) {
        case 'profile':
            [$name, $error] = Account\validate_name($in['name'] ?? null);
            if ($error !== null) {
                fail(422, 'Certains champs sont à corriger.', ['errors' => ['name' => $error]]);
            }
            Account\set_name($pdo, $id, $name, $now);
            respond(200, ['ok' => true, 'account' => Account\public_account(Account\find_by_id($pdo, $id))]);

        case 'password':
            $current = $in['current'] ?? null;
            if (!is_string($current) || !password_verify($current, $account['password_hash'])) {
                fail(422, 'Certains champs sont à corriger.', ['errors' => ['current' => 'Ce n’est pas votre mot de passe actuel.']]);
            }
            $error = Account\password_error($in['password'] ?? null, $settings);
            if ($error !== null) {
                fail(422, 'Certains champs sont à corriger.', ['errors' => ['password' => $error]]);
            }
            Account\set_password($pdo, $id, $in['password'], $now);
            Account\close_sessions($pdo, $id, $cookie); // les autres appareils devront se reconnecter
            respond(200, ['ok' => true]);

        case 'delete':
            $password = $in['password'] ?? null;
            if (!is_string($password) || !password_verify($password, $account['password_hash'])) {
                fail(422, 'Certains champs sont à corriger.', ['errors' => ['password' => 'Ce n’est pas votre mot de passe.']]);
            }
            Account\delete_account($pdo, $id);
            session_cookie(null, $settings, $now);
            respond(200, ['ok' => true]);

        // ── les données du joueur (private/player.php) ──
        case 'deck-save':
            [$deck, $error] = Player\validate_deck($in['deck'] ?? null);
            if ($deck === null) {
                fail(422, $error);
            }
            $status = Player\save_deck($pdo, $id, $deck);
            if ($status === 'full') {
                fail(409, 'Vous avez atteint ' . Player\DECKS_MAX . ' decks : supprimez-en avant d’en garder d’autres.');
            }
            respond(200, ['ok' => true, 'status' => $status]);

        case 'deck-delete':
            $key = Player\clean_line($in['key'] ?? null, Player\KEY_MAX);
            if ($key === '' || !Player\is_time($in['deletedAt'] ?? null)) {
                fail(422, 'Deck illisible.');
            }
            Player\delete_deck($pdo, $id, $key, $in['deletedAt']);
            respond(200, ['ok' => true]);

        case 'game':
            [$game, $error] = Player\validate_game($in);
            if ($game === null) {
                fail(422, $error);
            }
            if (Player\record_game($pdo, $id, $game, $now) === 'full') {
                fail(409, 'Trop de parties enregistrées sur ce compte.');
            }
            respond(200, ['ok' => true]);

        case 'game-cancel':
            $uid = $in['uid'] ?? null;
            if (!is_string($uid) || preg_match(Player\UID_PATTERN, $uid) !== 1) {
                fail(422, 'Partie illisible.');
            }
            Player\cancel_game($pdo, $id, $uid);
            respond(200, ['ok' => true]);

        case 'games-import':
            $games = $in['games'] ?? null;
            if (!is_array($games) || !array_is_list($games) || $games === [] || count($games) > Player\GAMES_IMPORT_MAX) {
                fail(422, 'Parties illisibles.');
            }
            respond(200, ['ok' => true] + Player\import_games($pdo, $id, $games, $now));

        case 'campaign-save':
            [$campaign, $error] = Player\validate_campaign($in['campaign'] ?? null);
            if ($campaign === null) {
                fail(422, $error);
            }
            $status = Player\save_campaign($pdo, $id, $campaign);
            if ($status === 'full') {
                fail(409, 'Vous avez atteint ' . Player\CAMPAIGNS_MAX . ' campagnes : effacez-en avant d’en garder d’autres.');
            }
            respond(200, ['ok' => true, 'status' => $status]);

        case 'campaign-delete':
            $campaignId = $in['id'] ?? null;
            if (!is_string($campaignId) || preg_match(Player\UID_PATTERN, $campaignId) !== 1 || !Player\is_time($in['deletedAt'] ?? null)) {
                fail(422, 'Campagne illisible.');
            }
            Player\delete_campaign($pdo, $id, $campaignId, $in['deletedAt']);
            respond(200, ['ok' => true]);
    }
    fail(404, 'Action inconnue.');
} catch (Throwable $e) {
    error_log('[gamebox-account] ' . $e::class . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    fail(500, UNAVAILABLE);
}
