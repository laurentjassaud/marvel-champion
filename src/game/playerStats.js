// Ce que l'appli garde des parties finies, et comment elle le montre : pour l'espace connecté (stores/account.js,
// server/private/player.php), les affinités d'un deck et la partie finie envoyée au compte ; pour les campagnes,
// gardées dans le navigateur (stores/campaigns.js), leurs résultats et leur état ; pour la page « Tableau de chasse »
// (StatsModal), les statistiques des parties gardées dans le navigateur sans compte (stores/finishedGames.js), la
// grille héros × méchants et le détail par deck d'un héros contre un méchant.
// Fonctions pures, sans Vue ni réseau.

import { AVAILABLE_SCENARIOS, DEFINITION_BY_ID, SCENARIOS } from './data.js'

/** Les affinités (« aspects ») d'un deck : celles des cartes ni du héros, ni basiques. */
export const ASPECTS = ['aggression', 'justice', 'leadership', 'protection', 'pool']
export const ASPECT_LABELS = { aggression: 'Agressivité', justice: 'Justice', leadership: 'Commandement', protection: 'Protection', pool: '\'Pool' }

/**
 * Les affinités d'une liste de cartes ([identifiant, exemplaires][]), de la plus présente à la moins présente :
 * ['justice'], ['aggression', 'justice'] (Spider-Woman) ; [] pour un deck sans carte d'affinité.
 */
export function deckAspects(deckList = []) {
  const counts = {}
  for (const [definitionId, copies] of deckList) {
    const faction = DEFINITION_BY_ID[definitionId]?.faction
    if (ASPECTS.includes(faction)) counts[faction] = (counts[faction] ?? 0) + copies
  }
  return Object.keys(counts).sort((first, second) => counts[second] - counts[first] || first.localeCompare(second))
}

/** Les fins de partie qui comptent : la victoire, le héros battu, la manigance principale achevée, la défaite propre au scénario (J. Jonah Jameson trop blessé ; pas Deadpool qui se relève). */
export const GAME_END_KINDS = { victory: 'victory', heroDefeat: 'defeat', schemeDefeat: 'defeat', scenarioDefeat: 'defeat' }

/** La clé du deck d'une partie : celle d'un deck perso ou d'un précon lu en ligne, sinon « precon:<héros> ». */
export const deckKeyOf = setup => setup.deckKey || `precon:${setup.hero}`

/**
 * La partie finie à envoyer au compte (account.php, action game), d'après son état et le genre de sa fin
 * (GAME_END_KINDS) ; null pour une autre fin. `setup.uid` reconnaît la partie : finie de nouveau, elle remplace
 * son résultat ; « Annuler » la retire. Sa campagne n'y est pas : les campagnes restent dans le navigateur
 * (stores/campaigns.js).
 */
export function gameRecordOf(game, endKind) {
  const result = GAME_END_KINDS[endKind]
  const setup = game?.setup
  if (!result || !setup?.uid) return null
  return {
    uid: setup.uid,
    hero: setup.hero,
    deckKey: deckKeyOf(setup),
    deckLabel: setup.deckLabel || 'précon',
    aspects: deckAspects(setup.deckList),
    scenario: setup.scenario,
    modulars: Array.isArray(setup.modulars) ? setup.modulars : [],
    expert: !!setup.expert,
    result,
    turns: Math.max(1, game.turn ?? 1)
  }
}

/**
 * Les résultats d'une campagne par scénario, d'après ses parties finies ({uid, scenario, result}[], stores/campaigns.js) :
 * [{scenario, played, wins}], comme campaignProgress les attend.
 */
export function campaignResults(games = []) {
  const byScenario = new Map()
  for (const { scenario, result } of games) {
    const entry = byScenario.get(scenario) ?? { scenario, played: 0, wins: 0 }
    entry.played++
    if (result === 'victory') entry.wins++
    byScenario.set(scenario, entry)
  }
  return [...byScenario.values()]
}

/** Un identifiant de partie, unique : envoyé avec son résultat. */
export const newGameUid = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`

/**
 * L'état d'une campagne d'après ses parties ({scenario, played, wins}[] : campaignResults) et l'ordre de ses scénarios
 * (data.js CAMPAIGNS) : {status: 'active' | 'won' | 'abandoned', step (le scénario à jouer, de 0), nextScenario (son
 * identifiant, ou null), scenariosWon, wins (parties gagnées), played (parties jouées), total (scénarios),
 * scenarios: [{id, played, wins, state: 'won' | 'next' | 'todo'}]}. Un scénario se gagne une fois : le suivant est
 * le premier qui ne l'est pas encore, dans l'ordre.
 */
export function campaignProgress(definition, results = [], abandonedAt = null) {
  const byScenario = Object.fromEntries(results.map(result => [result.scenario, result]))
  const step = definition.scenarios.findIndex(id => !(byScenario[id]?.wins > 0))
  const won = step === -1
  const scenarios = definition.scenarios.map((id, index) => {
    const { played = 0, wins = 0 } = byScenario[id] ?? {}
    let state = 'todo'
    if (wins > 0) state = 'won'
    else if (index === step) state = 'next'
    return { id, played, wins, state }
  })
  let status = 'active'
  if (won) status = 'won'
  else if (abandonedAt) status = 'abandoned'
  return {
    status,
    step: won ? definition.scenarios.length : step,
    nextScenario: won || abandonedAt ? null : definition.scenarios[step],
    scenariosWon: scenarios.filter(scenario => scenario.state === 'won').length,
    wins: results.reduce((total, result) => total + result.wins, 0),
    played: results.reduce((total, result) => total + result.played, 0),
    total: definition.scenarios.length,
    scenarios
  }
}

/* ---------- la page « Tableau de chasse » (StatsModal) ---------- */

/** Un précon (de la table, ou lu sur MarvelCDB) : sa clé est « precon:<héros> » (deckKeyOf) ; un deck perso a la sienne. */
export const isPreconKey = key => String(key ?? '').startsWith('precon:')

/** Le pourcentage de victoires, arrondi : 58 ; 0 sans partie. */
export const winRate = ({ played, wins }) => (played ? Math.round((100 * wins) / played) : 0)

/** L'ordre des statistiques du serveur : la plus jouée d'abord, puis par identifiant. */
const byPlayedThenId = idOf => (first, second) => second.played - first.played || String(idOf(first)).localeCompare(String(idOf(second)))

/**
 * Les statistiques des parties finies gardées dans ce navigateur (stores/finishedGames.js : gameRecordOf, avec
 * finishedAt), dans la forme de celles du compte (server/private/player.php stats), pour ce que la page en lit :
 *   totals  {played, wins}
 *   decks   par deck, du plus récemment joué au plus ancien : {key, label, hero, aspects, played, wins, lastPlayedAt,
 *           opponents: [{scenario, played, wins, expertPlayed, expertWins}]}, du plus joué au moins joué (le nom, le
 *           héros et l'affinité de sa dernière partie, comme le serveur ; expertPlayed et expertWins : celles en expert,
 *           comptées dans played et wins)
 */
export function statsOfGames(games = []) {
  const decks = new Map()
  let wins = 0
  for (const game of games) {
    const won = game.result === 'victory' ? 1 : 0
    wins += won
    const key = game.deckKey || deckKeyOf(game)
    const deck = decks.get(key) ?? { key, label: '', hero: '', aspects: [], played: 0, wins: 0, lastPlayedAt: '', opponents: new Map() }
    decks.set(key, deck)
    deck.played++
    deck.wins += won
    const finishedAt = String(game.finishedAt ?? '')
    if (!deck.label || finishedAt >= deck.lastPlayedAt) {
      Object.assign(deck, { label: game.deckLabel || 'précon', hero: game.hero, aspects: game.aspects ?? [], lastPlayedAt: finishedAt })
    }
    const opponent = deck.opponents.get(game.scenario) ?? { scenario: game.scenario, played: 0, wins: 0, expertPlayed: 0, expertWins: 0 }
    deck.opponents.set(game.scenario, opponent)
    opponent.played++
    opponent.wins += won
    if (game.expert) {
      opponent.expertPlayed++
      opponent.expertWins += won
    }
  }
  return {
    totals: { played: games.length, wins },
    decks: [...decks.values()]
      .sort((first, second) => second.lastPlayedAt.localeCompare(first.lastPlayedAt))
      .map(deck => ({ ...deck, opponents: [...deck.opponents.values()].sort(byPlayedThenId(opponent => opponent.scenario)) }))
  }
}

/** Les difficultés de la page : son sélecteur Standard / Expert. */
export const STATS_MODES = ['standard', 'expert']

/**
 * Les statistiques d'une difficulté ('standard' ou 'expert'), dans la même forme : rien que ses parties, d'après
 * expertPlayed et expertWins de chaque adversaire (statsOfGames, et le serveur). Les adversaires et les decks sans
 * partie de cette difficulté sont retirés ; les totaux sont recomptés. Des statistiques d'un serveur d'avant ces
 * champs comptent tout en standard. null reste null (celles du compte, pas encore lues).
 */
export function statsOfMode(stats, mode) {
  if (!stats) return null
  const expert = mode === 'expert'
  const totals = { played: 0, wins: 0 }
  const decks = []
  for (const deck of stats.decks ?? []) {
    const opponents = deck.opponents
      .map(({ scenario, played, wins, expertPlayed = 0, expertWins = 0 }) => (expert
        ? { scenario, played: expertPlayed, wins: expertWins }
        : { scenario, played: played - expertPlayed, wins: wins - expertWins }))
      .filter(opponent => opponent.played > 0)
      .sort(byPlayedThenId(opponent => opponent.scenario))
    if (!opponents.length) continue
    const played = opponents.reduce((sum, opponent) => sum + opponent.played, 0)
    const wins = opponents.reduce((sum, opponent) => sum + opponent.wins, 0)
    decks.push({ ...deck, played, wins, opponents })
    totals.played += played
    totals.wins += wins
  }
  return { totals, decks }
}

/**
 * Les méchants de la page, en colonnes : les scénarios proposés en « Nouvelle partie » (data.js AVAILABLE_SCENARIOS),
 * dans leur ordre ; puis ceux d'une partie finie qui ne le sont pas (plus proposés, ou pas encore), dans l'ordre de
 * SCENARIOS ; enfin ceux qu'une autre version de l'appli connaît et pas celle-ci. Rend leurs identifiants.
 */
export function statsScenarios(stats) {
  const played = new Set((stats?.decks ?? []).flatMap(deck => deck.opponents.map(opponent => opponent.scenario)))
  const ids = AVAILABLE_SCENARIOS.map(scenario => scenario.id)
  for (const scenario of SCENARIOS) if (played.has(scenario.id) && !ids.includes(scenario.id)) ids.push(scenario.id)
  for (const id of played) if (!ids.includes(id)) ids.push(id)
  return ids
}

/**
 * La grille de la page : une ligne par héros joué, du plus joué au moins joué, et sur sa ligne chaque méchant
 * (scenarioIds, statsScenarios), dans l'ordre des colonnes. Ce que rend chaque ligne : {hero, played, wins,
 * beatenCount (méchants battus au moins une fois), cells: [{scenario, played, wins, losses, beaten}]} ; une case sans
 * partie a played à 0.
 */
export function heroBoard(stats, scenarioIds = statsScenarios(stats)) {
  const rows = new Map()
  for (const deck of stats?.decks ?? []) {
    const row = rows.get(deck.hero) ?? { hero: deck.hero, played: 0, wins: 0, results: new Map() }
    rows.set(deck.hero, row)
    for (const opponent of deck.opponents) {
      const result = row.results.get(opponent.scenario) ?? { played: 0, wins: 0 }
      row.results.set(opponent.scenario, result)
      result.played += opponent.played
      result.wins += opponent.wins
      row.played += opponent.played
      row.wins += opponent.wins
    }
  }
  return [...rows.values()]
    .map(({ results, ...row }) => {
      const cells = scenarioIds.map(scenario => {
        const { played = 0, wins = 0 } = results.get(scenario) ?? {}
        return { scenario, played, wins, losses: played - wins, beaten: wins > 0 }
      })
      return { ...row, beatenCount: cells.filter(cell => cell.beaten).length, cells }
    })
    .sort((first, second) => second.played - first.played || second.wins - first.wins || first.hero.localeCompare(second.hero))
}

/**
 * Les decks d'un héros qui ont affronté un méchant (la fenêtre du détail, sur la page), du plus joué au moins joué :
 * [{key, label, aspects, precon, played, wins, losses}].
 */
export function decksAgainst(stats, hero, scenario) {
  return (stats?.decks ?? [])
    .filter(deck => deck.hero === hero)
    .flatMap(deck => {
      const opponent = deck.opponents.find(candidate => candidate.scenario === scenario)
      if (!opponent?.played) return []
      return [{
        key: deck.key, label: deck.label, aspects: deck.aspects ?? [], precon: isPreconKey(deck.key),
        played: opponent.played, wins: opponent.wins, losses: opponent.played - opponent.wins
      }]
    })
    .sort((first, second) => second.played - first.played || second.wins - first.wins || first.label.localeCompare(second.label))
}
