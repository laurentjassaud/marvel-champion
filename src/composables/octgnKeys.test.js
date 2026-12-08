// Les raccourcis d'OCTGN (octgnKeys.js), avec un faux store : quelles touches sont prises, ce qu'elles demandent au
// store, et quand elles laissent la main aux raccourcis de la table ou au navigateur.
import { describe, it, expect } from 'vitest'
import { octgnKeyHandler } from './octgnKeys.js'
import { DEFINITION_BY_ID } from '../game/data.js'

const ALLY = Object.values(DEFINITION_BY_ID).find(definition => definition.type === 'ally')
const DECK_CARD = Object.values(DEFINITION_BY_ID).find(definition => definition.type === 'event')

/** Une table : un allié sur la table, une carte dans la main, la carte du dessus du paquet ; les appels au store notés. */
function setUp({ modal = null, group = null } = {}) {
  const cards = {
    ally: { id: 'ally', definitionId: ALLY.id, zone: 'table', faceUp: true, damage: 0, threat: 0, tokens: 0 },
    inHand: { id: 'inHand', definitionId: ALLY.id, zone: 'hand', faceUp: true, damage: 0, threat: 0, tokens: 0 },
    deckTop: { id: 'deckTop', definitionId: DECK_CARD.id, zone: 'playerDeck', faceUp: false, damage: 0, threat: 0, tokens: 0 }
  }
  const calls = []
  const record = name => (...args) => { calls.push([name, ...args]) }
  const gameStore = {
    isReady: true, phase: 'hero', game: { crew: null },
    cardById: id => cards[id] ?? null,
    ...Object.fromEntries(['addDamage', 'addThreat', 'addTokens', 'addAccelerationTokens', 'toggleExhausted', 'toggleGroupExhausted', 'revealGroup',
      'startVillainPhase', 'startHeroPhase', 'flipCard', 'setActiveVillain', 'drawCard', 'drawCards', 'shuffle', 'readyPlayerCards',
      'dealBoostCard', 'toggleStatus'].map(name => [name, record(name)]))
  }
  const ui = { modal, introOpen: false, hoveredCardId: null, selectedCardId: null, openNewGame: record('openNewGame') }
  const handle = octgnKeyHandler({
    gameStore, ui,
    targetCard: () => cards[ui.hoveredCardId] ?? cards[ui.selectedCardId] ?? null,
    targetGroup: () => group
  })
  return { cards, calls, ui, gameStore, handle }
}

/** Un appui de touche : {key, code?, ctrlKey…, target?} ; defaultPrevented dit si le navigateur en est privé. */
const press = (handle, init) => {
  const event = { ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, code: '', target: { closest: () => null }, defaultPrevented: false, ...init }
  event.preventDefault = () => { event.defaultPrevented = true }
  return { taken: handle(event), prevented: event.defaultPrevented }
}

describe('Raccourcis OCTGN', () => {
  it('F5 et les autres touches F sont prises partout, mais n\'agissent que pendant la partie', () => {
    const { calls, handle } = setUp()
    expect(press(handle, { key: 'F5' })).toEqual({ taken: true, prevented: true })
    expect(press(handle, { key: 'F5', shiftKey: true }).taken).toBe(true)
    expect(press(handle, { key: 'F3' }).taken).toBe(true)
    expect(press(handle, { key: 'F4', shiftKey: true }).taken).toBe(true)
    expect(press(handle, { key: 'F12' }).taken).toBe(true)
    expect(calls).toEqual([['addThreat', null, 1], ['addThreat', null, -1], ['addDamage', null, 1], ['addAccelerationTokens', -1], ['startVillainPhase']])
    // une fenêtre ouverte : F5 ne recharge pas la page, et ne fait rien
    const withModal = setUp({ modal: { type: 'help' } })
    expect(press(withModal.handle, { key: 'F5' })).toEqual({ taken: true, prevented: true })
    expect(withModal.calls).toEqual([])
    // Ctrl+F5 recharge toujours
    expect(press(withModal.handle, { key: 'F5', ctrlKey: true }).prevented).toBe(false)
  })

  it('Ctrl : pris pendant la partie seulement, sur la carte visée ou le paquet sous la souris', () => {
    const { calls, ui, handle } = setUp()
    ui.hoveredCardId = 'deckTop'
    expect(press(handle, { key: 's', ctrlKey: true })).toEqual({ taken: true, prevented: true })
    ui.hoveredCardId = 'ally'
    press(handle, { key: 's', ctrlKey: true }) // pas un paquet : rien à mélanger, mais pas d'« Enregistrer la page »
    press(handle, { key: 'f', ctrlKey: true })
    press(handle, { key: 'D', ctrlKey: true, shiftKey: true })
    press(handle, { key: 'v', ctrlKey: true })
    expect(calls).toEqual([['shuffle', 'playerDeck'], ['flipCard', 'ally'], ['drawCards', 3], ['openNewGame']])
    // une partie de campagne : Ctrl+H et Ctrl+V n'ouvrent pas « Nouvelle partie » (toujours retirés au navigateur)
    const inCampaign = setUp()
    inCampaign.gameStore.isCampaign = true
    expect(press(inCampaign.handle, { key: 'h', ctrlKey: true })).toEqual({ taken: true, prevented: true })
    press(inCampaign.handle, { key: 'v', ctrlKey: true })
    expect(inCampaign.calls).toEqual([])
    // le groupe du lasso visé : Ctrl+F révèle ses cartes face cachée, comme F, et F7 l'incline
    const withGroup = setUp({ group: ['ally', 'inHand'] })
    withGroup.ui.hoveredCardId = 'ally'
    press(withGroup.handle, { key: 'f', ctrlKey: true })
    press(withGroup.handle, { key: 'F7' })
    expect(withGroup.calls).toEqual([['revealGroup'], ['toggleGroupExhausted']])
    // une autre combinaison avec Maj reste au navigateur ; une fenêtre ouverte aussi
    expect(press(handle, { key: 'F', ctrlKey: true, shiftKey: true }).taken).toBe(false)
    expect(press(setUp({ modal: { type: 'help' } }).handle, { key: 'f', ctrlKey: true })).toEqual({ taken: false, prevented: false })
  })

  it('Alt pose une carte d\'état, Ctrl + Alt la retire ; sur Mac, Option + S (« ß ») est reconnu par sa place', () => {
    const { cards, calls, ui, handle } = setUp()
    ui.hoveredCardId = 'ally'
    press(handle, { key: 'ß', code: 'KeyS', altKey: true })
    cards.ally.stunned = true
    press(handle, { key: 's', code: 'KeyS', altKey: true }) // déjà sonné : rien
    press(handle, { key: 's', code: 'KeyS', ctrlKey: true, altKey: true })
    press(handle, { key: 'c', code: 'KeyC', ctrlKey: true, altKey: true }) // pas désorienté : rien
    press(handle, { key: 'Enter', altKey: true })
    expect(calls).toEqual([['toggleStatus', 'ally', 'stunned'], ['toggleStatus', 'ally', 'stunned'], ['dealBoostCard']])
  })

  it('les flèches : sur une carte de la table seulement, jamais quand le focus s\'en sert', () => {
    const { calls, ui, handle } = setUp()
    expect(press(handle, { key: 'ArrowUp' }).taken).toBe(false) // aucune carte visée : la page défile
    ui.hoveredCardId = 'inHand'
    expect(press(handle, { key: 'ArrowRight' }).taken).toBe(false)
    ui.hoveredCardId = 'ally'
    expect(press(handle, { key: 'ArrowRight' }).taken).toBe(true)
    expect(press(handle, { key: 'ArrowDown' }).taken).toBe(true) // le compteur d'un allié : ses dégâts
    const onTab = { closest: selector => (selector.includes('[role="tab"]') ? {} : null) }
    expect(press(handle, { key: 'ArrowLeft', target: onTab }).taken).toBe(false)
    expect(calls).toEqual([['addTokens', 'ally', 1], ['addDamage', 'ally', -1]])
  })
})
