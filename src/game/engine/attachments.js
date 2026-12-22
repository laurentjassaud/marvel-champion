// Les cartes attachées. Une carte qui s'attache (sa fiche a une règle `attachTo`, game/attachRules.js) se lâche sur
// une carte de la table qui peut la recevoir : elle glisse dessous (layout.js placeAttachments), décalée vers la
// gauche et vers le bas pour qu'on voie son nom et son bas, et la porte (`attachedToId`). C'est le joueur qui la
// lâche sur sa cible.
//
// Le moteur n'attache lui-même que ce que les règles nomment : la carte d'une mise en place (rules.js setupSteps
// attachToVillain : la Queue du Scorpion), celle que révèle une étape du méchant (revealCardId), la Queue du
// Scorpion qui revient à la fin de la phase du méchant (returnCardToVillain), et Traqué de Tigra, attachée au sbire
// que son coût met en jeu (rules.js searchesMinion, heroAbilities.js).
//
// Ensuite (moves.js, villains.js) : elle suit sa cible quand celle-ci bouge ; elle est défaussée quand sa cible
// quitte le jeu ; elle passe à l'étape suivante du méchant ou au stade suivant de la manigance principale, qui
// prennent la place de sa cible. La glisser ailleurs, ou « Détacher » (son menu ou celui de sa cible), la détache.
//
// Ce qu'elle donne en chiffres à sa cible (`attachBonus`) :
//   hitPoints  des PV : le compteur du méchant ou de votre identité les gagne (et les perd quand elle s'en va :
//              le méchant peut alors être vaincu) ; un allié ou un sbire, lui, n'est vaincu qu'avec eux
//              (villains.js stepCounter) ; un des Démolisseurs les compte avec les PV de sa carte ;
//   threshold  du seuil de menace de la manigance principale (Sous Surveillance : +4, villains.js
//              effectiveThreatThreshold) ; repris, la manigance peut être achevée aussitôt.
// L'écran montre toujours ces chiffres sous la forme (+x) (HudCounter).

import { definitionOf, cardName, cardsInZone, attachmentsOf, hostOf, characterHitPoints, logMessage, zoneLabel, scenarioRulesOf } from './state.js'
import { DEFAULT_LAYOUT, cardSize, keepCardOnTable, placeAttachments } from './layout.js'
import { moveCard, entryTokensNote } from './moves.js'
import { defeatVillain, syncVillainCounterWithActive, checkMainSchemeCompleted, threatCounterScheme } from './villains.js'

/** Un allié ou un sbire : ses PV sont ceux de sa carte, et il est vaincu quand ses dégâts les atteignent. */
const CHARACTER_CARD_TYPES = ['ally', 'minion']

/** Les sortes de cible (attachRules.js ATTACH_TARGETS) que cette carte de la table peut être. */
export function attachTargetsOf(card) {
  const type = definitionOf(card).type
  if (card.isIdentity) return ['identity', 'character', 'any_character']
  if (type === 'villain') return ['villain', 'enemy', 'any_character']
  if (type === 'minion') return ['minion', 'enemy', 'any_character']
  if (type === 'ally') return ['ally', 'character', 'any_character']
  if (['main_scheme', 'side_scheme', 'environment'].includes(type)) return [type]
  return []
}

/**
 * La carte peut être attachée à cette carte de la table : elle s'attache à cette sorte de carte et sa face est
 * connue (dans la main, une défausse, sur la table face visible ; jamais celle du dessus d'une pioche, qu'on ne
 * doit pas deviner) ; la cible est face visible sur la table, et n'est ni un pion, ni un boost, ni elle-même
 * attachée ou posée sous une manigance. Une carte qui porte déjà des cartes attachées ne s'attache pas.
 */
export function canAttach(game, card, host) {
  if (!card || !host || card === host || card.isPawn || host.isPawn) return false
  const attachTo = definitionOf(card).attachTo
  if (!attachTo || !card.faceUp || card.isBoost || card.attachedToId === host.id || attachmentsOf(game, card).length) return false
  if (host.zone !== 'table' || !host.faceUp || host.isBoost || host.attachedToId || host.underSchemeId) return false
  return attachTargetsOf(host).includes(attachTo)
}

/**
 * Les PV qu'une carte attachée donne à sa cible : donnés (sign 1, elle vient d'être attachée) ou repris (sign -1,
 * elle vient d'être détachée). Rend {text, result} : la fin de la phrase du journal (« , Piledriver gagne 3 PV
 * (14 PV) »), et ce qu'a donné la défaite de la cible, à présenter (le méchant vaincu, defeatVillain).
 */
function changeHitPoints(game, card, host, sign, layout) {
  const hitPoints = definitionOf(card).attachBonus?.hitPoints
  if (!hitPoints) return { text: '' }
  const verb = sign > 0 ? 'gagne' : 'perd'
  const type = definitionOf(host).type
  if (host.isIdentity || (type === 'villain' && !game.crew)) {
    const counter = game.counters[host.isIdentity ? 0 : 1]
    counter.value = Math.max(0, counter.value + sign * hitPoints)
    const defeated = sign < 0 && type === 'villain' && counter.value === 0
    return { text: `, ${cardName(host)} ${verb} ${hitPoints} PV (${counter.value} PV)`, result: defeated ? defeatVillain(game, host, layout) : undefined }
  }
  const hitPointsLeft = characterHitPoints(game, host) - (host.damage ?? 0)
  const text = `, ${cardName(host)} ${verb} ${hitPoints} PV`
  if (type === 'villain') {
    // un des Démolisseurs : ses PV sont ceux de sa carte, le compteur suit le méchant actif
    syncVillainCounterWithActive(game)
    return { text: `${text} (${Math.max(0, hitPointsLeft)} PV)`, result: sign < 0 && hitPointsLeft <= 0 ? defeatVillain(game, host, layout) : undefined }
  }
  if (sign < 0 && CHARACTER_CARD_TYPES.includes(type) && hitPointsLeft <= 0) {
    moveCard(game, host, 'discard', { layout }, true)
    return { text: `${text} : vaincu, à la défausse` }
  }
  return { text }
}

/** Le seuil de menace qu'une carte attachée donne à la manigance qui la porte, donné (sign 1) ou repris (sign -1) ; repris, la manigance principale peut être achevée. */
function changeThreshold(game, card, host, sign) {
  const threshold = definitionOf(card).attachBonus?.threshold
  if (!threshold) return { text: '' }
  const text = `, seuil de menace ${sign > 0 ? '+' : '−'}${threshold}`
  return { text, result: sign < 0 && threatCounterScheme(game) === host ? checkMainSchemeCompleted(game) : undefined }
}

/**
 * Attache une carte à une carte de la table (canAttach), qu'on vient de lâcher dessus : depuis la main, une pile ou
 * la table (elle quitte alors la carte qui la portait). Elle entre en jeu si elle n'y était pas (jetons d'entrée,
 * fin du mulligan : moveCard), glisse sous sa cible, après les cartes déjà attachées, et lui donne ce qu'elle
 * donne (PV, seuil). Rend ce qu'a donné le départ de son ancienne cible, à présenter ; sinon undefined.
 *   quiet  ne pas l'écrire au journal : le moteur l'attache et l'écrit à sa façon (mise en place, étape du méchant)
 */
export function attachCard(game, card, host, layout = DEFAULT_LAYOUT, { quiet = false } = {}) {
  if (!canAttach(game, card, host)) return undefined
  const fromZone = card.zone
  const previous = card.attachedToId ? unlinkAttachment(game, card, layout) : null
  if (card.zone !== 'table') moveCard(game, card, 'table', { x: host.x, y: host.y }, true)
  card.attachedToId = host.id
  card.zIndex = 0 // la plus éloignée de sa cible : sous les cartes déjà attachées
  placeAttachments(game, host, layout)
  const hitPoints = changeHitPoints(game, card, host, 1, layout)
  const threshold = changeThreshold(game, card, host, 1)
  const origin = fromZone === 'table' ? (previous?.host ? ` (${previous.text})` : '') : ` (${zoneLabel(game, fromZone)})`
  if (!quiet) logMessage(game, `« ${cardName(card)} »${origin} : attachée à « ${cardName(host)} »${entryTokensNote(card)}${hitPoints.text}${threshold.text}.`)
  return previous?.result
}

/**
 * Fin de la phase du méchant : la carte qui revient au méchant (rules.js returnsToVillain : « si la Queue du Scorpion
 * n'est pas attachée à Scorpion, mettez-la en jeu et attachez-la à Scorpion »), si elle ne lui est pas attachée, est
 * prise où qu'elle soit (de côté, défausse, paquet Rencontre, ailleurs sur la table ; jamais hors jeu), retournée
 * face visible et attachée au méchant. Rend la phrase du journal, ou '' si rien n'a changé.
 */
export function returnCardToVillain(game, layout = DEFAULT_LAYOUT) {
  const cardId = scenarioRulesOf(game).returnsToVillain
  const villain = cardId && !game.crew ? cardsInZone(game, 'table').find(card => definitionOf(card).type === 'villain') : null
  const card = villain && game.cards.find(candidate => candidate.definitionId === cardId && candidate.zone !== 'outOfGame')
  if (!card || card.attachedToId === villain.id) return ''
  const fromZone = card.zone
  if (card.zone !== 'table') moveCard(game, card, 'table', { x: villain.x, y: villain.y }, true)
  // sur la table, face cachée (un boost, une carte reçue) : elle se retourne
  card.faceUp = true
  delete card.isBoost
  delete card.dealtToPlayer
  attachCard(game, card, villain, layout, { quiet: true })
  if (card.attachedToId !== villain.id) return ''
  const text = `Fin de la phase du méchant, interruption forcée de « ${cardName(villain)} » : « ${cardName(card)} » (${zoneLabel(game, fromZone)}) en jeu, attachée à « ${cardName(villain)} ».`
  logMessage(game, text, true)
  return text
}

/**
 * Défait le lien d'une carte attachée (glissée ailleurs, défaussée, détachée) : sa cible perd ce qu'elle lui
 * donnait, et les autres cartes attachées se resserrent. Rend {host, text, result} : sa cible, la phrase du journal
 * (« détachée de « Rhino » »…) et ce qu'a donné la défaite de la cible, à présenter.
 */
export function unlinkAttachment(game, card, layout = DEFAULT_LAYOUT) {
  const host = hostOf(game, card)
  delete card.attachedToId
  delete card.tucked
  if (!host) return { host: null, text: '' }
  const hitPoints = changeHitPoints(game, card, host, -1, layout)
  const threshold = changeThreshold(game, card, host, -1)
  if (host.zone === 'table') placeAttachments(game, host, layout, { restack: false })
  return { host, text: `détachée de « ${cardName(host)} »${hitPoints.text}${threshold.text}`, result: hitPoints.result ?? threshold.result }
}

/**
 * « Détacher » (menu de la carte attachée ou de sa cible) : elle reste en jeu, posée à droite de sa cible, devant
 * les autres cartes. Rend ce qu'a donné la défaite de la cible (PV repris), à présenter ; sinon undefined.
 */
export function detachCard(game, card, layout = DEFAULT_LAYOUT) {
  const host = hostOf(game, card)
  if (!host) return undefined
  const { text, result } = unlinkAttachment(game, card, layout)
  Object.assign(card, { x: host.x + cardSize(host, layout.cardWidth).width + layout.cardWidth * 0.15, y: host.y, zIndex: ++game.topZIndex })
  keepCardOnTable(card, layout)
  logMessage(game, `« ${cardName(card)} » ${text}.`)
  return result
}

/**
 * Une carte qui va être remplacée (étape du méchant vaincue, stade de manigance achevé) lâche ses cartes attachées,
 * sans rien reprendre de ce qu'elles lui donnaient : carryAttachments les donne ensuite à la carte qui la remplace.
 * Rend ces cartes, de la plus proche à la plus éloignée.
 */
export function takeAttachments(game, host) {
  const attachments = attachmentsOf(game, host)
  for (const card of attachments) delete card.attachedToId
  return attachments
}

/**
 * Les cartes lâchées par takeAttachments passent à la carte qui remplace leur cible, dans le même ordre, et lui
 * donnent ce qu'elles donnent (le compteur du nouveau méchant gagne leurs PV). Rend la phrase du journal, ou ''.
 */
export function carryAttachments(game, attachments, host, layout = DEFAULT_LAYOUT) {
  if (!attachments.length) return ''
  attachments.forEach((card, index) => Object.assign(card, { attachedToId: host.id, zIndex: attachments.length - index }))
  placeAttachments(game, host, layout)
  const bonuses = attachments.map(card => changeHitPoints(game, card, host, 1, layout).text).join('')
  const names = attachments.map(card => `« ${cardName(card)} »`).join(', ')
  return `${names} : ${attachments.length > 1 ? 'attachées' : 'attachée'} à « ${cardName(host)} »${bonuses}`
}
