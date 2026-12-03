import { describe, it, expect, beforeEach } from 'vitest'
import * as E from './engine.js'
import { PRECON_DECKS } from './data.js'
import {
  diffStates, applyStep, stateAfter, createTimeline, replayFile, readReplayFile, replayFileName, REPLAY_FORMAT, REPLAY_VERSION
} from './replay.js'

const L = { width: 1100, height: 580, cardWidth: 80 }

function seeded(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
}

const copy = value => JSON.parse(JSON.stringify(value))
const newGame = () => E.newGame({ hero: 'spider_man', deckList: PRECON_DECKS.spider_man, scenario: 'rhino', modulars: ['bomb_scare'], expert: false, deckLabel: 'test', uid: 'partie-1' }, L)

/**
 * Une partie jouée action par action, comme le store la note : l'état copié après chaque action. Pioches, cartes
 * jouées, dégâts, menace, phases, mélanges, pions posés puis retirés, « Annuler », et un journal qui dépasse sa limite.
 */
function playedGame(rounds = 6) {
  const game = newGame()
  const states = [copy(game)]
  const note = () => states.push(copy(game))
  E.mulligan(game, L, [])
  note()
  for (let round = 0; round < rounds; round++) {
    const hand = E.cardsInZone(game, 'hand')
    if (hand[0]) { E.playToTable(game, L, hand[0]); note() }
    if (hand[1]) { E.moveCard(game, hand[1], 'discard', { layout: L }); note() }
    E.addDamage(game, null, 2, L); note()
    const card = E.cardsInZone(game, 'table').find(other => !other.isIdentity && other.owner === 'player')
    if (card) { E.toggleExhausted(game, card); note() }
    if (card) { E.moveCard(game, card, 'table', { x: 40 + round * 10, y: 200, layout: L }); note() }
    const pawn = E.addPawn(game, L, 'rose')
    note()
    E.moveCard(game, pawn, 'discard', { layout: L }); note()
    // « Annuler » : la partie revient à l'état d'avant, et le journal le dit
    const before = copy(game)
    E.addThreat(game, null, 1); note()
    game.cards = before.cards; game.counters = before.counters; game.log = before.log
    E.logMessage(game, 'Changement annulé : la partie revient à l\'état d\'avant.', true); note()
    E.shuffleZone(game, 'playerDeck'); note()
    E.startVillainPhase(game, L); note()
    E.revealEncounterCard(game, L); note()
    E.startHeroPhase(game, L); note()
  }
  // le journal dépasse sa limite : les plus anciens messages s'effacent
  for (let index = 0; index < 320; index++) E.logMessage(game, `Message ${index}`)
  note()
  return states
}

beforeEach(() => E.setRandomSource(seeded(7)))

describe('parties à revoir (replay.js)', () => {
  it('chaque étape mène exactement de l\'état d\'avant à celui d\'après', () => {
    const states = playedGame()
    for (let index = 1; index < states.length; index++) {
      const step = diffStates(states[index - 1], states[index])
      expect(step, `étape ${index}`).toBeTruthy()
      expect(applyStep(copy(states[index - 1]), step), `étape ${index}`).toEqual(states[index])
    }
  })

  it('un état qui n\'a pas changé ne donne pas d\'étape ; diffStates ne modifie pas les états', () => {
    const [first] = playedGame(1)
    const frozen = JSON.stringify(first)
    expect(diffStates(first, copy(first))).toBeNull()
    const moved = copy(first)
    moved.cards.reverse()
    moved.turn = 4
    delete moved.mulliganTaken
    diffStates(first, moved)
    expect(JSON.stringify(first)).toBe(frozen)
  })

  it('une étape ne garde que ce qui a bougé', () => {
    const game = newGame()
    const before = copy(game)
    E.toggleExhausted(game, E.identityCard(game))
    const step = diffStates(before, copy(game))
    expect(step.cards).toEqual([{ id: E.identityCard(game).id, set: { exhausted: true } }])
    expect(step.order).toBeUndefined()
    expect(step.added).toBeUndefined()
    expect(step.log.keep).toBe(before.log.length)
    expect(step.log.add).toHaveLength(game.log.length - before.log.length)
  })

  it('la partie se revoit position par position, dans les deux sens, sans que les positions se touchent', () => {
    const states = playedGame()
    const steps = states.slice(1).map((state, index) => diffStates(states[index], state))
    const timeline = createTimeline(states[0], steps)
    expect(timeline.length).toBe(states.length)
    for (const position of [0, 1, 24, 25, 26, 50, states.length - 1, 3, 0]) expect(timeline.stateAt(position), `position ${position}`).toEqual(states[position])
    // une position affichée qu'on modifie ne change pas les autres
    timeline.stateAt(30).cards.length = 0
    expect(timeline.stateAt(30)).toEqual(states[30])
    // hors des bornes : la première ou la dernière
    expect(timeline.stateAt(-5)).toEqual(states[0])
    expect(timeline.stateAt(10_000)).toEqual(states.at(-1))
    expect(stateAfter(states[0], steps)).toEqual(states.at(-1))
  })

  it('le fichier est bien plus petit qu\'un état complet par action', () => {
    const states = playedGame(20)
    const steps = states.slice(1).map((state, index) => diffStates(states[index], state))
    const fileSize = JSON.stringify(replayFile({ start: states[0], steps })).length
    const fullStatesSize = states.reduce((total, state) => total + JSON.stringify(state).length, 0)
    expect(fileSize * 5).toBeLessThan(fullStatesSize)
  })

  it('fichier : écrit, puis relu ; refusé avec une raison s\'il n\'en est pas un', () => {
    const states = playedGame(1)
    const steps = states.slice(1).map((state, index) => diffStates(states[index], state))
    const file = replayFile({ start: states[0], steps, title: 'Spider-Man contre Rhino', result: 'victory', table: { width: 1100, height: 580 }, app: '0.3.2', savedAt: new Date('2026-12-03T10:00:00Z') })
    expect(file).toMatchObject({ format: REPLAY_FORMAT, version: REPLAY_VERSION, savedAt: '2026-12-03T10:00:00.000Z', result: 'victory' })
    expect(readReplayFile(JSON.stringify(file))).toEqual(file)
    expect(() => readReplayFile('pas du JSON')).toThrow(/illisible/)
    expect(() => readReplayFile(JSON.stringify(states[0]))).toThrow(/pas une partie enregistrée/)
    expect(() => readReplayFile({ ...file, version: REPLAY_VERSION + 1 })).toThrow(/plus récente/)
    expect(() => readReplayFile({ ...file, steps: undefined })).toThrow(/incomplète/)
  })

  it('nom du fichier : l\'affiche sans accent, la date et l\'heure', () => {
    expect(replayFileName('Spider-Man contre Rhino · expert', new Date(2026, 11, 3, 14, 5))).toBe('partie_mc-table_spider-man-contre-rhino-expert_2026-12-03_14-05.json')
    expect(replayFileName('Hulk contre L\'Homme Absorbant', new Date(2026, 0, 9, 8, 0))).toBe('partie_mc-table_hulk-contre-l-homme-absorbant_2026-01-09_08-00.json')
  })
})
