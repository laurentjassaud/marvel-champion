// The Hood : les sets modulaires mis de côté à la mise en place (rules.js asideModulars), mélangés un à un dans le
// paquet Rencontre au fil de la partie, et la « Tricherie » du méchant (rules.js foulPlay), qui défausse des cartes
// Rencontre et vous attribue celles qui ne sont pas de son set. Les effets que la table fait elle-même pour les cartes
// du scénario (rules.js schemeEffects : stades de la manigance principale, Ambition Démesurée, Réveillez le Lézard en
// Vous, Enlèvement Aérien, Le Vautour Rouge) passent par runScenarioEffects.

import { MODULAR_SETS } from '../data.js'
import { SCHEME_EFFECTS } from '../rules.js'
import {
  definitionOf, cardName, cardsInZone, plural, listInFrench, logMessage, randomIndex, shuffleZone, encounterPile, scenarioRulesOf
} from './state.js'
import { DEFAULT_LAYOUT, nextDealtSpot } from './layout.js'
import { moveCard } from './moves.js'
import { shuffleDiscardIntoDeck } from './piles.js'
import { runAgeOfApocalypseEffect } from './ageOfApocalypse.js'
import { revealCardFromEncounter, checkMainSchemeCompleted } from './villains.js'

/* ---------------------------------------------------------------------------------------------------- */
/* Sets modulaires de côté                                                                               */
/* ---------------------------------------------------------------------------------------------------- */

const modularName = setId => MODULAR_SETS.find(modular => modular.id === setId)?.name ?? setId

/** Les sets modulaires de la partie dont des cartes attendent encore dans la pile « De côté », dans l'ordre du choix. */
export function asideModularSets(game) {
  const setsAside = new Set(cardsInZone(game, 'setAside').map(card => definitionOf(card).set))
  return (game.setup?.modulars ?? []).filter(setId => setsAside.has(setId))
}

/**
 * Mise en place (rules.js asideModulars) : les cartes des sets modulaires choisis, déjà dans le paquet Rencontre, sont
 * mises de côté ; puis un set, tiré au hasard, est mélangé dans le paquet. Rend la phrase du rapport de mise en place.
 */
export function setModularsAside(game) {
  const modulars = game.setup.modulars ?? []
  // changement de zone direct : des cartes neuves
  for (const card of cardsInZone(game, 'encounterDeck')) if (modulars.includes(definitionOf(card).set)) card.zone = 'setAside'
  const setsAside = asideModularSets(game).length
  return `${setsAside} set${setsAside > 1 ? 's modulaires' : ' modulaire'} de côté, dont ${shuffleAsideModularIntoDeck(game, { short: true })}`
}

/**
 * Un set modulaire de côté, tiré au hasard, est mélangé dans le paquet Rencontre (The Hood II et III révélés, stades 2A
 * et 3A, Opération de Recrutement ; le menu de The Hood). Rend la phrase du journal (« le set « Hommes-Bêtes » (4 cartes)
 * mélangé dans le paquet Rencontre, 5 sets encore de côté »).
 *   short  sans le nombre de sets restants (le rapport de mise en place le donne déjà)
 */
export function shuffleAsideModularIntoDeck(game, { short = false } = {}) {
  const sets = asideModularSets(game)
  if (!sets.length) return 'plus aucun set modulaire de côté'
  const setId = sets[randomIndex(sets.length)]
  const cards = cardsInZone(game, 'setAside').filter(card => definitionOf(card).set === setId)
  // changement de zone direct, comme un remélange : les cartes de côté sont déjà remises à zéro
  for (const card of cards) Object.assign(card, { zone: 'encounterDeck', faceUp: false })
  shuffleZone(game, 'encounterDeck')
  const left = sets.length - 1
  const leftText = short ? '' : `, ${left ? `${plural(left, 'set')} encore de côté` : 'plus aucun de côté'}`
  return `le set « ${modularName(setId)} » (${plural(cards.length, 'carte')}) mélangé dans le paquet Rencontre${leftText}`
}

/* ---------------------------------------------------------------------------------------------------- */
/* Tricherie                                                                                             */
/* ---------------------------------------------------------------------------------------------------- */

/** Le méchant de la partie, sur la table (The Hood, l'une de ses étapes). */
const villainOnTable = game => cardsInZone(game, 'table').find(card => definitionOf(card).type === 'villain')

/** Le scénario a une Tricherie (rules.js foulPlay) : The Hood. */
export const hasFoulPlay = game => !!scenarioRulesOf(game).foulPlay

/**
 * La Tricherie du méchant, selon son étape (rules.js foulPlay) : les cartes du dessus du paquet Rencontre sont
 * défaussées une à une ; celles qui ne sont pas du set du méchant vous sont attribuées face cachée, devant votre
 * identité (The Hood II : seulement la première). Un paquet vide est remélangé avec sa défausse, avec la pénalité
 * (un pion Accélération). Rend {dealt, text} : le nombre de cartes attribuées, et la phrase du journal.
 */
export function resolveFoulPlay(game, layout = DEFAULT_LAYOUT) {
  const rule = scenarioRulesOf(game).foulPlay
  if (!rule) return { dealt: 0, text: '' }
  const villain = villainOnTable(game)
  const stage = villain ? definitionOf(villain).stage : 'I'
  const { discard, deal } = rule.stages[stage] ?? rule.stages.I
  const outcomes = []
  let dealt = 0
  for (let index = 0; index < discard; index++) {
    if (!encounterPile(game, 'encounterDeck').length) shuffleDiscardIntoDeck(game, 'encounterDiscard', layout)
    const card = encounterPile(game, 'encounterDeck').at(-1)
    if (!card) {
      outcomes.push('plus aucune carte Rencontre')
      break
    }
    const name = `« ${cardName(card)} »`
    const isVillainSet = definitionOf(card).set === rule.exceptSet
    if (!isVillainSet && (deal === 'each' || !dealt)) {
      moveCard(game, card, 'table', { ...nextDealtSpot(game, layout), faceDown: true }, true)
      card.dealtToPlayer = true
      dealt++
      outcomes.push(`${name} vous est attribuée face cachée`)
    } else {
      moveCard(game, card, 'discard', {}, true)
      outcomes.push(`${name} défaussée${isVillainSet ? ` (set ${villain ? cardName(villain) : 'du méchant'})` : ''}`)
    }
  }
  const who = villain ? `« ${cardName(villain)} » ${stage}` : 'du méchant'
  return { dealt, text: `Tricherie de ${who} : ${listInFrench(outcomes)}` }
}

/** La Tricherie, depuis le menu du méchant (Établir sa Supériorité, Opération de Recrutement, les boosts…) : écrite au journal. Rend {dealt, text}. */
export function foulPlayFromMenu(game, layout) {
  const outcome = resolveFoulPlay(game, layout)
  if (outcome.text) logMessage(game, `${outcome.text}.`, true)
  return outcome
}

/** Un set de côté mélangé dans le paquet Rencontre, depuis le menu du méchant : écrit au journal. */
export function shuffleAsideModularFromMenu(game) {
  const text = shuffleAsideModularIntoDeck(game)
  logMessage(game, `${text.charAt(0).toUpperCase()}${text.slice(1)}.`, true)
  return text
}

/* ---------------------------------------------------------------------------------------------------- */
/* Effets des cartes du scénario                                                                         */
/* ---------------------------------------------------------------------------------------------------- */

/**
 * Fait les effets de la carte pour ce moment (rules.js schemeEffects : 'onRevealA', 'onRevealB', 'eachVillainPhase'),
 * dans l'ordre. Rend la phrase de ce qui a été fait (« le set « … » mélangé dans le paquet Rencontre ; 1 pion
 * Accélération (2 en tout) ; Tricherie de « The Hood » II : … »), ou '' si la carte n'en a pas. Un effet {revealCardId}
 * cherche une carte dans le paquet Rencontre puis sa défausse et la met en jeu (villains.js revealCardFromEncounter) ;
 * un effet {mainSchemeThreat} place autant de menaces sur la manigance principale, puis, avec discardSelf, défausse
 * la carte (Enlèvement Aérien) ; un effet {note} n'est qu'un rappel, écrit tel quel (ce que la table ne fait pas). Un
 * effet {shuffleSetAside} mélange dans le paquet Rencontre les cartes de ce set encore de côté, et 'setAsideSelf' met la
 * carte de côté (Des Deadpools à Gogo, Tous Contre Tous : rules.js SCHEME_EFFECTS).
 */
export function runScenarioEffects(game, card, moment, layout = DEFAULT_LAYOUT) {
  const effects = SCHEME_EFFECTS[card.definitionId]?.[moment]
  if (!effects?.length) return ''
  const texts = []
  for (const effect of effects) {
    if (effect === 'shuffleAsideModular') texts.push(shuffleAsideModularIntoDeck(game))
    else if (effect === 'accelerationToken') {
      game.accelerationTokens += 1
      texts.push(`1 pion Accélération (${game.accelerationTokens} en tout, +${game.accelerationTokens} menace par phase du méchant)`)
    } else if (effect === 'foulPlay') texts.push(resolveFoulPlay(game, layout).text)
    else if (effect === 'foulPlayOrThreat') {
      const { dealt, text } = resolveFoulPlay(game, layout)
      texts.push(text)
      if (!dealt) {
        game.counters[2].value += 2
        texts.push(`aucune carte ne vous a été attribuée : 2 menaces sur la manigance (${game.counters[2].value})`)
      }
    } else if (effect.revealCardId) texts.push(revealCardFromEncounter(game, effect, layout)) // Réveillez le Lézard en Vous
    else if (effect.mainSchemeThreat) texts.push(threatOnMainScheme(game, card, effect, layout)) // Enlèvement Aérien
    else if (effect.shuffleSetAside) texts.push(shuffleSetAsideIntoDeck(game, effect.shuffleSetAside)) // Des Deadpools à Gogo
    else if (effect === 'setAsideSelf') texts.push(setAsideSelf(game, card)) // Tous Contre Tous
    else if (effect.note) texts.push(effect.note)
    else texts.push(runAgeOfApocalypseEffect(game, effect, card, layout)) // L'Ère d'Apocalypse (ageOfApocalypse.js)
  }
  return texts.filter(Boolean).join(' ; ')
}

/**
 * Une carte Rencontre révélée, autre qu'une manigance principale (du dessus du paquet Rencontre : piles.js
 * revealEncounterCard ; reçue face cachée puis retournée : moves.js) : son « Une fois révélée » quand la table le fait
 * (rules.js SCHEME_EFFECTS onRevealA : Le Vautour Rouge met en jeu le Vautour (James Natale)), écrit au journal.
 */
export function runRevealEffects(game, card, layout = DEFAULT_LAYOUT) {
  if (definitionOf(card).type === 'main_scheme') return
  const done = runScenarioEffects(game, card, 'onRevealA', layout)
  if (done) logMessage(game, `« ${cardName(card)} », une fois révélée : ${done}.`, true)
}

/**
 * Effet {shuffleSetAside} : les cartes de ce set encore de côté sont mélangées dans le paquet Rencontre (le reste du set
 * Dreadpool). Rend la phrase du journal, '' s'il n'y en a plus.
 */
function shuffleSetAsideIntoDeck(game, setId) {
  const cards = cardsInZone(game, 'setAside').filter(card => definitionOf(card).set === setId)
  if (!cards.length) return ''
  // changement de zone direct, comme un remélange : les cartes de côté sont déjà remises à zéro
  for (const card of cards) Object.assign(card, { zone: 'encounterDeck', faceUp: false })
  shuffleZone(game, 'encounterDeck')
  return `le reste du set « ${modularName(setId)} » (${plural(cards.length, 'carte')}) mélangé dans le paquet Rencontre`
}

/** Effet 'setAsideSelf' : la carte est mise de côté, hors jeu, où une autre carte la retrouvera (Tous Contre Tous). */
function setAsideSelf(game, card) {
  moveCard(game, card, 'setAside', {}, true)
  return 'elle est mise de côté'
}

/**
 * Effet {mainSchemeThreat, discardSelf} : la menace sur la manigance principale, sans vérifier son seuil (fait une
 * fois tous les effets joués, runVillainPhaseEffects), puis la carte défaussée. Rend la phrase du journal.
 */
function threatOnMainScheme(game, card, effect, layout) {
  game.counters[2].value += effect.mainSchemeThreat
  const text = `${plural(effect.mainSchemeThreat, 'menace')} sur la manigance principale (${game.counters[2].value})`
  if (!effect.discardSelf) return text
  const name = cardName(card)
  moveCard(game, card, 'discard', { layout }, true)
  return `${text}, puis « ${name} » défaussée`
}

/**
 * Début de la phase du méchant : les effets « eachVillainPhase » des cartes en jeu, face visible (le stade 3B et
 * Ambition Démesurée : la Tricherie), chacun écrit au journal. Seul le stade de la manigance principale sur sa face B
 * compte (l'effet de État Criminel est sur sa face B). Si ces effets ont mis assez de menace sur la manigance
 * principale (les 3 menaces d'Enlèvement Aérien), elle est achevée : rend ce que cela a donné.
 */
export function runVillainPhaseEffects(game, layout = DEFAULT_LAYOUT) {
  const cards = cardsInZone(game, 'table').filter(card => card.faceUp && !card.isBoost && SCHEME_EFFECTS[card.definitionId]?.eachVillainPhase
    && (definitionOf(card).type !== 'main_scheme' || card.side === 1))
  const threatBefore = game.counters?.[2]?.value ?? 0
  for (const card of cards) {
    const text = runScenarioEffects(game, card, 'eachVillainPhase', layout)
    const stage = definitionOf(card).type === 'main_scheme' ? ` (${definitionOf(card).backStage})` : ''
    if (text) logMessage(game, `« ${cardName(card)} »${stage}, phase du méchant : ${text}.`, true)
  }
  return (game.counters?.[2]?.value ?? 0) > threatBefore ? checkMainSchemeCompleted(game, layout) : undefined
}
