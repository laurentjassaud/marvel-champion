// Les raccourcis d'OCTGN (module Marvel Champions de twistedsistem, definition.xml), en plus de ceux de la table,
// quand la case « Raccourcis OCTGN » de la fenêtre d'aide est cochée (ui.octgnShortcuts) ; leur liste, et ce qu'il
// faut savoir des touches F, sont dans cette fenêtre (HelpModal.vue) : la tenir à jour avec ce fichier.
// Les touches F3, F4, F5, F7 et F12 sont retirées au navigateur partout dans l'appli (F5 ne recharge plus la
// page) ; Ctrl, Alt et les flèches ne sont pris que pendant la partie, hors fenêtre et hors champ de saisie.
// Ce qu'OCTGN fait et que la table n'a pas n'est pas repris : surlignages de couleur (pavé numérique), zone de
// victoire (Ctrl+V sur une carte), contrôle des cartes communes (F8), pioche face cachée (Ctrl+U), marqueur au
// choix (↑ et ↓ y ouvrent une liste : ici, le compteur de la carte).

import { DECK_ZONES, counterKindOf, counterStepKindOf, definitionOf } from '../game/engine.js'

/** Les touches F prises au navigateur. */
const FUNCTION_KEYS = ['F3', 'F4', 'F5', 'F7', 'F12']
/** Les cartes d'état : Alt + la lettre les pose, Ctrl + Alt + la lettre les retire. */
const STATUS_KEYS = { s: 'stunned', c: 'confused', t: 'tough' }
/** Les raccourcis Ctrl pris au navigateur pendant la partie (Ctrl+F rechercher, Ctrl+D favori, Ctrl+S enregistrer…). */
const CTRL_LETTERS = ['a', 'd', 'f', 'h', 'q', 's', 'v']
/** Un élément qui se sert lui-même des flèches (curseur d'un champ, tirette, bord de la colonne, onglets, menu). */
const ARROW_OWNERS = 'input, textarea, select, [contenteditable="true"], [role="slider"], [role="separator"], [role="tab"], [role="menu"], [role="menuitem"], [role="listbox"]'

/**
 * La lettre d'une touche, en minuscule (ou '') : celle que tape le clavier (Ctrl+A d'un clavier AZERTY), sinon sa
 * place sur le clavier (sur Mac, Option+S tape « ß »).
 */
const letterOf = event => (/^[a-z]$/i.test(event.key) ? event.key.toLowerCase() : event.code?.match(/^Key([A-Z])$/)?.[1].toLowerCase() ?? '')

/**
 * Le gestionnaire des raccourcis d'OCTGN : (event) → true si la touche est prise (son effet du navigateur est
 * alors empêché), false sinon (les raccourcis de la table, puis le navigateur, la traitent).
 *   targetCard   la carte visée (sous la souris sur la table ou dans la main, sinon la carte sélectionnée), ou null
 *   targetGroup  le groupe sélectionné au lasso, s'il est visé, sinon null
 */
export function octgnKeyHandler({ gameStore, ui, targetCard, targetGroup }) {
  /** Ajoute (sign 1) ou retire (-1) 1 au compteur `kind` de la carte, sans la défausser à 0 (comme G, M et J). */
  const step = (card, kind, sign) => {
    if (kind === 'damage') gameStore.addDamage(card.id, sign)
    else if (kind === 'threat') gameStore.addThreat(card.id, sign)
    else if (kind === 'tokens') gameStore.addTokens(card.id, sign)
  }

  /** F3, F4, F5, F7, F12, pendant la partie. */
  function runFunctionKey(key, sign) {
    const card = targetCard()
    if (key === 'F3') gameStore.addDamage(card?.id ?? null, sign) // sans carte : le méchant, comme G
    else if (key === 'F5') gameStore.addThreat(card?.id ?? null, sign) // sans carte : la manigance principale, comme M
    else if (key === 'F4') gameStore.addAccelerationTokens(sign)
    else if (key === 'F7') {
      if (targetGroup()) gameStore.toggleGroupExhausted()
      else if (card) gameStore.toggleExhausted(card.id)
    } else if (key === 'F12') {
      if (gameStore.phase === 'hero') gameStore.startVillainPhase()
      else gameStore.startHeroPhase()
    }
  }

  /** Ctrl + une lettre (Ctrl + Maj + D), pendant la partie ; rend true si la lettre est l'une des leurs. */
  function runCtrlLetter(letter, shift) {
    if (!CTRL_LETTERS.includes(letter) || (shift && letter !== 'd')) return false
    const card = targetCard()
    if (letter === 'f') {
      // le groupe du lasso : ses cartes face cachée sont révélées (comme F)
      if (targetGroup()) gameStore.revealGroup()
      else if (card) gameStore.flipCard(card.id)
    } else if (letter === 'a' && card) {
      // Les Démolisseurs : ce méchant prend le jeton Actif
      const definition = definitionOf(card)
      if (gameStore.game.crew && definition.type === 'villain') gameStore.setActiveVillain(definition.set)
    } else if (letter === 'd') {
      if (shift) gameStore.drawCards(3)
      else gameStore.drawCard()
    } else if (letter === 's') {
      // le paquet sous la souris (sa carte du dessus), seulement
      const hovered = gameStore.cardById(ui.hoveredCardId)
      if (hovered && DECK_ZONES.includes(hovered.zone)) gameStore.shuffle(hovered.zone)
    } else if (letter === 'q') gameStore.readyPlayerCards()
    // charger un héros, un méchant ; pas pendant une campagne (comme l'onglet « Nouvelle partie »)
    else if ((letter === 'h' || letter === 'v') && !gameStore.isCampaign) ui.openNewGame()
    return true
  }

  /** Les flèches, sur une carte de la table : → et ← ses jetons, ↑ et ↓ son compteur (comme ses boutons + et −). */
  function runArrow(key, target) {
    const card = targetCard()
    if (!card || card.zone !== 'table' || target?.closest?.(ARROW_OWNERS)) return false
    const sign = key === 'ArrowRight' || key === 'ArrowUp' ? 1 : -1
    if (key === 'ArrowRight' || key === 'ArrowLeft') {
      gameStore.addTokens(card.id, sign)
      return true
    }
    const kind = counterStepKindOf(gameStore.game, card) ?? counterKindOf(card)
    if (!kind) return false
    step(card, kind, sign)
    return true
  }

  return event => {
    const plain = !event.ctrlKey && !event.altKey && !event.metaKey
    const inPlay = !ui.modal && !ui.introOpen && gameStore.isReady && !event.target.closest?.('input, textarea, select')
    // les touches F, partout dans l'appli (Ctrl+F5 et Ctrl+R rechargent toujours la page)
    if (plain && FUNCTION_KEYS.includes(event.key)) {
      event.preventDefault()
      if (inPlay) runFunctionKey(event.key, event.shiftKey ? -1 : 1)
      return true
    }
    if (!inPlay || event.metaKey) return false
    let taken = false
    const letter = letterOf(event)
    if (event.ctrlKey && event.altKey) {
      // Ctrl + Alt + S, C ou T : retirer la carte d'état
      const status = STATUS_KEYS[letter]
      const card = targetCard()
      if (status) {
        if (card?.[status]) gameStore.toggleStatus(card.id, status)
        taken = true
      }
    } else if (event.altKey) {
      const status = STATUS_KEYS[letter]
      const card = targetCard()
      if (status) {
        if (card && !card[status]) gameStore.toggleStatus(card.id, status)
        taken = true
      } else if (event.key === 'Enter') {
        gameStore.dealBoostCard()
        taken = true
      }
    } else if (event.ctrlKey) taken = runCtrlLetter(letter, event.shiftKey)
    else if (!event.shiftKey && event.key.startsWith('Arrow')) taken = runArrow(event.key, event.target)
    if (taken) event.preventDefault()
    return taken
  }
}
