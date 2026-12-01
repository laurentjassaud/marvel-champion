<?php
/**
 * Test de bout en bout de l'espace connecté : vraie API (account.php), vraies pages des liens (account-email.php),
 * faux serveur SMTP, outil d'administration. Ne touche ni à ta base ni à ton SMTP.
 *
 *   php server/tests/account-test.php
 */
declare(strict_types=1);

$root = dirname(__DIR__);
$smtpPort = 21000 + random_int(0, 499);
$webPort = 21500 + random_int(0, 499);
$origin = 'https://gameboxheroes.fr';

// ── Environnement temporaire ────────────────────────────────────────────────

$tmp = sys_get_temp_dir() . '/gbh-account-test-' . bin2hex(random_bytes(4));
mkdir("$tmp/private/bin", 0777, true);
mkdir("$tmp/inbox");
foreach (['lib.php', 'mail.php', 'account.php', 'player.php', 'bin/accounts.php'] as $f) {
    copy("$root/private/$f", "$tmp/private/$f");
}
exec('cp -r ' . escapeshellarg("$root/private/vendor") . ' ' . escapeshellarg("$tmp/private/vendor"));

/** @param array<string, mixed> $override  réglages remplacés ; 'account' => null : pas de bloc (espace fermé) */
function write_config(array $override = [], array $account = []): void
{
    global $tmp, $webPort, $smtpPort, $origin;
    $config = array_replace([
        'db_path' => "$tmp/private/data/signups.sqlite",
        'allowed_origins' => [$origin],
        'allowed_sources' => ['marvel-champions'],
        'default_source' => 'marvel-champions',
        'ip_salt' => 'sel-de-test',
        'rate_limit' => ['max' => 100, 'window' => 3600],
        'min_elapsed_ms' => 1500,
        'check_mx' => false,
        'site_url' => "http://127.0.0.1:$webPort",
        'account' => array_replace([
            'cookie_secure' => false,
            'rate_limit' => ['max' => 1000, 'window' => 3600],
            'mail_quota' => ['max' => 100, 'window' => 3600],
            'app_url' => 'https://www.gameboxheroes.fr/marvel-champions-table/',
        ], $account),
        'mail' => [
            'transport' => 'smtp', 'host' => '127.0.0.1', 'port' => $smtpPort, 'encryption' => '',
            'username' => '', 'password' => '',
            'from_email' => 'contact@gameboxheroes.fr', 'from_name' => 'Gamebox Hero', 'reply_to' => '',
            'per_minute' => 6000, 'dkim' => null,
        ],
    ], $override);
    if (array_key_exists('account', $override) && $override['account'] === null) {
        unset($config['account']);
    }
    file_put_contents("$tmp/private/config.php", '<?php return ' . var_export($config, true) . ';');
}
write_config(['account' => null]);

$procs = [];
$procs[] = proc_open([PHP_BINARY, __DIR__ . '/smtp-sink.php', (string) $smtpPort, "$tmp/inbox"], [1 => ['file', '/dev/null', 'w'], 2 => ['file', "$tmp/sink.log", 'w']], $p1);
$procs[] = proc_open([PHP_BINARY, '-d', 'opcache.enable=0', '-S', "127.0.0.1:$webPort", '-t', "$root/public"], [1 => ['file', '/dev/null', 'w'], 2 => ['file', "$tmp/web.log", 'w']], $p2, null, ['GAMEBOX_PRIVATE_DIR' => "$tmp/private", 'PHP_CLI_SERVER_WORKERS' => '4'] + getenv());
register_shutdown_function(function () use (&$procs, $tmp) {
    foreach ($procs as $p) {
        proc_terminate($p);
    }
    exec('rm -rf ' . escapeshellarg($tmp));
});
foreach ([$smtpPort, $webPort] as $port) {
    for ($i = 0; $i < 50 && !@fsockopen('127.0.0.1', $port); $i++) {
        usleep(100_000);
    }
}

// ── Outils ──────────────────────────────────────────────────────────────────

$passed = 0;
$failed = 0;
function check(string $label, bool $ok, string $detail = ''): void
{
    global $passed, $failed;
    $ok ? $passed++ : $failed++;
    echo ($ok ? '  ok    ' : '  ÉCHEC ') . $label . ($ok || $detail === '' ? '' : " — $detail") . PHP_EOL;
}

/** @return array{0: int, 1: string, 2: string[]} [statut, corps, en-têtes] */
function web(string $method, string $url, string $body = '', array $headers = []): array
{
    $ctx = stream_context_create(['http' => ['method' => $method, 'content' => $body, 'header' => implode("\r\n", $headers), 'ignore_errors' => true, 'timeout' => 15, 'follow_location' => 0]]);
    $raw = (string) file_get_contents($url, false, $ctx);
    return [(int) explode(' ', $http_response_header[0])[1], $raw, array_slice($http_response_header, 1)];
}

/**
 * Un appel à l'API, comme le ferait l'appli : JSON, origine du site, cookie de session éventuel.
 * @return array{0: int, 1: array, 2: ?string} [statut, réponse, jeton du cookie posé ('' : effacé, null : rien)]
 */
function api(string $action, ?array $payload = null, ?string $session = null, array $extraHeaders = []): array
{
    global $webPort, $origin;
    $method = $payload === null ? 'GET' : 'POST';
    $headers = $method === 'POST' ? ['Origin: ' . $origin, 'Content-Type: application/json'] : [];
    if ($session !== null) {
        $headers[] = "Cookie: gbh_session=$session";
    }
    [$status, $body, $hdrs] = web($method, "http://127.0.0.1:$webPort/api/account.php?action=$action", $payload === null ? '' : json_encode($payload), [...$headers, ...$extraHeaders]);
    $cookie = null;
    foreach ($hdrs as $h) {
        if (preg_match('/^Set-Cookie:\s*gbh_session=([^;]*)/i', $h, $m)) {
            // un cookie effacé : PHP lui donne la valeur « deleted » et une date passée
            $cookie = $m[1] === 'deleted' ? '' : urldecode($m[1]);
        }
    }
    return [$status, json_decode($body, true) ?? [], $cookie];
}

/** L'en-tête Set-Cookie de la session de la dernière connexion (pour ses attributs). */
function set_cookie_header(array $payload): string
{
    global $webPort, $origin;
    [, , $hdrs] = web('POST', "http://127.0.0.1:$webPort/api/account.php?action=login", json_encode($payload), ['Origin: ' . $origin, 'Content-Type: application/json']);
    foreach ($hdrs as $h) {
        if (stripos($h, 'Set-Cookie: gbh_session=') === 0) {
            return $h;
        }
    }
    return '';
}

function register(string $email, string $password = 'mot de passe solide', string $name = 'Peter Parker', array $extra = []): array
{
    return api('register', $extra + ['name' => $name, 'email' => $email, 'password' => $password, 'consent' => true, 'website' => '', 'elapsedMs' => 4000]);
}

function login(string $email, string $password): array
{
    return api('login', ['email' => $email, 'password' => $password]);
}

function inbox(): array
{
    global $tmp;
    $files = glob("$tmp/inbox/*.eml");
    sort($files);
    return array_map(fn ($f) => parse_mail((string) file_get_contents($f)), $files);
}

/** Attend qu'il y ait $count messages. */
function wait_inbox(int $count): array
{
    for ($i = 0; $i < 50 && count(inbox()) < $count; $i++) {
        usleep(100_000);
    }
    return inbox();
}

function parse_mail(string $raw): array
{
    [$head, $body] = explode("\r\n\r\n", $raw, 2) + [1 => ''];
    $head = preg_replace("/\r\n[ \t]+/", ' ', $head);
    $headers = [];
    foreach (explode("\r\n", $head) as $line) {
        [$k, $v] = explode(':', $line, 2) + [1 => ''];
        $headers[strtolower(trim($k))][] = trim($v);
    }
    if (strtolower($headers['content-transfer-encoding'][0] ?? '') === 'quoted-printable') {
        $body = quoted_printable_decode($body);
    }
    return ['headers' => $headers, 'body' => $body];
}

function header_of(array $mail, string $name): string
{
    return $mail['headers'][strtolower($name)][0] ?? '';
}

/** Le lien d'un e-mail du compte : [action, jeton], ou ['', ''] s'il n'y en a pas. */
function link_of(array $mail): array
{
    return preg_match('~/api/account-email\.php\?action=(confirm|reset)&t=([A-Za-z0-9_-]{43})~', $mail['body'], $m) ? [$m[1], $m[2]] : ['', ''];
}

/** Une page d'un lien d'e-mail. @return array{0: int, 1: string} */
function link_page(string $action, string $token, ?array $form = null): array
{
    global $webPort;
    $url = "http://127.0.0.1:$webPort/api/account-email.php?" . http_build_query(['action' => $action, 't' => $token]);
    [$status, $body] = $form === null
        ? web('GET', $url)
        : web('POST', $url, http_build_query($form), ['Content-Type: application/x-www-form-urlencoded']);
    return [$status, $body];
}

function db(): PDO
{
    global $tmp;
    return new PDO("sqlite:$tmp/private/data/signups.sqlite", null, null, [PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
}

function admin(string ...$args): string
{
    global $tmp;
    return (string) shell_exec(implode(' ', array_map('escapeshellarg', [PHP_BINARY, "$tmp/private/bin/accounts.php", ...$args])) . ' 2>&1');
}

// ── Espace fermé, requêtes refusées ─────────────────────────────────────────

echo "Espace fermé, requêtes refusées\n";

[$status, $json] = api('me');
check('sans bloc « account » : 503', $status === 503 && ($json['ok'] ?? true) === false, "$status " . json_encode($json));
write_config();
[$status] = api('me');
check('non connecté : 401', $status === 401, (string) $status);
[$status] = api('inconnue');
check('action inconnue : 404', $status === 404, (string) $status);
[$status] = api('register');
check('GET sur une action POST : 405', $status === 405, (string) $status);
[$status] = web('POST', "http://127.0.0.1:$webPort/api/account.php?action=login", '{}', ['Origin: https://pirate.example', 'Content-Type: application/json']);
check('autre origine : 403', $status === 403, (string) $status);
[$status] = web('POST', "http://127.0.0.1:$webPort/api/account.php?action=login", 'email=a', ['Origin: ' . $origin, 'Content-Type: application/x-www-form-urlencoded']);
check('pas du JSON : 415', $status === 415, (string) $status);

// ── Création du compte ──────────────────────────────────────────────────────

echo "Création du compte\n";

[$status, $json] = api('register', ['name' => 'x', 'email' => 'pas-une-adresse', 'password' => 'court', 'website' => '', 'elapsedMs' => 4000]);
check('champs à corriger : 422 avec les erreurs', $status === 422 && array_keys($json['errors'] ?? []) === ['name', 'email', 'password', 'consent'], "$status " . json_encode($json));
[$status, $json] = register('peter@example.com', extra: ['elapsedMs' => 200]);
check('envoi trop rapide : 422', $status === 422 && str_contains($json['message'] ?? '', 'trop rapide'), "$status " . json_encode($json));
[$status, $json] = register('robot@example.com', extra: ['website' => 'http://spam']);
check('champ piège : faux succès, rien de créé', $status === 200 && (int) db()->query("SELECT COUNT(*) FROM accounts")->fetchColumn() === 0, (string) $status);

[$status, $json] = register('Peter@Example.com');
check('création : 200, confirmation demandée', $status === 200 && $json === ['ok' => true, 'verification' => true], "$status " . json_encode($json));
$mails = wait_inbox(1);
$mail = $mails[0] ?? ['headers' => [], 'body' => ''];
check('un e-mail à l’adresse, en minuscules', header_of($mail, 'x-sink-rcpt') === 'peter@example.com', header_of($mail, 'x-sink-rcpt'));
check('sujet de confirmation', str_contains(mb_decode_mimeheader(header_of($mail, 'subject')), 'Confirmez votre adresse'), header_of($mail, 'subject'));
[$linkAction, $verifyToken] = link_of($mail);
check('lien de confirmation', $linkAction === 'confirm', $mail['body']);
$row = db()->query("SELECT * FROM accounts WHERE email = 'peter@example.com'")->fetch();
check('mot de passe haché (jamais en clair)', is_array($row) && str_starts_with($row['password_hash'], '$') && !str_contains($row['password_hash'], 'solide'), json_encode($row));
check('jeton gardé par son empreinte seulement', (int) db()->query("SELECT COUNT(*) FROM account_tokens WHERE token_hash = '" . hash('sha256', $verifyToken) . "'")->fetchColumn() === 1);

[$status, $json] = login('peter@example.com', 'mot de passe solide');
check('connexion avant confirmation : 403 unverified', $status === 403 && ($json['code'] ?? '') === 'unverified', "$status " . json_encode($json));

// ── Confirmation par le lien ────────────────────────────────────────────────

echo "Confirmation par le lien\n";

[$status, $html] = link_page('confirm', $verifyToken);
check('le lien ouvre une page avec un bouton', $status === 200 && str_contains($html, 'Confirmer mon adresse') && str_contains($html, 'peter@example.com'), (string) $status);
[$status] = link_page('confirm', $verifyToken);
check('ouvrir la page ne confirme rien (antivirus de messagerie)', $status === 200 && db()->query("SELECT verified_at FROM accounts")->fetchColumn() === null);
[$status, $html] = link_page('confirm', $verifyToken, []);
check('le bouton confirme l’adresse', $status === 200 && str_contains($html, 'Adresse confirmée') && db()->query("SELECT verified_at FROM accounts")->fetchColumn() !== null, (string) $status);
check('lien vers l’appli', str_contains($html, 'href="https://www.gameboxheroes.fr/marvel-champions-table/"'));
[$status, $html] = link_page('confirm', $verifyToken, []);
check('un lien déjà utilisé : 410', $status === 410 && str_contains($html, 'Lien expiré'), (string) $status);
[$status] = link_page('confirm', str_repeat('A', 43));
check('un jeton faux : 410', $status === 410, (string) $status);

// ── Connexion, session ──────────────────────────────────────────────────────

echo "Connexion, session\n";

[$status, $json] = login('peter@example.com', 'mauvais mot de passe');
check('mauvais mot de passe : 401', $status === 401 && $json['message'] === 'Adresse ou mot de passe incorrect.', "$status " . json_encode($json));
[$status, $json] = login('inconnu@example.com', 'mot de passe solide');
check('adresse inconnue : même réponse', $status === 401 && $json['message'] === 'Adresse ou mot de passe incorrect.', "$status " . json_encode($json));
[$status, $json, $session] = login('PETER@example.com', 'mot de passe solide');
check('connexion : 200 et le compte', $status === 200 && ($json['account']['email'] ?? '') === 'peter@example.com' && $json['account']['verified'] === true, "$status " . json_encode($json));
check('le compte envoyé n’a pas le hachage', !array_key_exists('password_hash', $json['account'] ?? []) && array_keys($json['account']) === ['id', 'email', 'name', 'verified', 'createdAt'], json_encode($json));
check('cookie de session posé', is_string($session) && strlen($session) === 43, (string) $session);
$cookieHeader = set_cookie_header(['email' => 'peter@example.com', 'password' => 'mot de passe solide']);
check('cookie HttpOnly, SameSite=Lax, réservé à /api/', stripos($cookieHeader, 'HttpOnly') !== false && stripos($cookieHeader, 'SameSite=Lax') !== false && stripos($cookieHeader, 'path=/api/') !== false, $cookieHeader);
check('session gardée par son empreinte seulement', (int) db()->query("SELECT COUNT(*) FROM account_sessions WHERE token_hash = '" . hash('sha256', $session) . "'")->fetchColumn() === 1);
[$status, $json] = api('me', null, $session);
check('me : le compte connecté', $status === 200 && ($json['account']['name'] ?? '') === 'Peter Parker', "$status " . json_encode($json));
[$status] = api('me', null, str_repeat('A', 43));
check('me avec un faux jeton : 401', $status === 401, (string) $status);

// ── Adresse déjà prise ──────────────────────────────────────────────────────

echo "Adresse déjà prise\n";

$before = count(inbox());
[$status, $json] = register('peter@example.com', 'un autre mot de passe', 'Imposteur');
check('même réponse qu’une création', $status === 200 && $json === ['ok' => true, 'verification' => true], "$status " . json_encode($json));
$mails = wait_inbox($before + 1);
$mail = $mails[$before] ?? ['headers' => [], 'body' => ''];
check('le propriétaire est prévenu, avec un lien de nouveau mot de passe', str_contains(mb_decode_mimeheader(header_of($mail, 'subject')), 'déjà un compte') && link_of($mail)[0] === 'reset', header_of($mail, 'subject'));
check('le compte n’a pas changé', db()->query("SELECT name FROM accounts WHERE email = 'peter@example.com'")->fetchColumn() === 'Peter Parker');

// un compte pas encore confirmé, recréé : il prend le dernier mot de passe
register('tony@example.com', 'premier mot de passe', 'Tony Stark');
register('tony@example.com', 'second mot de passe', 'Tony Stark');
$mails = wait_inbox($before + 3);
[, $tonyToken] = link_of($mails[count($mails) - 1] ?? ['body' => '']);
link_page('confirm', $tonyToken, []);
[$status] = login('tony@example.com', 'premier mot de passe');
[$status2] = login('tony@example.com', 'second mot de passe');
check('compte non confirmé recréé : le dernier mot de passe vaut', $status === 401 && $status2 === 200, "$status / $status2");
[, $firstToken] = link_of($mails[count($mails) - 2] ?? ['body' => '']);
[$status] = link_page('confirm', $firstToken);
check('le lien d’avant ne vaut plus rien', $status === 410, (string) $status);

// ── Mot de passe oublié ─────────────────────────────────────────────────────

echo "Mot de passe oublié\n";

$before = count(inbox());
[$status, $json] = api('forgot', ['email' => 'personne@example.com']);
usleep(500_000);
check('adresse inconnue : 200, aucun e-mail', $status === 200 && count(inbox()) === $before, "$status " . count(inbox()));
[$status] = api('forgot', ['email' => 'peter@example.com']);
$mails = wait_inbox($before + 1);
$mail = $mails[$before] ?? ['headers' => [], 'body' => ''];
[$linkAction, $resetToken] = link_of($mail);
check('adresse connue : un e-mail avec le lien', $status === 200 && $linkAction === 'reset', $mail['body']);
[$status, $html] = link_page('reset', $resetToken);
check('le lien ouvre le formulaire', $status === 200 && str_contains($html, 'autocomplete="new-password"') && str_contains($html, 'value="peter@example.com"'), (string) $status);
[$status, $html] = link_page('reset', $resetToken, ['password' => 'nouveau mot de passe', 'confirm' => 'autre chose']);
check('deux mots de passe différents : 422', $status === 422 && str_contains($html, 'pas les mêmes'), (string) $status);
[$status, $html] = link_page('reset', $resetToken, ['password' => 'court', 'confirm' => 'court']);
check('trop court : 422', $status === 422 && str_contains($html, 'au moins 10 caractères'), (string) $status);
[$status, $html] = link_page('reset', $resetToken, ['password' => 'nouveau mot de passe', 'confirm' => 'nouveau mot de passe']);
check('mot de passe changé', $status === 200 && str_contains($html, 'Mot de passe changé'), (string) $status);
[$status] = api('me', null, $session);
check('les sessions ouvertes sont fermées', $status === 401, (string) $status);
[$status] = login('peter@example.com', 'mot de passe solide');
[$status2, , $session] = login('peter@example.com', 'nouveau mot de passe');
check('l’ancien mot de passe ne vaut plus, le nouveau oui', $status === 401 && $status2 === 200, "$status / $status2");
[$status] = link_page('reset', $resetToken, ['password' => 'encore un autre', 'confirm' => 'encore un autre']);
check('le lien ne sert qu’une fois', $status === 410, (string) $status);

// ── Profil, mot de passe, déconnexion ───────────────────────────────────────

echo "Profil, mot de passe, déconnexion\n";

[$status, $json] = api('profile', ['name' => 'Spider-Man'], $session);
check('nom changé', $status === 200 && ($json['account']['name'] ?? '') === 'Spider-Man', "$status " . json_encode($json));
[$status, $json] = api('profile', ['name' => '<b>'], $session);
check('nom refusé : 422', $status === 422 && isset($json['errors']['name']), "$status " . json_encode($json));
[$status] = api('profile', ['name' => 'Sans session']);
check('sans session : 401', $status === 401, (string) $status);

[, , $other] = login('peter@example.com', 'nouveau mot de passe');
[$status, $json] = api('password', ['current' => 'faux', 'password' => 'troisième mot de passe'], $session);
check('mot de passe actuel faux : 422', $status === 422 && isset($json['errors']['current']), "$status " . json_encode($json));
[$status] = api('password', ['current' => 'nouveau mot de passe', 'password' => 'troisième mot de passe'], $session);
check('mot de passe changé', $status === 200, (string) $status);
[$status] = api('me', null, $session);
[$status2] = api('me', null, $other);
check('cette session reste, les autres sont fermées', $status === 200 && $status2 === 401, "$status / $status2");

[$status, , $cleared] = api('logout', [], $session);
check('déconnexion : cookie effacé', $status === 200 && $cleared === '', var_export($cleared, true));
[$status] = api('me', null, $session);
check('après la déconnexion : 401', $status === 401, (string) $status);

// ── Trop d'échecs de connexion ──────────────────────────────────────────────

echo "Trop d'échecs de connexion\n";

for ($i = 0; $i < 10; $i++) {
    login('tony@example.com', "essai $i");
}
[$status] = login('tony@example.com', 'second mot de passe');
check('10 échecs : même le bon mot de passe attend (429)', $status === 429, (string) $status);
[$status] = login('peter@example.com', 'troisième mot de passe');
check('les autres adresses ne sont pas bloquées', $status === 200, (string) $status);

// ── Suppression du compte ───────────────────────────────────────────────────

echo "Suppression du compte\n";

[, , $session] = login('peter@example.com', 'troisième mot de passe');
[$status, $json] = api('delete', ['password' => 'faux'], $session);
check('mot de passe faux : 422, rien d’effacé', $status === 422 && (int) db()->query("SELECT COUNT(*) FROM accounts WHERE email = 'peter@example.com'")->fetchColumn() === 1, (string) $status);
[$status, , $cleared] = api('delete', ['password' => 'troisième mot de passe'], $session);
check('compte effacé, cookie effacé', $status === 200 && $cleared === '', (string) $status);
$left = db()->query("SELECT (SELECT COUNT(*) FROM accounts WHERE email = 'peter@example.com') + (SELECT COUNT(*) FROM account_sessions s LEFT JOIN accounts a ON a.id = s.account_id WHERE a.id IS NULL) + (SELECT COUNT(*) FROM account_tokens t LEFT JOIN accounts a ON a.id = t.account_id WHERE a.id IS NULL)")->fetchColumn();
check('ni compte, ni session, ni lien qui reste', (int) $left === 0, (string) $left);
[$status] = api('me', null, $session);
check('la session ne vaut plus rien', $status === 401, (string) $status);

// ── Administration ──────────────────────────────────────────────────────────

echo "Administration\n";

$list = admin('liste');
check('liste : les comptes', str_contains($list, 'tony@example.com') && str_contains($list, '1 compte'), $list);
check('compte', str_contains(admin('compte'), '1 compte, dont 1 confirmé'), admin('compte'));
check('supprimer', str_contains(admin('supprimer', 'tony@example.com'), 'Compte supprimé') && (int) db()->query('SELECT COUNT(*) FROM accounts')->fetchColumn() === 0);
check('adresse inconnue : message', str_contains(admin('supprimer', 'personne@example.com'), 'Aucun compte'));

// ── Limites : e-mails par adresse, demandes par connexion, e-mails fermés ───

echo "Limites\n";

write_config([], ['mail_quota' => ['max' => 1, 'window' => 3600]]);
$before = count(inbox());
register('bruce@example.com', 'mot de passe solide', 'Bruce Banner');
api('resend', ['email' => 'bruce@example.com']);
api('resend', ['email' => 'bruce@example.com']);
usleep(800_000);
check('au plus `mail_quota` e-mails à une même adresse', count(inbox()) === $before + 1, (string) (count(inbox()) - $before));

write_config(['mail' => ['from_email' => '', 'host' => 'smtp.exemple.fr']]);
[$status] = register('natasha@example.com');
check('e-mails non configurés : création fermée (503)', $status === 503, (string) $status);

write_config([], ['rate_limit' => ['max' => 1, 'window' => 3600]]);
[$status, , ] = api('forgot', ['email' => 'bruce@example.com']);
check('trop de demandes de la connexion : 429', $status === 429, (string) $status);

echo PHP_EOL . "$passed vérifications réussies, $failed en échec" . PHP_EOL;
if ($failed > 0) {
    echo '— journal du serveur web —' . PHP_EOL . @file_get_contents("$tmp/web.log");
}
exit($failed > 0 ? 1 : 0);
