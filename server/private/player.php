<?php
/**
 * Les données d'un joueur connecté (espace connecté, private/account.php) : ses decks, ses parties finies et ses
 * campagnes. Tables player_decks, player_games et player_campaigns (créées par account.php, effacées avec le compte).
 * Utilisé par public/api/account.php (actions decks, deck-save, deck-delete, game, game-cancel, games-import, stats,
 * campaigns, campaign-save, campaign-delete).
 *
 *  - Decks : ceux de « Mes decks » de l'appli, gardés tels quels ({key, label, hero, deckList, importedDefinitions,
 *    savedAt}) ; le plus récent l'emporte (savedAt, l'heure du navigateur qui l'a gardé). Un deck supprimé laisse une
 *    trace (deleted_at), pour qu'un autre appareil le supprime aussi au lieu de le renvoyer.
 *  - Parties : une ligne par partie finie (victoire, ou défaite : héros battu, manigance achevée), reconnue par
 *    l'identifiant que l'appli lui donne (game_uid) : la même partie finie deux fois garde son dernier résultat, et
 *    « Annuler » sur la fenêtre de fin la retire. Elle garde le héros, le deck (sa clé, son nom, son affinité), le
 *    scénario, les sets modulaires, la difficulté et le nombre de tours. Les parties jouées sans compte dans un
 *    navigateur s'y ajoutent si le joueur le demande, avec l'heure de leur fin (import_games).
 *  - Statistiques : calculées à la demande, par deck (parties, victoires, par adversaire) et par adversaire
 *    (parties, victoires, par affinité du deck joué).
 *  - Campagnes : celles de la fenêtre « Campagnes » de l'appli, qui les garde d'abord dans le navigateur (elles se
 *    jouent sans compte, src/stores/campaigns.js) ; connecté, elles se retrouvent ici, sur tous ses appareils. Gardées
 *    telles quelles ({id, campaign, hero, deckKey, deckLabel, expert, startedAt, abandonedAt, games, updatedAt}) ;
 *    la plus récente l'emporte (updatedAt) ; une campagne effacée laisse une trace (deleted_at), comme un deck.
 */
declare(strict_types=1);

namespace GameboxHero\Player;

use PDO;
use function GameboxHero\Signup\clean_text;

require_once __DIR__ . '/account.php';

const DECK_BODY_MAX = 262_144;  // octets : un deck lu sur MarvelCDB, avec les fiches de ses cartes, fait 10 à 60 Ko
const DECKS_MAX = 200;
const CAMPAIGNS_MAX = 200;
const CAMPAIGN_BODY_MAX = 131_072; // octets : une campagne de 500 parties fait moins de 80 Ko
const CAMPAIGN_GAMES_MAX = 500;
const GAMES_MAX = 20_000;
/** Les parties finies sans compte qu'un navigateur ajoute au compte : au plus 200 par envoi (l'appli en envoie 100). */
const GAMES_IMPORT_MAX = 200;
const GAMES_IMPORT_BODY_MAX = 262_144; // octets : une partie fait 250 à 700 octets
const KEY_MAX = 200;
const LABEL_MAX = 120;
/** Héros, scénario, set modulaire : les identifiants de la table (« spider_man », « bomb_scare »). */
const ID_PATTERN = '/^[a-z0-9][a-z0-9_-]{0,59}$/';
/** L'identifiant d'une partie, donné par l'appli. */
const UID_PATTERN = '/^[A-Za-z0-9_-]{8,64}$/';
/** Une heure de l'appli (Date.toISOString : « 2026-11-30T12:34:56.789Z »). */
const TIME_PATTERN = '/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$/';
/** Les affinités d'un deck (les cartes ni du héros, ni basiques). */
const ASPECTS = ['aggression', 'justice', 'leadership', 'protection', 'pool'];

function is_id(mixed $value): bool
{
    return is_string($value) && preg_match(ID_PATTERN, $value) === 1;
}

function is_time(mixed $value): bool
{
    return is_string($value) && preg_match(TIME_PATTERN, $value) === 1;
}

/** Un texte d'une ligne (clé ou nom de deck), nettoyé ; '' s'il est vide, trop long ou pas une chaîne. */
function clean_line(mixed $value, int $max): string
{
    $text = clean_text($value);
    return $text !== '' && mb_strlen($text) <= $max ? $text : '';
}

/** Une liste de cartes : [identifiant de carte, exemplaires][], 1 à 400 lignes. */
function is_deck_list(mixed $list): bool
{
    if (!is_array($list) || !array_is_list($list) || count($list) === 0 || count($list) > 400) {
        return false;
    }
    foreach ($list as $entry) {
        if (!is_array($entry) || count($entry) !== 2 || !is_string($entry[0] ?? null) || $entry[0] === '' || strlen($entry[0]) > 80
            || !is_int($entry[1] ?? null) || $entry[1] < 1 || $entry[1] > 99) {
            return false;
        }
    }
    return true;
}

/* ---------------------------------------------------------------------------------------------------------- */
/* Decks                                                                                                      */
/* ---------------------------------------------------------------------------------------------------------- */

/**
 * Un deck envoyé par l'appli. Les fiches des cartes lues sur MarvelCDB (importedDefinitions) sont gardées telles
 * quelles (l'appli les relit), en liste d'objets.
 * @return array{0: ?array, 1: ?string} [deck, erreur]
 */
function validate_deck(mixed $deck): array
{
    if (!is_array($deck)) {
        return [null, 'Deck illisible.'];
    }
    $key = clean_line($deck['key'] ?? null, KEY_MAX);
    $label = clean_line($deck['label'] ?? null, LABEL_MAX);
    $definitions = $deck['importedDefinitions'] ?? [];
    if ($key === '' || $label === '' || !is_id($deck['hero'] ?? null) || !is_deck_list($deck['deckList'] ?? null)
        || !is_time($deck['savedAt'] ?? null) || !is_array($definitions) || !array_is_list($definitions) || count($definitions) > 1000) {
        return [null, 'Deck illisible.'];
    }
    foreach ($definitions as $definition) {
        if (!is_array($definition) || array_is_list($definition) || !is_string($definition['id'] ?? null)) {
            return [null, 'Deck illisible.'];
        }
    }
    return [['key' => $key, 'label' => $label, 'hero' => $deck['hero'], 'deckList' => $deck['deckList'],
        'importedDefinitions' => $definitions, 'savedAt' => $deck['savedAt']], null];
}

/**
 * Les decks du joueur, et les clés des decks qu'il a supprimés (pour les retirer de ses autres appareils).
 * @return array{decks: array[], deleted: array{key: string, deletedAt: string}[]}
 */
function list_decks(PDO $pdo, int $accountId): array
{
    $st = $pdo->prepare('SELECT * FROM player_decks WHERE account_id = ? ORDER BY saved_at DESC');
    $st->execute([$accountId]);
    $decks = [];
    $deleted = [];
    foreach ($st->fetchAll() as $row) {
        if ($row['deleted_at'] !== null) {
            $deleted[] = ['key' => $row['deck_key'], 'deletedAt' => $row['deleted_at']];
            continue;
        }
        $data = json_decode((string) $row['data'], true) ?? [];
        $decks[] = ['key' => $row['deck_key'], 'label' => $row['label'], 'hero' => $row['hero'], 'deckList' => $data['deckList'] ?? [],
            'importedDefinitions' => $data['importedDefinitions'] ?? [], 'savedAt' => $row['saved_at']];
    }
    return ['decks' => $decks, 'deleted' => $deleted];
}

/**
 * Garde le deck. Rend 'saved' ; 'older' si le compte a une version plus récente de ce deck (ou l'a supprimé
 * après) : rien ne change ; 'full' s'il a déjà DECKS_MAX decks.
 */
function save_deck(PDO $pdo, int $accountId, array $deck): string
{
    $st = $pdo->prepare('SELECT saved_at, deleted_at FROM player_decks WHERE account_id = ? AND deck_key = ?');
    $st->execute([$accountId, $deck['key']]);
    $existing = $st->fetch();
    $st->closeCursor();
    if ($existing && strcmp($existing['deleted_at'] ?? $existing['saved_at'], $deck['savedAt']) > 0) {
        return 'older';
    }
    if (!$existing || $existing['deleted_at'] !== null) {
        $st = $pdo->prepare('SELECT COUNT(*) FROM player_decks WHERE account_id = ? AND deleted_at IS NULL');
        $st->execute([$accountId]);
        $count = (int) $st->fetchColumn();
        $st->closeCursor();
        if ($count >= DECKS_MAX) {
            return 'full';
        }
    }
    $data = json_encode(['deckList' => $deck['deckList'], 'importedDefinitions' => $deck['importedDefinitions']], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    $pdo->prepare(<<<'SQL'
        INSERT INTO player_decks (account_id, deck_key, label, hero, data, saved_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?, NULL)
        ON CONFLICT (account_id, deck_key) DO UPDATE SET label = excluded.label, hero = excluded.hero, data = excluded.data,
            saved_at = excluded.saved_at, deleted_at = NULL
        SQL)->execute([$accountId, $deck['key'], $deck['label'], $deck['hero'], $data, $deck['savedAt']]);
    return 'saved';
}

/** Supprime le deck (à l'heure du navigateur, `deletedAt`) ; une trace reste, sans ses cartes. */
function delete_deck(PDO $pdo, int $accountId, string $key, string $deletedAt): void
{
    $pdo->prepare(<<<'SQL'
        INSERT INTO player_decks (account_id, deck_key, label, hero, data, saved_at, deleted_at) VALUES (?, ?, '', '', NULL, ?, ?)
        ON CONFLICT (account_id, deck_key) DO UPDATE SET label = '', hero = '', data = NULL,
            deleted_at = MAX(COALESCE(player_decks.deleted_at, ''), excluded.deleted_at)
        SQL)->execute([$accountId, $key, $deletedAt, $deletedAt]);
}

/* ---------------------------------------------------------------------------------------------------------- */
/* Parties                                                                                                    */
/* ---------------------------------------------------------------------------------------------------------- */

/**
 * Une partie finie envoyée par l'appli : {uid, hero, deckKey, deckLabel, aspects, scenario, modulars, expert,
 * result: 'victory' | 'defeat', turns}.
 * @return array{0: ?array, 1: ?string} [partie, erreur]
 */
function validate_game(mixed $in): array
{
    if (!is_array($in)) {
        return [null, 'Partie illisible.'];
    }
    $deckKey = clean_line($in['deckKey'] ?? null, KEY_MAX);
    $deckLabel = clean_line($in['deckLabel'] ?? null, LABEL_MAX);
    $aspects = $in['aspects'] ?? [];
    $modulars = $in['modulars'] ?? [];
    $turns = $in['turns'] ?? null;
    $valid = is_string($in['uid'] ?? null) && preg_match(UID_PATTERN, $in['uid']) === 1
        && is_id($in['hero'] ?? null) && is_id($in['scenario'] ?? null) && $deckKey !== '' && $deckLabel !== ''
        && is_array($aspects) && array_is_list($aspects) && count($aspects) <= count(ASPECTS)
        && count(array_diff($aspects, ASPECTS)) === 0 && count(array_unique($aspects)) === count($aspects)
        && is_array($modulars) && array_is_list($modulars) && count($modulars) <= 6 && count(array_filter($modulars, __NAMESPACE__ . '\is_id')) === count($modulars)
        && is_bool($in['expert'] ?? null) && in_array($in['result'] ?? null, ['victory', 'defeat'], true)
        && is_int($turns) && $turns >= 1 && $turns <= 9999;
    if (!$valid) {
        return [null, 'Partie illisible.'];
    }
    sort($aspects);
    return [[
        'uid' => $in['uid'], 'hero' => $in['hero'], 'deckKey' => $deckKey, 'deckLabel' => $deckLabel, 'aspects' => implode(',', $aspects),
        'scenario' => $in['scenario'], 'modulars' => implode(',', $modulars), 'expert' => $in['expert'] ? 1 : 0, 'result' => $in['result'],
        'turns' => $turns,
    ], null];
}

/** Garde la partie finie (la même partie, déjà gardée, prend ce résultat) ; 'saved', ou 'full' au-delà de GAMES_MAX. */
function record_game(PDO $pdo, int $accountId, array $game, int $now): string
{
    $st = $pdo->prepare('SELECT (SELECT COUNT(*) FROM player_games WHERE account_id = ?), (SELECT COUNT(*) FROM player_games WHERE account_id = ? AND game_uid = ?)');
    $st->execute([$accountId, $accountId, $game['uid']]);
    [$count, $known] = array_map('intval', $st->fetch(PDO::FETCH_NUM));
    $st->closeCursor();
    if (!$known && $count >= GAMES_MAX) {
        return 'full';
    }
    $pdo->prepare(<<<'SQL'
        INSERT INTO player_games (account_id, game_uid, hero, deck_key, deck_label, aspects, scenario, modulars, expert, result, turns, finished_at)
        VALUES (:account, :uid, :hero, :deckKey, :deckLabel, :aspects, :scenario, :modulars, :expert, :result, :turns, :now)
        ON CONFLICT (account_id, game_uid) DO UPDATE SET hero = excluded.hero, deck_key = excluded.deck_key, deck_label = excluded.deck_label,
            aspects = excluded.aspects, scenario = excluded.scenario, modulars = excluded.modulars, expert = excluded.expert,
            result = excluded.result, turns = excluded.turns, finished_at = excluded.finished_at
        SQL)->execute(['account' => $accountId, 'now' => \GameboxHero\Account\iso($now)] + $game);
    return 'saved';
}

/** Retire la partie (« Annuler » sur la fenêtre de fin) ; rien si elle n'est pas gardée. */
function cancel_game(PDO $pdo, int $accountId, string $uid): void
{
    $pdo->prepare('DELETE FROM player_games WHERE account_id = ? AND game_uid = ?')->execute([$accountId, $uid]);
}

/**
 * Les parties finies sans compte qu'un navigateur ajoute au compte, à la demande du joueur (au plus
 * GAMES_IMPORT_MAX) : chacune comme une partie de l'action game, avec l'heure de sa fin (finishedAt, une heure de
 * l'appli ; dans le futur, absente ou illisible : maintenant). Une partie déjà gardée (même identifiant) reste telle
 * quelle : celle du compte est la plus récente, et un envoi répété n'ajoute rien. Les parties illisibles sont
 * sautées, comme celles qui dépasseraient GAMES_MAX.
 * @return array{added: int, invalid: int, full: int}
 */
function import_games(PDO $pdo, int $accountId, array $games, int $now): array
{
    $st = $pdo->prepare('SELECT COUNT(*) FROM player_games WHERE account_id = ?');
    $st->execute([$accountId]);
    $count = (int) $st->fetchColumn();
    $st->closeCursor();
    $insert = $pdo->prepare(<<<'SQL'
        INSERT INTO player_games (account_id, game_uid, hero, deck_key, deck_label, aspects, scenario, modulars, expert, result, turns, finished_at)
        VALUES (:account, :uid, :hero, :deckKey, :deckLabel, :aspects, :scenario, :modulars, :expert, :result, :turns, :finishedAt)
        ON CONFLICT (account_id, game_uid) DO NOTHING
        SQL);
    $added = $invalid = $full = 0;
    $pdo->beginTransaction();
    try {
        foreach ($games as $in) {
            [$game] = validate_game($in);
            if ($game === null) {
                $invalid++;
                continue;
            }
            if ($count >= GAMES_MAX) {
                $full++;
                continue;
            }
            $time = is_time($in['finishedAt'] ?? null) ? strtotime($in['finishedAt']) : false;
            $insert->execute(['account' => $accountId, 'finishedAt' => \GameboxHero\Account\iso($time === false ? $now : min($time, $now))] + $game);
            if ($insert->rowCount() > 0) {
                $added++;
                $count++;
            }
        }
        $pdo->commit();
    } catch (\Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }
    return ['added' => $added, 'invalid' => $invalid, 'full' => $full];
}

/** "justice,leadership" → ['justice', 'leadership'] ; '' → []. */
function aspect_list(string $aspects): array
{
    return $aspects === '' ? [] : explode(',', $aspects);
}

/**
 * Les statistiques du joueur, sur ses parties finies :
 *   totals     {played, wins}
 *   decks      par deck (précon ou deck perso), du plus récemment joué au plus ancien : {key, label, hero, aspects,
 *              played, wins, lastPlayedAt, opponents: [{scenario, played, wins, expertPlayed, expertWins}]} (le nom et
 *              l'affinité de sa dernière partie ; expertPlayed et expertWins : les parties en expert, comptées dans
 *              played et wins, pour le sélecteur Standard / Expert de la page « Tableau de chasse »)
 *   opponents  par adversaire (scénario), du plus joué au moins joué : {scenario, played, wins, byAspects: [{aspects,
 *              played, wins}]}, le détail par affinité du deck joué
 */
function stats(PDO $pdo, int $accountId): array
{
    $query = function (string $sql) use ($pdo, $accountId): array {
        $st = $pdo->prepare($sql);
        $st->execute(['account' => $accountId]);
        return $st->fetchAll();
    };
    $totals = $query("SELECT COUNT(*) AS played, COALESCE(SUM(result = 'victory'), 0) AS wins FROM player_games WHERE account_id = :account")[0];

    $decks = [];
    foreach ($query(<<<'SQL'
        SELECT deck_key, COUNT(*) AS played, SUM(result = 'victory') AS wins, MAX(finished_at) AS last_played,
            (SELECT g2.deck_label || char(31) || g2.hero || char(31) || g2.aspects FROM player_games g2
             WHERE g2.account_id = g.account_id AND g2.deck_key = g.deck_key ORDER BY g2.finished_at DESC LIMIT 1) AS latest
        FROM player_games g WHERE account_id = :account GROUP BY deck_key ORDER BY last_played DESC
        SQL) as $row) {
        [$label, $hero, $aspects] = explode("\x1f", (string) $row['latest']) + ['', '', ''];
        $decks[$row['deck_key']] = ['key' => $row['deck_key'], 'label' => $label, 'hero' => $hero, 'aspects' => aspect_list($aspects),
            'played' => (int) $row['played'], 'wins' => (int) $row['wins'], 'lastPlayedAt' => $row['last_played'], 'opponents' => []];
    }
    foreach ($query("SELECT deck_key, scenario, COUNT(*) AS played, SUM(result = 'victory') AS wins,
        SUM(expert = 1) AS expert_played, SUM(expert = 1 AND result = 'victory') AS expert_wins FROM player_games
        WHERE account_id = :account GROUP BY deck_key, scenario ORDER BY played DESC, scenario") as $row) {
        $decks[$row['deck_key']]['opponents'][] = ['scenario' => $row['scenario'], 'played' => (int) $row['played'], 'wins' => (int) $row['wins'],
            'expertPlayed' => (int) $row['expert_played'], 'expertWins' => (int) $row['expert_wins']];
    }

    $opponents = [];
    foreach ($query("SELECT scenario, COUNT(*) AS played, SUM(result = 'victory') AS wins FROM player_games
        WHERE account_id = :account GROUP BY scenario ORDER BY played DESC, scenario") as $row) {
        $opponents[$row['scenario']] = ['scenario' => $row['scenario'], 'played' => (int) $row['played'], 'wins' => (int) $row['wins'], 'byAspects' => []];
    }
    foreach ($query("SELECT scenario, aspects, COUNT(*) AS played, SUM(result = 'victory') AS wins FROM player_games
        WHERE account_id = :account GROUP BY scenario, aspects ORDER BY played DESC, aspects") as $row) {
        $opponents[$row['scenario']]['byAspects'][] = ['aspects' => aspect_list($row['aspects']), 'played' => (int) $row['played'], 'wins' => (int) $row['wins']];
    }

    return [
        'totals' => ['played' => (int) $totals['played'], 'wins' => (int) $totals['wins']],
        'decks' => array_values($decks),
        'opponents' => array_values($opponents),
    ];
}

/* ---------------------------------------------------------------------------------------------------------- */
/* Campagnes                                                                                                  */
/* ---------------------------------------------------------------------------------------------------------- */

/** Le plus de cartes qu'une partie de campagne note dans une liste du registre (armes, alliés secourus…). */
const CAMPAIGN_RECORD_CARDS_MAX = 20;

/**
 * Ce qu'une partie de campagne note au registre (src/game/campaignLog.js), vérifié : choice (l'amélioration choisie) et
 * obligation (l'obligation de campagne experte prise à la mise en place), des identifiants de cartes ; weapons,
 * rescued, prisoners (les alliés restés sous Prison d'Hydra), usedUpgrades, des listes d'identifiants ; delay (jetons
 * Retard), minions (sbires engagés à la fin de Zola), heroHitPoints et damage (les PV imprimés du héros et ses dégâts,
 * en expert), des nombres ; hydraPrison (Prison d'Hydra encore en jeu à la fin de Zola), oui ou non. Rend les champs
 * présents, ou null si l'un d'eux est illisible.
 */
function campaign_game_record(array $game): ?array
{
    $record = [];
    foreach (['choice', 'obligation'] as $key) {
        if (!array_key_exists($key, $game)) {
            continue;
        }
        if (!is_id($game[$key])) {
            return null;
        }
        $record[$key] = $game[$key];
    }
    foreach (['weapons', 'rescued', 'prisoners', 'usedUpgrades'] as $key) {
        if (!array_key_exists($key, $game)) {
            continue;
        }
        $ids = $game[$key];
        if (!is_array($ids) || !array_is_list($ids) || count($ids) > CAMPAIGN_RECORD_CARDS_MAX || count(array_filter($ids, __NAMESPACE__ . '\is_id')) !== count($ids)) {
            return null;
        }
        $record[$key] = $ids;
    }
    foreach (['delay', 'minions', 'heroHitPoints', 'damage'] as $key) {
        if (!array_key_exists($key, $game)) {
            continue;
        }
        if (!is_int($game[$key]) || $game[$key] < 0 || $game[$key] > 999) {
            return null;
        }
        $record[$key] = $game[$key];
    }
    if (array_key_exists('hydraPrison', $game)) {
        if (!is_bool($game['hydraPrison'])) {
            return null;
        }
        $record['hydraPrison'] = $game['hydraPrison'];
    }
    return $record;
}

/**
 * Une campagne envoyée par l'appli : {id, campaign, hero, deckKey, deckLabel, expert, startedAt, abandonedAt,
 * updatedAt, games: [{uid, scenario, result, finishedAt, choice?, weapons?, delay?, rescued?, minions?, hydraPrison?,
 * prisoners?, heroHitPoints?, damage?, obligation?, usedUpgrades?}]}.
 * Gardée telle quelle, une fois vérifiée.
 * @return array{0: ?array, 1: ?string} [campagne, erreur]
 */
function validate_campaign(mixed $in): array
{
    if (!is_array($in)) {
        return [null, 'Campagne illisible.'];
    }
    $deckKey = clean_line($in['deckKey'] ?? null, KEY_MAX);
    $deckLabel = clean_line($in['deckLabel'] ?? null, LABEL_MAX);
    $games = $in['games'] ?? null;
    $abandonedAt = $in['abandonedAt'] ?? null;
    $valid = is_string($in['id'] ?? null) && preg_match(UID_PATTERN, $in['id']) === 1
        && is_id($in['campaign'] ?? null) && is_id($in['hero'] ?? null) && $deckKey !== '' && $deckLabel !== ''
        && is_bool($in['expert'] ?? null) && is_time($in['startedAt'] ?? null) && is_time($in['updatedAt'] ?? null)
        && ($abandonedAt === null || is_time($abandonedAt))
        && is_array($games) && array_is_list($games) && count($games) <= CAMPAIGN_GAMES_MAX;
    if (!$valid) {
        return [null, 'Campagne illisible.'];
    }
    $cleanGames = [];
    foreach ($games as $game) {
        if (!is_array($game) || !is_string($game['uid'] ?? null) || preg_match(UID_PATTERN, $game['uid']) !== 1
            || !is_id($game['scenario'] ?? null) || !in_array($game['result'] ?? null, ['victory', 'defeat'], true)
            || !is_time($game['finishedAt'] ?? null)) {
            return [null, 'Campagne illisible.'];
        }
        $record = campaign_game_record($game);
        if ($record === null) {
            return [null, 'Campagne illisible.'];
        }
        $cleanGames[] = ['uid' => $game['uid'], 'scenario' => $game['scenario'], 'result' => $game['result'], 'finishedAt' => $game['finishedAt']] + $record;
    }
    return [['id' => $in['id'], 'campaign' => $in['campaign'], 'hero' => $in['hero'], 'deckKey' => $deckKey, 'deckLabel' => $deckLabel,
        'expert' => $in['expert'], 'startedAt' => $in['startedAt'], 'abandonedAt' => $abandonedAt, 'updatedAt' => $in['updatedAt'],
        'games' => $cleanGames], null];
}

/**
 * Les campagnes du joueur, de la plus récemment changée à la plus ancienne, et celles qu'il a effacées (pour les
 * retirer de ses autres appareils).
 * @return array{campaigns: array[], deleted: array{id: string, deletedAt: string}[]}
 */
function list_campaigns(PDO $pdo, int $accountId): array
{
    $st = $pdo->prepare('SELECT * FROM player_campaigns WHERE account_id = ? ORDER BY updated_at DESC');
    $st->execute([$accountId]);
    $campaigns = [];
    $deleted = [];
    foreach ($st->fetchAll() as $row) {
        if ($row['deleted_at'] !== null) {
            $deleted[] = ['id' => $row['campaign_id'], 'deletedAt' => $row['deleted_at']];
            continue;
        }
        $campaign = json_decode((string) $row['data'], true);
        if (is_array($campaign)) {
            $campaigns[] = $campaign;
        }
    }
    return ['campaigns' => $campaigns, 'deleted' => $deleted];
}

/**
 * Garde la campagne. Rend 'saved' ; 'older' si le compte en a une version plus récente (ou l'a effacée après) : rien
 * ne change ; 'full' au-delà de CAMPAIGNS_MAX.
 */
function save_campaign(PDO $pdo, int $accountId, array $campaign): string
{
    $st = $pdo->prepare('SELECT updated_at, deleted_at FROM player_campaigns WHERE account_id = ? AND campaign_id = ?');
    $st->execute([$accountId, $campaign['id']]);
    $existing = $st->fetch();
    $st->closeCursor();
    if ($existing && strcmp($existing['deleted_at'] ?? $existing['updated_at'], $campaign['updatedAt']) > 0) {
        return 'older';
    }
    if (!$existing || $existing['deleted_at'] !== null) {
        $st = $pdo->prepare('SELECT COUNT(*) FROM player_campaigns WHERE account_id = ? AND deleted_at IS NULL');
        $st->execute([$accountId]);
        $count = (int) $st->fetchColumn();
        $st->closeCursor();
        if ($count >= CAMPAIGNS_MAX) {
            return 'full';
        }
    }
    $pdo->prepare(<<<'SQL'
        INSERT INTO player_campaigns (account_id, campaign_id, data, updated_at, deleted_at) VALUES (?, ?, ?, ?, NULL)
        ON CONFLICT (account_id, campaign_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at, deleted_at = NULL
        SQL)->execute([$accountId, $campaign['id'], json_encode($campaign, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), $campaign['updatedAt']]);
    return 'saved';
}

/** Efface la campagne (à l'heure du navigateur, `deletedAt`) ; une trace reste, sans ses données. */
function delete_campaign(PDO $pdo, int $accountId, string $id, string $deletedAt): void
{
    $pdo->prepare(<<<'SQL'
        INSERT INTO player_campaigns (account_id, campaign_id, data, updated_at, deleted_at) VALUES (?, ?, NULL, ?, ?)
        ON CONFLICT (account_id, campaign_id) DO UPDATE SET data = NULL,
            deleted_at = MAX(COALESCE(player_campaigns.deleted_at, ''), excluded.deleted_at)
        SQL)->execute([$accountId, $id, $deletedAt, $deletedAt]);
}
