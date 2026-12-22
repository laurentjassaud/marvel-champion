// Ce que fait un simple clic sur une pile ou sur une carte. Pendant la lecture d'une partie chargée
// (stores/gameReplay.js), une pile ne fait rien : la partie se regarde, elle ne se joue pas.

import { useGameStore } from '../stores/game.js'
import { useUiStore } from '../stores/ui.js'

/** Les zones montrées comme des piles (un clic sur une défausse, « De côté » ou le deck Alliés captifs l'ouvre en fenêtre). */
const PILE_ZONES = [
  'playerDeck', 'encounterDeck', 'playerDiscard', 'encounterDiscard', 'setAside', 'heroSetAside', 'heroSetAside2', 'heroSetAside3', 'invocationDeck',
  'invocationDiscard', 'scenarioDeck', 'scenarioDiscard', 'captiveAllies', 'playerVictory', 'encounterVictory'
]

export function useZoneActions() {
  const gameStore = useGameStore()
  const ui = useUiStore()

  /**
   * Clic sur une pile : le paquet pioche, le paquet Rencontre révèle, le deck Invocation lance sa carte, le
   * deck du scénario révèle la sienne, un deck de l'identité qui joue sa carte du dessus la met en jeu (Travaux
   * et Dons d'Hercule, Sens de Daredevil), ou la mélange dans le paquet Rencontre (Ninja d'Elektra) ; une autre pile
   * s'ouvre dans une fenêtre.
   */
  function activateZone(zone) {
    if (gameStore.isReplaying) return
    if (zone === 'playerDeck') gameStore.drawCard()
    else if (zone === 'encounterDeck') gameStore.revealEncounterCard()
    else if (zone === 'invocationDeck') gameStore.castInvocation()
    else if (zone === 'scenarioDeck') gameStore.revealScenarioDeckCard()
    else if (gameStore.heroPiles.find(pile => pile.zone === zone)?.playsTop) gameStore.playTopOfHeroPile(zone)
    else if (gameStore.heroPiles.find(pile => pile.zone === zone)?.toEncounter) gameStore.shuffleTopOfHeroPileIntoEncounter(zone)
    else if (PILE_ZONES.includes(zone)) ui.openModal('pile', { zone })
  }

  /**
   * Clic (ou toucher) sur une carte : celle du dessus d'une pile agit comme la pile ; une autre est sélectionnée
   * et montrée en grand, sa face comprise si c'est une carte face cachée dont le joueur connaît la face (les
   * formes d'énergie de Spectrum : gameStore.previewsFaceDownCard).
   */
  function activateCard(card) {
    // pendant la lecture d'une partie chargée, celle du dessus d'une pile se montre en grand, comme les autres
    if (PILE_ZONES.includes(card.zone) && !gameStore.isReplaying) {
      activateZone(card.zone)
      return
    }
    ui.selectCard(card.id)
    ui.showPreview(card.id, gameStore.previewsFaceDownCard(card.id))
  }

  return { activateZone, activateCard }
}
