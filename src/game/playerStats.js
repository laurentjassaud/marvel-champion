// Ce que l'appli garde des parties finies, et comment elle le montre : pour l'espace connecté (stores/account.js,
// server/private/player.php), les affinités d'un deck, la partie finie envoyée au compte et les libellés des
// statistiques ; pour les campagnes, gardées dans le navigateur (stores/campaigns.js), leurs résultats et leur état.
// Fonctions pures, sans Vue ni réseau.

import { DEFINITION_BY_ID, SCENARIOS, heroName } from './data.js'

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

/** « Justice », « Agressivité + Justice », « Sans affinité ». */
export const aspectsLabel = aspects => (aspects?.length ? aspects.map(aspect => ASPECT_LABELS[aspect] ?? aspect).join(' + ') : 'Sans affinité')

/** Les fins de partie qui comptent : la victoire, le héros battu, la manigance principale achevée (pas Deadpool qui se relève). */
export const GAME_END_KINDS = { victory: 'victory', heroDefeat: 'defeat', schemeDefeat: 'defeat' }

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

/** Le nom d'un adversaire (le méchant du scénario, et son titre s'il en a un) : « Crossbones · Attaque sur le Mont Athéna ». */
export function opponentLabel(scenarioId) {
  const scenario = SCENARIOS.find(candidate => candidate.id === scenarioId)
  if (!scenario) return scenarioId
  return scenario.title && scenario.title !== scenario.villainName ? `${scenario.villainName} · ${scenario.title}` : scenario.villainName
}

/** Le nom d'un deck dans les statistiques : « Spider-Man · précon Justice ». */
export const deckStatLabel = deck => `${heroName(deck.hero) || deck.hero} · ${deck.label}`

/** « 7 victoires sur 12 (58 %) » ; « Aucune partie » à 0. */
export function winRateLabel({ played, wins }) {
  if (!played) return 'Aucune partie'
  const plural = (count, word) => `${count} ${word}${count > 1 ? 's' : ''}`
  return `${plural(wins, 'victoire')} sur ${played} (${Math.round((100 * wins) / played)} %)`
}
