<?php
/**
 * Les pages ouvertes par les liens des e-mails de l'espace connecté (private/account.php) :
 *
 *   GET  /api/account-email.php?action=confirm&t=JETON   confirmer l'adresse : une page, un bouton
 *   POST /api/account-email.php?action=confirm&t=JETON   confirme l'adresse
 *   GET  /api/account-email.php?action=reset&t=JETON     choisir un nouveau mot de passe : le formulaire
 *   POST /api/account-email.php?action=reset&t=JETON     { password, confirm } change le mot de passe, ferme toutes
 *                                                        les sessions et confirme l'adresse
 *
 * Le GET ne fait rien : les antivirus de messagerie ouvrent les liens des e-mails (comme pour la désinscription,
 * unsubscribe.php, dont ces pages reprennent l'allure). Le jeton, à usage unique, est le secret : pas d'autre
 * contrôle d'origine. Un lien expiré, déjà utilisé ou faux donne la même page.
 */
declare(strict_types=1);

use GameboxHero\Account;

$privateDir = $_SERVER['GAMEBOX_PRIVATE_DIR'] ?? getenv('GAMEBOX_PRIVATE_DIR') ?: '/home/prod/gamebox-private';

header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer'); // le jeton est dans l'adresse : il ne part pas vers un autre site
header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");

function page(int $status, string $title, string $body): never
{
    http_response_code($status);
    $title = htmlspecialchars($title);
    echo <<<HTML
        <!doctype html>
        <html lang="fr">
        <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="robots" content="noindex">
        <title>$title · Marvel Champions Table</title>
        <style>
          /* l'allure de la page de désinscription : le bleu nuit, le fond de comics en haut, une colonne de 580 px */
          html {
            background:
              linear-gradient(to right, #02153a, rgb(2 21 58 / 0) 12%, rgb(2 21 58 / 0) 88%, #02153a) center top / 960px 460px no-repeat,
              url('/mail/fond-entete.jpg') center top / 960px 460px no-repeat,
              #02153a;
          }
          body { margin: 0; padding: 42px 20px 64px; color: #fff; font: 16px/1.35 Arial, Helvetica, sans-serif; }
          main { max-width: 580px; margin: 0 auto; }
          p { margin: 0 0 12px; }
          .brand { text-transform: uppercase; margin: 0; }
          h1 { margin: 0 0 16px; font-size: 40px; line-height: 1.35; font-weight: 700; }
          form { margin-top: 24px; }
          label { display: block; margin: 0 0 6px; font-weight: 700; }
          input[type=password] {
            box-sizing: border-box; width: 100%; max-width: 380px; margin: 0 0 18px; padding: 12px 14px;
            border: 1px solid #6c7bb0; border-radius: 4px; background: #0b2254; color: #fff; font: 16px Arial, Helvetica, sans-serif;
          }
          .hint { color: #b9c3e6; font-size: 14px; }
          .error { padding: 12px 14px; border-left: 4px solid #d94040; background: rgb(217 64 64 / .15); }
          .back { margin-top: 22px; font-weight: 700; }
          /* le bouton rouge des mails */
          button {
            padding: 20px 24px; border: 0; border-radius: 4px; background: #d94040; color: #fff;
            font: 700 19px/1.35 Arial, Helvetica, sans-serif; cursor: pointer; transition: background-color 150ms ease;
          }
          button:hover { background: #c53434; }
          button:focus-visible, a:focus-visible, input:focus-visible { outline: 3px solid #ffd54f; outline-offset: 2px; }
          a { color: inherit; }
          .hidden { display: none; }
          @media (max-width: 620px) {
            body { padding-top: 32px; }
            h1 { font-size: 32px; }
          }
        </style>
        </head>
        <body>
        <main>
        <p class="brand">Marvel Champions Table</p>
        <h1>$title</h1>
        $body
        </main>
        </body>
        </html>
        HTML;
    exit;
}

/** Le lien de retour vers l'appli (account.app_url, sinon site_url). */
function back_link(): string
{
    $url = htmlspecialchars(Account\settings()['app_url'] ?: '/');
    return "<p class=\"back\"><a href=\"$url\">Ouvrir Marvel Champions Table</a></p>";
}

/** La page d'un lien expiré, déjà utilisé ou faux. */
function expired(string $action): never
{
    $hint = $action === 'confirm'
        ? 'Si votre adresse est déjà confirmée, connectez-vous. Sinon, demandez un nouveau lien depuis l’appli, au moment de vous connecter.'
        : 'Demandez un nouveau lien depuis l’appli (« Mot de passe oublié »). Le dernier lien reçu est le seul valable.';
    page(410, 'Lien expiré', '<p>Ce lien a expiré, a déjà servi, ou est incomplet. ' . htmlspecialchars($hint) . '</p>' . back_link());
}

/** Le formulaire du nouveau mot de passe, avec une erreur éventuelle. */
function reset_form(array $account, string $query, array $settings, string $error = ''): never
{
    $email = htmlspecialchars($account['email']);
    $min = (int) $settings['password_min'];
    $action = htmlspecialchars('?' . $query);
    $errorHtml = $error === '' ? '' : '<p class="error" role="alert">' . htmlspecialchars($error) . '</p>';
    page($error === '' ? 200 : 422, 'Nouveau mot de passe', "<p>Pour le compte <strong>$email</strong>.</p>$errorHtml"
        . "<form method=\"post\" action=\"$action\">"
        // l'adresse, invisible, pour que le gestionnaire de mots de passe range le nouveau au bon compte
        . "<input class=\"hidden\" type=\"text\" name=\"username\" value=\"$email\" autocomplete=\"username\" readonly tabindex=\"-1\" aria-hidden=\"true\">"
        . "<label for=\"password\">Nouveau mot de passe</label>"
        . "<input id=\"password\" type=\"password\" name=\"password\" autocomplete=\"new-password\" minlength=\"$min\" maxlength=\"" . Account\PASSWORD_MAX . '" required>'
        . '<label for="confirm">Le même, encore une fois</label>'
        . '<input id="confirm" type="password" name="confirm" autocomplete="new-password" required>'
        . "<p class=\"hint\">Au moins $min caractères. Vos autres appareils seront déconnectés.</p>"
        . '<button type="submit">Changer le mot de passe</button></form>');
}

try {
    $method = $_SERVER['REQUEST_METHOD'] ?? '';
    if ($method !== 'GET' && $method !== 'POST') {
        header('Allow: GET, POST');
        page(405, 'Méthode non autorisée', '');
    }
    $action = $_GET['action'] ?? '';
    $token = $_GET['t'] ?? '';
    if (!in_array($action, ['confirm', 'reset'], true)) {
        page(404, 'Page introuvable', '<p>Ce lien est incomplet. Copiez-le en entier depuis le message reçu.</p>');
    }

    if (!is_file($privateDir . '/account.php')) {
        throw new RuntimeException("account.php introuvable dans $privateDir (vérifier GAMEBOX_PRIVATE_DIR)");
    }
    require $privateDir . '/account.php';
    if (!Account\enabled()) {
        page(503, 'Service fermé', '<p>L’espace connecté n’est pas ouvert pour le moment.</p>');
    }
    $settings = Account\settings();
    $pdo = Account\db();
    $now = time();
    $purpose = $action === 'confirm' ? 'verify' : 'reset';
    $id = Account\token_account($pdo, $token, $purpose, $now);
    $account = $id === null ? null : Account\find_by_id($pdo, $id);
    if ($account === null) {
        expired($action);
    }
    $query = http_build_query(['action' => $action, 't' => $token]);

    if ($action === 'confirm') {
        if ($method === 'GET') {
            $email = htmlspecialchars($account['email']);
            $formAction = htmlspecialchars('?' . $query);
            page(200, 'Confirmer votre adresse', "<p>Confirmez l’adresse <strong>$email</strong> de votre compte Marvel Champions Table.</p>"
                . "<form method=\"post\" action=\"$formAction\"><button type=\"submit\">Confirmer mon adresse</button></form>");
        }
        if (Account\consume_token($pdo, $token, 'verify', $now) === null) {
            expired($action);
        }
        Account\mark_verified($pdo, $id, $now);
        page(200, 'Adresse confirmée', '<p>Votre compte est prêt : connectez-vous dans l’appli avec votre adresse et votre mot de passe.</p>' . back_link());
    }

    // nouveau mot de passe
    if ($method === 'GET') {
        reset_form($account, $query, $settings);
    }
    $password = $_POST['password'] ?? null;
    if (!is_string($password) || !is_string($_POST['confirm'] ?? null) || $password !== $_POST['confirm']) {
        reset_form($account, $query, $settings, 'Les deux mots de passe ne sont pas les mêmes.');
    }
    $error = Account\password_error($password, $settings);
    if ($error !== null) {
        reset_form($account, $query, $settings, $error);
    }
    if (Account\consume_token($pdo, $token, 'reset', $now) === null) {
        expired($action);
    }
    Account\set_password($pdo, $id, $password, $now);
    Account\mark_verified($pdo, $id, $now); // le lien prouve l'accès à la boîte
    Account\close_sessions($pdo, $id); // partout : celui qui connaissait l'ancien mot de passe est déconnecté
    page(200, 'Mot de passe changé', '<p>Connectez-vous dans l’appli avec votre nouveau mot de passe. Vos autres appareils ont été déconnectés.</p>' . back_link());
} catch (Throwable $e) {
    error_log('[gamebox-account] ' . $e::class . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    page(500, 'Service indisponible', '<p>La demande n’a pas pu aboutir. Réessayez dans quelques minutes.</p>');
}
