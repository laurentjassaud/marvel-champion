// Capacités de héros que la table fait elle-même pendant la partie (la mise en place est dans setup.js) : les jetons
// Chi d'Iron Fist (rules.js chi), le sbire que mettent en jeu Traqué et Moon Knight de Tigra (rules.js
// searchesMinion) et les cartes Temporaires (« Temporary » sur MarvelCDB : fiche `temporary` ; rules.js
// keepsTemporary). Le deck Ninja et la carte de boost de Vilenie d'Elektra sont dans piles.js.

import { DEFINITION_BY_CODE, STATUS_CARDS } from '../data.js'
import { heroRules } from '../rules.js'
import {
  definitionOf, cardName, cardsInZone, identityCard, isAlterEgo, isEncounterCard, traitsOf, plural, listInFrench, logMessage,
  encounterPile, shuffleZone
} from './state.js'
import { DEFAULT_LAYOUT, nextEncounterSpot, placeAttachments } from './layout.js'
import { moveCard, entryTokensNote } from './moves.js'

/** La règle des jetons Chi du héros de la partie (rules.js chi), ou null. */
const chiRuleOf = game => heroRules(game.setup?.hero).chi ?? null

/**
 * Maître des Arts Martiaux (Iron Fist, sous forme de héros) : une carte du joueur jouée de la main sur la table, face
 * visible, pose 1 jeton Chi sur l'identité ; sur la carte qui les prend à sa place (rules.js chi.redirectTo : Manque
 * de Chi) si elle est en jeu, défaussée quand elle en a `keep`. Rien pour un autre héros, ni en alter ego.
 */
export function chiAfterCardPlayed(game, card) {
  const rule = chiRuleOf(game)
  const identity = identityCard(game)
  if (!rule || !identity || isAlterEgo(identity) || card === identity || isEncounterCard(card)) return
  const redirectId = DEFINITION_BY_CODE[rule.redirectTo]?.id
  const instead = redirectId ? cardsInZone(game, 'table').find(other => other.definitionId === redirectId && other.faceUp) : null
  const holder = instead ?? identity
  holder.tokens = (holder.tokens || 0) + 1
  const played = `« ${cardName(card)} » jouée`
  if (instead && instead.tokens >= rule.keep) {
    moveCard(game, instead, 'discard', {}, true)
    logMessage(game, `${played} : 1 jeton ${rule.tokenName} sur « ${cardName(instead)} » à la place ; à ${rule.keep}, elle est défaussée.`, true)
    return
  }
  logMessage(game, `${played} : 1 jeton ${rule.tokenName} sur « ${cardName(holder)} » (${holder.tokens})${instead ? ' à la place' : ''}.`)
}

/** Les noms des cartes d'état (data.js STATUS_CARDS) pour le journal : « une carte d'état Sonné », « les cartes d'état Sonné et Désorienté ». */
function statusesText(statuses) {
  const labels = statuses.map(id => STATUS_CARDS.find(status => status.id === id)?.label ?? id)
  return labels.length > 1 ? `les cartes d'état ${listInFrench(labels)}` : `une carte d'état ${labels[0]}`
}

/**
 * Traqué et Moon Knight (Tigra) : une carte de rules.js searchesMinion, jouée de la main sur la table face visible,
 * met en jeu un sbire (Traqué, en coût additionnel : « cherchez un sbire dans le paquet Rencontre et sa défausse,
 * mettez-le en jeu engagé avec vous ; attachez-lui Traqué et sonnez-le » ; Moon Knight, en réponse forcée : « …
 * sonnez-le et désorientez-le »). Le premier sbire trouvé, du dessus du paquet Rencontre vers le bas, sinon dans la
 * défausse Rencontre, entre en jeu à la prochaine place de la rangée Rencontre, avec ses cartes d'état ; avec
 * `attach`, la carte s'attache à lui (sans passer par canAttach : la fiche de Traqué ne dit pas « Attach to ») ; le
 * paquet Rencontre est mélangé. Sans sbire, un coût (`cost`) ne se paie pas : la carte revient dans la main ; sinon
 * elle reste en jeu.
 */
export function searchMinionAfterCardPlayed(game, card, layout = DEFAULT_LAYOUT) {
  const rule = heroRules(game.setup?.hero).searchesMinion?.find(entry => DEFINITION_BY_CODE[entry.code]?.id === card.definitionId)
  if (!rule || card.zone !== 'table' || !card.faceUp) return
  const isMinion = candidate => definitionOf(candidate).type === 'minion'
  // le dessus d'une pile est sa dernière carte
  const minion = [...encounterPile(game, 'encounterDeck')].reverse().find(isMinion)
    ?? [...encounterPile(game, 'encounterDiscard')].reverse().find(isMinion)
  const played = `« ${cardName(card)} » jouée`
  if (!minion) {
    const none = `${played} : aucun sbire dans le paquet Rencontre ni dans sa défausse`
    if (!rule.cost) {
      logMessage(game, `${none}.`)
      return
    }
    moveCard(game, card, 'hand', {}, true)
    logMessage(game, `${none}, son coût additionnel ne peut être payé ; elle revient dans la main.`, true)
    return
  }
  const from = minion.zone === 'encounterDeck' ? 'pris dans le paquet Rencontre' : 'pris dans la défausse Rencontre'
  moveCard(game, minion, 'table', nextEncounterSpot(game, layout, minion), true) // face visible, avec ses jetons (enterPlay)
  const statuses = rule.statuses ?? []
  for (const status of statuses) minion[status] = true
  if (rule.attach) {
    card.attachedToId = minion.id
    card.zIndex = 0 // la plus éloignée de sa cible : sous les cartes déjà attachées
    placeAttachments(game, minion, layout)
  }
  shuffleZone(game, 'encounterDeck')
  const statusText = statuses.length ? `, avec ${statusesText(statuses)}` : ''
  const attachText = rule.attach ? ` ; « ${cardName(card)} » lui est attachée` : ''
  logMessage(game, `${played} : « ${cardName(minion)} » (sbire), ${from}, entre en jeu engagé avec vous${entryTokensNote(minion)}${statusText}${attachText} ; paquet Rencontre mélangé.`, true)
}

/**
 * Maître des Arts Martiaux, après la phase du joueur (Iron Fist, sous forme de héros) : au-delà de `keep` jetons Chi sur
 * l'identité, les autres sont retirés et elle est soignée d'autant, jusqu'à ses PV imprimés.
 */
export function chiAfterPlayerPhase(game) {
  const rule = chiRuleOf(game)
  const identity = identityCard(game)
  if (!rule || !identity || isAlterEgo(identity) || (identity.tokens || 0) <= rule.keep) return
  const removed = identity.tokens - rule.keep
  identity.tokens = rule.keep
  const counter = game.counters[0]
  const maximum = Math.max(counter.value, definitionOf(identity).hitPoints ?? counter.value)
  const healed = Math.min(removed, maximum - counter.value)
  counter.value += healed
  const removedText = `${plural(removed, 'jeton')} ${rule.tokenName} retiré${removed > 1 ? 's' : ''}`
  const healText = healed ? `soin de ${healed} : ${counter.value} PV` : 'aucun dégât à soigner'
  logMessage(game, `Maître des Arts Martiaux : ${removedText} de « ${cardName(identity)} » (${rule.keep} gardés), ${healText}.`, true)
}

/**
 * Fin du round : les cartes Temporaires du joueur en jeu, face visible, sont défaussées ; sous forme d'alter ego, celles
 * du trait de rules.js keepsTemporary restent (Danny Rand : « vos cartes Technique perdent Temporaire »).
 */
export function discardTemporaryCards(game) {
  const identity = identityCard(game)
  const keptTrait = heroRules(game.setup?.hero).keepsTemporary?.trait
  const keeps = card => !!keptTrait && !!identity && isAlterEgo(identity) && traitsOf(card).includes(keptTrait)
  const temporary = cardsInZone(game, 'table').filter(card => !isEncounterCard(card) && card.faceUp && !card.isBoost
    && !card.underSchemeId && definitionOf(card).temporary && !keeps(card))
  if (!temporary.length) return
  for (const card of temporary) moveCard(game, card, 'discard', {}, true)
  const several = temporary.length > 1
  const names = listInFrench(temporary.map(card => `« ${cardName(card)} »`))
  logMessage(game, `Fin du round : ${names} (Temporaire${several ? 's' : ''}) ${several ? 'défaussées' : 'défaussée'}.`, true)
}
