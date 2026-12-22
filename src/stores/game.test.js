// « Annuler » (stores/game.js undoLastAction) : une étape par action, même rapides ; les actions lancées ensemble n'en
// font qu'une ; « Annuler » d'une fenêtre de changement et l'annulation d'une fin de partie gardent la pile juste.
// Sans navigateur : un faux localStorage, une partie d'exemple (Spider-Man contre Rhino).
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { nextTick } from 'vue'

/** Laisse passer le tour en cours : l'observateur de la partie a noté le changement, l'action suivante est à part. */
const nextAction = async () => { await nextTick(); await Promise.resolve() }

describe('annuler la dernière action', () => {
  let gameStore
  beforeEach(async () => {
    vi.resetModules()
    const items = new Map()
    globalThis.localStorage = { getItem: key => items.get(key) ?? null, setItem: (key, value) => items.set(key, String(value)), removeItem: key => items.delete(key) }
    setActivePinia(createPinia())
    const { useGameStore } = await import('./game.js')
    gameStore = useGameStore()
    gameStore.startExampleGame()
    await nextAction()
  })

  const handCount = () => gameStore.cardsIn('hand').length
  const lastLog = () => gameStore.game.log.at(-1).text

  it('rien à annuler au début d’une partie', () => {
    expect(gameStore.canUndo).toBe(false)
    expect(gameStore.undoLastAction()).toBe(false)
  })

  it('chaque action s’annule à son tour, la plus récente d’abord ; le journal le dit', async () => {
    const before = handCount()
    gameStore.drawCard()
    await nextAction()
    gameStore.drawCard()
    await nextAction()
    expect(handCount()).toBe(before + 2)
    expect(gameStore.canUndo).toBe(true)
    expect(gameStore.undoLastAction()).toBe(true)
    expect(handCount()).toBe(before + 1)
    expect(lastLog()).toMatch(/^Action annulée : « .+ »\.$/)
    expect(gameStore.undoLastAction()).toBe(true)
    expect(handCount()).toBe(before)
    expect(gameStore.canUndo).toBe(false)
    // le journal n'est pas défait : la trace des deux pioches reste, suivie des deux annulations
    expect(gameStore.game.log.filter(entry => entry.text.startsWith('Action annulée')).length).toBe(2)
  })

  it('les actions lancées dans le même temps ne font qu’une étape', async () => {
    const before = handCount()
    gameStore.drawCard()
    gameStore.drawCard()
    await nextAction()
    gameStore.undoLastAction()
    expect(handCount()).toBe(before)
    expect(gameStore.canUndo).toBe(false)
  })

  it('un pion posé disparaît, une carte déplacée revient à sa place', async () => {
    const villain = gameStore.cardsIn('table').find(card => card.definitionId && !card.isIdentity)
    const { x, y } = villain
    gameStore.moveCard(villain.id, 'table', { x: x + 120, y: y + 40 })
    await nextAction()
    const pawn = gameStore.addPawn('rose', { x: 300, y: 300 })
    await nextAction()
    expect(gameStore.cardById(pawn.id)).toBeTruthy()
    gameStore.undoLastAction()
    expect(gameStore.cardById(pawn.id)).toBeFalsy()
    gameStore.undoLastAction()
    expect(gameStore.cardById(villain.id)).toMatchObject({ x, y })
  })

  it('« Annuler » d’une fenêtre de changement retire son étape : la suivante ramène à l’action d’avant', async () => {
    const before = handCount()
    gameStore.drawCard()
    await nextAction()
    const villainHitPoints = gameStore.game.counters[1].value
    gameStore.changeCounter(1, -villainHitPoints) // Rhino tombe à 0 PV : son étape suivante est présentée
    await nextAction()
    const { useUiStore } = await import('./ui.js')
    expect(useUiStore().modal?.type).toBe('villain')
    gameStore.cancelPresentedChange()
    await nextAction()
    expect(gameStore.game.counters[1].value).toBe(villainHitPoints)
    gameStore.undoLastAction()
    expect(handCount()).toBe(before)
    expect(gameStore.game.counters[1].value).toBe(villainHitPoints)
    expect(gameStore.canUndo).toBe(false)
  })

  it('annuler la défaite la retire du tableau de chasse, comme « Continuer la partie »', async () => {
    const { useUiStore } = await import('./ui.js')
    const { useFinishedGamesStore } = await import('./finishedGames.js')
    const ui = useUiStore()
    const uid = gameStore.game.setup.uid
    const identity = gameStore.cardsIn('table').find(card => card.isIdentity)
    gameStore.addDamage(identity.id, 50)
    await nextAction()
    expect(ui.modal?.type).toBe('defeat')
    expect(useFinishedGamesStore().games.some(game => game.uid === uid)).toBe(true)
    // la fenêtre est fermée sans « Continuer la partie » ; « Annuler » de la barre du haut défait la défaite
    ui.closeModal()
    gameStore.undoLastAction()
    expect(gameStore.game.counters[0].value).toBeGreaterThan(0)
    expect(useFinishedGamesStore().games.some(game => game.uid === uid)).toBe(false)
  })

  it('pas d’annulation pendant qu’une fenêtre est ouverte ; une nouvelle partie repart d’une pile vide', async () => {
    const { useUiStore } = await import('./ui.js')
    const ui = useUiStore()
    gameStore.drawCard()
    await nextAction()
    ui.openModal('help')
    expect(gameStore.undoLastAction()).toBe(false)
    ui.closeModal()
    await gameStore.restartGame()
    await nextAction()
    expect(gameStore.canUndo).toBe(false)
  })

  it('Angela (réponse forcée) jouée de la main ouvre d’elle-même la fenêtre du paquet Rencontre ; Heimdall non ; validée, elle s’annule', async () => {
    const { useUiStore } = await import('./ui.js')
    const { addImportedDefinitions } = await import('../game/data.js')
    const ui = useUiStore()
    const ally = (code, name) => ({ id: `cdb-${code}`, code, name, type: 'ally', faction: 'basic', set: '', quantity: 1 })
    addImportedDefinitions([ally('18011', 'Angela'), ally('06020', 'Heimdall')])
    const [first, second] = gameStore.cardsIn('hand')
    first.definitionId = 'cdb-06020'
    second.definitionId = 'cdb-18011'
    gameStore.playToTable(first.id)
    await nextAction()
    expect(ui.modal).toBeNull()
    gameStore.moveCard(second.id, 'table', { x: 300, y: 300 })
    await nextAction()
    expect(ui.modal).toMatchObject({ type: 'encounterTop', sourceCardId: second.id })
    ui.closeModal()
    // la fenêtre validée : une étape d'annulation
    const before = JSON.stringify(gameStore.cardsIn('encounterDeck').map(card => card.id))
    gameStore.resolveEncounterTop(first.id, { chosenId: gameStore.cardsIn('encounterDeck').at(-1).id, top: gameStore.cardsIn('encounterDeck').slice(-3, -1).map(card => card.id) })
    await nextAction()
    expect(gameStore.game.log.at(-1).text).toMatch(/^« Heimdall » : parmi les 3 cartes du dessus du paquet Rencontre/)
    gameStore.undoLastAction()
    expect(JSON.stringify(gameStore.cardsIn('encounterDeck').map(card => card.id))).toBe(before)
  })
})
