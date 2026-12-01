<?php
/**
 * Espace connecté (comptes des joueurs) : un compte par adresse e-mail, avec un mot de passe et un nom affiché ;
 * l'adresse se confirme par un lien envoyé par e-mail ; la connexion ouvre une session, gardée dans un cookie ;
 * mot de passe oublié (un lien par e-mail), changement de mot de passe et de nom, suppression du compte.
 * Utilisé par public/api/account.php (l'API JSON de l'appli), public/api/account-email.php (les pages ouvertes
 * par les liens des e-mails) et bin/accounts.php (administration). Les tables sont dans la base de l'inscription
 * (lib.php) : accounts, account_sessions, account_tokens, et les données du joueur, que lit et écrit
 * private/player.php : player_decks, player_games, player_campaigns (effacées avec le compte).
 *
 * Sécurité :
 *  - les mots de passe sont hachés par password_hash (Argon2id si PHP l'a, sinon bcrypt), jamais gardés en clair ;
 *    un hachage d'un réglage plus ancien est refait à la connexion suivante ;
 *  - la session est un jeton aléatoire de 32 octets, dans un cookie HttpOnly, SameSite=Lax, Secure ; la base n'en
 *    garde que l'empreinte SHA-256 : une copie de la base ne permet d'ouvrir aucune session. Elle dure
 *    `session_days` jours depuis la dernière visite ;
 *  - les liens des e-mails portent un jeton à usage unique, lui aussi gardé par son empreinte, valable
 *    `verify_hours` heures (confirmation de l'adresse) ou `reset_minutes` minutes (mot de passe oublié) ; un
 *    nouveau lien annule le précédent du même genre ;
 *  - aucune réponse ne dit si une adresse a un compte : création, renvoi du lien, mot de passe oublié et échec de
 *    connexion répondent pareil ; la connexion vérifie un hachage factice quand l'adresse est inconnue, pour durer
 *    autant ;
 *  - un compte jamais confirmé ne se connecte pas (`require_verification`) ; recréé avant confirmation, il prend le
 *    nouveau mot de passe, pour que celui qui confirme l'adresse ne trouve pas celui d'un autre ;
 *  - anti-abus, dans la table rate_hits de l'inscription, sous des clés à part : les demandes par connexion
 *    (empreinte de l'IP, `rate_limit`), les échecs de connexion par adresse (`login_failures`), et les e-mails
 *    envoyés à une même adresse (`mail_quota`) ;
 *  - un compte jamais confirmé est effacé au bout de UNVERIFIED_DAYS jours ; sessions et liens expirés aussi.
 *
 * Réglages : bloc « account » de config.php (voir config.sample.php). Sans ce bloc, l'espace connecté est fermé.
 */
declare(strict_types=1);

namespace GameboxHero\Account;

use PDO;
use RuntimeException;
use function GameboxHero\Signup\{clean_text, config, domain_accepts_mail, ip_hash, mail_configured};

require_once __DIR__ . '/lib.php';

const BODY_MAX = 4096;          // octets : une demande légitime fait moins de 500 octets
const NAME_MIN = 2;
const NAME_MAX = 40;
const EMAIL_MAX = 254;
const PASSWORD_MAX = 200;       // caractères
const TOKEN_PATTERN = '/^[A-Za-z0-9_-]{43}$/'; // 32 octets en base64url, sans « = »
const UNVERIFIED_DAYS = 30;
/** Une session vue il y a plus d'une heure est prolongée (pas à chaque appel : moins d'écritures). */
const SESSION_TOUCH_SECONDS = 3600;

/** Les réglages par défaut du bloc « account » de config.php. */
const DEFAULTS = [
    'session_days' => 30,
    'cookie_name' => 'gbh_session',
    'cookie_path' => '/api/',
    'cookie_secure' => true,
    'require_verification' => true,
    'password_min' => 10,
    'verify_hours' => 48,
    'reset_minutes' => 60,
    'rate_limit' => ['max' => 30, 'window' => 3600],
    'login_failures' => ['max' => 10, 'window' => 3600],
    'mail_quota' => ['max' => 3, 'window' => 3600],
    'app_url' => '',
];

/* ---------------------------------------------------------------------------------------------------------- */
/* Réglages, base                                                                                             */
/* ---------------------------------------------------------------------------------------------------------- */

/** L'espace connecté est ouvert : config.php a un bloc « account ». */
function enabled(): bool
{
    return is_array(config()['account'] ?? null);
}

/** Les réglages du bloc « account », complétés par les valeurs par défaut ; app_url vaut site_url s'il est vide. */
function settings(): array
{
    $settings = array_replace(DEFAULTS, is_array(config()['account'] ?? null) ? config()['account'] : []);
    if ($settings['app_url'] === '') {
        $settings['app_url'] = (string) (config()['site_url'] ?? '');
    }
    return $settings;
}

/**
 * Les e-mails du compte peuvent partir : le bloc « mail » est rempli, et site_url (l'adresse des liens) aussi. Sans
 * eux, et si l'adresse doit être confirmée, la création de compte et les liens par e-mail sont fermés (503).
 */
function mail_ready(array $config): bool
{
    return mail_configured($config) && trim((string) ($config['site_url'] ?? '')) !== '';
}

/** La base de l'inscription, avec les tables des comptes. */
function db(): PDO
{
    static $migrated = false;
    $pdo = \GameboxHero\Signup\db();
    if (!$migrated) {
        migrate($pdo);
        $migrated = true;
    }
    return $pdo;
}

function migrate(PDO $pdo): void
{
    $pdo->exec(<<<'SQL'
        CREATE TABLE IF NOT EXISTS accounts (
            id            INTEGER PRIMARY KEY,
            email         TEXT NOT NULL UNIQUE,
            name          TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            verified_at   TEXT,
            created_at    TEXT NOT NULL,
            updated_at    TEXT NOT NULL,
            last_login_at TEXT
        );
        CREATE TABLE IF NOT EXISTS account_sessions (
            token_hash   TEXT    PRIMARY KEY,
            account_id   INTEGER NOT NULL REFERENCES accounts (id),
            created_at   INTEGER NOT NULL,
            last_seen_at INTEGER NOT NULL,
            expires_at   INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS account_sessions_account ON account_sessions (account_id);
        CREATE TABLE IF NOT EXISTS account_tokens (
            token_hash TEXT    PRIMARY KEY,
            account_id INTEGER NOT NULL REFERENCES accounts (id),
            purpose    TEXT    NOT NULL CHECK (purpose IN ('verify', 'reset')),
            created_at INTEGER NOT NULL,
            expires_at INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS account_tokens_account ON account_tokens (account_id, purpose);

        -- les données du joueur (private/player.php) : ses decks, ses parties finies, ses campagnes
        CREATE TABLE IF NOT EXISTS player_decks (
            account_id INTEGER NOT NULL REFERENCES accounts (id),
            deck_key   TEXT NOT NULL,
            label      TEXT NOT NULL,
            hero       TEXT NOT NULL,
            data       TEXT,
            saved_at   TEXT NOT NULL,
            deleted_at TEXT,
            PRIMARY KEY (account_id, deck_key)
        );
        CREATE TABLE IF NOT EXISTS player_games (
            account_id  INTEGER NOT NULL REFERENCES accounts (id),
            game_uid    TEXT    NOT NULL,
            hero        TEXT    NOT NULL,
            deck_key    TEXT    NOT NULL,
            deck_label  TEXT    NOT NULL,
            aspects     TEXT    NOT NULL,
            scenario    TEXT    NOT NULL,
            modulars    TEXT    NOT NULL,
            expert      INTEGER NOT NULL,
            result      TEXT    NOT NULL CHECK (result IN ('victory', 'defeat')),
            turns       INTEGER NOT NULL,
            finished_at TEXT    NOT NULL,
            PRIMARY KEY (account_id, game_uid)
        );
        CREATE TABLE IF NOT EXISTS player_campaigns (
            account_id  INTEGER NOT NULL REFERENCES accounts (id),
            campaign_id TEXT    NOT NULL,
            data        TEXT,
            updated_at  TEXT    NOT NULL,
            deleted_at  TEXT,
            PRIMARY KEY (account_id, campaign_id)
        );
        SQL);
}

function iso(int $time): string
{
    return gmdate('Y-m-d\TH:i:s\Z', $time);
}

/* ---------------------------------------------------------------------------------------------------------- */
/* Validation                                                                                                 */
/* ---------------------------------------------------------------------------------------------------------- */

/** @return array{0: string, 1: ?string} [adresse en minuscules, erreur] */
function validate_email(mixed $value, array $config): array
{
    $email = mb_strtolower(clean_text($value));
    if ($email === '') {
        return [$email, 'Indiquez votre adresse e-mail.'];
    }
    if (strlen($email) > EMAIL_MAX || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
        return [$email, "Cette adresse e-mail n'est pas valide."];
    }
    if (!empty($config['check_mx']) && !domain_accepts_mail(substr($email, strrpos($email, '@') + 1))) {
        return [$email, "Le domaine de cette adresse ne reçoit pas d'e-mails. Vérifiez l'orthographe."];
    }
    return [$email, null];
}

/** Le nom affiché : 2 à 40 caractères, sans lien ni balise. @return array{0: string, 1: ?string} */
function validate_name(mixed $value): array
{
    $name = clean_text($value);
    if (mb_strlen($name) < NAME_MIN) {
        return [$name, 'Indiquez un nom d’au moins ' . NAME_MIN . ' caractères.'];
    }
    if (mb_strlen($name) > NAME_MAX) {
        return [$name, 'Le nom ne doit pas dépasser ' . NAME_MAX . ' caractères.'];
    }
    if (preg_match('~(://|www\.|[<>{}\[\]])~i', $name)) {
        return [$name, 'Le nom contient des caractères non autorisés.'];
    }
    return [$name, null];
}

/** L'erreur d'un nouveau mot de passe, ou null : `password_min` à PASSWORD_MAX caractères. Les espaces comptent. */
function password_error(mixed $password, array $settings): ?string
{
    if (!is_string($password) || $password === '') {
        return 'Indiquez un mot de passe.';
    }
    if (!mb_check_encoding($password, 'UTF-8')) {
        return 'Le mot de passe contient des caractères non autorisés.';
    }
    $min = (int) $settings['password_min'];
    if (mb_strlen($password) < $min) {
        return "Le mot de passe doit faire au moins $min caractères.";
    }
    if (mb_strlen($password) > PASSWORD_MAX) {
        return 'Le mot de passe ne doit pas dépasser ' . PASSWORD_MAX . ' caractères.';
    }
    return null;
}

/**
 * Une demande de création de compte : nom, adresse, mot de passe et accord (conditions et données personnelles).
 * @return array{0: array{name: string, email: string, password: string}, 1: array<string, string>} [données, erreurs]
 */
function validate_registration(array $in, array $config, array $settings): array
{
    $errors = [];
    [$name, $error] = validate_name($in['name'] ?? null);
    if ($error !== null) {
        $errors['name'] = $error;
    }
    [$email, $error] = validate_email($in['email'] ?? null, $config);
    if ($error !== null) {
        $errors['email'] = $error;
    }
    $password = $in['password'] ?? null;
    $error = password_error($password, $settings);
    if ($error !== null) {
        $errors['password'] = $error;
    }
    if (($in['consent'] ?? false) !== true) {
        $errors['consent'] = 'Votre accord est nécessaire pour créer un compte.';
    }
    return [['name' => $name, 'email' => $email, 'password' => is_string($password) ? $password : ''], $errors];
}

/* ---------------------------------------------------------------------------------------------------------- */
/* Comptes                                                                                                    */
/* ---------------------------------------------------------------------------------------------------------- */

function hash_password(string $password): string
{
    return password_hash($password, defined('PASSWORD_ARGON2ID') ? PASSWORD_ARGON2ID : PASSWORD_DEFAULT);
}

function password_outdated(string $hash): bool
{
    return password_needs_rehash($hash, defined('PASSWORD_ARGON2ID') ? PASSWORD_ARGON2ID : PASSWORD_DEFAULT);
}

/** Un hachage sans mot de passe connu : vérifié quand l'adresse n'a pas de compte, la réponse prend le même temps. */
function dummy_hash(): string
{
    static $hash = null;
    return $hash ??= hash_password(bin2hex(random_bytes(16)));
}

function find_by_email(PDO $pdo, string $email): ?array
{
    $st = $pdo->prepare('SELECT * FROM accounts WHERE email = ?');
    $st->execute([mb_strtolower(trim($email))]);
    $row = $st->fetch();
    $st->closeCursor(); // voir db() dans lib.php : une écriture suit souvent
    return $row ?: null;
}

function find_by_id(PDO $pdo, int $id): ?array
{
    $st = $pdo->prepare('SELECT * FROM accounts WHERE id = ?');
    $st->execute([$id]);
    $row = $st->fetch();
    $st->closeCursor();
    return $row ?: null;
}

/** Ce que l'appli reçoit d'un compte (jamais le hachage du mot de passe). */
function public_account(array $account): array
{
    return [
        'id' => (int) $account['id'],
        'email' => $account['email'],
        'name' => $account['name'],
        'verified' => $account['verified_at'] !== null,
        'createdAt' => $account['created_at'],
    ];
}

/**
 * Crée le compte. L'insertion seule dit si l'adresse est nouvelle (deux demandes simultanées : un seul gagnant).
 * @return ?int l'identifiant du nouveau compte, ou null si l'adresse en a déjà un
 */
function create_account(PDO $pdo, array $data, bool $verified, int $now): ?int
{
    $st = $pdo->prepare(<<<'SQL'
        INSERT INTO accounts (email, name, password_hash, verified_at, created_at, updated_at)
        VALUES (:email, :name, :hash, :verified, :now, :now)
        ON CONFLICT (email) DO NOTHING
        SQL);
    $st->execute([
        'email' => $data['email'],
        'name' => $data['name'],
        'hash' => hash_password($data['password']),
        'verified' => $verified ? iso($now) : null,
        'now' => iso($now),
    ]);
    return $st->rowCount() === 1 ? (int) $pdo->lastInsertId() : null;
}

/** Un compte pas encore confirmé, recréé : il prend le nom et le mot de passe de la nouvelle demande. */
function replace_unverified(PDO $pdo, int $id, array $data, int $now): void
{
    $pdo->prepare('UPDATE accounts SET name = ?, password_hash = ?, updated_at = ? WHERE id = ? AND verified_at IS NULL')
        ->execute([$data['name'], hash_password($data['password']), iso($now), $id]);
}

function set_password(PDO $pdo, int $id, string $password, int $now): void
{
    $pdo->prepare('UPDATE accounts SET password_hash = ?, updated_at = ? WHERE id = ?')
        ->execute([hash_password($password), iso($now), $id]);
}

function set_name(PDO $pdo, int $id, string $name, int $now): void
{
    $pdo->prepare('UPDATE accounts SET name = ?, updated_at = ? WHERE id = ?')->execute([$name, iso($now), $id]);
}

/** L'adresse est confirmée (lien de confirmation, ou de mot de passe oublié : il prouve aussi l'accès à la boîte). */
function mark_verified(PDO $pdo, int $id, int $now): void
{
    $pdo->prepare('UPDATE accounts SET verified_at = ?, updated_at = ? WHERE id = ? AND verified_at IS NULL')
        ->execute([iso($now), iso($now), $id]);
}

/** Les tables des données d'un compte, effacées avec lui (clé account_id). */
const ACCOUNT_DATA_TABLES = ['player_games', 'player_decks', 'player_campaigns', 'account_tokens', 'account_sessions'];

/** Efface le compte et tout ce qui est à lui : sessions, liens, decks, parties, campagnes (droit à l'effacement). */
function delete_account(PDO $pdo, int $id): void
{
    $pdo->beginTransaction();
    foreach (ACCOUNT_DATA_TABLES as $table) {
        $pdo->prepare("DELETE FROM $table WHERE account_id = ?")->execute([$id]);
    }
    $pdo->prepare('DELETE FROM accounts WHERE id = ?')->execute([$id]);
    $pdo->commit();
}

/**
 * Vérifie l'adresse et le mot de passe. Une adresse inconnue fait vérifier un hachage factice (même durée).
 * Réussie, la connexion est notée, et un hachage d'un réglage plus ancien est refait.
 * @return ?array le compte, ou null
 */
function check_credentials(PDO $pdo, string $email, string $password, int $now): ?array
{
    $account = find_by_email($pdo, $email);
    $valid = password_verify($password, $account['password_hash'] ?? dummy_hash()) && $account !== null;
    if (!$valid) {
        return null;
    }
    if (password_outdated($account['password_hash'])) {
        set_password($pdo, (int) $account['id'], $password, $now);
    }
    $pdo->prepare('UPDATE accounts SET last_login_at = ? WHERE id = ?')->execute([iso($now), $account['id']]);
    return $account;
}

/* ---------------------------------------------------------------------------------------------------------- */
/* Liens des e-mails : jetons à usage unique                                                                  */
/* ---------------------------------------------------------------------------------------------------------- */

function new_token(): string
{
    return rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');
}

function is_token(mixed $value): bool
{
    return is_string($value) && preg_match(TOKEN_PATTERN, $value) === 1;
}

/** Un nouveau lien ('verify' ou 'reset') pour ce compte ; celui d'avant, du même genre, ne vaut plus rien. */
function issue_token(PDO $pdo, int $accountId, string $purpose, int $ttl, int $now): string
{
    $token = new_token();
    $pdo->beginTransaction();
    $pdo->prepare('DELETE FROM account_tokens WHERE account_id = ? AND purpose = ?')->execute([$accountId, $purpose]);
    $pdo->prepare('INSERT INTO account_tokens (token_hash, account_id, purpose, created_at, expires_at) VALUES (?, ?, ?, ?, ?)')
        ->execute([hash('sha256', $token), $accountId, $purpose, $now, $now + $ttl]);
    $pdo->commit();
    return $token;
}

/** Le compte d'un lien encore valable, sans l'utiliser (la page qui s'ouvre avant le bouton), ou null. */
function token_account(PDO $pdo, mixed $token, string $purpose, int $now): ?int
{
    if (!is_token($token)) {
        return null;
    }
    $st = $pdo->prepare('SELECT account_id FROM account_tokens WHERE token_hash = ? AND purpose = ? AND expires_at > ?');
    $st->execute([hash('sha256', $token), $purpose, $now]);
    $id = $st->fetchColumn();
    $st->closeCursor();
    return $id === false ? null : (int) $id;
}

/** Utilise le lien : il est effacé ; rend son compte s'il était valable, sinon null. Deux clics simultanés : un seul gagne. */
function consume_token(PDO $pdo, mixed $token, string $purpose, int $now): ?int
{
    $id = token_account($pdo, $token, $purpose, $now);
    if ($id === null) {
        return null;
    }
    $st = $pdo->prepare('DELETE FROM account_tokens WHERE token_hash = ? AND purpose = ?');
    $st->execute([hash('sha256', $token), $purpose]);
    return $st->rowCount() === 1 ? $id : null;
}

/* ---------------------------------------------------------------------------------------------------------- */
/* Sessions                                                                                                   */
/* ---------------------------------------------------------------------------------------------------------- */

/** Ouvre une session : rend le jeton à mettre dans le cookie. */
function open_session(PDO $pdo, int $accountId, array $settings, int $now): string
{
    $token = new_token();
    $pdo->prepare('INSERT INTO account_sessions (token_hash, account_id, created_at, last_seen_at, expires_at) VALUES (?, ?, ?, ?, ?)')
        ->execute([hash('sha256', $token), $accountId, $now, $now, $now + (int) $settings['session_days'] * 86400]);
    return $token;
}

/**
 * Le compte de la session de ce jeton (celui du cookie), ou null : jeton absent ou faux, session expirée ou
 * fermée, compte effacé. Une session vue il y a plus d'une heure est prolongée de `session_days` jours.
 */
function session_account(PDO $pdo, mixed $token, array $settings, int $now): ?array
{
    if (!is_token($token)) {
        return null;
    }
    $hash = hash('sha256', $token);
    $st = $pdo->prepare(<<<'SQL'
        SELECT a.*, s.last_seen_at AS session_seen, s.expires_at AS session_expires
        FROM account_sessions s JOIN accounts a ON a.id = s.account_id WHERE s.token_hash = ?
        SQL);
    $st->execute([$hash]);
    $row = $st->fetch();
    $st->closeCursor();
    if (!$row) {
        return null;
    }
    if ((int) $row['session_expires'] <= $now) {
        $pdo->prepare('DELETE FROM account_sessions WHERE token_hash = ?')->execute([$hash]);
        return null;
    }
    if ((int) $row['session_seen'] <= $now - SESSION_TOUCH_SECONDS) {
        $pdo->prepare('UPDATE account_sessions SET last_seen_at = ?, expires_at = ? WHERE token_hash = ?')
            ->execute([$now, $now + (int) $settings['session_days'] * 86400, $hash]);
    }
    unset($row['session_seen'], $row['session_expires']);
    return $row;
}

function close_session(PDO $pdo, mixed $token): void
{
    if (is_token($token)) {
        $pdo->prepare('DELETE FROM account_sessions WHERE token_hash = ?')->execute([hash('sha256', $token)]);
    }
}

/** Ferme toutes les sessions du compte, sauf celle de ce jeton (changement de mot de passe : les autres appareils). */
function close_sessions(PDO $pdo, int $accountId, mixed $exceptToken = null): void
{
    $keep = is_token($exceptToken) ? hash('sha256', $exceptToken) : '';
    $pdo->prepare('DELETE FROM account_sessions WHERE account_id = ? AND token_hash <> ?')->execute([$accountId, $keep]);
}

/** Efface les sessions et les liens expirés, et les comptes jamais confirmés depuis UNVERIFIED_DAYS jours. */
function purge(PDO $pdo, int $now): void
{
    $pdo->prepare('DELETE FROM account_sessions WHERE expires_at <= ?')->execute([$now]);
    $pdo->prepare('DELETE FROM account_tokens WHERE expires_at <= ?')->execute([$now]);
    $st = $pdo->prepare('SELECT id FROM accounts WHERE verified_at IS NULL AND created_at < ?');
    $st->execute([iso($now - UNVERIFIED_DAYS * 86400)]);
    $stale = $st->fetchAll(PDO::FETCH_COLUMN);
    foreach ($stale as $id) {
        delete_account($pdo, (int) $id);
    }
}

/* ---------------------------------------------------------------------------------------------------------- */
/* Anti-abus : la table rate_hits de l'inscription, sous des clés à part                                      */
/* ---------------------------------------------------------------------------------------------------------- */

/** La clé d'un compteur : l'empreinte salée de « genre:valeur » (ni IP ni adresse en clair). */
function rate_key(string $kind, string $value): string
{
    return ip_hash("account-$kind:$value", (string) config()['ip_salt']);
}

/** Le nombre de passages notés sous cette clé depuis `window` secondes. */
function hits(PDO $pdo, string $key, int $window, int $now): int
{
    $st = $pdo->prepare('SELECT COUNT(*) FROM rate_hits WHERE ip_hash = ? AND hit_at > ?');
    $st->execute([$key, $now - $window]);
    $count = (int) $st->fetchColumn();
    $st->closeCursor();
    return $count;
}

/**
 * Note un passage sous cette clé. Les passages plus vieux que la fenêtre de l'inscription (rate_limit de config.php)
 * sont effacés, comme le fait check_rate : les fenêtres des comptes ne doivent pas être plus longues qu'elle.
 */
function add_hit(PDO $pdo, string $key, int $now): void
{
    $window = (int) (config()['rate_limit']['window'] ?? 3600);
    $pdo->prepare('DELETE FROM rate_hits WHERE hit_at <= ?')->execute([$now - $window]);
    $pdo->prepare('INSERT INTO rate_hits (ip_hash, hit_at) VALUES (?, ?)')->execute([$key, $now]);
}

/**
 * Compte une demande de cette connexion ; rend 0 si elle passe, sinon les secondes à attendre (429).
 * @param array{max: int, window: int} $limit
 */
function take(PDO $pdo, string $key, array $limit, int $now): int
{
    $window = (int) $limit['window'];
    if (hits($pdo, $key, $window, $now) >= (int) $limit['max']) {
        $st = $pdo->prepare('SELECT MIN(hit_at) FROM rate_hits WHERE ip_hash = ? AND hit_at > ?');
        $st->execute([$key, $now - $window]);
        $first = (int) $st->fetchColumn();
        $st->closeCursor();
        return max(1, $first + $window - $now);
    }
    add_hit($pdo, $key, $now);
    return 0;
}

/* ---------------------------------------------------------------------------------------------------------- */
/* E-mails                                                                                                    */
/* ---------------------------------------------------------------------------------------------------------- */

/** Le lien d'un e-mail du compte : la page qui confirme l'adresse ('confirm') ou change le mot de passe ('reset'). */
function link_url(string $action, string $token): string
{
    $site = rtrim((string) (config()['site_url'] ?? ''), '/');
    if ($site === '') {
        throw new RuntimeException('site_url doit être renseigné dans config.php');
    }
    return $site . '/api/account-email.php?' . http_build_query(['action' => $action, 't' => $token]);
}

/**
 * Peut-on encore écrire à cette adresse ? Au plus `mail_quota` e-mails par adresse et par fenêtre, pour que le
 * formulaire ne serve pas à inonder une boîte. Note l'envoi s'il est permis.
 */
function mail_allowed(PDO $pdo, string $email, array $settings, int $now): bool
{
    return take($pdo, rate_key('mail', mb_strtolower($email)), $settings['mail_quota'], $now) === 0;
}

/** Envoie un e-mail texte à l'adresse du compte (mail.php, PHPMailer). Lève une exception si l'envoi échoue. */
function send_mail(array $account, string $subject, string $text): void
{
    require_once __DIR__ . '/mail.php';
    $mail = \GameboxHero\Signup\make_mailer(config()['mail'], false, 10);
    $mail->addAddress($account['email'], $account['name']);
    $mail->addCustomHeader('Auto-Submitted', 'auto-generated'); // pas de réponse automatique (absence, etc.)
    $mail->isHTML(false);
    $mail->Subject = $subject;
    $mail->Body = $text;
    $mail->send();
}

/** L'e-mail de confirmation de l'adresse, avec un nouveau lien. */
function send_verification(PDO $pdo, array $account, array $settings, int $now): void
{
    $hours = (int) $settings['verify_hours'];
    $link = link_url('confirm', issue_token($pdo, (int) $account['id'], 'verify', $hours * 3600, $now));
    send_mail($account, 'Confirmez votre adresse · Marvel Champions Table', implode("\n", [
        "Bonjour {$account['name']},",
        '',
        'Vous avez créé un compte sur Marvel Champions Table avec cette adresse. Pour la confirmer, ouvrez ce lien',
        "(valable $hours heures) :",
        '',
        $link,
        '',
        'Si vous n’êtes pas à l’origine de cette demande, ignorez ce message : sans confirmation, le compte ne',
        's’ouvre pas, et il est effacé au bout de ' . UNVERIFIED_DAYS . ' jours.',
        '',
        'Marvel Champions Table',
    ]));
}

/** L'e-mail « mot de passe oublié », avec un nouveau lien. */
function send_reset(PDO $pdo, array $account, array $settings, int $now): void
{
    $minutes = (int) $settings['reset_minutes'];
    $link = link_url('reset', issue_token($pdo, (int) $account['id'], 'reset', $minutes * 60, $now));
    send_mail($account, 'Nouveau mot de passe · Marvel Champions Table', implode("\n", [
        "Bonjour {$account['name']},",
        '',
        "Pour choisir un nouveau mot de passe, ouvrez ce lien (valable $minutes minutes) :",
        '',
        $link,
        '',
        'Si vous n’avez rien demandé, ignorez ce message : votre mot de passe ne change pas.',
        '',
        'Marvel Champions Table',
    ]));
}

/**
 * Quelqu'un a voulu créer un compte avec une adresse qui en a déjà un (confirmé) : on prévient son propriétaire,
 * avec un lien pour choisir un nouveau mot de passe s'il l'a oublié. La réponse de l'API, elle, ne change pas.
 */
function send_already_registered(PDO $pdo, array $account, array $settings, int $now): void
{
    $minutes = (int) $settings['reset_minutes'];
    $link = link_url('reset', issue_token($pdo, (int) $account['id'], 'reset', $minutes * 60, $now));
    send_mail($account, 'Vous avez déjà un compte · Marvel Champions Table', implode("\n", [
        "Bonjour {$account['name']},",
        '',
        'Quelqu’un, vous sans doute, a voulu créer un compte sur Marvel Champions Table avec cette adresse, qui en a',
        'déjà un. Connectez-vous avec votre mot de passe. Si vous l’avez oublié, choisissez-en un nouveau par ce lien',
        "(valable $minutes minutes) :",
        '',
        $link,
        '',
        'Si vous n’êtes pas à l’origine de cette demande, ignorez ce message : votre compte n’a pas changé.',
        '',
        'Marvel Champions Table',
    ]));
}
