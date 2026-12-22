// Déplacer et changer les cartes : moveCard (la seule fonction qui change la zone d'une carte, à quelques
// exceptions près signalées), l'entrée en jeu (jetons, Tenace), jouer une carte, la prendre dans une pile,
// la retourner, l'incliner, lui donner une carte d'état, changer la forme de l'identité, poser un pion.

import { STATUS_CARDS, PAWN_KIND_BY_ID, DEFINITION_BY_CODE } from '../data.js'
import { MAIN_SCHEME_NOTES, VILLAIN_STAGE_RULES, heroRules, LINKED_CARDS_ON_DEFEAT, linkedCardCodes } from '../rules.js'
import {
  definitionOf, cardName, cardLabel, cardsInZone, cardById, isEncounterCard, isCharacter, isAlterEgo, plural,
  logMessage, uniqueId, moveToTop, moveToBottom, DECK_ZONES, DISCARD_ZONES, deckZoneOf, discardZoneOf, zoneLabel,
  scenarioRulesOf, startingThreatOf, revealHint, HERO_PILE_ZONES, heroPileOfZone, heroPileOfCard, companionCards, identityCard,
  attachmentsOf, CAPTIVES_ZONE, shuffleZone, VICTORY_ZONE, VICTORY_ZONES, hasVictory, victoryZoneOf, randomIndex, listInFrench
} from './state.js'
import { SPOTS, DEFAULT_LAYOUT, nextEncounterSpot, nextHeroSpot, revealedDealtSpot, keepCardOnTable, placeAttachments } from './layout.js'
import { unlinkAttachment } from './attachments.js'
import { refillInvocationDeck } from './piles.js'
import { runScenarioEffects, runRevealEffects } from './theHood.js'
import { syncThresholdWithVillain } from './ageOfApocalypse.js'
import { chiAfterCardPlayed, searchMinionAfterCardPlayed } from './heroAbilities.js'
import {
  crewVillainLeftTable, revealVillainStage, defeatVillain, villainHitPointsChanged, villainHitPointsBonus, villainHitPointsBonusNote
} from './villains.js'

/* ---------------------------------------------------------------------------------------------------- */
/* Déplacer une carte                                                                                    */
/* ---------------------------------------------------------------------------------------------------- */

/** Les zones d'où une carte mise en jeu ou défaussée ferme le mulligan : la main et le paquet du joueur. */
const MULLIGAN_ENDING_ZONES = ['hand', 'playerDeck']

/**
 * Déplace une carte vers une zone.
 *   targetZone  la zone d'arrivée ; 'deck' ou n'importe quelle pioche désigne la pioche propre à la carte,
 *               'discard' ou n'importe quelle défausse sa défausse propre (joueur, Rencontre, Invocation…)
 *   options     {x, y} position sur la table ; faceDown : posée face cachée ; bottom : sous la pioche ;
 *               layout : la disposition de la table, pour garder la carte entière sur la table
 *               (keepCardOnTable) et placer ce qu'amène la défaite du méchant ; effectsLayout : la même, seulement
 *               pour ce que fait la carte en arrivant (les cartes que vous attribue un stade de The Hood, le sbire
 *               que met en jeu Traqué ou Moon Knight), sans
 *               ramener la carte sur la table
 *   quiet       ne rien écrire au journal (l'appelant écrit son propre message)
 * Un pion qui quitte la table disparaît. Ce que fait la carte en arrivant :
 *   - en quittant la table, elle est remise à zéro (jetons, dégâts, menace, cartes d'état, inclinaison,
 *     face A ; l'identité revient en alter ego) ;
 *   - dans une pioche ou le deck Alliés captifs elle est face cachée (le deck Invocation, lui, est face visible) ; dans la main ou
 *     une défausse, face visible ; ailleurs elle garde sa face, sauf si elle arrive d'une autre zone ;
 *   - une carte au mot-clé Victoire qui quitte le jeu pour sa défausse va dans sa pile Victoire, face visible : celle
 *     du joueur (state.js VICTORY_ZONE), ou celle des cartes Rencontre (ENCOUNTER_VICTORY_ZONE), si elle était en jeu
 *     (face visible, pas un boost) ; une carte de joueur à cartes liées qui y arrive fait son « Une fois vaincue »
 *     (linkedCardsAfterDefeat : Double-Cross) ;
 *   - en entrant en jeu face visible : ses jetons d'entrée et sa carte Tenace (enterPlay), la menace de départ
 *     d'une manigance annexe (glissée depuis « De côté », où attend celle du set Némésis), et un
 *     environnement défausse les autres si le scénario le veut, ou les autres SITUATION (discardOtherEnvironments) ;
 *   - une étape du méchant ou une manigance principale qui arrive de « De côté » met à jour son compteur ;
 *   - une manigance qui donne des PV au méchant (Klaw « l'Immortel ») les lui donne en entrant en jeu, et
 *     les lui reprend en sortant (villainHitPointsChanged) ;
 *   - un des Démolisseurs qui quitte la table emmène sa manigance, et les colonnes de sa droite se resserrent
 *     (crewVillainLeftTable) ;
 *   - le deck Invocation vidé se remélange (refillInvocationDeck), sans pénalité ; le paquet du joueur et le
 *     paquet Rencontre vidés, eux, ne se reconstituent qu'à la main (shuffleDiscardIntoDeck) ;
 *   - une carte de la main ou du paquet du joueur qui arrive sur la table ou dans une défausse met fin au
 *     mulligan (mulliganTaken) ;
 *   - une amélioration du registre de campagne qui arrive dans une défausse est notée (noteDiscardedUpgrade) ;
 *   - une carte attachée qui bouge se détache (sa cible perd ce qu'elle lui donnait, attachments.js), sauf avec
 *     l'option keepAttached ; une carte qui porte des cartes attachées les emmène sur la table (placeAttachments),
 *     et elles sont défaussées quand elle quitte le jeu.
 * Rend ce qu'a donné la défaite du méchant (defeatVillain), tombé à 0 PV quand une telle manigance est
 * sortie du jeu ou qu'une carte attachée lui a repris ses PV, pour que l'écran le présente ; sinon undefined.
 */
export function moveCard(game, card, targetZone, options = {}, quiet = false) {
  if (card.isPawn) {
    movePawn(game, card, targetZone, options, quiet)
    return undefined
  }
  // une carte attachée qu'on déplace (glissée ailleurs, défaussée…) se détache d'abord
  const detached = card.attachedToId && !options.keepAttached ? unlinkAttachment(game, card, options.layout ?? DEFAULT_LAYOUT) : null
  let zone = targetZone
  if (zone === 'deck' || DECK_ZONES.includes(zone)) zone = deckZoneOf(game, card)
  if (zone === 'discard' || DISCARD_ZONES.includes(zone)) zone = discardZoneOf(game, card)
  const fromZone = card.zone
  // en jeu : face visible sur la table, pas un boost (on ne fait que le regarder)
  const wasInPlay = fromZone === 'table' && card.faceUp && !card.isBoost
  // une carte au mot-clé Victoire qui quitte le jeu pour sa défausse va dans sa pile Victoire (state.js VICTORY_ZONE,
  // ENCOUNTER_VICTORY_ZONE) : une manigance annexe de joueur déjouée, un sbire PRÉLAT vaincu. Défaussée de la main ou
  // du paquet (pour payer, au mulligan), révélée en boost, elle va dans sa défausse
  if (DISCARD_ZONES.includes(zone) && zone !== 'invocationDiscard' && fromZone === 'table' && hasVictory(card)
    && (wasInPlay || !isEncounterCard(card))) zone = victoryZoneOf(card)
  // les cartes d'une pile de l'identité (Aura de la Mort de Valkyrie, Sens de Daredevil…) : « Mettre de côté » les
  // y range ; une amélioration Sens qui quitte le jeu y retourne, dessous (returnsUnder)
  const heroPile = heroPileOfCard(game, card)
  const leavesPlay = fromZone === 'table' && zone !== 'table'
  if (heroPile && (zone === 'setAside' || (heroPile.returnsUnder && leavesPlay))) zone = heroPile.zone
  // le mulligan se fait avant de jouer : une carte de la main ou du paquet du joueur mise en jeu ou défaussée y
  // met fin. Chercher dans le paquet Rencontre, révéler une carte, prendre une carte mise de côté ou déplacer
  // une carte de la table le laissent ouvert, comme la mise en place, qui pose ses propres cartes (newGame)
  if (MULLIGAN_ENDING_ZONES.includes(fromZone) && (zone === 'table' || DISCARD_ZONES.includes(zone))) game.mulliganTaken = true
  if (DISCARD_ZONES.includes(zone)) noteDiscardedUpgrade(game, card)
  card.zone = zone

  if (zone !== 'table') resetCard(card)
  if (DECK_ZONES.includes(zone) || zone === CAPTIVES_ZONE) {
    card.faceUp = zone === 'invocationDeck'
    if (options.bottom) moveToBottom(game, card)
    else moveToTop(game, card)
  } else if (HERO_PILE_ZONES.includes(zone)) {
    // une pile de l'identité : face cachée ou visible selon la pile ; dessous si elle y retourne (Sens), mélangée si
    // elle y est mélangée (Ninja)
    const pile = heroPileOfZone(game, zone)
    card.faceUp = !pile?.faceDown
    if (options.bottom || pile?.returnsUnder) moveToBottom(game, card)
    else moveToTop(game, card)
    if (pile?.shufflesIn && fromZone !== zone) shuffleZone(game, zone)
  } else {
    if (fromZone !== 'table' || zone === 'hand' || DISCARD_ZONES.includes(zone) || VICTORY_ZONES.includes(zone)) card.faceUp = !options.faceDown
    moveToTop(game, card)
  }
  if (zone === 'table') {
    card.x = options.x ?? card.x
    card.y = options.y ?? card.y
    card.zIndex = ++game.topZIndex
    // posée à la main (glissée) : toujours entière sur la table, remontée si elle dépasse du bas
    if (options.layout) keepCardOnTable(card, options.layout)
    // ses cartes attachées la suivent, et restent juste sous elle
    placeAttachments(game, card, options.layout ?? DEFAULT_LAYOUT)
  }

  const entersPlayFaceUp = zone === 'table' && fromZone !== 'table' && card.faceUp
  const entryTokensText = entersPlayFaceUp ? enterPlay(card) : ''
  // une manigance annexe qui entre en jeu, glissée depuis une pile (la manigance du set Némésis, mise de côté à la
  // mise en place ; une manigance prise dans le paquet Rencontre) : sa menace de départ, comme révélée
  const startingThreatText = entersPlayFaceUp && !card.isBoost && !card.threat && definitionOf(card).type === 'side_scheme'
    ? placeStartingThreat(card)
    : ''
  const enteringText = [entryTokensText, startingThreatText].filter(Boolean).join(', ')
  if (entersPlayFaceUp) discardOtherEnvironments(game, card)
  if (zone === 'table' && fromZone === 'setAside') updateCountersForNewStage(game, card, options.layout ?? options.effectsLayout ?? DEFAULT_LAYOUT)
  const isInPlay = zone === 'table' && card.faceUp && !card.isBoost
  const hitPointsChange = wasInPlay !== isInPlay ? villainHitPointsChanged(game, card, isInPlay) : null

  if (!quiet && fromZone !== zone) {
    const name = card.faceUp || fromZone === 'hand' ? `« ${cardName(card)} »` : 'Une carte face cachée'
    // une pioche, ou une pile de l'identité qui reçoit ses cartes dessous (le deck Sens de Daredevil) : sur ou sous elle
    const underHeroPile = HERO_PILE_ZONES.includes(zone) && (options.bottom || heroPileOfZone(game, zone)?.returnsUnder)
    let destination = `→ ${zoneLabel(game, zone)}`
    if (DECK_ZONES.includes(zone) || zone === CAPTIVES_ZONE) destination = `${options.bottom ? 'sous le' : 'sur le'} ${zoneLabel(game, zone)}`
    else if (underHeroPile) destination = `→ sous le ${zoneLabel(game, zone)}`
    const hitPointsText = hitPointsChange ? ` ${hitPointsChange.text}.` : ''
    const detachedText = detached?.host ? ` (${detached.text})` : ''
    logMessage(game, `${name}${detachedText} : ${zoneLabel(game, fromZone)} ${destination}${enteringText && `, avec ${enteringText}`}.${hitPointsText}`, !!hitPointsChange)
  } else if (hitPointsChange && !isInPlay) {
    // entrée sans bruit : l'appelant l'écrit (applyStartingThreat) ; une sortie l'est toujours
    logMessage(game, `« ${cardName(card)} » quitte le jeu : ${hitPointsChange.text}.`, true)
  } else if (detached?.host && !quiet) {
    // déplacée sur la table, loin de sa cible
    logMessage(game, `« ${cardName(card)} » ${detached.text}.`)
  }
  if (leavesPlay) discardAttachmentsOf(game, card)
  if (fromZone === 'table' && zone === VICTORY_ZONE) linkedCardsAfterDefeat(game, card)
  // Maître des Arts Martiaux (Iron Fist) : une carte jouée de la main sur la table pose un jeton Chi ; Traqué et Moon
  // Knight (Tigra) mettent en jeu un sbire, et Traqué s'attache à lui (heroAbilities.js)
  if (fromZone === 'hand' && zone === 'table' && card.faceUp) {
    chiAfterCardPlayed(game, card)
    searchMinionAfterCardPlayed(game, card, options.layout ?? options.effectsLayout ?? DEFAULT_LAYOUT)
  }
  if (game.crew && fromZone === 'table' && zone !== 'table' && definitionOf(card).type === 'villain') crewVillainLeftTable(game, card, options.layout ?? DEFAULT_LAYOUT)
  if (fromZone === 'invocationDeck' && zone !== 'invocationDeck' && !cardsInZone(game, 'invocationDeck').length) refillInvocationDeck(game)
  if (detached?.result) return detached.result
  return hitPointsChange?.villainDefeated ? defeatVillain(game, hitPointsChange.villain, options.layout ?? DEFAULT_LAYOUT) : undefined
}

/**
 * Une carte de joueur à cartes liées vaincue (sortie du jeu pour la pile Victoire) : son « Une fois vaincue », quand la
 * table le fait (rules.js LINKED_CARDS_ON_DEFEAT). Double-Cross : s'il n'y a pas déjà un exemplaire de Double-Cross
 * dans la pile Victoire, Backstab, Misdirect et Sabotage, encore de côté, sont mélangées dans les 10 cartes du dessus
 * du paquet Rencontre (dans tout le paquet s'il en a moins). Écrit le journal.
 */
function linkedCardsAfterDefeat(game, card) {
  const code = definitionOf(card).code
  const rule = LINKED_CARDS_ON_DEFEAT[code]
  if (!rule) return
  const defeated = `« ${cardName(card)} » vaincue`
  if (rule.unlessInVictory && cardsInZone(game, VICTORY_ZONE).some(other => other !== card && definitionOf(other).code === code)) {
    logMessage(game, `${defeated} : un autre exemplaire est déjà dans la pile Victoire, ses cartes liées restent de côté.`)
    return
  }
  // ses cartes liées encore de côté (dans une pile de l'identité, ou glissées dans « De côté »)
  const linkedCodes = linkedCardCodes([code])
  const linked = game.cards.filter(other => [...HERO_PILE_ZONES, 'setAside'].includes(other.zone) && linkedCodes.includes(definitionOf(other).code))
  if (!linked.length) {
    logMessage(game, `${defeated} : ses cartes liées ne sont plus de côté, rien n'est mélangé.`)
    return
  }
  const top = cardsInZone(game, 'encounterDeck').slice(-rule.shuffleIntoEncounterTop)
  for (const other of linked) moveCard(game, other, 'encounterDeck', {}, true)
  // les cartes liées et les N du dessus : remises sur le paquet dans un ordre tiré au hasard
  const group = [...top, ...linked]
  while (group.length) moveToTop(game, group.splice(randomIndex(group.length), 1)[0])
  const names = listInFrench(linked.map(other => `« ${cardName(other)} »`))
  const where = top.length >= rule.shuffleIntoEncounterTop
    ? `dans les ${top.length} cartes du dessus du paquet Rencontre`
    : `dans tout le paquet Rencontre (${plural(top.length, 'carte')} avant elles)`
  logMessage(game, `${defeated} : ${names}, ${linked.length > 1 ? 'mises de côté, sont mélangées' : 'mise de côté, est mélangée'} ${where}.`, true)
}

/** Une carte quitte le jeu : les cartes qui lui sont attachées vont dans leur défausse. */
function discardAttachmentsOf(game, host) {
  const attachments = attachmentsOf(game, host)
  if (!attachments.length) return
  for (const attachment of attachments) {
    delete attachment.attachedToId
    moveCard(game, attachment, 'discard', {}, true)
  }
  const names = attachments.map(card => `« ${cardName(card)} »`).join(', ')
  logMessage(game, `${names} : ${attachments.length > 1 ? 'défaussées' : 'défaussée'} avec « ${cardName(host)} ».`)
}

/** Un pion se déplace sur la table (toujours entier dessus), ou disparaît s'il en sort. */
function movePawn(game, pawn, targetZone, options, quiet) {
  if (targetZone !== 'table') {
    game.cards.splice(game.cards.indexOf(pawn), 1)
    if (!quiet) logMessage(game, `Retiré de la table : ${cardName(pawn)}.`)
    return
  }
  pawn.x = options.x ?? pawn.x
  pawn.y = options.y ?? pawn.y
  pawn.zIndex = ++game.topZIndex
  if (options.layout) keepCardOnTable(pawn, options.layout)
}

/**
 * Remise à zéro d'une carte qui quitte la table : ni jetons, ni dégâts, ni menace, ni carte d'état, plus
 * inclinée, face A (l'identité revient en alter ego), plus sous une manigance ni attachée, plus reçue ni boost.
 */
/**
 * Une amélioration du registre de campagne (setup.campaignCards.upgrades) qui arrive dans une défausse : notée dans
 * game.discardedUpgrades, pour toute la partie, même si elle en ressort (remélangée dans le paquet, reprise en main).
 * Une amélioration Tech s'utilise ainsi : elle quitte le registre (game/campaignLog.js scenarioRecord, usedUpgrades).
 */
function noteDiscardedUpgrade(game, card) {
  const upgrades = game.setup?.campaignCards?.upgrades
  if (!upgrades?.includes(card.definitionId) || game.discardedUpgrades?.includes(card.definitionId)) return
  game.discardedUpgrades = [...(game.discardedUpgrades ?? []), card.definitionId]
}

function resetCard(card) {
  Object.assign(card, { exhausted: false, damage: 0, threat: 0, tokens: 0, side: card.isIdentity ? 1 : 0 })
  delete card.underSchemeId
  delete card.attachedToId
  delete card.tucked
  delete card.dealtToPlayer
  delete card.isBoost
  for (const status of STATUS_CARDS) delete card[status.id]
}

/**
 * Une nouvelle étape du méchant ou une nouvelle manigance principale arrive de « De côté » : son compteur
 * prend ses valeurs, et le journal rappelle ce qui de son « Une fois révélée » se joue à la main (rules.js
 * mainSchemes), puis dit ce que la table en a fait (rules.js schemeEffects, onRevealA : les stades 2A et 3A de The
 * Hood, la manigance annexe que met en jeu le stade 2A de Kraven, de Vermine et du Lézard).
 * Avec les Démolisseurs, le compteur du méchant suit le méchant actif : il n'est pas touché ici.
 */
function updateCountersForNewStage(game, card, layout) {
  const definition = definitionOf(card)
  if (definition.type === 'villain' && !game.crew) {
    // avec les PV que lui donne une manigance en jeu (Klaw « l'Immortel »)
    const hitPoints = definition.hitPoints + villainHitPointsBonus(game)
    Object.assign(game.counters[1], { value: hitPoints, label: `${definition.name} ${definition.stage}` })
    logMessage(game, `Nouvelle étape du méchant : ${definition.name} ${definition.stage}, ${hitPoints} PV${villainHitPointsBonusNote(game)}.`, true)
    // son « Une fois révélée » à jouer à la main, sur la face par laquelle elle arrive
    const note = VILLAIN_STAGE_RULES[definition.id]?.[card.side ? 'onRevealB' : 'onRevealA']
    if (note) logMessage(game, `« ${cardName(card)} » ${definition.stage}, une fois révélé : ${note}.`, true)
  }
  if (definition.type === 'main_scheme') {
    Object.assign(game.counters[2], { value: definition.startingThreat ?? 0, label: `Menace /${definition.threshold ?? '?'}` })
    const note = MAIN_SCHEME_NOTES[definition.id]?.onRevealA
    const done = card.side ? '' : runScenarioEffects(game, card, 'onRevealA', layout)
    let advice = 'Lisez la face A puis retournez-la.'
    if (note && done) advice = `Une fois révélée : ${note} ; fait par la table : ${done}. Retournez-la (F).`
    else if (note) advice = `Une fois révélée : ${note}. Puis retournez-la.`
    else if (done) advice = `Une fois révélée, fait par la table : ${done}. Retournez-la (F).`
    logMessage(game, `Nouvelle manigance : « ${definition.name} » (${definition.stage}). ${advice}`, true)
  }
  // Apocalypse : le seuil de la manigance est la valeur imprimée des PV de l'étape d'Apocalypse en jeu
  syncThresholdWithVillain(game)
}

/* ---------------------------------------------------------------------------------------------------- */
/* Entrer en jeu                                                                                         */
/* ---------------------------------------------------------------------------------------------------- */

/** "3 jetons Toile" : les jetons d'entrée en jeu de la face en jeu ; '' si elle n'en a pas. */
export function entryTokensText(card) {
  const definition = definitionOf(card)
  const [count, tokenName] = card.side
    ? [definition.backEntryTokens, definition.backEntryTokenName]
    : [definition.entryTokens, definition.entryTokenName]
  return count ? `${plural(count, 'jeton')}${tokenName ? ` ${tokenName}` : ''}` : ''
}

/** ", 2 jetons Munition" à ajouter au message d'une carte révélée, si elle est entrée en jeu avec des jetons. */
export const entryTokensNote = card => (entryTokensText(card) && card.tokens ? `, ${entryTokensText(card)}` : '')

/**
 * Une carte entre en jeu face visible : elle reçoit ses jetons d'entrée en jeu (Utilisations, « entre en
 * jeu avec » : Lance-toile, Hawkeye, Mitrailleuse de Crossbones…) et, avec le mot-clé Ténacité, une carte
 * d'état Tenace. Rend les jetons pour le journal ("3 jetons Toile"), ou ''.
 */
/** Une manigance annexe reçoit sa menace de départ (startingThreatOf) ; rend "3 menaces" pour le journal, ou '' sans menace. */
function placeStartingThreat(card) {
  card.threat = startingThreatOf(card)
  return card.threat ? plural(card.threat, 'menace') : ''
}

export function enterPlay(card) {
  const definition = definitionOf(card)
  if (definition.toughness) card.tough = true
  card.tokens = (card.side ? definition.backEntryTokens : definition.entryTokens) ?? card.tokens
  return entryTokensText(card)
}

/**
 * Quand un environnement entre en jeu, d'autres environnements en jeu sont défaussés : tous avec Personne ne Passe
 * (L'Homme Absorbant, rules.js oneEnvironment) ; sinon, s'il est SITUATION, les autres environnements SITUATION (Rues
 * Malfamées : « Une fois révélée : défaussez chaque autre environnement SITUATION en jeu »). Les environnements
 * permanents (Ennemi Redoutable, Poursuivi par le Passé, data : permanent) ne défaussent rien et ne le sont jamais ;
 * La Terre Sauvage, en jeu dès la mise en place sans être permanente, l'est par un autre environnement SITUATION.
 * Appelé quand une carte arrive face visible sur la table, ou y est retournée.
 */
export function discardOtherEnvironments(game, card) {
  const definition = definitionOf(card)
  if (definition.type !== 'environment' || definition.permanent) return
  const oneEnvironment = !!scenarioRulesOf(game).oneEnvironment
  const isSituation = !!definition.traits?.includes('situation')
  if (!oneEnvironment && !isSituation) return
  const others = cardsInZone(game, 'table').filter(other => other !== card && other.faceUp && !other.isBoost
    && definitionOf(other).type === 'environment' && !definitionOf(other).permanent
    && (oneEnvironment || !!definitionOf(other).traits?.includes('situation')))
  const reason = oneEnvironment ? 'un seul environnement en jeu' : 'un seul environnement SITUATION en jeu'
  for (const other of others) {
    moveCard(game, other, 'discard', {}, true)
    logMessage(game, `« ${cardName(other)} » défaussée : « ${cardName(card)} » la remplace (${reason}).`)
  }
}

/* ---------------------------------------------------------------------------------------------------- */
/* Jouer, prendre, ranger                                                                                */
/* ---------------------------------------------------------------------------------------------------- */

/**
 * Joue une carte sur la table, à la prochaine place libre de sa rangée (layout.js), face visible ou cachée ; ce
 * qu'elle fait en arrivant se place sur cette table (effectsLayout : le sbire de Traqué ou de Moon Knight).
 */
export function playToTable(game, layout, card, faceDown = false) {
  const spot = isEncounterCard(card) ? nextEncounterSpot(game, layout, card, { faceDown }) : nextHeroSpot(game, layout, card, { faceDown })
  moveCard(game, card, 'table', { ...spot, faceDown, effectsLayout: layout })
}

/**
 * Clic sur une carte dans la fenêtre d'une pile : depuis le paquet ou la défausse du joueur, elle va dans
 * la main ; depuis une autre pile, elle est mise en jeu à sa place (étape du méchant, manigance principale,
 * ou la rangée de la carte : layout.js). Une manigance annexe prend sa menace de départ ; une étape du
 * méchant posée depuis « De côté » fait son « Une fois révélée » (revealVillainStage).
 */
export function takeFromPile(game, layout, card, zone) {
  if (zone === 'playerDeck' || zone === 'playerDiscard') {
    moveCard(game, card, 'hand')
    return
  }
  const type = definitionOf(card).type
  let spot
  if (!isEncounterCard(card)) spot = nextHeroSpot(game, layout, card)
  else if (type === 'villain') spot = SPOTS.villain(layout)
  else if (type === 'main_scheme') spot = SPOTS.mainScheme(layout)
  else spot = nextEncounterSpot(game, layout, card)
  moveCard(game, card, 'table', spot)
  if (type === 'side_scheme') card.threat = startingThreatOf(card)
  if (type === 'villain' && zone === 'setAside') revealVillainStage(game, card, layout)
}

/** Range une carte dans la main juste avant la carte `beforeCardId` (ou en dernier). */
export function reorderHand(game, cardId, beforeCardId) {
  const card = cardById(game, cardId)
  if (!card) return
  game.cards.splice(game.cards.indexOf(card), 1)
  const before = beforeCardId && cardById(game, beforeCardId)
  game.cards.splice(before ? game.cards.indexOf(before) : game.cards.length, 0, card)
}

/**
 * Pose un pion libre sur la table (une sorte de PAWN_KINDS) : à l'endroit où on l'a lâché (`spot`, {x, y},
 * son coin haut gauche), sinon au milieu de la table, les suivants en ligne de part et d'autre. Toujours
 * entier sur la table. Rend le pion posé (rien pour une sorte inconnue).
 */
export function addPawn(game, layout, pawnId, spot = null) {
  const kind = PAWN_KIND_BY_ID[pawnId]
  if (!kind) return undefined
  const [width, height] = kind.size.map(size => size * layout.cardWidth)
  const pawnCount = game.cards.filter(card => card.isPawn).length
  const pawn = {
    id: uniqueId(), isPawn: true, pawn: kind.id, zone: 'table', faceUp: true,
    x: spot?.x ?? layout.width / 2 - width / 2 + ((pawnCount % 5) - 2) * layout.cardWidth * 0.6,
    y: spot?.y ?? layout.height / 2 - height / 2,
    zIndex: ++game.topZIndex, damage: 0, threat: 0, tokens: 0
  }
  game.cards.push(pawn)
  keepCardOnTable(pawn, layout)
  logMessage(game, `Sur la table : ${kind.label}.`)
  return pawn
}

/* ---------------------------------------------------------------------------------------------------- */
/* État d'une carte sur la table                                                                         */
/* ---------------------------------------------------------------------------------------------------- */

/** Incline ou redresse une carte de la table. */
export function toggleExhausted(game, card) {
  if (card.zone !== 'table' || card.isPawn) return
  card.exhausted = !card.exhausted
  logMessage(game, `${card.exhausted ? 'Inclinée' : 'Redressée'} : ${cardLabel(card)}.`)
}

/** Pose ou retire une carte d'état (stunned, confused, tough) sur un personnage de la table ; elles se cumulent. */
export function toggleStatus(game, card, statusId) {
  const status = STATUS_CARDS.find(candidate => candidate.id === statusId)
  if (!status || card.zone !== 'table' || !card.faceUp || !isCharacter(card)) return
  card[statusId] = !card[statusId]
  logMessage(game, `${cardLabel(card)} : statut ${status.label}${card[statusId] ? '' : ' retiré'}.`)
}

/** Nom d'une forme de l'identité pour le journal : "Nadia Van Dyne (alter ego)", "La Guêpe (héros Géant)". */
export function identityFormName(card, side = card.side) {
  const definition = definitionOf(card)
  if (side === 1) return `${definition.backName} (alter ego)`
  const formName = definition.forms?.[side === 2 ? 1 : 0]
  return `${side === 2 ? definition.thirdName : definition.name} (héros${formName ? ` ${formName}` : ''})`
}

/**
 * L'identité change de forme : 0 héros (face A), 1 alter ego (face B), 2 l'autre face héros (face C, La
 * Guêpe Géant) si l'identité en a une. Ses cartes d'état restent.
 */
export function setIdentityForm(game, card, side) {
  if (!card?.isIdentity || card.side === side || (side === 2 && !definitionOf(card).thirdName)) return
  card.side = side
  // la carte qui l'accompagne se retourne avec elle (la combinaison de SP//dr : face A en héros, B en alter ego)
  const companions = companionCards(game)
  for (const companion of companions) companion.side = side === 1 ? 1 : 0
  const companionNote = companions.length ? ` ; « ${cardName(companions[0])} » se retourne avec elle` : ''
  logMessage(game, `Changement de forme : ${identityFormName(card)}${companionNote}.`, true)
}

/**
 * La version suivante de l'identité (rules.js levelUp : Ironheart, ses versions 2 et 3 dans sa pile « Versions ») :
 * {card, version}, version étant son numéro (2, 3) ; null s'il n'y en a pas.
 */
export function nextIdentityVersion(game) {
  const versions = heroRules(game.setup?.hero).levelUp ?? []
  const identity = identityCard(game)
  if (!versions.length || !identity) return null
  const index = versions.indexOf(definitionOf(identity).code)
  const nextId = DEFINITION_BY_CODE[versions[index + 1]]?.id
  const card = nextId && game.cards.find(candidate => candidate.definitionId === nextId && HERO_PILE_ZONES.includes(candidate.zone))
  return card ? { card, version: index + 3 } : null
}

/**
 * Level Up! (Ironheart) : la version suivante remplace l'identité, à sa place, sur sa face héros, redressée, avec
 * ses jetons et ses cartes d'état ; l'ancienne version quitte la partie. Ses PV restent ceux du compteur. Rend la
 * nouvelle identité, ou null s'il n'y a pas de version suivante.
 */
export function levelUpIdentity(game) {
  const next = nextIdentityVersion(game)
  const identity = identityCard(game)
  if (!next || !identity) return null
  const { card, version } = next
  Object.assign(card, {
    zone: 'table', faceUp: true, side: 0, exhausted: false, isIdentity: true,
    x: identity.x, y: identity.y, zIndex: identity.zIndex, tokens: identity.tokens
  })
  for (const status of STATUS_CARDS) if (identity[status.id]) card[status.id] = true
  // les cartes attachées à l'identité passent à la nouvelle version, à la même place
  for (const attachment of attachmentsOf(game, identity)) attachment.attachedToId = card.id
  delete identity.isIdentity
  identity.zone = 'outOfGame'
  resetCard(identity)
  moveToTop(game, card)
  logMessage(game, `Level Up! : la version ${version} remplace la version ${version - 1}, sur sa face héros (${identityFormName(card)}), redressée.`, true)
  return card
}

/**
 * Retourne une carte (touche F) :
 *   - l'identité passe d'alter ego à héros (face A) et inversement ;
 *   - une carte face visible qui a un verso passe d'une face à l'autre : sur la table, la nouvelle face
 *     reçoit ses propres jetons d'entrée (Entreprise Criminelle ⇄ Accès de Folie), le compteur suit un
 *     méchant à deux faces (Norman Osborn / Le Bouffon Vert), et le journal rappelle le « Une fois
 *     révélée » de la face qui apparaît (rules.js) ;
 *   - sinon la carte passe de face cachée à face visible et inversement. Révélée sur la table, elle entre
 *     en jeu (jetons, Tenace, menace de départ) : une carte jouée face cachée, une carte Rencontre reçue
 *     ou glissée face cachée depuis le paquet ; pas un boost, qu'on ne fait que regarder, ni une carte qui
 *     porte déjà quelque chose (un double retournement par erreur ne recharge pas ses jetons). Une carte
 *     Rencontre reçue devant l'identité qui entre en jeu rejoint sa rangée (layout.js revealedDealtSpot : un
 *     sbire sous le méchant…) ; une traîtrise reste où elle est. Une
 *     manigance qui donne des PV au méchant les lui donne, retournée face visible, et les reprend, face
 *     cachée : le méchant peut en être vaincu.
 * Rend ce qu'a donné la défaite du méchant, pour que l'écran le présente ; sinon undefined.
 */
export function flipCard(game, card, layout = DEFAULT_LAYOUT) {
  if (card.isPawn) return undefined
  const definition = definitionOf(card)
  if (card.isIdentity && definition.backName) {
    setIdentityForm(game, card, isAlterEgo(card) ? 0 : 1)
    return undefined
  }
  if (card.faceUp && definition.backName) {
    turnToOtherSide(game, card, layout)
    return undefined
  }
  return turnFaceUpOrDown(game, card, layout)
}

/**
 * Une carte face visible passe sur son autre face (voir flipCard). Une manigance principale retournée sur la table fait
 * son « Une fois révélée » quand la table le peut (rules.js schemeEffects : la Tricherie des stades 1B et 2B de The
 * Hood), sinon le journal le rappelle.
 */
function turnToOtherSide(game, card, layout) {
  const definition = definitionOf(card)
  card.side = card.side ? 0 : 1
  const onTable = card.zone === 'table'
  const newSideTokens = onTable && (card.side ? definition.backEntryTokens : definition.entryTokens)
  if (newSideTokens) card.tokens = newSideTokens
  logMessage(game, `« ${definition.name} » retournée sur la face ${card.side ? 'B' : 'A'}${newSideTokens ? `, avec ${entryTokensText(card)}` : ''}.`)
  if (!onTable) return
  if (definition.type === 'villain') game.counters[1].label = `${cardName(card)} ${definition.stage}`
  const noteKey = card.side ? 'onRevealB' : 'onRevealA'
  if (definition.type === 'main_scheme') {
    const stage = card.side ? definition.backStage : definition.stage
    const note = MAIN_SCHEME_NOTES[definition.id]?.[noteKey]
    if (note) logMessage(game, `« ${cardName(card)} » (${stage}), une fois révélée : ${note}.`, true)
    const done = runScenarioEffects(game, card, noteKey, layout)
    if (done) logMessage(game, `« ${cardName(card)} » (${stage}), une fois révélée : ${done}.`, true)
  }
  if (definition.type === 'villain') {
    const note = VILLAIN_STAGE_RULES[definition.id]?.[noteKey]
    if (note) logMessage(game, `« ${cardName(card)} » ${definition.stage}, une fois révélé : ${note}.`, true)
  } else if (definition.type !== 'main_scheme') {
    // une autre carte du scénario retournée, ce que la table fait pour elle (rules.js schemeEffects)
    const done = runScenarioEffects(game, card, noteKey, layout)
    if (done) logMessage(game, `« ${definition.name} », face ${noteKey === 'onRevealB' ? 'B' : 'A'} : ${done}.`, true)
  }
}

/** Une carte passe de face cachée à face visible ou inversement (voir flipCard). Rend la défaite du méchant, ou undefined. */
function turnFaceUpOrDown(game, card, layout) {
  const definition = definitionOf(card)
  const onTable = card.zone === 'table'
  card.faceUp = !card.faceUp
  // Klaw « l'Immortel » retournée : elle entre en jeu ou en sort, et Klaw gagne ou perd ses PV (un boost,
  // qu'on ne fait que regarder, n'entre pas en jeu)
  const hitPointsChange = onTable && !card.isBoost ? villainHitPointsChanged(game, card, card.faceUp) : null
  const hitPointsText = hitPointsChange ? ` ${hitPointsChange.text}.` : ''
  if (!card.faceUp) {
    logMessage(game, `Carte retournée face cachée.${hitPointsText}`, !!hitPointsChange)
    return hitPointsChange?.villainDefeated ? defeatVillain(game, hitPointsChange.villain, layout) : undefined
  }
  const entersPlay = onTable && !card.isBoost && !card.tokens && !card.damage && !card.threat
  const details = []
  if (entersPlay) {
    details.push(enterPlay(card))
    if (definition.type === 'side_scheme') card.threat = startingThreatOf(card)
    if (card.threat) details.push(plural(card.threat, 'menace'))
    // reçue devant l'identité, elle rejoint sa rangée : un sbire sous le méchant, un allié au-dessus de l'identité…
    const spot = card.dealtToPlayer ? revealedDealtSpot(game, layout, card) : null
    if (spot) Object.assign(card, spot)
    delete card.dealtToPlayer
  }
  const detailsText = details.filter(Boolean).join(', ')
  const hint = entersPlay ? revealHint(card) : ''
  logMessage(game, `Retournée : « ${cardName(card)} »${detailsText && ` (${detailsText})`}.${hitPointsText}${hint}`, !!hitPointsChange)
  // un environnement retourné face visible entre en jeu, même en boost (Personne ne Passe)
  if (onTable) discardOtherEnvironments(game, card)
  // une carte Rencontre qui entre en jeu ainsi est révélée : ce que la table fait de son « Une fois révélée »
  if (entersPlay && definition.faction === 'encounter') runRevealEffects(game, card, layout)
  return undefined
}
