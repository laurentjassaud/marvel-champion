#!/usr/bin/env php
<?php
/**
 * Gestion des comptes de l'espace connecté en ligne de commande (sur le VPS, en SSH).
 *
 *   php bin/accounts.php liste                       comptes : adresse, nom, confirmé, création, dernière connexion
 *   php bin/accounts.php compte                      nombre de comptes, confirmés, sessions ouvertes
 *   php bin/accounts.php confirmer adresse@exemple.fr    confirme l'adresse à la main (e-mail perdu)
 *   php bin/accounts.php deconnecter adresse@exemple.fr  ferme toutes ses sessions
 *   php bin/accounts.php supprimer adresse@exemple.fr    efface le compte et ses sessions (RGPD)
 *
 * À lancer avec l'utilisateur qui possède la base, par exemple :
 *   sudo -u www-data php bin/accounts.php liste
 */
declare(strict_types=1);

use GameboxHero\Account;

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require dirname(__DIR__) . '/account.php';

function out(string $line = ''): void
{
    fwrite(STDOUT, $line . PHP_EOL);
}

function fail(string $message, int $code = 1): never
{
    fwrite(STDERR, $message . PHP_EOL);
    exit($code);
}

/** Le compte de l'adresse donnée en paramètre, ou l'arrêt avec un message. */
function account_of(PDO $pdo, ?string $email): array
{
    if ($email === null || $email === '') {
        fail('Indiquez l’adresse du compte.');
    }
    return Account\find_by_email($pdo, $email) ?? fail("Aucun compte pour $email.");
}

$args = array_slice($argv, 1);
$command = array_shift($args) ?? 'aide';

try {
    $pdo = Account\db();
    $now = time();

    switch ($command) {
        case 'liste':
            $rows = $pdo->query('SELECT email, name, verified_at, created_at, last_login_at FROM accounts ORDER BY created_at')->fetchAll();
            foreach ($rows as $r) {
                out(sprintf('%-40s %-24s %-9s créé %s  connexion %s', $r['email'], $r['name'], $r['verified_at'] ? 'confirmé' : 'à confirmer',
                    substr($r['created_at'], 0, 10), $r['last_login_at'] ? substr($r['last_login_at'], 0, 10) : 'jamais'));
            }
            out(count($rows) . ' compte' . (count($rows) > 1 ? 's' : ''));
            break;

        case 'compte':
            $total = (int) $pdo->query('SELECT COUNT(*) FROM accounts')->fetchColumn();
            $verified = (int) $pdo->query('SELECT COUNT(*) FROM accounts WHERE verified_at IS NOT NULL')->fetchColumn();
            $st = $pdo->prepare('SELECT COUNT(*) FROM account_sessions WHERE expires_at > ?');
            $st->execute([$now]);
            $sessions = (int) $st->fetchColumn();
            $plural = fn (int $n, string $word) => "$n $word" . ($n > 1 ? 's' : '');
            out($plural($total, 'compte') . ', dont ' . $plural($verified, 'confirmé') . ' ; ' . $plural($sessions, 'session') . ' ouverte' . ($sessions > 1 ? 's' : ''));
            break;

        case 'confirmer':
            $account = account_of($pdo, $args[0] ?? null);
            Account\mark_verified($pdo, (int) $account['id'], $now);
            out("Adresse confirmée : {$account['email']}");
            break;

        case 'deconnecter':
            $account = account_of($pdo, $args[0] ?? null);
            Account\close_sessions($pdo, (int) $account['id']);
            out("Sessions fermées : {$account['email']}");
            break;

        case 'supprimer':
            $account = account_of($pdo, $args[0] ?? null);
            Account\delete_account($pdo, (int) $account['id']);
            out("Compte supprimé : {$account['email']}");
            break;

        case 'aide':
        case 'help':
        case '--help':
            out('Usage : php bin/accounts.php liste | compte | confirmer ADRESSE | deconnecter ADRESSE | supprimer ADRESSE');
            break;

        default:
            fail("Commande inconnue : $command (php bin/accounts.php aide)");
    }
} catch (Throwable $e) {
    fail('Erreur : ' . $e->getMessage());
}
