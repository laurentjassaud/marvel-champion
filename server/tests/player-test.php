<?php
/**
 * Test de bout en bout des données du joueur connecté (private/player.php, par l'API account.php) : decks gardés sur
 * le compte, parties finies, statistiques, campagnes synchronisées, séparation entre comptes, effacement avec le compte. Comptes
 * sans confirmation d'adresse (require_verification false) : pas besoin de serveur SMTP.
 *
 *   php server/tests/player-test.php
 */
declare(strict_types=1);

$root = dirname(__DIR__);
$webPort = 22000 + random_int(0, 999);
$origin = 'https://gameboxheroes.fr';

$tmp = sys_get_temp_dir() . '/gbh-player-test-' . bin2hex(random_bytes(4));
mkdir("$tmp/private", 0777, true);
foreach (['lib.php', 'mail.php', 'account.php', 'player.php'] as $f) {
    copy("$root/private/$f", "$tmp/private/$f");
}
file_put_contents("$tmp/private/config.php", '<?php return ' . var_export([
    'db_path' => "$tmp/private/data/signups.sqlite",
    'allowed_origins' => [$origin],
    'ip_salt' => 'sel-de-test',
    'rate_limit' => ['max' => 100, 'window' => 3600],
    'min_elapsed_ms' => 1500,
    'check_mx' => false,
    'site_url' => "http://127.0.0.1:$webPort",
    'account' => ['cookie_secure' => false, 'require_verification' => false, 'rate_limit' => ['max' => 1000, 'window' => 3600]],
], true) . ';');

$server = proc_open([PHP_BINARY, '-d', 'opcache.enable=0', '-S', "127.0.0.1:$webPort", '-t', "$root/public"], [1 => ['file', '/dev/null', 'w'], 2 => ['file', "$tmp/web.log", 'w']], $pipes, null, ['GAMEBOX_PRIVATE_DIR' => "$tmp/private"] + getenv());
register_shutdown_function(function () use ($server, $tmp) {
    proc_terminate($server);
    exec('rm -rf ' . escapeshellarg($tmp));
});
for ($i = 0; $i < 50 && !@fsockopen('127.0.0.1', $webPort); $i++) {
    usleep(100_000);
}

$passed = 0;
$failed = 0;
function check(string $label, bool $ok, string $detail = ''): void
{
    global $passed, $failed;
    $ok ? $passed++ : $failed++;
    echo ($ok ? '  ok    ' : '  ÉCHEC ') . $label . ($ok || $detail === '' ? '' : " — $detail") . PHP_EOL;
}

/** @return array{0: int, 1: array, 2: ?string} [statut, réponse, jeton du cookie posé] */
function api(string $action, ?array $payload = null, ?string $session = null, ?string $rawBody = null): array
{
    global $webPort, $origin;
    $method = $payload === null && $rawBody === null ? 'GET' : 'POST';
    $headers = $method === 'POST' ? ['Origin: ' . $origin, 'Content-Type: application/json'] : [];
    if ($session !== null) {
        $headers[] = "Cookie: gbh_session=$session";
    }
    $ctx = stream_context_create(['http' => ['method' => $method, 'header' => implode("\r\n", $headers),
        'content' => $rawBody ?? ($payload === null ? '' : json_encode($payload)), 'ignore_errors' => true, 'timeout' => 15]]);
    $body = (string) file_get_contents("http://127.0.0.1:$webPort/api/account.php?action=$action", false, $ctx);
    $cookie = null;
    foreach (array_slice($http_response_header, 1) as $h) {
        if (preg_match('/^Set-Cookie:\s*gbh_session=([^;]*)/i', $h, $m)) {
            $cookie = $m[1];
        }
    }
    return [(int) explode(' ', $http_response_header[0])[1], json_decode($body, true) ?? [], $cookie];
}

/** Crée un compte (sans confirmation) et s'y connecte ; rend le jeton de session. */
function account(string $email): string
{
    api('register', ['name' => 'Joueur', 'email' => $email, 'password' => 'mot de passe solide', 'consent' => true, 'website' => '', 'elapsedMs' => 4000]);
    [, , $session] = api('login', ['email' => $email, 'password' => 'mot de passe solide']);
    return (string) $session;
}

function db(): PDO
{
    global $tmp;
    return new PDO("sqlite:$tmp/private/data/signups.sqlite", null, null, [PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
}

function deck(string $key, string $savedAt, string $label = 'Mon deck', array $extra = []): array
{
    return $extra + ['key' => $key, 'label' => $label, 'hero' => 'spider_man', 'deckList' => [['core-001', 1], ['core-002', 3]],
        'importedDefinitions' => [['id' => 'cdb-12345', 'code' => '12345', 'name' => 'Carte lue', 'type' => 'ally']], 'savedAt' => $savedAt];
}

$game = fn (string $uid, array $extra = []) => $extra + ['uid' => $uid, 'hero' => 'spider_man', 'deckKey' => 'precon:spider_man',
    'deckLabel' => 'précon Justice', 'aspects' => ['justice'], 'scenario' => 'rhino', 'modulars' => ['bomb_scare'], 'expert' => false,
    'result' => 'victory', 'turns' => 7];

// ── Sans session ────────────────────────────────────────────────────────────

echo "Sans session\n";
[$status] = api('decks');
check('decks sans session : 401', $status === 401, (string) $status);
[$status] = api('deck-save', ['deck' => deck('a', '2026-11-30T10:00:00.000Z')]);
check('deck-save sans session : 401', $status === 401, (string) $status);
[$status] = api('stats');
check('stats sans session : 401', $status === 401, (string) $status);

$peter = account('peter@example.com');
check('compte de test connecté', strlen($peter) === 43, $peter);

// ── Decks ───────────────────────────────────────────────────────────────────

echo "Decks\n";
[$status, $json] = api('decks', null, $peter);
check('aucun deck', $status === 200 && $json === ['ok' => true, 'decks' => [], 'deleted' => []], json_encode($json));
[$status, $json] = api('deck-save', ['deck' => deck('marvelcdb:deck:1:spider_man', '2026-11-30T10:00:00.000Z')], $peter);
check('deck gardé', $status === 200 && ($json['status'] ?? '') === 'saved', "$status " . json_encode($json));
[, $json] = api('decks', null, $peter);
check('rendu tel quel, fiches comprises', ($json['decks'][0] ?? null) === deck('marvelcdb:deck:1:spider_man', '2026-11-30T10:00:00.000Z'), json_encode($json));
[, $json] = api('deck-save', ['deck' => deck('marvelcdb:deck:1:spider_man', '2026-11-30T09:00:00.000Z', 'Plus ancien')], $peter);
[, $list] = api('decks', null, $peter);
check('une version plus ancienne ne remplace pas', ($json['status'] ?? '') === 'older' && $list['decks'][0]['label'] === 'Mon deck', json_encode($json));
api('deck-save', ['deck' => deck('marvelcdb:deck:1:spider_man', '2026-11-30T11:00:00.000Z', 'Renommé')], $peter);
[, $list] = api('decks', null, $peter);
check('une version plus récente remplace', $list['decks'][0]['label'] === 'Renommé' && count($list['decks']) === 1, json_encode($list));
[$status] = api('deck-save', ['deck' => deck('x', '2026-11-30T11:00:00.000Z', extra: ['deckList' => [['core-001', 0]]])], $peter);
check('deck illisible : 422', $status === 422, (string) $status);
[$status] = api('deck-save', ['deck' => deck('x', 'hier')], $peter);
check('heure illisible : 422', $status === 422, (string) $status);
$huge = json_encode(['deck' => deck('gros', '2026-11-30T11:00:00.000Z', extra: ['importedDefinitions' => array_fill(0, 900, ['id' => 'cdb-1', 'text' => str_repeat('x', 400)])])]);
[$status] = api('deck-save', null, $peter, $huge);
check('plus de 256 Ko : 413', $status === 413, (string) $status);

[$status] = api('deck-delete', ['key' => 'marvelcdb:deck:1:spider_man', 'deletedAt' => '2026-11-30T12:00:00.000Z'], $peter);
[, $list] = api('decks', null, $peter);
check('deck supprimé : une trace reste pour les autres appareils', $status === 200 && $list['decks'] === []
    && $list['deleted'] === [['key' => 'marvelcdb:deck:1:spider_man', 'deletedAt' => '2026-11-30T12:00:00.000Z']], json_encode($list));
[, $json] = api('deck-save', ['deck' => deck('marvelcdb:deck:1:spider_man', '2026-11-30T11:30:00.000Z')], $peter);
check('gardé avant la suppression : ne revient pas', ($json['status'] ?? '') === 'older', json_encode($json));
[, $json] = api('deck-save', ['deck' => deck('marvelcdb:deck:1:spider_man', '2026-11-30T13:00:00.000Z', 'Revenu')], $peter);
[, $list] = api('decks', null, $peter);
check('gardé de nouveau après : revient', ($json['status'] ?? '') === 'saved' && ($list['decks'][0]['label'] ?? '') === 'Revenu' && $list['deleted'] === [], json_encode($list));

// ── Parties ─────────────────────────────────────────────────────────────────

echo "Parties\n";
[$status] = api('game', $game('partie-0001'), $peter);
check('partie gardée', $status === 200, (string) $status);
api('game', $game('partie-0002', ['result' => 'defeat']), $peter);
api('game', $game('partie-0003', ['scenario' => 'klaw', 'modulars' => ['masters_of_evil'], 'expert' => true]), $peter);
api('game', $game('partie-0004', ['deckKey' => 'marvelcdb:deck:1:spider_man', 'deckLabel' => 'Revenu', 'aspects' => ['aggression', 'justice'], 'result' => 'defeat']), $peter);
api('game', $game('partie-0005', ['hero' => 'iron_man', 'deckKey' => 'precon:iron_man', 'deckLabel' => 'précon Agressivité', 'aspects' => ['aggression']]), $peter);
[$status] = api('game', $game('partie-0002', ['result' => 'victory']), $peter);
check('la même partie, finie de nouveau : son dernier résultat', $status === 200 && (int) db()->query("SELECT COUNT(*) FROM player_games WHERE game_uid = 'partie-0002' AND result = 'victory'")->fetchColumn() === 1);
api('game', $game('partie-0006', ['result' => 'defeat']), $peter);
[$status] = api('game-cancel', ['uid' => 'partie-0006'], $peter);
check('« Annuler » la retire', $status === 200 && (int) db()->query("SELECT COUNT(*) FROM player_games WHERE game_uid = 'partie-0006'")->fetchColumn() === 0);
foreach ([['result' => 'nul'], ['aspects' => ['magie']], ['turns' => 0], ['uid' => 'court'], ['scenario' => 'Rhino !'], ['expert' => 'non']] as $bad) {
    [$status] = api('game', $game('partie-0099', $bad), $peter);
    check('partie illisible (' . json_encode($bad, JSON_UNESCAPED_UNICODE) . ') : 422', $status === 422, (string) $status);
}

// ── Statistiques ────────────────────────────────────────────────────────────

echo "Statistiques\n";
[$status, $stats] = api('stats', null, $peter);
check('totaux : 5 parties, 4 victoires', $status === 200 && $stats['totals'] === ['played' => 5, 'wins' => 4], json_encode($stats['totals'] ?? null));
$decks = array_column($stats['decks'], null, 'key');
check('par deck : précon de Spider-Man, 3 parties, 3 victoires', ($decks['precon:spider_man']['played'] ?? 0) === 3 && $decks['precon:spider_man']['wins'] === 3
    && $decks['precon:spider_man']['aspects'] === ['justice'] && $decks['precon:spider_man']['label'] === 'précon Justice', json_encode($decks['precon:spider_man'] ?? null));
check('par deck, ses adversaires (et leurs parties en expert)', ($decks['precon:spider_man']['opponents'] ?? null) === [
        ['scenario' => 'rhino', 'played' => 2, 'wins' => 2, 'expertPlayed' => 0, 'expertWins' => 0],
        ['scenario' => 'klaw', 'played' => 1, 'wins' => 1, 'expertPlayed' => 1, 'expertWins' => 1]],
    json_encode($decks['precon:spider_man']['opponents'] ?? null));
check('deck perso : son nom, deux affinités', ($decks['marvelcdb:deck:1:spider_man']['label'] ?? '') === 'Revenu'
    && $decks['marvelcdb:deck:1:spider_man']['aspects'] === ['aggression', 'justice'] && $decks['marvelcdb:deck:1:spider_man']['wins'] === 0);
check('trois decks joués', count($stats['decks']) === 3, json_encode(array_column($stats['decks'], 'key')));
$opponents = array_column($stats['opponents'], null, 'scenario');
check('par adversaire : Rhino, 4 parties, 3 victoires', ($opponents['rhino']['played'] ?? 0) === 4 && $opponents['rhino']['wins'] === 3, json_encode($opponents['rhino'] ?? null));
$byAspects = array_column(array_map(fn ($row) => ['key' => implode('+', $row['aspects'])] + $row, $opponents['rhino']['byAspects'] ?? []), null, 'key');
check('Rhino, par affinité du deck joué', ($byAspects['justice']['played'] ?? 0) === 2 && ($byAspects['aggression+justice']['wins'] ?? -1) === 0
    && ($byAspects['aggression']['played'] ?? 0) === 1, json_encode($byAspects));
check('le plus joué en tête', $stats['opponents'][0]['scenario'] === 'rhino');

// ── Parties d'un navigateur, ajoutées au compte ─────────────────────────────

echo "Parties d'un navigateur, ajoutées au compte\n";
$mj = account('mj@example.com');
[$status] = api('games-import', ['games' => [$game('local-0001')]]);
check('sans session : 401', $status === 401, (string) $status);
api('game', $game('local-0003', ['result' => 'victory']), $mj);
[$status, $json] = api('games-import', ['games' => [
    $game('local-0001', ['finishedAt' => '2026-01-02T03:04:05.678Z']),
    $game('local-0002', ['result' => 'defeat', 'finishedAt' => '2099-01-01T00:00:00.000Z']),
    $game('local-0003', ['result' => 'defeat', 'finishedAt' => '2026-01-03T00:00:00.000Z']),
    $game('local-0004'),
    $game('local-0005', ['turns' => 0]),
]], $mj);
check('ajoutées : 3 nouvelles, 1 illisible sautée', $status === 200 && $json === ['ok' => true, 'added' => 3, 'invalid' => 1, 'full' => 0], "$status " . json_encode($json));
$times = db()->query("SELECT game_uid, finished_at, result FROM player_games WHERE game_uid LIKE 'local-%' ORDER BY game_uid")->fetchAll(PDO::FETCH_UNIQUE);
check('l’heure de leur fin est gardée', ($times['local-0001']['finished_at'] ?? '') === '2026-01-02T03:04:05Z', json_encode($times));
check('une heure dans le futur devient maintenant', strcmp($times['local-0002']['finished_at'] ?? '9', gmdate('Y-m-d\TH:i:s\Z', time() + 5)) <= 0
    && strcmp($times['local-0002']['finished_at'], '2026-12-01') > 0, json_encode($times['local-0002'] ?? null));
check('déjà sur le compte : celle du compte reste', ($times['local-0003']['result'] ?? '') === 'victory', json_encode($times['local-0003'] ?? null));
[, $json] = api('games-import', ['games' => [$game('local-0001'), $game('local-0002')]], $mj);
check('envoyées de nouveau : rien n’est ajouté', ($json['added'] ?? -1) === 0 && count($times) === 4, json_encode($json));
[, $stats] = api('stats', null, $mj);
check('comptées dans les statistiques du compte', ($stats['totals'] ?? null) === ['played' => 4, 'wins' => 3], json_encode($stats['totals'] ?? null));
foreach ([[], ['games' => []], ['games' => 'non'], ['games' => ['a' => $game('local-0009')]], ['games' => array_fill(0, 201, $game('local-0009'))]] as $bad) {
    [$status] = api('games-import', $bad, $mj);
    check('envoi illisible (' . (isset($bad['games']) && is_array($bad['games']) ? count($bad['games']) . ' parties' : json_encode($bad)) . ') : 422', $status === 422, (string) $status);
}
[$status] = api('delete', ['password' => 'mot de passe solide'], $mj);
$left = db()->query("SELECT COUNT(*) FROM player_games WHERE game_uid LIKE 'local-%'")->fetchColumn();
check('compte effacé : ses parties ajoutées avec lui', $status === 200 && (int) $left === 0, "$status, reste $left");

// ── Campagnes ───────────────────────────────────────────────────────────────

echo "Campagnes\n";
$campaign = fn (string $updatedAt, array $extra = []) => $extra + ['id' => 'campagne-0001', 'campaign' => 'rise_of_red_skull', 'hero' => 'spider_man',
    'deckKey' => 'precon:spider_man', 'deckLabel' => 'précon Justice', 'expert' => false, 'startedAt' => '2026-11-30T10:00:00.000Z',
    'abandonedAt' => null, 'updatedAt' => $updatedAt,
    'games' => [['uid' => 'partie-c-001', 'scenario' => 'crossbones', 'result' => 'victory', 'finishedAt' => '2026-11-30T10:30:00.000Z',
        'choice' => 'rrs-158', 'weapons' => ['rrs-072', 'rrs-074']]]];
[$status, $json] = api('campaigns', null, $peter);
check('aucune campagne', $status === 200 && $json === ['ok' => true, 'campaigns' => [], 'deleted' => []], json_encode($json));
[$status, $json] = api('campaign-save', ['campaign' => $campaign('2026-11-30T10:30:00.000Z')], $peter);
check('campagne gardée', $status === 200 && ($json['status'] ?? '') === 'saved', "$status " . json_encode($json));
[, $json] = api('campaigns', null, $peter);
check('rendue telle quelle, ses parties et leur registre compris', ($json['campaigns'][0] ?? null) === $campaign('2026-11-30T10:30:00.000Z'), json_encode($json));
[, $json] = api('campaign-save', ['campaign' => $campaign('2026-11-30T10:00:00.000Z', ['games' => []])], $peter);
check('une version plus ancienne ne remplace pas', ($json['status'] ?? '') === 'older', json_encode($json));
$twoGames = $campaign('2026-11-30T11:00:00.000Z', ['games' => [...$campaign('x')['games'],
    ['uid' => 'partie-c-002', 'scenario' => 'absorbing_man', 'result' => 'defeat', 'finishedAt' => '2026-11-30T11:00:00.000Z',
        'usedUpgrades' => ['rrs-158']]]]);
api('campaign-save', ['campaign' => $twoGames], $peter);
[, $json] = api('campaigns', null, $peter);
check('une version plus récente remplace', count($json['campaigns'][0]['games'] ?? []) === 2, json_encode($json));
// Zola et la campagne experte (dans l'ordre où le serveur range les champs)
$zolaGame = ['uid' => 'partie-c-003', 'scenario' => 'zola', 'result' => 'victory', 'finishedAt' => '2026-11-30T11:30:00.000Z',
    'obligation' => 'rrs-165', 'prisoners' => ['471e5531-48c9-4b6c-8417-7158b81f4287'], 'minions' => 2, 'heroHitPoints' => 10, 'damage' => 4,
    'hydraPrison' => true];
api('campaign-save', ['campaign' => $campaign('2026-11-30T11:30:00.000Z', ['games' => [...$twoGames['games'], $zolaGame]])], $peter);
[, $json] = api('campaigns', null, $peter);
check('Zola et l’expert : sbires, Prison d’Hydra, prisonniers, PV et obligation gardés', ($json['campaigns'][0]['games'][2] ?? null) === $zolaGame, json_encode($json));
foreach ([['id' => 'court'], ['hero' => 'Spider-Man'], ['expert' => 'non'], ['abandonedAt' => 'hier'],
    ['games' => [['uid' => 'partie-c-003', 'scenario' => 'zola', 'result' => 'victory', 'finishedAt' => '2026-11-30T11:00:00.000Z', 'hydraPrison' => 'oui']]],
    ['games' => [['uid' => 'partie-c-003', 'scenario' => 'zola', 'result' => 'victory', 'finishedAt' => '2026-11-30T11:00:00.000Z', 'damage' => -1]]],
    ['games' => [['uid' => 'partie-c-003', 'scenario' => 'zola', 'result' => 'victory', 'finishedAt' => '2026-11-30T11:00:00.000Z', 'obligation' => 'Loi Martiale']]],
    ['games' => [['uid' => 'partie-c-003', 'scenario' => 'zola', 'result' => 'nul', 'finishedAt' => '2026-11-30T11:00:00.000Z']]],
    ['games' => [['uid' => 'partie-c-003', 'scenario' => 'absorbing_man', 'result' => 'victory', 'finishedAt' => '2026-11-30T11:00:00.000Z', 'delay' => -1]]],
    ['games' => [['uid' => 'partie-c-003', 'scenario' => 'crossbones', 'result' => 'victory', 'finishedAt' => '2026-11-30T11:00:00.000Z', 'weapons' => 'rrs-072']]]] as $bad) {
    [$status] = api('campaign-save', ['campaign' => $campaign('2026-11-30T12:00:00.000Z', $bad)], $peter);
    check('campagne illisible (' . json_encode($bad, JSON_UNESCAPED_UNICODE) . ') : 422', $status === 422, (string) $status);
}
[$status] = api('campaign-delete', ['id' => 'campagne-0001', 'deletedAt' => '2026-11-30T12:00:00.000Z'], $peter);
[, $json] = api('campaigns', null, $peter);
check('effacée : une trace reste pour les autres appareils', $status === 200 && $json['campaigns'] === []
    && $json['deleted'] === [['id' => 'campagne-0001', 'deletedAt' => '2026-11-30T12:00:00.000Z']], json_encode($json));
[, $json] = api('campaign-save', ['campaign' => $twoGames], $peter);
check('changée avant l’effacement : ne revient pas', ($json['status'] ?? '') === 'older', json_encode($json));
api('campaign-save', ['campaign' => $campaign('2026-11-30T13:00:00.000Z', ['id' => 'campagne-0002'])], $peter);

// ── Séparation entre comptes, effacement ────────────────────────────────────

echo "Séparation entre comptes, effacement\n";
$tony = account('tony@example.com');
[, $json] = api('stats', null, $tony);
check('un autre compte ne voit rien', ($json['totals'] ?? null) === ['played' => 0, 'wins' => 0] && $json['decks'] === [], json_encode($json));
[, $json] = api('decks', null, $tony);
check('ni les decks', ($json['decks'] ?? null) === [], json_encode($json));
[, $json] = api('campaigns', null, $tony);
check('ni les campagnes', ($json['campaigns'] ?? null) === [], json_encode($json));
api('game-cancel', ['uid' => 'partie-0001'], $tony);
check('ni annuler sa partie', (int) db()->query("SELECT COUNT(*) FROM player_games WHERE game_uid = 'partie-0001'")->fetchColumn() === 1);

[$status] = api('delete', ['password' => 'mot de passe solide'], $peter);
$left = db()->query("SELECT (SELECT COUNT(*) FROM player_decks) + (SELECT COUNT(*) FROM player_games) + (SELECT COUNT(*) FROM player_campaigns)")->fetchColumn();
check('compte effacé : decks, parties et campagnes avec lui', $status === 200 && (int) $left === 0, "$status, reste $left");

echo PHP_EOL . "$passed vérifications réussies, $failed en échec" . PHP_EOL;
if ($failed > 0) {
    echo '— journal du serveur web —' . PHP_EOL . @file_get_contents("$tmp/web.log");
}
exit($failed > 0 ? 1 : 0);
