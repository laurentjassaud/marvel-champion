// Les cartes de joueur qui font regarder les X cartes du dessus du paquet Rencontre (rules.js PLAYER_CARD_ACTIONS,
// encounterTop) : Chasser les Ombres, Heimdall, Blindfold, Gambit, Angela… La ligne de leur menu (useCardMenu) ouvre
// la fenêtre de ces cartes (EncounterTopModal) ; ce qu'on y a choisi est fait ici, une fois validé
// (resolveEncounterTop) : la carte choisie posée sur le paquet, défaussée, mise en jeu, glissée sous la carte jouée ou
// ajoutée à la pile Victoire, et les autres remises dans le même ordre, dans l'ordre choisi, dessus ou dessous, ou
// mélangées dans le paquet.

import { playerCardActionOf } from '../rules.js'
import {
  definitionOf, cardName, cardsInZone, plural, logMessage, encounterPile, moveToTop, moveToBottom, shuffleZone,
  VICTORY_ZONE, VICTORY_ZONES, victoryZoneOf
} from './state.js'
import { DEFAULT_LAYOUT, nextEncounterSpot, placeAttachments } from './layout.js'
import { moveCard, entryTokensNote } from './moves.js'

/** La règle « regardez les X cartes du dessus du paquet Rencontre » de cette carte (rules.js PLAYER_CARD_ACTIONS), ou null. */
export const encounterTopRuleOf = card => (card ? playerCardActionOf(definitionOf(card))?.encounterTop ?? null : null)

/** Les manigances annexes de la pile Victoire (celle du joueur et celle des cartes Rencontre) : le X de Précognition. */
export const sideSchemesInVictory = game => VICTORY_ZONES.flatMap(zone => cardsInZone(game, zone))
  .filter(card => definitionOf(card).type === 'side_scheme').length

/**
 * X, le nombre de cartes à regarder : celui de la règle ; les manigances annexes de la pile Victoire (count
 * 'sideSchemesInVictory', Précognition) ; ou celui que le joueur donne dans la fenêtre (count 'chosen', `chosenCount`,
 * au moins minCount : Madame Web, les cartes Web-Warrior qu'il contrôle, que la table ne connaît pas).
 */
export function encounterTopCount(game, card, chosenCount = null) {
  const rule = encounterTopRuleOf(card)
  if (!rule) return 0
  if (rule.count === 'sideSchemesInVictory') return sideSchemesInVictory(game)
  if (rule.count === 'chosen') return Math.max(rule.minCount ?? 1, Math.round(chosenCount ?? 0))
  return rule.count
}

/** Les `count` cartes du dessus du paquet Rencontre en service, du dessus vers le dessous (toutes s'il en a moins ; aucune pour 0). */
export const encounterTopCards = (game, count) => (count > 0 ? encounterPile(game, 'encounterDeck').slice(-count).reverse() : [])

/**
 * Une carte qu'on peut choisir parmi celles regardées : un sbire (pick 'minion' : Angela, Hugin & Munin), une carte qui
 * n'est pas propre au scénario, hors du set du méchant (pick 'victory' : Going Undercover), n'importe laquelle sinon ;
 * aucune quand il n'y a rien à choisir (pick 'none' : Le Faucon).
 */
export function canPickFromEncounterTop(game, rule, card) {
  if (!rule || rule.pick === 'none') return false
  const definition = definitionOf(card)
  if (rule.pick === 'minion') return definition.type === 'minion'
  if (rule.pick === 'victory') return definition.set !== game.setup?.scenario
  return true
}

/** Valider demande une carte choisie, sauf si le texte dit « vous pouvez » (optional), s'il n'y a rien à choisir, ou si aucune carte ne convient (aucun sbire). */
export const encounterTopNeedsPick = (game, rule, cards) => !!rule && rule.pick !== 'none' && !rule.optional
  && cards.some(card => canPickFromEncounterTop(game, rule, card))

/** « les 3 cartes du dessus du paquet Rencontre », « les 2 cartes du paquet Rencontre » (il en a moins), « la seule carte… ». */
function lookedText(looked, count) {
  if (looked.length === 1) return count > 1 ? 'la seule carte du paquet Rencontre' : 'la carte du dessus du paquet Rencontre'
  return `les ${looked.length} cartes du ${looked.length < count ? '' : 'dessus du '}paquet Rencontre`
}

/** Ce que deviennent les cartes regardées qui n'ont pas été choisies, pour le journal (vide pour un paquet mélangé : la phrase le dit). */
function restText(rule, rest, top, bottom) {
  if (!rest.length || rule.rest === 'shuffle') return ''
  const others = rest.length > 1 ? `les ${rest.length} autres` : "l'autre"
  const are = rest.length > 1 ? 'sont remises' : 'est remise'
  if (rule.rest === 'sameOrder') return `, ${others} ${rest.length > 1 ? 'restent' : 'reste'} sur le paquet dans le même ordre`
  if (rule.rest === 'topOrBottom' && bottom.length) {
    if (!top.length) return `, ${others} ${rest.length > 1 ? 'sont mises' : 'est mise'} sous le paquet dans l'ordre choisi`
    return `, ${plural(top.length, 'carte')} ${top.length > 1 ? 'remises' : 'remise'} sur le paquet et ${bottom.length} dessous, dans l'ordre choisi`
  }
  return `, ${others} ${are} sur le paquet dans l'ordre choisi`
}

/**
 * Fait ce qu'on a choisi dans la fenêtre des cartes du dessus du paquet Rencontre de `source`, la carte jouée (rules.js
 * PLAYER_CARD_ACTIONS, encounterTop) :
 *   count     X donné par le joueur (count 'chosen' : Madame Web)
 *   chosenId  la carte choisie (canPickFromEncounterTop), ou null (« vous pouvez », aucun sbire, rien à choisir)
 *   top       les autres cartes, du dessus vers le dessous, à remettre sur le paquet (rest 'anyOrder', 'topOrBottom') :
 *             toutes, sans en oublier ni en ajouter ; absent, elles gardent leur ordre
 *   bottom    celles à mettre sous le paquet (rest 'topOrBottom'), la dernière tout au fond
 * Selon pick, la carte choisie est posée sur le paquet mélangé ('onTop'), défaussée ('discard'), mise en jeu engagée
 * avec vous ('minion', paquet mélangé ensuite), glissée face visible sous la carte jouée, en jeu, qui la porte comme une
 * carte attachée ('tuck' : seul son champ de boost dépasse), ou ajoutée à la pile Victoire Rencontre ('victory') ; les
 * autres restent ou sont remises selon rest ('sameOrder', 'anyOrder', 'topOrBottom', 'shuffle'). Ensuite, la carte jouée
 * encore sur la table est défaussée (afterwards 'discard' : un événement ; une manigance de joueur va ainsi dans la pile
 * Victoire), ou défaussée faute de carte choisie (withoutPick 'discardSource' : Angela sans sbire). Le journal le dit, et
 * pour Le Faucon (countsTreacheries) compte les traîtrises regardées.
 * Rend {looked, chosen}, ou null si le choix ne convient pas (rien ne bouge alors).
 */
export function resolveEncounterTop(game, source, { count = null, chosenId = null, top = null, bottom = [] } = {}, layout = DEFAULT_LAYOUT) {
  const rule = encounterTopRuleOf(source)
  if (!rule) return null
  const lookCount = encounterTopCount(game, source, count)
  const looked = encounterTopCards(game, lookCount)
  const chosen = chosenId ? looked.find(card => card.id === chosenId) ?? null : null
  if (chosenId && (!chosen || !canPickFromEncounterTop(game, rule, chosen))) return null
  if (!chosen && encounterTopNeedsPick(game, rule, looked)) return null
  if (chosen && rule.pick === 'tuck' && source.zone !== 'table') return null
  const rest = looked.filter(card => card !== chosen)
  // l'ordre donné reprend exactement les autres cartes
  const ordered = ['anyOrder', 'topOrBottom'].includes(rule.rest) && top
  const topCards = ordered ? top.map(id => rest.find(card => card.id === id)) : rest
  const bottomCards = ordered && rule.rest === 'topOrBottom' ? bottom.map(id => rest.find(card => card.id === id)) : []
  const placed = [...topCards, ...bottomCards]
  if (placed.includes(undefined) || new Set(placed).size !== rest.length) return null

  const name = `« ${cardName(source)} »`
  const seen = lookedText(looked, lookCount)
  const seenVerb = looked.length > 1 ? 'regardées' : 'regardée'
  let text
  let important = false
  if (!looked.length) {
    text = rule.count === 'sideSchemesInVictory' && !lookCount
      ? 'aucune manigance annexe dans la pile Victoire (X = 0), aucune carte à regarder'
      : 'le paquet Rencontre est vide, aucune carte à regarder'
  } else if (rule.pick === 'onTop') {
    shuffleZone(game, 'encounterDeck')
    moveToTop(game, chosen)
    text = looked.length > 1
      ? `« ${cardName(chosen)} », choisie parmi ${seen}, est posée sur le paquet, mélangé`
      : `« ${cardName(chosen)} », seule carte du paquet Rencontre, y reste`
  } else if (rule.pick === 'minion') {
    if (chosen) moveCard(game, chosen, 'table', nextEncounterSpot(game, layout, chosen), true) // face visible, avec ses jetons
    shuffleZone(game, 'encounterDeck')
    const ready = rule.readiesPerBoostIcon ? ' : redressez 1 personnage que vous contrôlez par icône (étoile et boost) de son champ de boost' : ''
    text = chosen
      ? `« ${cardName(chosen)} » (sbire), trouvé parmi ${seen}, entre en jeu engagé avec vous${entryTokensNote(chosen)}${ready} ; paquet Rencontre mélangé`
      : `aucun sbire parmi ${seen} ; paquet Rencontre mélangé`
    important = true
  } else {
    if (chosen && rule.pick === 'discard') moveCard(game, chosen, 'discard', {}, true)
    if (chosen && rule.pick === 'victory') moveCard(game, chosen, victoryZoneOf(chosen), {}, true)
    if (chosen && rule.pick === 'tuck') {
      // posée face cachée, elle n'entre pas en jeu (ni jetons, ni menace, ni environnement) ; puis retournée
      moveCard(game, chosen, 'table', { x: source.x, y: source.y, faceDown: true }, true)
      chosen.faceUp = true
      chosen.attachedToId = source.id
      chosen.tucked = true // elle dépasse par le bas, seul son champ de boost visible (layout.js attachmentSpot)
      chosen.zIndex = 0 // la plus éloignée de la carte qui la porte
      placeAttachments(game, source, layout)
    }
    if (ordered) {
      // du dessous vers le dessus : la première de `top` finit sur le paquet ; la dernière de `bottom`, tout au fond
      for (const card of [...topCards].reverse()) moveToTop(game, card)
      for (const card of bottomCards) moveToBottom(game, card)
    }
    const others = restText(rule, rest, topCards, bottomCards)
    if (rule.pick === 'none') {
      // Le Faucon : 1 menace retirée d'une manigance par traîtrise regardée, à la main (il peut y avoir plusieurs manigances)
      const treacheries = looked.filter(card => definitionOf(card).type === 'treachery').length
      let counted = ''
      if (rule.countsTreacheries && treacheries) counted = ` : ${plural(treacheries, 'traîtrise')}, retirez 1 menace d'une manigance${treacheries > 1 ? ' pour chacune' : ''}`
      else if (rule.countsTreacheries) counted = ' : aucune traîtrise'
      text = `${seen} ${seenVerb}${counted}`
    } else if (rule.pick === 'tuck') {
      text = `« ${cardName(chosen)} », choisie parmi ${seen}, est glissée sous ${name}, seul son champ de boost visible${others}`
    } else if (chosen) {
      const fate = rule.pick === 'victory' ? 'va dans la pile Victoire Rencontre' : 'est défaussée'
      text = `parmi ${seen}, « ${cardName(chosen)} » ${fate}${others}`
    } else {
      text = `${seen} ${seenVerb}, ${rule.pick === 'victory' ? 'aucune dans la pile Victoire' : 'aucune défaussée'}${others}`
    }
  }

  // la carte jouée : défaussée, son effet résolu (un événement), ou faute de carte choisie (Angela sans sbire)
  let sourceText = ''
  const discardsSource = source.zone === 'table' && (rule.afterwards === 'discard' || (rule.withoutPick === 'discardSource' && !chosen))
  if (discardsSource) {
    moveCard(game, source, 'discard', { layout }, true)
    if (source.zone === VICTORY_ZONE) sourceText = ` ; ${name} va dans votre pile Victoire`
    else sourceText = rule.afterwards === 'discard' ? ' ; la carte jouée est défaussée' : ` ; ${name} est défaussée`
  }
  logMessage(game, `${name} : ${text}${sourceText}.`, important)
  return { looked, chosen }
}
