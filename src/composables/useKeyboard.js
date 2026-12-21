// Raccourcis clavier (liste complète dans la fenêtre d'aide, touche ?). Ceux d'OCTGN, quand leur case est
// cochée dans cette fenêtre, passent avant (octgnKeys.js).

import { onMounted, onBeforeUnmount } from 'vue'
import { useGameStore } from '../stores/game.js'
import { useUiStore } from '../stores/ui.js'
import { octgnKeyHandler } from './octgnKeys.js'

/**
 * Installe les raccourcis clavier. Les raccourcis de carte visent la carte sous la souris (sur la table ou
 * dans la main), sinon la carte sélectionnée. G (dégâts) et M (menace) sans carte visent le méchant et la
 * manigance principale ; G, M et J n'agissent que sur une carte qui prend ce compteur (counterKindOf ; J
 * aussi sur la manigance principale, sur l'identité et sur un personnage qui porte des jetons : takesTokens ; M
 * aussi sur un sbire qui reçoit de la menace : characterTakesThreat).
 * Un groupe sélectionné au lasso : T, F (révéler ses cartes face cachée), H, X et Suppr agissent sur toutes ses
 * cartes, sauf si la souris est sur une carte qui n'en fait pas partie ; Échap le désélectionne.
 * Ctrl+Z (⌘Z sur Mac) annule la dernière action (stores/game.js undoLastAction).
 * Rien pendant la saisie dans un champ, quand une fenêtre est ouverte, ou avant la première partie ; avec une carte en
 * plein écran, seul Échap compte (il la referme).
 * Pendant la lecture d'une partie chargée (stores/gameReplay.js), seules ces touches comptent : ← et → (étape
 * précédente, suivante), Espace (lecture, pause), Origine et Fin (début, fin de la partie), Échap et ?.
 */
export function useKeyboard() {
  const gameStore = useGameStore()
  const ui = useUiStore()

  /** La carte visée : celle sous la souris si elle est sur la table ou dans la main, sinon la carte sélectionnée. */
  const targetCard = () => {
    const hovered = gameStore.cardById(ui.hoveredCardId)
    if (hovered && (hovered.zone === 'table' || hovered.zone === 'hand')) return hovered
    return gameStore.cardById(ui.selectedCardId)
  }
  /** Le groupe sélectionné au lasso, s'il est visé : la souris n'est pas sur une carte qui n'en fait pas partie. */
  const targetGroup = () => {
    const group = gameStore.selectedGroup()
    const hovered = gameStore.cardById(ui.hoveredCardId)
    return group.length && (!hovered || group.includes(hovered)) ? group : null
  }
  const handleOctgnKey = octgnKeyHandler({ gameStore, ui, targetCard, targetGroup })

  function onKeyDown(event) {
    // pendant le changement de scène de « Lancer la partie », la fenêtre s'en va d'elle-même : rien à faire
    if (ui.scene) return
    // la carte en plein écran (CardFullscreen) : Échap la referme, les autres raccourcis ne font rien
    if (ui.fullscreenCardId) {
      if (event.key === 'Escape') ui.closeFullscreenCard()
      return
    }
    // les raccourcis d'OCTGN, cochés dans la fenêtre d'aide : une touche qu'ils prennent s'arrête là (pas pendant la
    // lecture d'une partie chargée : elle ne se joue pas)
    if (ui.octgnShortcuts && !gameStore.isReplaying && handleOctgnKey(event)) return
    // Échap ferme le menu ouvert (par-dessus une fenêtre de défausse, la fenêtre reste), sinon la liste des
    // pions, sinon la fenêtre, sauf celle qui attend une réponse (le mulligan du début de partie) ; sans rien
    // d'ouvert, il retire la sélection (une carte ou un groupe)
    if (event.key === 'Escape') {
      if (ui.contextMenu) ui.closeContextMenu()
      else if (ui.pawnTrayOpen) {
        // la liste des pions se ferme, le focus revient à son onglet
        ui.closePawnTray()
        document.querySelector('[data-pawn-anchor]')?.focus()
      } else if (ui.modal) {
        if (!ui.modal.required) ui.closeModal()
      } else ui.selectCard(null)
      return
    }
    // Ctrl+Z : annule la dernière action ; dans un champ, la touche garde son effet habituel (le texte saisi)
    if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'z') {
      if (event.target.closest?.('input, textarea, select') || ui.modal || ui.introOpen || gameStore.isReplaying) return
      event.preventDefault()
      gameStore.undoLastAction()
      return
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return
    if (event.target.closest?.('input, textarea, select') || ui.modal || ui.introOpen || !gameStore.isReady) return
    if (gameStore.isReplaying) {
      handleReplayKey(event)
      return
    }
    const card = targetCard()
    const cardId = card?.id ?? null
    const key = event.key.toLowerCase()
    const sign = event.shiftKey ? -1 : 1 // Maj : retirer au lieu d'ajouter

    // le groupe sélectionné au lasso : incliner, révéler, prendre en main, mettre de côté, défausser, toutes ses cartes
    const isDelete = event.key === 'Delete' || event.key === 'Backspace'
    if (['t', 'f', 'h', 'x'].includes(key) || isDelete) {
      if (targetGroup()) {
        if (isDelete) event.preventDefault() // Retour arrière ne doit pas revenir à la page précédente
        if (key === 't') gameStore.toggleGroupExhausted()
        else if (key === 'f') gameStore.revealGroup()
        else gameStore.moveGroup({ h: 'hand', x: 'setAside' }[key] ?? 'discard')
        return
      }
    }

    // raccourcis de partie
    if (event.key === '?') ui.openModal('help')
    else if (key === 'd') gameStore.drawCard()
    else if (key === 'n') gameStore.startHeroPhase()
    else if (key === 'v') gameStore.startVillainPhase()
    else if (key === 'e') gameStore.revealEncounterCard()
    else if (key === 'i' && gameStore.hasInvocationDeck) gameStore.castInvocation()
    else if (key === 'g') gameStore.addDamage(cardId, sign)
    else if (key === 'm') gameStore.addThreat(cardId, sign)
    else if (event.key === '+' || event.key === '=') gameStore.addDamage(cardId, 1)
    else if (event.key === '-') gameStore.addDamage(cardId, -1)
    // raccourcis de carte : il faut une carte visée
    else if (!card) return
    else if (key === 't') gameStore.toggleExhausted(cardId)
    else if (key === 'f') gameStore.flipCard(cardId)
    else if (key === 'j') gameStore.addTokens(cardId, sign)
    else if (key === 'h' && !card.isIdentity) gameStore.moveCard(cardId, 'hand')
    else if (key === 'x' && !card.isIdentity) gameStore.moveCard(cardId, 'setAside')
    else if ((event.key === 'Delete' || event.key === 'Backspace') && !card.isIdentity) {
      event.preventDefault() // Retour arrière ne doit pas revenir à la page précédente
      gameStore.moveCard(cardId, 'discard')
      ui.selectCard(null)
    } else if (event.key === 'Enter' && card.zone === 'hand') gameStore.playToTable(cardId)
  }

  /**
   * Les touches du lecteur d'une partie chargée ; Espace laisse un bouton qui a le focus faire son propre clic, et les
   * flèches, l'élément qui s'en sert (onglets, bord de la colonne de droite).
   */
  function handleReplayKey(event) {
    const { replay } = gameStore
    const arrowsTaken = !!event.target.closest?.('[role="slider"], [role="separator"], [role="tab"], [role="menu"], [role="menuitem"], [role="listbox"]')
    if (event.key === '?') ui.openModal('help')
    else if (event.key === 'ArrowLeft' && !arrowsTaken) gameStore.stepReplay(-1)
    else if (event.key === 'ArrowRight' && !arrowsTaken) gameStore.stepReplay(1)
    else if (event.key === 'Home') gameStore.seekReplay(0)
    else if (event.key === 'End') gameStore.seekReplay(replay.length - 1)
    else if (event.key === ' ' && !event.target.closest?.('button, a')) gameStore.toggleReplayPlay()
    else return
    event.preventDefault() // la page ne défile pas
  }

  onMounted(() => document.addEventListener('keydown', onKeyDown))
  onBeforeUnmount(() => document.removeEventListener('keydown', onKeyDown))
}
