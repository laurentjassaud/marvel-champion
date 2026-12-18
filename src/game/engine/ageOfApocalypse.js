// L'Ère d'Apocalypse : ce que la table fait elle-même pour les scénarios de la boîte et son set Standard III (rules.js) :
//   - Unus : 1 menace sur la Réserve de Gènes à chaque phase du méchant (stade 1B) ;
//   - Les Quatre Cavaliers : quatre méchants à la fois sur un seul paquet Rencontre (rules.js horsemen, avec le jeton
//     Actif des Démolisseurs : game.crew) ; le jeton passe au Cavalier suivant, à droite, après une activation ;
//   - Apocalypse : le seuil X (les PV imprimés de l'étape en jeu), la manigance achevée qui le fait passer à l'étape
//     suivante, Apocalypse qui se relève tant qu'il n'est pas Devenu Digne, la suite Cœur de l'Empire → La Majestueuse
//     Citadelle → Le Trône du Tyran → Devenu Digne, et les sbires PRÉLAT révélés au hasard ;
//   - Le Fauve Noir : à chaque étape, un environnement mis de côté révélé au hasard, le reste de son set mélangé ;
//   - En Sabah Nur : les trois formes d'Apocalypse (faces A, B et C), les jetons Pouvoir et les cartes SUPER-POUVOIR ;
//   - Standard III : les jetons Poursuite de Poursuivi par le Passé, et la Némésis qu'il amène sur sa face B (par ses
//     jetons ou retourné à la main ; le retour sur la face A se fait à la main).
// Les effets nommés dans rules.js (schemeEffects, setupEffects) passent par runAgeOfApocalypseEffect, appelé par
// runScenarioEffects (theHood.js).

import { MODULAR_SETS, TYPE_LABELS } from '../data.js'
import {
  definitionOf, cardName, cardsInZone, plural, listInFrench, logMessage, randomIndex, shuffleZone, encounterPile, scenarioRulesOf,
  attachmentsOf, activeVillainName
} from './state.js'
import { DEFAULT_LAYOUT, nextEncounterSpot } from './layout.js'
import { moveCard } from './moves.js'
import { applyStartingThreat, putNemesisIntoPlay } from './piles.js'
import { attachCard, canAttach } from './attachments.js'
import { checkMainSchemeCompleted, counterHitPointsBonus, syncVillainCounterWithActive } from './villains.js'

/** Réserve de Gènes (set Infinis) et Poursuivi par le Passé (set Standard III). */
const GENE_POOL_ID = 'aoa-071'
const PURSUED_BY_THE_PAST_ID = 'aoa-075'
/** Poursuivi par le Passé : ses jetons Poursuite, à 3 plus le nombre de joueurs (en solo : 4), sont retirés. */
const PURSUIT_LIMIT = 4
/** En Sabah Nur : à 4 jetons Pouvoir sur la manigance, 4 sont retirés et une carte SUPER-POUVOIR est révélée. */
const POWER_LIMIT = 4

const villainOnTable = game => cardsInZone(game, 'table').find(card => definitionOf(card).type === 'villain') ?? null
const hasTrait = (card, trait) => !!definitionOf(card).traits?.includes(trait)
const typeLabelOf = card => TYPE_LABELS[definitionOf(card).type] ?? definitionOf(card).type
const setNameOf = setId => MODULAR_SETS.find(modular => modular.id === setId)?.name ?? setId
/** « 1 dégât indirect », « 2 dégâts indirects » : plural pour un nom de plusieurs mots. */
const countOf = (count, singular, pluralForm) => `${count} ${count > 1 ? pluralForm : singular}`

/** PV maximum du méchant du compteur : ceux de sa carte, plus ceux de ses cartes attachées. */
const villainMaxHitPoints = (game, villain) => definitionOf(villain).hitPoints + counterHitPointsBonus(game, 1)

/** Soigne le méchant du compteur de `amount` PV, sans dépasser son maximum ; rend les PV vraiment rendus. */
function healVillain(game, villain, amount) {
  const counter = game.counters[1]
  const before = counter.value
  counter.value = Math.min(villainMaxHitPoints(game, villain), before + amount)
  return counter.value - before
}

/**
 * Une carte révélée, posée dans sa rangée (layout.js) : une manigance annexe avec sa menace de départ, un attachement attaché
 * au méchant (s'il peut s'y attacher). Rend son nom et son type pour le journal.
 */
function revealToEncounterRow(game, card, layout) {
  moveCard(game, card, 'table', nextEncounterSpot(game, layout, card), true) // face visible, avec ses jetons (enterPlay)
  const details = applyStartingThreat(game, card, layout)
  const villain = definitionOf(card).type === 'attachment' ? villainOnTable(game) : null
  if (villain && canAttach(game, card, villain)) attachCard(game, card, villain, layout, { quiet: true })
  return `« ${cardName(card)} » (${typeLabelOf(card)}${details}${card.attachedToId ? ', attachée au méchant' : ''})`
}

/* ---------------------------------------------------------------------------------------------------- */
/* Apocalypse : les sbires PRÉLAT, le seuil X, Devenu Digne                                              */
/* ---------------------------------------------------------------------------------------------------- */

const isPrelateMinion = card => definitionOf(card).type === 'minion' && hasTrait(card, 'prélat')

/** Un sbire PRÉLAT est en jeu (Cœur de l'Empire et ses suites ne perdent pas de menace, Apocalypse Devenu Digne pas de PV). */
export const prelateInPlay = game => cardsInZone(game, 'table').some(card => card.faceUp && !card.isBoost && isPrelateMinion(card))

/**
 * « Le premier joueur révèle aléatoirement un sbire PRÉLAT mis de côté » : il entre en jeu engagé avec vous, avec sa
 * carte Tenace (Ténacité). Rend la phrase du journal.
 */
export function revealRandomPrelate(game, layout = DEFAULT_LAYOUT) {
  const prelates = cardsInZone(game, 'setAside').filter(isPrelateMinion)
  if (!prelates.length) return 'plus aucun sbire PRÉLAT de côté'
  const prelate = prelates[randomIndex(prelates.length)]
  moveCard(game, prelate, 'table', nextEncounterSpot(game, layout, prelate), true)
  const left = prelates.length - 1
  return `le sbire PRÉLAT « ${cardName(prelate)} » est révélé au hasard et entre en jeu, engagé avec vous (${left ? `${left} encore de côté` : 'plus aucun de côté'})`
}

/**
 * Apocalypse (rules.js thresholdFromVillain) : le seuil de la manigance principale est X, la valeur imprimée des PV
 * de l'étape d'Apocalypse en jeu ; le libellé du compteur de menace la suit (« Menace /9 »).
 */
export function syncThresholdWithVillain(game) {
  if (!scenarioRulesOf(game).thresholdFromVillain || !game.counters?.[2]) return
  const villain = villainOnTable(game)
  if (villain) game.counters[2].label = `Menace /${definitionOf(villain).hitPoints}`
}

/** Apocalypse porte Devenu Digne (rules.js apocalypse.worthyCardId). */
export const isWorthy = (game, villain) => {
  const worthyCardId = scenarioRulesOf(game).apocalypse?.worthyCardId
  return !!worthyCardId && attachmentsOf(game, villain).some(card => card.definitionId === worthyCardId)
}

/**
 * Devenu Digne : Apocalypse ne peut pas subir de dégâts tant qu'un sbire PRÉLAT est en jeu. Rend true (et l'écrit au
 * journal) quand les dégâts sont empêchés.
 */
export function villainDamagePrevented(game, amount) {
  if (amount <= 0 || !scenarioRulesOf(game).apocalypse) return false
  const villain = villainOnTable(game)
  if (!villain || !isWorthy(game, villain) || !prelateInPlay(game)) return false
  logMessage(game, `« ${cardName(villain)} » est Devenu Digne : il ne peut pas subir de dégâts tant qu'un sbire PRÉLAT est en jeu.`, true)
  return true
}

/**
 * Cœur de l'Empire, La Majestueuse Citadelle, Le Trône du Tyran (rules.js apocalypse.lockedSchemes) : aucune menace
 * ne peut en être retirée tant qu'un sbire PRÉLAT est en jeu. Rend true (et l'écrit au journal) quand c'est le cas.
 */
export function threatRemovalPrevented(game, card, amount) {
  if (amount >= 0 || !scenarioRulesOf(game).apocalypse?.lockedSchemes?.includes(card.definitionId) || !prelateInPlay(game)) return false
  logMessage(game, `Aucune menace ne peut être retirée de « ${cardName(card)} » tant qu'un sbire PRÉLAT est en jeu.`, true)
  return true
}

/**
 * Apocalypse tombe à 0 PV sans Devenu Digne (l'Interruption forcée du stade 1B) : ses attachements sont défaussés, il
 * est soigné de tous ses dégâts, et X menaces (ses PV imprimés) sont retirées de la manigance principale. Rend undefined :
 * rien à présenter, le journal le dit.
 */
export function apocalypseRecovers(game, villain) {
  const attachments = attachmentsOf(game, villain)
  for (const attachment of attachments) moveCard(game, attachment, 'discard', {}, true)
  const hitPoints = definitionOf(villain).hitPoints
  game.counters[1].value = villainMaxHitPoints(game, villain)
  const threatBefore = game.counters[2].value
  game.counters[2].value = Math.max(0, threatBefore - hitPoints)
  const discarded = attachments.length ? `${listInFrench(attachments.map(card => `« ${cardName(card)} »`))} ${attachments.length > 1 ? 'sont défaussés' : 'est défaussé'}, ` : ''
  logMessage(game, `« ${cardName(villain)} » ${definitionOf(villain).stage} est censé être vaincu : ${discarded}il est soigné de tous ses dégâts (${game.counters[1].value} PV) et ${plural(threatBefore - game.counters[2].value, 'menace')} ${threatBefore - game.counters[2].value > 1 ? 'sont retirées' : 'est retirée'} de la manigance principale (${game.counters[2].value}). Pour le vaincre, il doit être Devenu Digne.`, true)
  return undefined
}

/* ---------------------------------------------------------------------------------------------------- */
/* Les Quatre Cavaliers : le jeton Actif                                                                 */
/* ---------------------------------------------------------------------------------------------------- */

/**
 * Le jeton Actif passe au Cavalier suivant, à droite du méchant actif (dans l'ordre où ils ont été révélés, de gauche
 * à droite), le dernier le rendant au premier : « après qu'un méchant s'est activé » (stade 1B).
 */
export function passActiveVillainToken(game) {
  if (!scenarioRulesOf(game).horsemen || !game.crew) return
  const onTable = game.crew.filter(set => cardsInZone(game, 'table').some(card => definitionOf(card).type === 'villain' && definitionOf(card).set === set))
  const next = onTable[(onTable.indexOf(game.activeVillainSet) + 1) % onTable.length]
  if (!next || next === game.activeVillainSet) return
  game.activeVillainSet = next
  syncVillainCounterWithActive(game)
  logMessage(game, `Jeton Actif sur le Cavalier suivant : « ${activeVillainName(game)} ».`, true)
}

/* ---------------------------------------------------------------------------------------------------- */
/* Le Fauve Noir : les environnements mis de côté                                                         */
/* ---------------------------------------------------------------------------------------------------- */

/**
 * Mise en place du Fauve Noir (rules.js asideSets) : les cartes de ces sets, déjà dans le paquet Rencontre, sont mises
 * de côté (leurs environnements « Mise en place » compris). Rend la phrase du rapport de mise en place.
 */
export function setSetsAside(game, setIds) {
  const cards = cardsInZone(game, 'encounterDeck').filter(card => setIds.includes(definitionOf(card).set))
  for (const card of cards) moveCard(game, card, 'setAside', {}, true)
  return `les sets ${listInFrench(setIds.map(setId => `« ${setNameOf(setId)} »`))} de côté (${plural(cards.length, 'carte')})`
}

/**
 * « Révélez aléatoirement un environnement mis de côté et mélangez le reste de son set de rencontre dans le deck
 * Rencontre » (Le Fauve Noir, chaque étape) : l'environnement entre en jeu (un environnement SITUATION défausse les
 * autres). Rend la phrase du journal.
 */
export function revealAsideEnvironment(game, layout = DEFAULT_LAYOUT) {
  const setIds = scenarioRulesOf(game).asideSets ?? []
  const environments = cardsInZone(game, 'setAside').filter(card => definitionOf(card).type === 'environment' && setIds.includes(definitionOf(card).set))
  if (!environments.length) return 'plus aucun environnement de côté'
  const environment = environments[randomIndex(environments.length)]
  const setId = definitionOf(environment).set
  moveCard(game, environment, 'table', nextEncounterSpot(game, layout, environment), true)
  const rest = cardsInZone(game, 'setAside').filter(card => definitionOf(card).set === setId)
  for (const card of rest) moveCard(game, card, 'encounterDeck', {}, true)
  shuffleZone(game, 'encounterDeck')
  return `l'environnement « ${cardName(environment)} » est révélé au hasard, et ${rest.length > 1 ? `les ${rest.length} autres cartes` : 'l\'autre carte'} du set « ${setNameOf(setId)} » ${rest.length > 1 ? 'sont mélangées' : 'est mélangée'} dans le paquet Rencontre`
}

/* ---------------------------------------------------------------------------------------------------- */
/* En Sabah Nur : les formes d'Apocalypse, les cartes SUPER-POUVOIR                                       */
/* ---------------------------------------------------------------------------------------------------- */

/**
 * Apocalypse passe sous une autre forme (data : forms, la face A Biomorphe, B Cyberpathe, C Géant) : ni révélé, ni
 * vaincu, il garde ses PV et ses attachements. Sa réponse forcée, de 1 à 3 selon l'étape : Géant, il est soigné ;
 * Cyberpathe, de la menace sur chaque manigance en jeu ; Biomorphe, des dégâts indirects (à la main). Rend la
 * manigance principale achevée par cette menace, à présenter, sinon undefined.
 */
export function setVillainForm(game, card, side, layout = DEFAULT_LAYOUT) {
  const definition = definitionOf(card)
  if (card?.zone !== 'table' || !definition.forms?.[side] || card.side === side) return undefined
  card.side = side
  const form = definition.forms[side]
  const amount = Math.max(1, ['I', 'II', 'III'].indexOf(definition.stage) + 1)
  const name = `« ${cardName(card)} » ${definition.stage}`
  if (side === 2) {
    const healed = healVillain(game, card, amount)
    logMessage(game, `${name} passe sous sa forme ${form} : il est soigné de ${plural(healed, 'dégât')} (${game.counters[1].value} PV).`, true)
    return undefined
  }
  if (side === 1) {
    const sideSchemes = cardsInZone(game, 'table').filter(scheme => scheme.faceUp && !scheme.isBoost && definitionOf(scheme).type === 'side_scheme')
    for (const scheme of sideSchemes) scheme.threat = (scheme.threat ?? 0) + amount
    game.counters[2].value += amount
    const onSideSchemes = sideSchemes.length ? ` et sur ${countOf(sideSchemes.length, 'manigance annexe', 'manigances annexes')}` : ''
    logMessage(game, `${name} passe sous sa forme ${form} : ${plural(amount, 'menace')} sur la manigance principale (${game.counters[2].value})${onSideSchemes}.`, true)
    return checkMainSchemeCompleted(game, layout)
  }
  logMessage(game, `${name} passe sous sa forme ${form} : infligez ${countOf(amount, 'dégât indirect', 'dégâts indirects')} à chaque joueur (à la main).`, true)
  return undefined
}

/**
 * « Défaussez des cartes du dessus du deck Rencontre jusqu'à ce qu'une carte SUPER-POUVOIR soit défaussée, il la
 * révèle » : elle entre en jeu (une manigance annexe avec sa menace, un attachement sur Apocalypse ; une traîtrise
 * attend d'être résolue). Rend la phrase du journal.
 */
export function discardUntilSuperPower(game, layout = DEFAULT_LAYOUT) {
  const discarded = []
  for (let card = encounterPile(game, 'encounterDeck').at(-1); card; card = encounterPile(game, 'encounterDeck').at(-1)) {
    if (hasTrait(card, 'super-pouvoir')) {
      const before = discarded.length ? `${countOf(discarded.length, 'carte Rencontre défaussée', 'cartes Rencontre défaussées')} avant ` : ''
      return `${before}${revealToEncounterRow(game, card, layout)}, carte SUPER-POUVOIR révélée`
    }
    moveCard(game, card, 'discard', {}, true)
    discarded.push(card)
  }
  return `${countOf(discarded.length, 'carte Rencontre défaussée', 'cartes Rencontre défaussées')} sans carte SUPER-POUVOIR : le paquet Rencontre est vide (remélangez sa défausse)`
}

/** Stades 1B et 2B d'En Sabah Nur, après l'étape 1 de la phase du méchant : 1 jeton Pouvoir, et à 4, une carte SUPER-POUVOIR. */
function powerToken(game, scheme, layout) {
  scheme.tokens = (scheme.tokens ?? 0) + 1
  if (scheme.tokens < POWER_LIMIT) return `1 jeton Pouvoir sur la manigance (${scheme.tokens})`
  scheme.tokens -= POWER_LIMIT
  return `1 jeton Pouvoir sur la manigance, ${POWER_LIMIT} en sont retirés (${scheme.tokens}) : ${discardUntilSuperPower(game, layout)}`
}

/* ---------------------------------------------------------------------------------------------------- */
/* Standard III : Poursuivi par le Passé                                                                 */
/* ---------------------------------------------------------------------------------------------------- */

/**
 * Des jetons viennent d'être posés sur Poursuivi par le Passé (face A), qui en avait `tokensBefore` : à 3 plus le nombre
 * de joueurs, ils sont tous retirés ; si votre sbire Némésis est en jeu, il s'active contre vous (à la main), sinon
 * l'environnement se retourne sur sa face B et amène votre Némésis (pursuedByThePast). Rien pour une autre carte.
 */
export function pursuitTokensAdded(game, card, tokensBefore, layout = DEFAULT_LAYOUT) {
  if (card.definitionId !== PURSUED_BY_THE_PAST_ID || card.side || (card.tokens ?? 0) <= tokensBefore || card.tokens < PURSUIT_LIMIT) return
  card.tokens = 0
  const nemesisSet = `${game.setup.hero}_nemesis`
  const nemesisMinion = cardsInZone(game, 'table').find(other => other.faceUp && definitionOf(other).set === nemesisSet && definitionOf(other).type === 'minion')
  const reached = `« ${cardName(card)} » : ${PURSUIT_LIMIT} jetons Poursuite, ils sont tous retirés`
  if (nemesisMinion) {
    logMessage(game, `${reached} ; votre sbire Némésis « ${cardName(nemesisMinion)} » est en jeu : il s'active contre vous (à jouer à la main).`, true)
    return
  }
  card.side = 1
  logMessage(game, `${reached} et l'environnement se retourne (face B).`, true)
  pursuedByThePast(game, card, layout)
}

/**
 * Poursuivi par le Passé arrivé sur sa face B, par ses jetons Poursuite (pursuitTokensAdded) ou retourné à la main
 * (rules.js SCHEME_EFFECTS, onRevealB) : votre sbire Némésis et votre manigance annexe Némésis, mis de côté, sont
 * révélés, le reste du set Némésis est mélangé dans le paquet Rencontre (putNemesisIntoPlay, qui l'écrit au journal).
 * L'environnement reste sur sa face B : le journal demande de le retourner sur sa face A à la main. Rend '' (tout est
 * déjà au journal).
 */
function pursuedByThePast(game, card, layout) {
  putNemesisIntoPlay(game, layout, card, { keepSource: true, note: 'retournez cet environnement sur sa face A, à la main (F)' })
  return ''
}

/* ---------------------------------------------------------------------------------------------------- */
/* Effets nommés dans rules.js                                                                           */
/* ---------------------------------------------------------------------------------------------------- */

/** Unus, stade 1B : 1 menace sur la Réserve de Gènes. */
function genePoolThreat(game) {
  const genePool = cardsInZone(game, 'table').find(card => card.definitionId === GENE_POOL_ID && card.faceUp)
  if (!genePool) return '« Réserve de Gènes » n\'est pas en jeu'
  genePool.threat = (genePool.threat ?? 0) + 1
  return `1 menace sur « ${cardName(genePool)} » (${genePool.threat})`
}

/** Cœur de l'Empire déjouée : la manigance se retourne (La Majestueuse Citadelle), avec la menace de départ de sa face B. */
function flipSideScheme(game, card) {
  card.side = 1
  card.threat = definitionOf(card).backStartingThreat ?? 0
  return `elle se retourne : « ${cardName(card)} » en jeu avec ${plural(card.threat, 'menace')}`
}

/** La Majestueuse Citadelle déjouée : Le Trône du Tyran, mis de côté, est révélé. */
function revealTyrantThrone(game, card, layout) {
  const throneId = scenarioRulesOf(game).apocalypse?.throneCardId
  const throne = cardsInZone(game, 'setAside').find(candidate => candidate.definitionId === throneId)
  return throne ? `${revealToEncounterRow(game, throne, layout)} est révélée` : 'Le Trône du Tyran n\'est pas de côté'
}

/** La manigance déjouée est retirée de la partie (La Majestueuse Citadelle). */
function removeFromGame(game, card) {
  moveCard(game, card, 'outOfGame', {}, true)
  return `« ${cardName(card)} » est retirée de la partie`
}

/**
 * Le Trône du Tyran déjoué, retourné : Devenu Digne (mis de côté, la face B du Trône) s'attache à Apocalypse, qui est
 * soigné de 5 PV (5 par héros). Le Trône quitte la table.
 */
function becomeWorthy(game, card, layout) {
  const villain = villainOnTable(game)
  const worthy = cardsInZone(game, 'setAside').find(candidate => candidate.definitionId === scenarioRulesOf(game).apocalypse?.worthyCardId)
  moveCard(game, card, 'outOfGame', {}, true)
  if (!villain || !worthy) return 'Devenu Digne n\'est pas de côté'
  moveCard(game, worthy, 'table', { x: villain.x, y: villain.y }, true)
  attachCard(game, worthy, villain, layout, { quiet: true })
  const healed = healVillain(game, villain, 5)
  return `elle se retourne : « ${cardName(worthy)} » est attaché à « ${cardName(villain)} », soigné de ${`${healed} PV`} (${game.counters[1].value}) ; il ne subit plus de dégâts tant qu'un sbire PRÉLAT est en jeu, et vaincu, il vous donne la victoire`
}

const EFFECTS = {
  genePoolThreat,
  revealRandomPrelate: (game, card, layout) => revealRandomPrelate(game, layout),
  flipSideScheme,
  revealTyrantThrone,
  removeFromGame,
  becomeWorthy,
  powerToken,
  discardUntilSuperPower: (game, card, layout) => discardUntilSuperPower(game, layout),
  pursuedByThePast
}

/** Un effet de la boîte nommé dans rules.js (schemeEffects, setupEffects), fait par la table ; rend sa phrase, ou undefined s'il est inconnu. */
export function runAgeOfApocalypseEffect(game, effect, card, layout = DEFAULT_LAYOUT) {
  return EFFECTS[effect]?.(game, card, layout)
}
