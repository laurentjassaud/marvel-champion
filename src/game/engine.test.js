import { describe, it, expect, beforeEach } from 'vitest'
import { existsSync } from 'node:fs'
import * as E from './engine.js'
import {
  PACKS, CARD_DEFINITIONS, PRECON_DECKS, HEROES, SCENARIOS, DEFINITION_BY_ID, DEFINITION_BY_CODE, MODULAR_SETS, VICTORY_TEXTS,
  AVAILABLE_HEROES, AVAILABLE_SCENARIOS, AVAILABLE_MODULAR_SETS, AVAILABLE_STANDARD_SETS, AVAILABLE_EXPERT_SETS, modularCountOf,
  modularOriginOf
} from './data.js'
import { HERO_RULES, IMPORTED_HERO_RULES, SCENARIO_RULES, SHADOW_OF_THE_PAST_ID, LINKED_CARDS, linkedCardCodes, PLAYER_CARD_ACTIONS, playerCardActionOf } from './rules.js'
import { migrateSavedGame, SAVED_GAME_VERSION } from './savedGame.js'
import { attachRuleOf, ATTACH_TARGETS } from './attachRules.js'
import ATTACHMENTS from '../data/attachments.json'

const L = { width: 1100, height: 580, cardWidth: 80 }

// small seeded PRNG so shuffles are reproducible
function seeded(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
}

const game = (over = {}) =>
  E.newGame({ hero: 'spider_man', deckList: PRECON_DECKS.spider_man, scenario: 'rhino', modulars: ['bomb_scare'], expert: false, deckLabel: 'test', ...over }, L)
const qty = pred => CARD_DEFINITIONS.filter(pred).reduce((n, d) => n + d.quantity, 0)
// the log, as text
const logTexts = s => s.log.map(e => e.text)
/** Assez de menace sur la manigance principale pour l'achever : le stade suivant arrive. */
const advanceMainScheme = s => E.addThreat(s, null, Number(s.counters[2].label.split('/')[1]) - s.counters[2].value)
// puts back in the deck the starting-hand cards that match `pred`, each replaced by another card of the deck
const keepOutOfHand = (s, pred) => {
  for (const c of E.cardsInZone(s, 'hand').filter(pred)) {
    E.moveCard(s, E.cardsInZone(s, 'playerDeck').find(x => !pred(x)), 'hand', {}, true)
    E.moveCard(s, c, 'playerDeck', {}, true)
  }
}
// puts the first card of type `t` from a pile face up on the table
const onTable = (s, t, zone = 'encounterDeck') => {
  const c = E.cardsInZone(s, zone).find(x => E.definitionOf(x).type === t)
  E.moveCard(s, c, 'table', {}, true)
  return c
}

beforeEach(() => E.setRandomSource(seeded(42)))

describe('données', () => {
  it("noms français des sets modulaires : Civils Attaqués, Le Siège de l'Apocalypse", () => {
    expect(MODULAR_SETS.find(m => m.id === 'under_attack').name).toBe('Civils Attaqués')
    expect(MODULAR_SETS.find(m => m.id === 'the_doomsday_chair').name).toBe("Le Siège de l'Apocalypse")
  })

  it('mise en place : la boîte de base, les paquets Le Bouffon Vert, Les Démolisseurs, Kang et The Hood, la campagne de Crâne Rouge, la boîte L\'Ère d\'Apocalypse, les paquets héros Captain America, Hulk et Thor, et Kraven, Vermine, Scorpion, Le Lézard et Le Vautour (fan-made)', () => {
    // tous les héros de la table, avec leur précon (les autres se lisent en ligne : game/precons.js)
    expect(AVAILABLE_HEROES.map(h => h.id)).toEqual(['spider_man', 'captain_marvel', 'she_hulk', 'iron_man', 'black_panther', 'black_widow', 'doctor_strange',
      'captain_america', 'hulk', 'ms_marvel', 'thor', 'hawkeye', 'spider_woman', 'quicksilver', 'scarlet_witch', 'wasp', 'ant_man'])
    // chaque héros proposé a son deck préconstruit
    for (const hero of AVAILABLE_HEROES) expect(PRECON_DECKS[hero.id], hero.id).toBeTruthy()
    // cachés pour l'instant : The Hood, les 5 de L'Ère d'Apocalypse et les 5 d'Une saison de chasse (data.js hidden)
    expect(AVAILABLE_SCENARIOS.map(v => v.id)).toEqual(['rhino', 'klaw', 'ultron', 'risky_business', 'mutagen_formula', 'wrecking_crew', 'crossbones', 'absorbing_man',
      'taskmaster', 'zola', 'red_skull', 'kang'])
    expect(SCENARIOS.filter(v => v.hidden).map(v => v.id)).toEqual(['the_hood', 'unus', 'four_horsemen', 'apocalypse', 'dark_beast', 'en_sabah_nur', 'kraven',
      'vermine', 'scorpion', 'lezard', 'vautour'])
    // un méchant au hasard n'est jamais caché ; un scénario caché se joue toujours (partie sauvegardée, « Recommencer »)
    for (let i = 0; i < 30; i++) {
      const drawn = game({ scenario: 'random' }).setup.scenario
      expect(AVAILABLE_SCENARIOS.map(v => v.id)).toContain(drawn)
    }
    expect(game({ scenario: 'apocalypse' }).setup.scenario).toBe('apocalypse')
    expect(AVAILABLE_MODULAR_SETS.map(m => m.id)).toEqual(['bomb_scare', 'masters_of_evil', 'under_attack', 'legions_of_hydra', 'the_doomsday_chair',
      'goblin_gimmicks', 'a_mess_of_things', 'power_drain', 'running_interference', 'hydra_assault', 'weapon_master', 'hydra_patrol', 'temporal',
      'anachronauts', 'master_of_time',
      // les sets des paquets héros, dans l'ordre des boîtes de MarvelCDB, puis Fanatique Kree (le set de Ronan à imprimer)
      'armadillo', 'zzzax', 'inheritors', 'ironspider_sinister', 'deathstrike', 'shadow_king', 'exodus', 'reavers', 'dreadpool', 'sauron', 'arcade',
      'crazy_gang', 'hellfire', 'extreme_risk', 'growing_strong', 'techno', 'whiteout', 'all_versus_all', 'kree_fanatic'])
    // cachés avec leurs scénarios : les 9 sets de The Hood, les 9 de L'Ère d'Apocalypse et les 4 d'Une saison de chasse
    expect(MODULAR_SETS.filter(m => m.hidden).map(m => m.id)).toEqual(['beasty_boys', 'brothers_grimm', 'crossfire_crew', 'mister_hyde', 'ransacked_armory',
      'sinister_syndicate', 'state_of_emergency', 'streets_of_mayhem', 'wrecking_crew_modular', 'infinites', 'dystopian_nightmare', 'hounds', 'dark_riders',
      'savage_land', 'genosha', 'blue_moon', 'celestial_tech', 'clan_akkaba', 'savage_six', 'feral_instincts', 'lizard_thralls', 'red_vulture'])
    // un set modulaire caché se joue toujours avec son scénario (partie sauvegardée, « Recommencer »)
    expect(game({ scenario: 'apocalypse', modulars: ['dark_riders', 'infinites'] }).setup.modulars).toEqual(['dark_riders', 'infinites'])
    // les sets de difficulté du paquet The Hood, et Standard III (L'Ère d'Apocalypse) : toujours proposés
    expect(AVAILABLE_STANDARD_SETS.map(set => set.id)).toEqual(['standard', 'standard_ii', 'standard_iii'])
    expect(AVAILABLE_EXPERT_SETS.map(set => set.id)).toEqual(['expert', 'expert_ii'])
    // le set conseillé de chaque scénario proposé est proposé lui aussi
    for (const scenario of AVAILABLE_SCENARIOS) {
      for (const id of scenario.advisedModulars) expect(AVAILABLE_MODULAR_SETS.map(m => m.id), scenario.id).toContain(id)
    }
    // the random draw stays in the offered boxes, even for a scenario of another box
    for (let i = 0; i < 20; i++) {
      const s = game({ scenario: 'crossbones', modulars: 'random' })
      for (const id of s.setup.modulars) expect(AVAILABLE_MODULAR_SETS.map(m => m.id)).toContain(id)
    }
    // Gadgets du Bouffon : proposé, jamais tiré au hasard, même avec les scénarios du Bouffon Vert qui le conseillent
    expect(MODULAR_SETS.filter(m => m.noRandomDraw).map(m => m.id)).toEqual(['goblin_gimmicks'])
    for (let i = 0; i < 100; i++) {
      for (const scenario of ['crossbones', 'risky_business']) expect(game({ scenario, modulars: 'random' }).setup.modulars).not.toContain('goblin_gimmicks')
    }
  })

  it('sets modulaires des paquets héros : 18 sets, 113 cartes lues sur MarvelCDB, et la boîte de chaque set ; et Fanatique Kree (Ronan)', () => {
    const heroSets = MODULAR_SETS.filter(m => m.box?.startsWith('Paquet héros '))
    expect(heroSets).toHaveLength(18)
    expect(qty(d => d.pack === 'hero_modulars' && heroSets.some(set => set.id === d.set))).toBe(113)
    // le Set Modulaire Ronan, à imprimer : 7 cartes, leurs scans français sur MC4DB
    const kreeFanatic = MODULAR_SETS.find(m => m.id === 'kree_fanatic')
    expect(kreeFanatic).toMatchObject({ name: 'Fanatique Kree', box: 'Set Modulaire Ronan (à imprimer)' })
    expect(modularOriginOf(kreeFanatic)).toBe('Set Modulaire Ronan (à imprimer)')
    expect(qty(d => d.set === 'kree_fanatic')).toBe(7)
    expect(DEFINITION_BY_ID['cdb-90001']).toMatchObject({ name: "Ronan l'Accusateur", type: 'minion', toughness: true,
      imageUrl: 'https://mc4db.merlindumesnil.net/bundles/cards/FR/ron/90001.webp' })
    expect(qty(d => d.pack === 'hero_modulars')).toBe(120)
    for (const set of heroSets) {
      expect(set.box, set.id).toMatch(/^Paquet héros /)
      expect(qty(d => d.set === set.id && d.faction === 'encounter'), set.id).toBeGreaterThanOrEqual(5)
    }
    // leurs fiches : celles d'une carte de MarvelCDB, connues par leur code, sans dossier d'images
    const zzzax = DEFINITION_BY_ID['cdb-29037']
    expect(zzzax).toMatchObject({ code: '29037', name: 'Zzzax', type: 'minion', set: 'zzzax', pack: 'hero_modulars', imageFolder: null })
    expect(DEFINITION_BY_CODE['29037']).toBe(zzzax)
    // la boîte de chaque set, après son nom (écran Nouvelle partie)
    expect(modularOriginOf(MODULAR_SETS.find(m => m.id === 'zzzax'))).toBe('Paquet héros Ironheart')
    expect(modularOriginOf(MODULAR_SETS.find(m => m.id === 'shadow_king'))).toBe('Paquet héros Tornade')
    // les noms que MarvelCDB n'a pas traduits, pris sur cgbuilder : la carte, et le set d'après sa carte du même nom
    expect(MODULAR_SETS.find(m => m.id === 'all_versus_all').name).toBe('Tous Contre Tous')
    expect(DEFINITION_BY_ID['cdb-59044'].name).toBe('Policier Envoûté')
    expect(modularOriginOf(MODULAR_SETS.find(m => m.id === 'bomb_scare'))).toBe('Boîte de base')
    expect(modularOriginOf(MODULAR_SETS.find(m => m.id === 'goblin_gimmicks'))).toBe('Le Bouffon Vert')
    expect(modularOriginOf(MODULAR_SETS.find(m => m.id === 'hydra_assault'))).toBe("L'Avènement de Crâne Rouge")
    expect(modularOriginOf(MODULAR_SETS.find(m => m.id === 'temporal'))).toBe('Kang le Conquérant')
    for (const modular of AVAILABLE_MODULAR_SETS) expect(modularOriginOf(modular), modular.id).not.toBe('')
    // en partie : ses 7 cartes dans le paquet Rencontre
    const s = game({ modulars: ['zzzax'] })
    expect(E.cardsInZone(s, 'encounterDeck').filter(c => E.definitionOf(c).set === 'zzzax')).toHaveLength(7)
  })

  it('set Dreadpool : tout de côté sauf Des Deadpools à Gogo, qui, révélée, met en jeu Dreadpool et Semer la Terreur et mélange le reste', () => {
    const s = game({ modulars: ['dreadpool'] })
    const dreadpoolCards = zone => E.cardsInZone(s, zone).filter(c => E.definitionOf(c).set === 'dreadpool')
    expect(dreadpoolCards('setAside')).toHaveLength(6)
    const [crisis] = dreadpoolCards('encounterDeck')
    expect(dreadpoolCards('encounterDeck').map(c => c.definitionId)).toEqual(['cdb-44037'])
    expect(logTexts(s).some(t => t.includes('set « Dreadpool » : 6 cartes de côté, seule « Des Deadpools à Gogo » dans le paquet Rencontre'))).toBe(true)
    const deckSize = E.cardsInZone(s, 'encounterDeck').length
    E.moveCard(s, crisis, 'encounterDeck', {}, true) // sur le dessus
    expect(E.revealEncounterCard(s, L)).toBe(crisis)
    expect(s.cards.find(c => c.definitionId === 'cdb-44038').zone).toBe('table') // Dreadpool
    const deeds = s.cards.find(c => c.definitionId === 'cdb-44039') // Semer la Terreur
    expect(deeds.zone).toBe('table')
    expect(deeds.threat).toBe(2)
    expect(crisis.zone).toBe('outOfGame')
    // Rayon AntiRégénération, les 2 'Poolisation, Tendances Métacidaires : dans le paquet Rencontre
    expect(dreadpoolCards('setAside')).toHaveLength(0)
    expect(dreadpoolCards('encounterDeck')).toHaveLength(4)
    expect(E.cardsInZone(s, 'encounterDeck')).toHaveLength(deckSize - 1 + 4)
    const text = logTexts(s).find(t => t.startsWith('« Des Deadpools à Gogo », une fois révélée'))
    expect(text).toContain('« Dreadpool » mis en jeu, engagé avec vous')
    expect(text).toContain('le reste du set « Dreadpool » (4 cartes) mélangé dans le paquet Rencontre')
    expect(text).toContain('« Des Deadpools à Gogo » est retirée de la partie')
  })

  it('set Tous Contre Tous : déjouée, la manigance est mise de côté ; Hécate révélée, Foules en Mouvement déjouée la retrouvent', () => {
    const s = game({ modulars: ['all_versus_all'] })
    const card = id => s.cards.find(c => c.definitionId === id)
    const allVersusAll = card('cdb-59041') // Tous Contre Tous
    expect(allVersusAll.zone).toBe('encounterDeck')
    E.moveCard(s, allVersusAll, 'encounterDeck', {}, true)
    E.revealEncounterCard(s, L)
    expect(allVersusAll.zone).toBe('table')
    E.addThreat(s, allVersusAll, -allVersusAll.threat)
    expect(allVersusAll.zone).toBe('setAside')
    expect(logTexts(s).at(-1)).toBe('« Tous Contre Tous » déjouée : elle est mise de côté.')
    // Hécate, révélée : Tous Contre Tous, de côté, revient en jeu
    E.moveCard(s, card('cdb-59042'), 'encounterDeck', {}, true)
    E.revealEncounterCard(s, L)
    expect(allVersusAll.zone).toBe('table')
    expect(allVersusAll.threat).toBeGreaterThan(0)
    // Foules en Mouvement, déjouée, la cherche aussi : déjà en jeu
    const mobs = card('cdb-59045')
    E.moveCard(s, mobs, 'encounterDeck', {}, true)
    E.revealEncounterCard(s, L)
    E.addThreat(s, mobs, -mobs.threat)
    expect(logTexts(s).at(-1)).toBe('« Foules en Mouvement » déjouée : « Tous Contre Tous » est déjà en jeu.')
  })

  it('chaque précon fait 40 cartes hors identité et obligation', () => {
    for (const h of HEROES) {
      const n = PRECON_DECKS[h.id].reduce((t, [g, q]) => t + (['hero', 'obligation'].includes(DEFINITION_BY_ID[g].type) ? 0 : q), 0)
      expect(n, h.id).toBe(40)
    }
  })

  it('chaque carte a son image, et son verso (et sa troisième face) si elle en a un', () => {
    const cards = new URL('../../public/cards/', import.meta.url)
    // sauf les sets modulaires des paquets héros, sans dossier d'images : lus en ligne
    const files = CARD_DEFINITIONS.filter(d => d.imageFolder).flatMap(d => [`${d.imageFolder}/${d.id}.jpg`, ...(d.backName ? [`${d.imageFolder}/${d.id}.b.jpg`] : []), ...(d.thirdName ? [`${d.imageFolder}/${d.id}.c.jpg`] : [])])
    expect(files.filter(f => !existsSync(new URL(f, cards)))).toEqual([])
  })

  it('les sets du Bouffon Vert ont le nombre de cartes imprimé', () => {
    const sizes = { risky_business: 24, mutagen_formula: 31, goblin_gimmicks: 8, a_mess_of_things: 5, power_drain: 5, running_interference: 5 }
    for (const [set, n] of Object.entries(sizes)) expect(qty(d => d.set === set), set).toBe(n)
  })

  it('les sets des Démolisseurs ont le nombre de cartes imprimé', () => {
    const sizes = { wrecking_crew: 1, wrecker: 18, thunderball: 18, piledriver: 18, bulldozer: 18 }
    for (const [set, n] of Object.entries(sizes)) expect(qty(d => d.set === set), set).toBe(n)
  })
})

describe('mise en place', () => {
  it('Spider-Man contre Rhino standard', () => {
    const s = game()
    expect(E.cardsInZone(s, 'hand')).toHaveLength(6)
    expect(E.cardsInZone(s, 'playerDeck').length + 6).toBe(40)
    const id = E.identityCard(s)
    expect(id.zone).toBe('table')
    expect(id.side).toBe(1) // alter ego
    expect(E.handSize(s)).toBe(6)
    const table = E.cardsInZone(s, 'table').map(c => E.definitionOf(c).type)
    expect(table.sort()).toEqual(['hero', 'main_scheme', 'villain'])
    expect(E.definitionOf(E.cardsInZone(s, 'table').find(c => E.definitionOf(c).type === 'villain')).stage).toBe('I')
    const enc = qty(d => d.faction === 'encounter' && ['rhino', 'bomb_scare', 'standard'].includes(d.set) && !['villain', 'main_scheme'].includes(d.type)) + 1
    expect(E.cardsInZone(s, 'encounterDeck')).toHaveLength(enc)
    expect(E.cardsInZone(s, 'encounterDeck').some(c => E.definitionOf(c).type === 'obligation')).toBe(true)
    expect(E.cardsInZone(s, 'setAside')).toHaveLength(1 + qty(d => d.set === 'spider_man_nemesis'))
    expect(s.counters.map(counter => counter.value)).toEqual([10, 14, 0])
    expect(s.counters[2].label).toBe('Menace /7')
  })

  it('expert : étapes II et III et set Expert', () => {
    const s = game({ scenario: 'ultron', modulars: ['under_attack'], expert: true })
    const v = E.cardsInZone(s, 'table').find(c => E.definitionOf(c).type === 'villain')
    expect(E.definitionOf(v).stage).toBe('II')
    expect(E.cardsInZone(s, 'setAside').some(c => E.definitionOf(c).type === 'villain' && E.definitionOf(c).stage === 'III')).toBe(true)
    expect(E.cardsInZone(s, 'setAside').filter(c => E.definitionOf(c).type === 'main_scheme')).toHaveLength(2)
    expect(E.cardsInZone(s, 'encounterDeck').some(c => E.definitionOf(c).set === 'expert')).toBe(true)
  })

  it('Black Widow : précon Justice, obligation dans la Rencontre, Némésis de côté', () => {
    const s = game({ hero: 'black_widow', deckList: PRECON_DECKS.black_widow })
    expect(E.cardName(E.identityCard(s))).toBe('Natasha Romanoff')
    expect(E.cardsInZone(s, 'hand')).toHaveLength(6)
    expect(E.cardsInZone(s, 'playerDeck').length + 6).toBe(40)
    expect(s.counters[0]).toMatchObject({ label: 'BLACK WIDOW', value: 9 })
    expect(E.cardsInZone(s, 'encounterDeck').some(c => E.cardName(c) === 'Désaveu Officiel')).toBe(true)
    expect(E.cardsInZone(s, 'setAside').filter(c => E.definitionOf(c).set === 'black_widow_nemesis')).toHaveLength(5)
    // the core cards reprinted in the pack are in the deck
    expect([...E.cardsInZone(s, 'playerDeck'), ...E.cardsInZone(s, 'hand')].filter(c => E.cardName(c) === 'Nick Fury')).toHaveLength(1)
  })

  it('Docteur Strange : deck Invocation à part, face visible, remélangé sans pénalité', () => {
    const s = game({ hero: 'doctor_strange', deckList: PRECON_DECKS.doctor_strange })
    expect(E.cardName(E.identityCard(s))).toBe('Stephen Strange')
    expect(E.cardsInZone(s, 'playerDeck').length + 6).toBe(40)
    expect(E.cardsInZone(s, 'invocationDeck')).toHaveLength(5)
    expect(E.cardsInZone(s, 'invocationDeck').every(c => c.faceUp)).toBe(true)
    expect(E.cardsInZone(s, 'encounterDeck').some(c => E.cardName(c) === 'Séquelle Physique')).toBe(true)
    expect(E.cardsInZone(s, 'setAside')).toHaveLength(1 + 5) // étape II de Rhino + Némésis
    const edeck = E.cardsInZone(s, 'encounterDeck').length
    const first = E.castInvocation(s)
    expect(first.zone).toBe('invocationDiscard')
    E.castInvocationAndKeep(s)
    expect(E.cardsInZone(s, 'invocationDeck')).toHaveLength(4)
    // a cast card sent "to the deck" goes back on top of the Invocation deck, face up
    E.moveCard(s, first, 'deck')
    expect(E.cardsInZone(s, 'invocationDeck').at(-1)).toBe(first)
    expect(first.faceUp).toBe(true)
    for (let i = 0; i < 5; i++) E.castInvocation(s, i % 2 === 0)
    expect(E.cardsInZone(s, 'invocationDeck')).toHaveLength(5)
    expect(E.cardsInZone(s, 'invocationDiscard')).toHaveLength(0)
    expect(s.accelerationTokens).toBe(0)
    expect(E.cardsInZone(s, 'encounterDeck')).toHaveLength(edeck)
  })

  it('Captain America : le Bouclier rejoint la main après le mulligan (mise en place de Steve Rogers)', () => {
    const s = game({ hero: 'captain_america', deckList: PRECON_DECKS.captain_america })
    expect(E.cardName(E.identityCard(s))).toBe('Steve Rogers')
    expect(s.counters[0]).toMatchObject({ label: 'CAPTAIN AMERICA', value: 11 })
    const shield = c => E.cardName(c) === 'Bouclier de Captain America'
    // the starting hand is only the drawn cards: the shield waits for the mulligan, announced by its window
    expect(E.cardsInZone(s, 'hand')).toHaveLength(6)
    expect(E.cardsInZone(s, 'hand').some(shield)).toBe(false)
    expect(logTexts(s).some(t => t.includes('Bouclier'))).toBe(false)
    expect(E.identitySetupOf(s)).toMatchObject({ alterEgoName: 'Steve Rogers' })
    expect(E.identitySetupOf(s).candidates).toHaveLength(1)
    expect(shield(E.identitySetupOf(s).candidates[0])).toBe(true)
    expect(E.cardsInZone(s, 'playerDeck').length + E.cardsInZone(s, 'hand').length).toBe(40)
    expect(E.cardsInZone(s, 'encounterDeck').some(c => E.cardName(c) === "Homme d'une Autre Époque")).toBe(true)
    expect(E.cardsInZone(s, 'setAside').filter(c => E.definitionOf(c).set === 'captain_america_nemesis')).toHaveLength(5)
    // the hand kept: the shield joins it
    E.mulligan(s, L, [])
    expect(E.cardsInZone(s, 'hand')).toHaveLength(7)
    expect(E.cardsInZone(s, 'hand').filter(shield)).toHaveLength(1)
    expect(logTexts(s).at(-1)).toBe('Mise en place de Steve Rogers : « Bouclier de Captain America » rejoint votre main ; le paquet est mélangé.')
    expect(E.identitySetupOf(s).candidates).toEqual([])
    expect(s.identitySetupChoice).toBeUndefined()
  })

  it('Captain America : le Bouclier ne compte pas dans la main du mulligan, et revient s\'il est défaussé', () => {
    const s = game({ hero: 'captain_america', deckList: PRECON_DECKS.captain_america })
    const isShield = c => E.cardName(c) === 'Bouclier de Captain America'
    // discard 2 cards: back to 6, then the shield
    E.mulligan(s, L, E.cardsInZone(s, 'hand').slice(0, 2).map(c => c.id))
    expect(E.cardsInZone(s, 'hand')).toHaveLength(7)
    expect(E.cardsInZone(s, 'hand').filter(isShield)).toHaveLength(1)
    // the shield drawn in the starting hand, then discarded: it comes back from the discard pile
    const s2 = game({ hero: 'captain_america', deckList: PRECON_DECKS.captain_america })
    E.moveCard(s2, E.cardsInZone(s2, 'hand')[0], 'playerDeck', {}, true)
    E.moveCard(s2, E.cardsInZone(s2, 'playerDeck').find(isShield), 'hand', {}, true)
    expect(s2.mulliganTaken).toBe(false)
    E.mulligan(s2, L, E.cardsInZone(s2, 'hand').filter(isShield).map(c => c.id))
    expect(E.cardsInZone(s2, 'hand').filter(isShield)).toHaveLength(1)
    expect(E.cardsInZone(s2, 'hand')).toHaveLength(7)
    expect(E.cardsInZone(s2, 'playerDiscard')).toHaveLength(0)
    // drawn and kept: nothing more to add
    const s3 = game({ hero: 'captain_america', deckList: PRECON_DECKS.captain_america })
    E.moveCard(s3, E.cardsInZone(s3, 'hand')[0], 'playerDeck', {}, true)
    E.moveCard(s3, E.cardsInZone(s3, 'playerDeck').find(isShield), 'hand', {}, true)
    expect(E.identitySetupOf(s3).candidates).toEqual([])
    E.mulligan(s3, L, [])
    expect(E.cardsInZone(s3, 'hand')).toHaveLength(6)
  })

  it('Hulk : sous forme de héros, il défausse sa main à la fin de son tour (Enragé)', () => {
    const s = game({ hero: 'hulk', deckList: PRECON_DECKS.hulk })
    expect(E.cardName(E.identityCard(s))).toBe('Bruce Banner')
    expect(s.counters[0]).toMatchObject({ label: 'HULK', value: 18 })
    expect(E.cardsInZone(s, 'hand')).toHaveLength(5)
    expect(E.cardsInZone(s, 'setAside').filter(c => E.definitionOf(c).set === 'hulk_nemesis')).toHaveLength(5)
    // alter ego: the hand stays
    E.startVillainPhase(s, L)
    expect(E.cardsInZone(s, 'hand')).toHaveLength(5)
    E.startHeroPhase(s)
    // hero form: the hand is discarded, then drawn up to 4 at the end of the hero phase
    E.flipCard(s, E.identityCard(s))
    const hand = E.cardsInZone(s, 'hand')
    E.startVillainPhase(s, L)
    expect(hand.every(c => c.zone === 'playerDiscard')).toBe(true)
    expect(E.cardsInZone(s, 'hand')).toHaveLength(4)
  })

  it('Miss Marvel : précon Protection, obligation dans la Rencontre, Némésis de côté', () => {
    const s = game({ hero: 'ms_marvel', deckList: PRECON_DECKS.ms_marvel })
    expect(E.cardName(E.identityCard(s))).toBe('Kamala Khan')
    expect(E.cardsInZone(s, 'hand')).toHaveLength(6)
    expect(E.cardsInZone(s, 'playerDeck').length + 6).toBe(40)
    expect(s.counters[0]).toMatchObject({ label: 'MISS MARVEL', value: 10 })
    expect(E.cardsInZone(s, 'encounterDeck').some(c => E.cardName(c) === "Rentrer Avant l'Aube")).toBe(true)
    expect(E.cardsInZone(s, 'setAside').filter(c => E.definitionOf(c).set === 'ms_marvel_nemesis')).toHaveLength(5)
  })

  it('Thor : précon Agressivité, Némésis de côté, le Géant de Glace entre en jeu Tenace', () => {
    const s = game({ hero: 'thor', deckList: PRECON_DECKS.thor })
    expect(E.cardName(E.identityCard(s))).toBe('Odinson')
    expect(E.cardsInZone(s, 'hand')).toHaveLength(5)
    expect(E.cardsInZone(s, 'playerDeck').length + 5).toBe(40)
    expect(s.counters[0]).toMatchObject({ label: 'THOR', value: 14 })
    expect(E.cardsInZone(s, 'encounterDeck').some(c => E.cardName(c) === "Colère d'Odin")).toBe(true)
    const nemesis = E.cardsInZone(s, 'setAside').filter(c => E.definitionOf(c).set === 'thor_nemesis')
    expect(nemesis).toHaveLength(5)
    const giant = nemesis.find(c => E.cardName(c) === 'Géant de Glace')
    E.takeFromPile(s, L, giant, 'setAside')
    expect(giant.tough).toBe(true)
    // a boost (face down) is not a character entering play
    const other = nemesis.find(c => c !== giant && E.cardName(c) === 'Géant de Glace')
    E.moveCard(s, other, 'table', { faceDown: true }, true)
    expect(other.tough).toBeFalsy()
  })

  it('Vif-Argent : précon Protection, obligation dans la Rencontre, Némésis de côté', () => {
    const s = game({ hero: 'quicksilver', deckList: PRECON_DECKS.quicksilver })
    expect(E.cardName(E.identityCard(s))).toBe('Pietro Maximoff')
    expect(E.cardsInZone(s, 'hand')).toHaveLength(6)
    expect(E.cardsInZone(s, 'playerDeck').length + 6).toBe(40)
    expect(s.counters[0]).toMatchObject({ label: 'VIF-ARGENT', value: 9 })
    expect(E.cardsInZone(s, 'encounterDeck').some(c => E.cardName(c) === 'Besoin de Vitesse')).toBe(true)
    expect(E.cardsInZone(s, 'setAside').filter(c => E.definitionOf(c).set === 'quicksilver_nemesis')).toHaveLength(5)
    // the core Veste Blindée reprinted in the pack; MarvelCDB codes of the pack start with 14
    expect([...E.cardsInZone(s, 'playerDeck'), ...E.cardsInZone(s, 'hand')].filter(c => c.definitionId === DEFINITION_BY_CODE['01081'].id)).toHaveLength(2)
    expect(DEFINITION_BY_CODE['14001a']).toMatchObject({ type: 'hero', set: 'quicksilver' })
    expect(E.parseMarvelCdbDeck({ name: 'Q', hero_code: '14001a', slots: { '14016': 2 } }, { '14016': { duplicate_of_code: '01081' } }).hero).toBe('quicksilver')
    // Zola's Prison d'Hydra holds La Sorcière Rouge (cost 3)
    const zola = game({ hero: 'quicksilver', deckList: PRECON_DECKS.quicksilver, scenario: 'zola', modulars: ['under_attack'] })
    expect(zola.cards.find(c => E.cardName(c) === 'Prison d\'Hydra').threat).toBe(1 + 3)
  })

  it('La Sorcière Rouge : précon Justice, obligation dans la Rencontre, Némésis de côté', () => {
    const s = game({ hero: 'scarlet_witch', deckList: PRECON_DECKS.scarlet_witch })
    expect(E.cardName(E.identityCard(s))).toBe('Wanda Maximoff')
    expect(E.cardsInZone(s, 'hand')).toHaveLength(6)
    expect(E.cardsInZone(s, 'playerDeck').length + 6).toBe(40)
    expect(s.counters[0]).toMatchObject({ label: 'LA SORCIÈRE ROUGE', value: 10 })
    expect(E.cardsInZone(s, 'encounterDeck').filter(c => E.cardName(c) === 'Santé Mentale Précaire')).toHaveLength(1)
    expect(E.cardsInZone(s, 'setAside').filter(c => E.definitionOf(c).set === 'scarlet_witch_nemesis')).toHaveLength(4)
    // Ordre et Chaos, printed in both packs, is the card of the Vif-Argent pack; a MarvelCDB deck finds it by its reprint
    expect([...E.cardsInZone(s, 'playerDeck'), ...E.cardsInZone(s, 'hand')].filter(c => c.definitionId === 'qsv-18')).toHaveLength(1)
    const r = E.parseMarvelCdbDeck({ name: 'W', hero_code: '15001a', slots: { '15002': 1, '15018': 1 } }, { '15018': { duplicate_of_code: '14018' } })
    expect(r.deckList.map(([id]) => id)).toEqual(['scw-01', 'scw-02', 'qsv-18'])
    // Zola's Prison d'Hydra holds Vif-Argent (cost 4)
    const zola = game({ hero: 'scarlet_witch', deckList: PRECON_DECKS.scarlet_witch, scenario: 'zola', modulars: ['under_attack'] })
    expect(zola.cards.find(c => E.cardName(c) === 'Prison d\'Hydra').threat).toBe(1 + 4)
  })

  it('La Guêpe : précon Agressivité, deux formes de héros (Minuscule, Géant) et Nadia Van Dyne', () => {
    const s = game({ hero: 'wasp', deckList: PRECON_DECKS.wasp })
    const id = E.identityCard(s)
    expect(E.cardName(id)).toBe('Nadia Van Dyne')
    expect(E.cardsInZone(s, 'hand')).toHaveLength(6)
    expect(E.cardsInZone(s, 'playerDeck').length + 6).toBe(40)
    expect(s.counters[0]).toMatchObject({ label: 'LA GUÊPE', value: 11 })
    expect(E.cardsInZone(s, 'encounterDeck').some(c => E.cardName(c) === 'Rêves Rouges')).toBe(true)
    expect(E.cardsInZone(s, 'setAside').filter(c => E.definitionOf(c).set === 'wasp_nemesis')).toHaveLength(5)
    // F: alter ego → Minuscule (A) → alter ego; Géant (C) is a form of its own, statuses kept
    E.flipCard(s, id)
    expect(id.side).toBe(0)
    expect(E.handSize(s)).toBe(5)
    expect(s.log.at(-1).text).toBe('Changement de forme : La Guêpe (héros Minuscule).')
    E.toggleStatus(s, id, 'stunned')
    E.setIdentityForm(s, id, 2)
    expect(id).toMatchObject({ side: 2, stunned: true })
    expect(E.isAlterEgo(id)).toBe(false)
    expect(E.handSize(s)).toBe(5)
    expect(s.log.at(-1).text).toBe('Changement de forme : La Guêpe (héros Géant).')
    E.flipCard(s, id)
    expect(id.side).toBe(1)
    expect(E.handSize(s)).toBe(6)
    // a hero without a third side does not take one
    const thor = game({ hero: 'thor', deckList: PRECON_DECKS.thor })
    E.setIdentityForm(thor, E.identityCard(thor), 2)
    expect(E.identityCard(thor).side).toBe(1)
    // Tactique d'Essaim, printed in the Ant-Man pack too: a single card, MarvelCDB decks name it 12020 or 13020
    expect(DEFINITION_BY_CODE['12020']).toBe(DEFINITION_BY_ID['wsp-20'])
    expect(DEFINITION_BY_CODE['13020']).toBe(DEFINITION_BY_ID['wsp-20'])
    const r = E.parseMarvelCdbDeck({ name: 'N', hero_code: '13001a', slots: { 12020: 1, '08023': 1 } })
    expect(r.deckList.map(([g]) => DEFINITION_BY_ID[g].name)).toEqual(['La Guêpe', 'Tactique d\'Essaim', 'Quinporteur'])
  })

  it('Ant-Man : précon Commandement, deux formes de héros (Minuscule, Géant) et Scott Lang', () => {
    const s = game({ hero: 'ant_man', deckList: PRECON_DECKS.ant_man })
    const id = E.identityCard(s)
    expect(E.cardName(id)).toBe('Scott Lang')
    expect(E.cardsInZone(s, 'hand')).toHaveLength(6)
    expect(E.cardsInZone(s, 'playerDeck').length + 6).toBe(40)
    expect(s.counters[0]).toMatchObject({ label: 'ANT-MAN', value: 12 })
    expect(E.cardsInZone(s, 'encounterDeck').filter(c => E.cardName(c) === 'Veiller sur Cassie')).toHaveLength(1)
    expect(E.cardsInZone(s, 'setAside').filter(c => E.definitionOf(c).set === 'ant_man_nemesis')).toHaveLength(5)
    // Géant (C) straight from the alter ego, then Minuscule (A): each its own hand size
    E.setIdentityForm(s, id, 2)
    expect(id.side).toBe(2)
    expect(E.handSize(s)).toBe(4)
    expect(s.log.at(-1).text).toBe('Changement de forme : Ant-Man (héros Géant).')
    E.setIdentityForm(s, id, 0)
    expect(E.handSize(s)).toBe(5)
    expect(s.log.at(-1).text).toBe('Changement de forme : Ant-Man (héros Minuscule).')
    // Tactique d'Essaim is the card of the Wasp pack; the core reprints (Premiers Soins) are the core cards
    const own = [...E.cardsInZone(s, 'playerDeck'), ...E.cardsInZone(s, 'hand')]
    expect(own.filter(c => c.definitionId === 'wsp-20')).toHaveLength(1)
    expect(own.filter(c => c.definitionId === DEFINITION_BY_CODE['01086'].id)).toHaveLength(2)
    const r = E.parseMarvelCdbDeck({ name: 'S', hero_code: '12001a', slots: { 12002: 1, 12019: 2, 12020: 1, 12025: 1 } }, { 12019: { duplicate_of_code: '01086' } })
    expect(r.hero).toBe('ant_man')
    expect(r.deckList.map(([g, q]) => `${q}x ${DEFINITION_BY_ID[g].name}`)).toEqual(['1x Ant-Man', '1x La Guêpe', '2x Premiers Soins', '1x Tactique d\'Essaim'])
    // MarvelCDB text: the pack in brackets tells the Ant-Man ally of this pack from the one of the Wasp pack
    const t = E.parseDeckFile('Fourmis\n\nAnt-Man\nPacks: Ant-Man, Wasp\n\n1x Ant-Man (Ant-Man)\n1x Ant-Man (Wasp)\n1x Swarm Tactics (Ant-Man)')
    expect(t.hero).toBe('ant_man')
    expect(t.deckList.map(([g]) => g)).toEqual(['ant-01', 'ant-11', 'wsp-02', 'wsp-20'])
    // Zola's Prison d'Hydra holds La Guêpe (cost 3)
    const zola = game({ hero: 'ant_man', deckList: PRECON_DECKS.ant_man, scenario: 'zola', modulars: ['under_attack'] })
    expect(zola.cards.find(c => E.cardName(c) === 'Prison d\'Hydra').threat).toBe(1 + 3)
  })

  it('set modulaire et difficulté au hasard : tirés à la mise en place, jamais nommés', () => {
    const s = game({ modulars: 'random', expert: 'random' })
    expect(s.setup.modulars).toHaveLength(1)
    expect(MODULAR_SETS.map(m => m.id)).toContain(s.setup.modulars[0])
    expect(typeof s.setup.expert).toBe('boolean')
    expect(s.setup.randomChoices).toEqual(['modular', 'expert'])
    expect(E.cardsInZone(s, 'encounterDeck').some(c => E.definitionOf(c).set === s.setup.modulars[0])).toBe(true)
    const text = s.log.map(e => e.text).join(' ')
    expect(text).toContain('module tiré au hasard, difficulté tirée au hasard')
    expect(text).not.toMatch(new RegExp(`${MODULAR_SETS.find(m => m.id === s.setup.modulars[0]).name}|expert|standard`, 'i'))
    // a choice made by hand is named
    expect(E.setupSummary({ modulars: ['bomb_scare'], expert: true, randomChoices: ['modular'] })).toBe(', module tiré au hasard, expert')
    expect(E.setupSummary({ modulars: ['bomb_scare'], expert: false, randomChoices: [] })).toBe(', module Alerte à la Bombe, standard')
    // several draws do not always give the same set
    const sets = new Set(Array.from({ length: 12 }, () => game({ modulars: 'random' }).setup.modulars[0]))
    expect(sets.size).toBeGreaterThan(1)
    // Les Démolisseurs have no modular set: nothing to draw
    const crew = game({ scenario: 'wrecking_crew', modulars: 'random' })
    expect(crew.setup).toMatchObject({ modulars: [], randomChoices: [] })
  })

  it('héros et méchant au hasard : tirés parmi ceux des boîtes proposées, le héros avec son précon', () => {
    const s = game({ hero: 'random', scenario: 'random' })
    const hero = AVAILABLE_HEROES.find(h => h.id === s.setup.hero)
    expect(hero).toBeTruthy()
    expect(s.setup.deckList).toEqual(PRECON_DECKS[hero.id])
    expect(s.setup.deckLabel).toBe(`précon ${hero.aspect}`)
    expect(AVAILABLE_SCENARIOS.map(sc => sc.id)).toContain(s.setup.scenario)
    // the chosen modular set is kept with a random villain
    expect(s.setup.modulars).toEqual(['bomb_scare'])
    // several draws do not always give the same hero, nor the same villain
    expect(new Set(Array.from({ length: 12 }, () => game({ hero: 'random' }).setup.hero)).size).toBeGreaterThan(1)
    expect(new Set(Array.from({ length: 12 }, () => game({ scenario: 'random' }).setup.scenario)).size).toBeGreaterThan(1)
  })

  it('refuse un héros inconnu', () => {
    expect(() => game({ hero: 'heros_inconnu' })).toThrow()
  })
})

describe('paquets', () => {
  it('remélanger la défausse du joueur dans son paquet : sans carte Rencontre', () => {
    const s = game()
    const hand = E.cardsInZone(s, 'hand')
    for (const card of hand.slice(0, 3)) E.moveCard(s, card, 'discard', {}, true)
    const deckBefore = E.cardsInZone(s, 'playerDeck').length
    const encounterBefore = E.cardsInZone(s, 'encounterDeck').length
    expect(E.shuffleDiscardIntoDeck(s, 'playerDiscard')).toBe(3)
    expect(E.cardsInZone(s, 'playerDiscard')).toHaveLength(0)
    expect(E.cardsInZone(s, 'playerDeck')).toHaveLength(deckBefore + 3)
    expect(E.cardsInZone(s, 'playerDeck').every(c => !c.faceUp)).toBe(true)
    expect(E.cardsInZone(s, 'encounterDeck')).toHaveLength(encounterBefore)
    expect(logTexts(s).at(-1)).toBe(`Votre défausse (3 cartes) est remélangée dans votre paquet, qui compte maintenant ${deckBefore + 3} cartes.`)
    expect(E.shuffleDiscardIntoDeck(s, 'playerDiscard')).toBe(0) // vide : rien
    expect(E.shuffleDiscardIntoDeck(s, 'invocationDiscard')).toBe(0) // pas cette défausse
  })

  it('remélanger la défausse Rencontre dans son paquet : sans pion Accélération ; Démolisseurs : le méchant actif', () => {
    const s = game()
    for (const card of E.cardsInZone(s, 'encounterDeck').slice(0, 2)) E.moveCard(s, card, 'discard', {}, true)
    const deckBefore = E.cardsInZone(s, 'encounterDeck').length
    expect(E.shuffleDiscardIntoDeck(s, 'encounterDiscard')).toBe(2)
    expect(E.cardsInZone(s, 'encounterDeck')).toHaveLength(deckBefore + 2)
    expect(s.accelerationTokens).toBe(0)
    expect(logTexts(s).at(-1)).toBe(`La défausse Rencontre (2 cartes) est remélangée dans le paquet Rencontre, qui compte maintenant ${deckBefore + 2} cartes.`)
    const t = game({ scenario: 'wrecking_crew', modulars: [] })
    const other = E.cardsInZone(t, 'encounterDeck').find(c => E.definitionOf(c).set === 'thunderball')
    E.moveCard(t, other, 'discard', {}, true)
    E.moveCard(t, E.encounterPile(t, 'encounterDeck')[0], 'discard', {}, true)
    expect(E.shuffleDiscardIntoDeck(t, 'encounterDiscard')).toBe(1)
    expect(other.zone).toBe('encounterDiscard')
    expect(E.encounterPile(t, 'encounterDeck')).toHaveLength(15)
  })

  it('paquet vide : il reste vide ; le remélanger reconstitue le paquet et donne une Rencontre face cachée', () => {
    const s = game()
    E.cardsInZone(s, 'playerDeck').forEach(c => E.moveCard(s, c, 'discard', {}, true))
    const enc = E.cardsInZone(s, 'encounterDeck').length
    const total = E.cardsInZone(s, 'playerDiscard').length
    const hand = E.cardsInZone(s, 'hand').length
    // piocher dans un paquet vide ne fait rien : il ne se reconstitue jamais tout seul
    expect(E.drawCard(s, L)).toBe(false)
    expect(E.cardsInZone(s, 'playerDeck')).toHaveLength(0)
    expect(E.cardsInZone(s, 'playerDiscard')).toHaveLength(total)
    expect(E.cardsInZone(s, 'hand')).toHaveLength(hand)
    expect(logTexts(s).at(-1)).toBe('Votre paquet est vide : remélangez votre défausse pour le reconstituer.')
    expect(E.drawCards(s, L, 2)).toBe(0)
    // remélanger la défausse dans le paquet vide : la défausse devient le paquet, avec la pénalité
    expect(E.shuffleDiscardIntoDeck(s, 'playerDiscard', L)).toBe(total)
    expect(E.cardsInZone(s, 'playerDiscard')).toHaveLength(0)
    expect(E.cardsInZone(s, 'playerDeck')).toHaveLength(total)
    expect(E.cardsInZone(s, 'encounterDeck')).toHaveLength(enc - 1)
    // the encounter card, face down in front of the identity: in its column, in the middle of the table, above the
    // allies (L is low: a single middle row, halfway between the minions and the allies, at 234)
    const id = E.identityCard(s)
    const dealt = E.cardsInZone(s, 'table').filter(c => E.isEncounterCard(c) && !c.faceUp)
    expect(dealt).toHaveLength(1)
    expect(dealt[0]).toMatchObject({ dealtToPlayer: true, x: id.x, y: 234 })
    expect(logTexts(s).at(-1)).toBe(`Votre défausse (${total} cartes) est remélangée dans votre paquet, qui compte maintenant ${total} cartes. Paquet vide : vous recevez une carte Rencontre face cachée, posée devant ${E.cardName(id)}.`)
    expect(E.drawCard(s, L)).toBe(true)
    // it follows the identity once moved
    id.x = 300
    E.cardsInZone(s, 'playerDeck').forEach(c => E.moveCard(s, c, 'discard', {}, true))
    E.shuffleDiscardIntoDeck(s, 'playerDiscard', L)
    const next = E.cardsInZone(s, 'table').find(c => c.dealtToPlayer && c !== dealt[0])
    expect(next).toMatchObject({ x: 300, y: 234 })
    // back in a pile, it is no longer dealt
    E.moveCard(s, next, 'discard')
    expect(next.dealtToPlayer).toBeUndefined()
    // a boost goes to the encounter zone: it is not dealt to you
    expect(E.dealBoostCard(s, L).dealtToPlayer).toBeUndefined()
    // nothing left to draw at all
    E.cardsInZone(s, 'playerDeck').forEach(c => E.moveCard(s, c, 'hand', {}, true))
    expect(E.drawCard(s, L)).toBe(false)
    expect(logTexts(s).at(-1)).toBe('Paquet et défausse vides.')
  })

  it('Rencontre vide : il reste vide ; le remélanger le reconstitue avec +1 accélération', () => {
    const s = game()
    const total = E.cardsInZone(s, 'encounterDeck').length
    E.cardsInZone(s, 'encounterDeck').forEach(c => E.moveCard(s, c, 'discard', {}, true))
    // la dernière carte défaussée a vidé le paquet : il ne se reconstitue pas tout seul
    expect(E.cardsInZone(s, 'encounterDeck')).toHaveLength(0)
    expect(E.cardsInZone(s, 'encounterDiscard')).toHaveLength(total)
    expect(s.accelerationTokens).toBe(0)
    expect(E.revealEncounterCard(s, L)).toBeNull()
    expect(logTexts(s).at(-1)).toBe('Paquet Rencontre vide : remélangez sa défausse pour le reconstituer.')
    expect(E.dealBoostCard(s, L)).toBeNull()
    expect(E.dealEncounterCardToPlayer(s, L)).toBeNull()
    // remélanger la défausse dans le paquet vide : pion Accélération
    expect(E.shuffleDiscardIntoDeck(s, 'encounterDiscard', L)).toBe(total)
    expect(E.cardsInZone(s, 'encounterDeck')).toHaveLength(total)
    expect(s.accelerationTokens).toBe(1)
    expect(logTexts(s).at(-1)).toBe(`La défausse Rencontre (${total} cartes) est remélangée dans le paquet Rencontre, qui compte maintenant ${total} cartes. Paquet épuisé : pion Accélération 1 (+1 menace par phase du méchant).`)
    expect(E.revealEncounterCard(s, L).zone).toBe('table')
    // paquet et défausse vides : rien à révéler
    const u = game()
    E.cardsInZone(u, 'encounterDeck').forEach(c => E.moveCard(u, c, 'setAside', {}, true))
    expect(E.revealEncounterCard(u, L)).toBeNull()
    expect(logTexts(u).at(-1)).toBe('Plus aucune carte Rencontre.')
    expect(E.shuffleDiscardIntoDeck(u, 'encounterDiscard', L)).toBe(0)
    expect(u.accelerationTokens).toBe(0)
  })

  it('pions Accélération à la main (raccourcis OCTGN F4 et ⇧F4) : jamais moins de 0, écrits au journal', () => {
    const s = game()
    E.addAccelerationTokens(s, 1)
    E.addAccelerationTokens(s, 1)
    expect(s.accelerationTokens).toBe(2)
    expect(logTexts(s).at(-1)).toBe('Pions Accélération : 2 (+2 menace par phase du méchant).')
    E.addAccelerationTokens(s, -1)
    E.addAccelerationTokens(s, -1)
    expect(s.accelerationTokens).toBe(0)
    expect(logTexts(s).at(-1)).toBe('Plus de pion Accélération.')
    // déjà à 0 : rien ne change, rien n'est écrit
    const entries = s.log.length
    E.addAccelerationTokens(s, -1)
    expect(s.accelerationTokens).toBe(0)
    expect(s.log).toHaveLength(entries)
  })

  it('fin de la phase du héros, paquet vide : la main n\'est pas complétée, les cartes manquantes sont annoncées', () => {
    const s = game()
    E.cardsInZone(s, 'hand').slice(0, 2).forEach(c => E.moveCard(s, c, 'discard', {}, true))
    E.cardsInZone(s, 'playerDeck').forEach(c => E.moveCard(s, c, 'discard', {}, true))
    E.startVillainPhase(s, L)
    expect(E.cardsInZone(s, 'hand')).toHaveLength(E.handSize(s) - 2)
    expect(logTexts(s).join('\n')).toContain('Votre paquet est vide : il manque 2 cartes, à piocher une fois la défausse remélangée.')
  })

  it('une carte Rencontre défaussée va dans la défausse Rencontre', () => {
    const s = game()
    const c = E.revealEncounterCard(s, L)
    E.moveCard(s, c, 'discard')
    expect(c.zone).toBe('encounterDiscard')
  })

  it('phase du méchant : aucun automatisme côté méchant, seul un rappel au journal', () => {
    const s = game()
    s.accelerationTokens = 1
    const edeck = E.cardsInZone(s, 'encounterDeck').length
    const table = E.cardsInZone(s, 'table').length
    E.startVillainPhase(s, L)
    expect(s.counters[2].value).toBe(0)
    expect(E.cardsInZone(s, 'encounterDeck')).toHaveLength(edeck)
    expect(E.cardsInZone(s, 'table')).toHaveLength(table)
    expect(s.log.at(-1).text).toBe("Phase du méchant : à jouer à la main (menace sur la manigance principale (+1 d'accélération), activations, cartes Rencontre).")
  })

  it('passage à la phase du méchant : redresse et complète la main selon la forme', () => {
    const s = game()
    const [a, b, c] = E.cardsInZone(s, 'hand')
    E.playToTable(s, L, a)
    E.toggleExhausted(s, a)
    E.toggleExhausted(s, E.identityCard(s))
    E.moveCard(s, b, 'discard')
    E.moveCard(s, c, 'discard')
    E.startVillainPhase(s, L)
    expect(a.exhausted).toBe(false)
    expect(E.identityCard(s).exhausted).toBe(false)
    expect(E.cardsInZone(s, 'hand')).toHaveLength(6) // Peter Parker, alter ego
    // in hero form (Spider-Man, hand size 5) a hand of 3 is drawn up to 5 only
    E.startHeroPhase(s)
    E.flipCard(s, E.identityCard(s))
    E.cardsInZone(s, 'hand').slice(0, 3).forEach(x => E.moveCard(s, x, 'discard', {}, true))
    E.startVillainPhase(s, L)
    expect(E.cardsInZone(s, 'hand')).toHaveLength(5)
  })

  it('tours et phases : on commence au tour 1 en phase du héros, le tour avance au retour du héros', () => {
    const s = game()
    expect(s).toMatchObject({ turn: 1, phase: 'hero' })
    expect(E.startHeroPhase(s)).toBe(false) // already in the hero phase
    expect(s.turn).toBe(1)
    const edeck = E.cardsInZone(s, 'encounterDeck').length
    expect(E.startVillainPhase(s, L)).toBe(true)
    expect(s).toMatchObject({ turn: 1, phase: 'villain' })
    // a second click on the phase in play does nothing: no second refill
    const hand = E.cardsInZone(s, 'hand').length
    E.moveCard(s, E.cardsInZone(s, 'hand')[0], 'discard', {}, true)
    expect(E.startVillainPhase(s, L)).toBe(false)
    expect(E.cardsInZone(s, 'hand')).toHaveLength(hand - 1)
    expect(E.cardsInZone(s, 'encounterDeck')).toHaveLength(edeck)
    expect(E.startHeroPhase(s)).toBe(true)
    expect(s).toMatchObject({ turn: 2, phase: 'hero' })
  })
})

describe('mulligan', () => {
  it('défausse la sélection et repioche jusqu\'à la taille de main', () => {
    const s = game()
    const ids = E.cardsInZone(s, 'hand').slice(0, 3).map(c => c.id)
    expect(E.mulligan(s, L, ids)).toBe(3)
    expect(E.cardsInZone(s, 'hand')).toHaveLength(6)
    expect(E.cardsInZone(s, 'playerDiscard')).toHaveLength(3)
    expect(E.cardsInZone(s, 'playerDeck')).toHaveLength(31)
    expect(s.mulliganTaken).toBe(true)
  })

  it('sans sélection, garde la main : la décision est prise, le mulligan est passé', () => {
    const s = game()
    const hand = E.cardsInZone(s, 'hand').map(c => c.id)
    expect(E.mulligan(s, L, [])).toBe(0)
    expect(E.cardsInZone(s, 'hand').map(c => c.id)).toEqual(hand)
    expect(s.mulliganTaken).toBe(true)
  })

  it('une carte de la main ou du paquet mise en jeu ou défaussée y met fin ; la mise en place, piocher, la Rencontre, la réserve ou la table, non', () => {
    // la mise en place pose des cartes sur la table (Réseau de Défense, Klaw « l'Immortel » en expert)
    const klaw = game({ scenario: 'klaw', modulars: ['masters_of_evil'], expert: true })
    expect(klaw.mulliganTaken).toBe(false)
    E.drawCard(klaw, L)
    E.moveCard(klaw, E.identityCard(klaw), 'table', { x: 300, y: 300 })
    expect(klaw.mulliganTaken).toBe(false)
    // une carte jouée sur la table
    E.playToTable(klaw, L, E.cardsInZone(klaw, 'hand')[0])
    expect(klaw.mulliganTaken).toBe(true)
    // une carte de la main défaussée
    const s = game()
    E.moveCard(s, E.cardsInZone(s, 'hand')[0], 'discard')
    expect(s.mulliganTaken).toBe(true)
    // une carte du paquet défaussée
    const d = game()
    E.moveCard(d, E.cardsInZone(d, 'playerDeck').at(-1), 'discard')
    expect(d.mulliganTaken).toBe(true)
    // la Rencontre (révélée, cherchée dans le paquet, défaussée de la table) et les cartes mises de côté : non
    const t = game()
    E.revealEncounterCard(t, L)
    E.moveCard(t, E.cardsInZone(t, 'encounterDeck')[0], 'table', { x: 400, y: 300 })
    E.moveCard(t, E.cardsInZone(t, 'table').at(-1), 'discard')
    E.moveCard(t, E.cardsInZone(t, 'setAside')[0], 'table', { x: 500, y: 300 })
    expect(t.mulliganTaken).toBe(false)
  })
})

describe('main et partie', () => {
  it('carte de la main au hasard : une carte de la main, annoncée au journal', () => {
    const s = game()
    const picks = new Set()
    for (let i = 0; i < 20; i++) {
      const c = E.pickRandomHandCard(s)
      expect(c.zone).toBe('hand')
      expect(s.log.at(-1).text).toBe(`Carte de la main au hasard : « ${E.cardName(c)} ».`)
      picks.add(c.id)
    }
    expect(picks.size).toBeGreaterThan(1)
    E.cardsInZone(s, 'hand').forEach(c => E.moveCard(s, c, 'discard', {}, true))
    expect(E.pickRandomHandCard(s)).toBeNull()
  })

  it('la mise en place jouée est mémorisée : la rejouer (Recommencer) redonne la même', () => {
    const list = PRECON_DECKS.black_widow.slice(0, -2)
    const s = game({ hero: 'black_widow', deckList: list, modulars: 'random', expert: 'random', deckLabel: 'mon deck' })
    E.mulligan(s, L, [])
    E.startVillainPhase(s, L)
    E.startHeroPhase(s)
    const setup = s.setup
    expect(setup.deckList).toBe(list)
    const again = E.newGame({ hero: setup.hero, deckList: setup.deckList, scenario: setup.scenario, modulars: setup.modulars, expert: setup.expert, deckLabel: setup.deckLabel, randomChoices: setup.randomChoices }, L)
    expect(again.setup).toEqual(setup)
    expect(again).toMatchObject({ turn: 1, phase: 'hero', mulliganTaken: false })
    // replayed, what was drawn at random is still not named
    expect(again.log[0].text).toMatch(/module tiré au hasard, difficulté tirée au hasard\.$/)
    expect(E.cardsInZone(again, 'playerDeck').length + E.cardsInZone(again, 'hand').length).toBe(E.cardsInZone(s, 'playerDeck').length + E.cardsInZone(s, 'hand').length + E.cardsInZone(s, 'playerDiscard').length)
  })
})

describe('dégâts et menace', () => {
  it('héros à 0 PV : « Spider-Man a été battu par Rhino », une seule fois', () => {
    const s = game()
    expect(E.addDamage(s, E.identityCard(s), 9)).toBeUndefined()
    const result = E.addDamage(s, E.identityCard(s), 3)
    expect(result).toEqual({ kind: 'heroDefeat', fromCardId: E.identityCard(s).id, text: 'Spider-Man a été battu par Rhino.' })
    expect(s.counters[0].value).toBe(0)
    expect(logTexts(s).at(-1)).toBe('Spider-Man a été battu par Rhino au tour 1 : défaite.')
    // déjà à 0 : pas de nouvelle défaite ; un soin n'en est pas une
    expect(E.addDamage(s, E.identityCard(s), 1)).toBeUndefined()
    expect(E.addDamage(s, E.identityCard(s), -2)).toBeUndefined()
  })

  it('héros battu : accordé au féminin, article du méchant en minuscule, Démolisseurs ensemble', () => {
    const s = game({ hero: 'black_widow', deckList: PRECON_DECKS.black_widow, scenario: 'mutagen_formula', modulars: ['goblin_gimmicks'] })
    expect(E.addDamage(s, E.identityCard(s), 99).text).toBe('Black Widow a été battue par le Bouffon Vert.')
    const t = game({ scenario: 'absorbing_man', modulars: ['hydra_patrol'] })
    expect(E.addDamage(t, E.identityCard(t), 99).text).toBe("Spider-Man a été battu par l'Homme Absorbant.")
    const u = game({ scenario: 'wrecking_crew', modulars: [] })
    expect(E.addDamage(u, E.identityCard(u), 99).text).toBe('Spider-Man a été battu par les Démolisseurs.')
  })

  it('dégâts : compteurs pour le méchant et l\'identité, jeton sur les sbires, rien sur les manigances', () => {
    const s = game()
    const villain = E.cardsInZone(s, 'table').find(c => E.definitionOf(c).type === 'villain')
    E.addDamage(s, villain, 3)
    expect(s.counters[1].value).toBe(11)
    E.addDamage(s, null, 1)
    expect(s.counters[1].value).toBe(10)
    E.addDamage(s, E.identityCard(s), 2)
    expect(s.counters[0].value).toBe(8)
    const minion = onTable(s, 'minion')
    E.addDamage(s, minion, 2)
    E.addDamage(s, minion, -1)
    expect(minion.damage).toBe(1)
    E.addDamage(s, minion, -5)
    expect(minion.damage).toBe(0)
    const side = onTable(s, 'side_scheme')
    E.addDamage(s, side, 2)
    expect(side.damage).toBe(0)
    expect(s.counters[1].value).toBe(10)
  })

  it('menace : compteur pour la manigance principale, jeton sur les annexes, rien sur les personnages', () => {
    const s = game()
    E.addThreat(s, null, 2)
    const scheme = E.cardsInZone(s, 'table').find(c => E.definitionOf(c).type === 'main_scheme')
    E.addThreat(s, scheme, 1)
    expect(s.counters[2].value).toBe(3)
    // posée sur la table, la manigance annexe entre en jeu avec sa menace de départ
    const side = onTable(s, 'side_scheme')
    const startingThreat = E.startingThreatOf(side)
    expect(side.threat).toBe(startingThreat)
    E.addThreat(s, side, 2)
    expect(side.threat).toBe(startingThreat + 2)
    expect(s.counters[2].value).toBe(3)
    const minion = onTable(s, 'minion')
    E.addThreat(s, minion, 1)
    expect(minion.threat).toBe(0)
  })

  it('jetons : sur les autres cartes seulement, retirés quand la carte quitte la table', () => {
    const s = game()
    // a support that enters play without counters (Équipe de Surveillance has 3 of its own)
    const support = E.cardsInZone(s, 'playerDeck').find(x => E.definitionOf(x).type === 'support' && !E.definitionOf(x).entryTokens)
    E.moveCard(s, support, 'table', {}, true)
    expect(support.tokens).toBe(0)
    E.addTokens(s, support, 3)
    E.addTokens(s, support, -1)
    expect(support.tokens).toBe(2)
    E.addDamage(s, support, 1)
    E.addThreat(s, support, 1)
    expect(support).toMatchObject({ damage: 0, threat: 0 })
    const minion = onTable(s, 'minion')
    E.addTokens(s, minion, 1)
    expect(minion.tokens).toBe(0)
    E.moveCard(s, support, 'discard')
    expect(support.tokens).toBe(0)
  })

  it('nouvelle étape du méchant depuis « De côté » met à jour les PV', () => {
    const s = game()
    const next = E.cardsInZone(s, 'setAside').find(c => E.definitionOf(c).type === 'villain')
    E.takeFromPile(s, L, next, 'setAside')
    expect(s.counters[1]).toMatchObject({ value: 15, label: 'Rhino II' })
  })

  it('méchant vaincu : l\'étape suivante le remplace, au même endroit, avec ses cartes d\'état', () => {
    const s = game()
    const rhino = E.cardsInZone(s, 'table').find(c => E.definitionOf(c).type === 'villain')
    const { x, y } = rhino
    E.toggleStatus(s, rhino, 'stunned')
    E.addDamage(s, null, 10)
    expect(E.addDamage(s, null, 3)).toBeUndefined() // 1 PV left
    const r = E.addDamage(s, rhino, 5)
    expect(r.kind).toBe('stage')
    const next = E.cardById(s, r.toCardId)
    expect(next).toMatchObject({ zone: 'table', x, y, stunned: true, damage: 0 })
    expect(E.definitionOf(next).stage).toBe('II')
    expect(rhino.zone).toBe('outOfGame')
    expect(E.cardsInZone(s, 'setAside').some(c => E.definitionOf(c).type === 'villain')).toBe(false)
    expect(s.counters[1]).toMatchObject({ value: 15, label: 'Rhino II' })
  })

  it('dernière étape vaincue : victoire, avec la manigance en jeu ; pas de second déclenchement', () => {
    const s = game()
    E.addDamage(s, null, 14)
    const r = E.addDamage(s, null, 15)
    const scheme = E.cardsInZone(s, 'table').find(c => E.definitionOf(c).type === 'main_scheme')
    expect(r).toMatchObject({ kind: 'victory', mainSchemeId: scheme.id })
    expect(VICTORY_TEXTS[scheme.definitionId]).toMatch(/Rhino/)
    expect(s.log.at(-1).text).toBe('Victoire : « Rhino » est vaincu en 1 tour !')
    expect(E.addDamage(s, null, 1)).toBeUndefined() // already at 0
    // every main scheme has its victory text
    expect(CARD_DEFINITIONS.filter(d => d.type === 'main_scheme').filter(d => !VICTORY_TEXTS[d.id]).map(d => d.name)).toEqual([])
  })
})

describe('scénarios du Bouffon Vert', () => {
  const onTableNamed = (s, name) => E.cardsInZone(s, 'table').filter(c => E.cardName(c) === name)

  it('Entreprise à Risques : Norman Osborn, Entreprise Criminelle en jeu avec 2 jetons', () => {
    const s = game({ scenario: 'risky_business', modulars: ['goblin_gimmicks'] })
    const villain = E.cardsInZone(s, 'table').find(c => E.definitionOf(c).type === 'villain')
    expect(E.cardName(villain)).toBe('Norman Osborn')
    const [env] = onTableNamed(s, 'Entreprise Criminelle')
    expect(env.tokens).toBe(2)
    // the environment starts in play, the rest of the set goes into the deck with the obligation
    const enc = qty(d => d.faction === 'encounter' && ['risky_business', 'goblin_gimmicks', 'standard'].includes(d.set) && !['villain', 'main_scheme', 'environment'].includes(d.type)) + 1
    expect(E.cardsInZone(s, 'encounterDeck')).toHaveLength(enc)
    expect(s.counters.map(counter => counter.value)).toEqual([10, 14, 2])
    expect(s.counters[2].label).toBe('Menace /7')
  })

  it('Entreprise à Risques : Norman Osborn retourné devient Le Bouffon Vert (compteur et traits)', () => {
    const s = game({ scenario: 'risky_business', modulars: ['goblin_gimmicks'] })
    const villain = E.cardsInZone(s, 'table').find(c => E.definitionOf(c).type === 'villain')
    E.flipCard(s, villain)
    expect(s.counters[1].label).toBe('Le Bouffon Vert I')
    expect(E.traitsOf(villain)).toContain('bouffon')
    const [env] = onTableNamed(s, 'Entreprise Criminelle')
    E.flipCard(s, env)
    expect(E.cardName(env)).toBe('Accès de Folie')
  })

  it('Entreprise à Risques : 2 jetons Infamie à la mise en place, 2 jetons Folie une fois retournée', () => {
    const s = game({ scenario: 'risky_business', modulars: ['goblin_gimmicks'] })
    const [env] = onTableNamed(s, 'Entreprise Criminelle')
    expect(s.log.at(-1).text).toContain('« Entreprise Criminelle » avec 2 jetons Infamie en jeu')
    env.tokens = 0 // the last infamy counter removed: flip it
    E.flipCard(s, env)
    expect(env.tokens).toBe(2)
    expect(s.log.at(-1).text).toBe('« Entreprise Criminelle » retournée sur la face B, avec 2 jetons Folie.')
    env.tokens = 0
    E.flipCard(s, env)
    expect(env.tokens).toBe(2)
    expect(E.cardName(env)).toBe('Entreprise Criminelle')
  })

  it('Formule Mutagène : un Esclave Bouffon en jeu, Le Bouffon Vert à 16 PV', () => {
    const s = game({ scenario: 'mutagen_formula', modulars: ['goblin_gimmicks'] })
    expect(onTableNamed(s, 'Esclave Bouffon')).toHaveLength(1)
    expect(E.cardsInZone(s, 'encounterDeck').filter(c => E.cardName(c) === 'Esclave Bouffon')).toHaveLength(5)
    expect(s.counters.map(counter => counter.value)).toEqual([10, 16, 2])
  })

  it('Nuage Mutagène posé depuis « De côté » : menace de départ et seuil de la manigance', () => {
    const s = game({ scenario: 'mutagen_formula', modulars: ['goblin_gimmicks'] })
    const cloud = E.cardsInZone(s, 'setAside').find(c => E.definitionOf(c).type === 'main_scheme')
    E.takeFromPile(s, L, cloud, 'setAside')
    expect(s.counters[2]).toMatchObject({ value: 4, label: 'Menace /11' })
  })
})

describe('Les Démolisseurs', () => {
  const crewGame = (over = {}) => game({ scenario: 'wrecking_crew', modulars: [], ...over })
  const villains = s => E.cardsInZone(s, 'table').filter(c => E.definitionOf(c).type === 'villain')
  const villainOf = (s, set) => villains(s).find(c => E.definitionOf(c).set === set)
  const sideOf = (s, set) => E.cardsInZone(s, 'table').find(c => E.definitionOf(c).type === 'side_scheme' && E.definitionOf(c).set === set)

  it('mise en place : 4 méchants A, leurs manigances annexes, un paquet de 15 cartes chacun', () => {
    const s = crewGame()
    expect(villains(s).map(c => `${E.cardName(c)} ${E.definitionOf(c).stage}`)).toEqual(['Le Démolisseur A', 'Le Boulet A', 'Le Compresseur A', 'Le Bulldozer A'])
    expect(['wrecker', 'thunderball', 'piledriver', 'bulldozer'].map(set => sideOf(s, set).threat)).toEqual([6, 5, 3, 4])
    expect(E.cardsInZone(s, 'encounterDeck')).toHaveLength(60)
    expect(E.encounterPile(s, 'encounterDeck')).toHaveLength(15)
    expect(E.cardsInZone(s, 'encounterDeck').some(c => E.definitionOf(c).type === 'obligation')).toBe(false)
    expect(E.cardsInZone(s, 'setAside')).toHaveLength(0) // ni Némésis
    expect(s.activeVillainSet).toBe('wrecker')
    expect(s.counters.map(counter => counter.value)).toEqual([10, 14, 0])
    expect(s.counters.map(counter => counter.label).slice(1)).toEqual(['Le Démolisseur A', 'Menace /6'])
  })

  it('expert : les versions B', () => {
    const s = crewGame({ expert: true })
    expect(villains(s).map(c => E.definitionOf(c).stage)).toEqual(['B', 'B', 'B', 'B'])
    expect(s.counters[1].value).toBe(18)
  })

  it('phase des méchants : ni menace ni jeton Actif déplacé, tout se joue à la main', () => {
    const s = crewGame()
    sideOf(s, 'thunderball').threat = 9
    const edeck = E.cardsInZone(s, 'encounterDeck').length
    E.startVillainPhase(s, L)
    expect(sideOf(s, 'thunderball').threat).toBe(9)
    expect(sideOf(s, 'wrecker').threat).toBe(6)
    expect(s.activeVillainSet).toBe('wrecker')
    expect(s.counters[2].value).toBe(0)
    expect(E.cardsInZone(s, 'encounterDeck')).toHaveLength(edeck)
    expect(s.log.at(-1).text).toMatch(/^Phase des méchants : à jouer à la main/)
  })

  it('dégâts : chaque méchant garde les siens, le compteur suit le méchant actif', () => {
    const s = crewGame()
    E.addDamage(s, villainOf(s, 'piledriver'), 2)
    expect(villainOf(s, 'piledriver').damage).toBe(2)
    expect(s.counters[1].value).toBe(14)
    E.addDamage(s, null, 3)
    expect(villainOf(s, 'wrecker').damage).toBe(3)
    expect(s.counters[1].value).toBe(11)
    // les PV restants de chacun
    expect(['wrecker', 'thunderball', 'piledriver'].map(set => E.crewVillainHitPointsLeft(s, villainOf(s, set)))).toEqual([11, 13, 9])
    E.setActiveVillain(s, 'piledriver')
    expect(s.counters[1]).toMatchObject({ label: 'Le Compresseur A', value: 9 })
  })

  it('méchant vaincu : il part avec sa manigance, le jeton Actif passe, victoire après les quatre', () => {
    const s = crewGame()
    sideOf(s, 'bulldozer').threat = 8
    E.moveCard(s, villainOf(s, 'wrecker'), 'discard')
    expect(sideOf(s, 'wrecker')).toBeUndefined()
    expect(s.activeVillainSet).toBe('bulldozer')
    for (const c of villains(s)) E.moveCard(s, c, 'discard')
    expect(s.log.at(-1).text).toContain('vous gagnez la partie')
  })

  it('méchant à 0 PV : il quitte la partie seul, sa manigance hors jeu ; victoire au dernier', () => {
    const s = crewGame()
    sideOf(s, 'piledriver').threat = 9
    const wrecker = villainOf(s, 'wrecker')
    const side = sideOf(s, 'wrecker')
    const r = E.addDamage(s, null, 14) // the active villain, Le Démolisseur A
    expect(r).toMatchObject({ kind: 'crew', fromCardId: wrecker.id, sideSchemeId: side.id, activeVillainId: villainOf(s, 'piledriver').id })
    expect([wrecker.zone, side.zone]).toEqual(['outOfGame', 'outOfGame'])
    expect(s.counters[1]).toMatchObject({ label: 'Le Compresseur A', value: 11 })
    let last
    for (const v of villains(s)) last = E.addDamage(s, v, E.definitionOf(v).hitPoints)
    expect(last).toMatchObject({ kind: 'victory', mainSchemeId: E.cardsInZone(s, 'table').find(c => E.definitionOf(c).type === 'main_scheme').id })
    expect(villains(s)).toHaveLength(0)
    // the defeated villains are not shuffled back into an encounter deck
    expect(E.cardsInZone(s, 'encounterDiscard').some(c => E.definitionOf(c).type === 'villain')).toBe(false)
  })

  it('un méchant qui part laisse sa colonne : celles de sa droite glissent d\'une place, manigances et attachements compris', () => {
    const s = crewGame()
    const main = E.cardsInZone(s, 'table').find(c => E.definitionOf(c).type === 'main_scheme')
    const sets = ['wrecker', 'thunderball', 'piledriver', 'bulldozer']
    // les cinq colonnes de la mise en place : les quatre méchants, puis la manigance principale
    const columns = [...sets.map(set => villainOf(s, set).x), main.x]
    expect(sets.map(set => sideOf(s, set).x)).toEqual(columns.slice(0, 4))
    const taunt = E.cardsInZone(s, 'encounterDeck').find(c => E.cardName(c) === 'Provocations Agaçantes')
    taunt.faceUp = true // révélée
    E.attachCard(s, taunt, villainOf(s, 'bulldozer'), L)
    expect(taunt.attachedToId).toBe(villainOf(s, 'bulldozer').id)
    const tauntOffset = taunt.x - villainOf(s, 'bulldozer').x
    const wreckerY = villainOf(s, 'wrecker').y
    E.addDamage(s, villainOf(s, 'thunderball'), 99, L)
    expect(['wrecker', 'piledriver', 'bulldozer'].map(set => villainOf(s, set).x)).toEqual(columns.slice(0, 3))
    expect(['wrecker', 'piledriver', 'bulldozer'].map(set => sideOf(s, set).x)).toEqual(columns.slice(0, 3))
    expect(main.x).toBe(columns[3])
    expect(taunt.x - villainOf(s, 'bulldozer').x).toBe(tauntOffset)
    expect(villainOf(s, 'wrecker').y).toBe(wreckerY)
  })

  it('un méchant déplacé à la main hors de la rangée y reste quand un autre part', () => {
    const s = crewGame()
    const main = E.cardsInZone(s, 'table').find(c => E.definitionOf(c).type === 'main_scheme')
    const piledriverX = villainOf(s, 'piledriver').x
    const bulldozer = villainOf(s, 'bulldozer')
    Object.assign(bulldozer, { x: 600, y: 420 })
    E.moveCard(s, villainOf(s, 'piledriver'), 'discard', { layout: L })
    expect([bulldozer.x, bulldozer.y]).toEqual([600, 420])
    // la manigance principale prend la colonne libérée
    expect(main.x).toBe(piledriverX)
  })

  it('paquet du méchant actif vide : seule sa défausse est remélangée, +1 accélération', () => {
    const s = crewGame()
    E.encounterPile(s, 'encounterDeck').forEach(c => E.moveCard(s, c, 'discard', {}, true))
    // vidé, son paquet le reste ; ceux des autres n'ont pas bougé
    expect(E.encounterPile(s, 'encounterDeck')).toHaveLength(0)
    expect(E.cardsInZone(s, 'encounterDeck')).toHaveLength(45)
    expect(E.revealEncounterCard(s, L)).toBeNull()
    expect(E.shuffleDiscardIntoDeck(s, 'encounterDiscard', L)).toBe(15)
    expect(s.accelerationTokens).toBe(1)
    expect(E.encounterPile(s, 'encounterDiscard')).toHaveLength(0)
    expect(E.encounterPile(s, 'encounterDeck')).toHaveLength(15)
    expect(E.cardsInZone(s, 'encounterDeck')).toHaveLength(60)
    expect(logTexts(s).at(-1)).toMatch(/^La défausse Rencontre de « Le Démolisseur » \(15 cartes\)/)
    E.revealEncounterCard(s, L)
    expect(s.accelerationTokens).toBe(1)
    expect(E.encounterPile(s, 'encounterDeck')).toHaveLength(14)
    expect(E.cardsInZone(s, 'encounterDeck')).toHaveLength(59)
  })
})

describe('L\'Avènement de Crâne Rouge', () => {
  const named = (s, zone, name) => E.cardsInZone(s, zone).filter(c => E.cardName(c) === name)
  const ofType = (s, zone, t) => E.cardsInZone(s, zone).filter(c => E.definitionOf(c).type === t)
  const logText = s => s.log.map(e => e.text).join('\n')
  const rrs = over => game({ hero: 'hawkeye', deckList: PRECON_DECKS.hawkeye, ...over })
  // puts a card of the encounter deck on its top, to be revealed next
  const onTop = (s, name) => { const c = named(s, 'encounterDeck', name)[0]; E.moveCard(s, c, 'deck', {}, true); return c }

  it('les sets ont le nombre de cartes imprimé', () => {
    const sizes = {
      crossbones: 19, experimental_weapons: 4, absorbing_man: 25, taskmaster: 23, zola: 31, red_skull: 28,
      hydra_assault: 6, weapon_master: 5, hydra_patrol: 6, hawkeye_nemesis: 5, spider_woman_nemesis: 5
    }
    for (const [set, n] of Object.entries(sizes)) expect(qty(d => d.set === set), set).toBe(n)
  })

  it('Hawkeye : précon Commandement, obligation dans la Rencontre, Némésis de côté', () => {
    const s = rrs()
    expect(E.cardName(E.identityCard(s))).toBe('Clint Barton')
    expect(E.cardsInZone(s, 'hand')).toHaveLength(6)
    expect(E.cardsInZone(s, 'playerDeck').length + 6).toBe(40)
    expect(s.counters[0]).toMatchObject({ label: 'HAWKEYE', value: 9 })
    expect(named(s, 'encounterDeck', 'Passé Criminel')).toHaveLength(1)
    expect(E.cardsInZone(s, 'setAside').filter(c => E.definitionOf(c).set === 'hawkeye_nemesis')).toHaveLength(5)
    // reprints: core cards and the Tour des Avengers of the Captain America pack
    const deck = [...E.cardsInZone(s, 'playerDeck'), ...E.cardsInZone(s, 'hand')]
    expect(deck.filter(c => E.cardName(c) === 'Tour des Avengers')).toHaveLength(1)
    E.flipCard(s, E.identityCard(s))
    expect(E.handSize(s)).toBe(5)
  })

  it('Spider-Woman : précon Agressivité et Justice (Agent Double)', () => {
    const s = game({ hero: 'spider_woman', deckList: PRECON_DECKS.spider_woman })
    expect(E.cardName(E.identityCard(s))).toBe('Jessica Drew')
    expect(s.counters[0]).toMatchObject({ label: 'SPIDER-WOMAN', value: 11 })
    const aspects = [...E.cardsInZone(s, 'playerDeck'), ...E.cardsInZone(s, 'hand')].map(c => E.definitionOf(c)).filter(d => d.set !== 'spider_woman').map(d => d.faction)
    expect(new Set(aspects)).toEqual(new Set(['aggression', 'justice', 'basic']))
    expect(named(s, 'encounterDeck', 'Loyauté Douteuse')).toHaveLength(1)
    expect(E.cardsInZone(s, 'setAside').filter(c => E.definitionOf(c).set === 'spider_woman_nemesis')).toHaveLength(5)
  })

  it('codes MarvelCDB : boîte 04, réimpressions par leur carte d\'origine, noms anglais du texte', () => {
    expect(DEFINITION_BY_CODE['04001a']).toMatchObject({ type: 'hero', set: 'hawkeye' })
    expect(DEFINITION_BY_CODE['04061a'].name).toBe('Attaque sur le Mont Athéna')
    const r = E.parseMarvelCdbDeck({ name: 'Clint', hero_code: '04001a', slots: { '04002': 1, '04018': 2 } }, { '04018': { name: 'Commander en Première Ligne', duplicate_of_code: '01070' } })
    expect(r.deckList.slice(1).map(([id, q]) => `${q}x ${DEFINITION_BY_ID[id].name}`)).toEqual(['1x Arc de Hawkeye', '2x Commander en Première Ligne'])
    const t = E.parseDeckFile('Test\n\nSpider-Woman\nPacks: Core Set\n\n2x Venom Blast (The Rise of Red Skull)\n1x Hawkeye\'s Bow (The Rise of Red Skull)\n')
    expect(t).toMatchObject({ hero: 'spider_woman', unknownCount: 0 })
    expect(t.deckList.slice(1).map(([id]) => DEFINITION_BY_ID[id].name)).toEqual(['Rayon Venimeux', 'Arc de Hawkeye'])
  })

  it('Crossbones : trois sets modulaires, deck Armes Expérimentales à côté du paquet Rencontre', () => {
    const s = rrs({ scenario: 'crossbones', modulars: ['hydra_assault', 'weapon_master', 'legions_of_hydra'] })
    const enc = qty(d => d.faction === 'encounter' && ['crossbones', 'hydra_assault', 'weapon_master', 'legions_of_hydra', 'standard'].includes(d.set) && !['villain', 'main_scheme'].includes(d.type)) + 1
    expect(E.cardsInZone(s, 'encounterDeck')).toHaveLength(enc)
    expect(E.cardsInZone(s, 'scenarioDeck')).toHaveLength(4)
    expect(E.cardsInZone(s, 'scenarioDeck').every(c => !c.faceUp && E.definitionOf(c).set === 'experimental_weapons')).toBe(true)
    expect(ofType(s, 'setAside', 'main_scheme')).toHaveLength(2)
    expect(E.setupSummary(s.setup)).toBe(', modules Offensive d\'Hydra, Maîtrise des Armes et Légions d\'Hydra, standard')
    expect(E.zoneLabel(s, 'scenarioDeck')).toBe('deck Armes Expérimentales')
    // 1B: its "Une fois révélée" is recalled; the weapons are revealed one at a time
    E.flipCard(s, ofType(s, 'table', 'main_scheme')[0])
    expect(s.log.at(-1).text).toMatch(/Armes Expérimentales/)
    const weapon = E.revealScenarioDeckCard(s, L)
    expect(weapon).toMatchObject({ zone: 'table', faceUp: true })
    // a weapon sent back "to the deck" returns to its own deck, a discarded one to the encounter discard
    E.moveCard(s, weapon, 'deck')
    expect(weapon.zone).toBe('scenarioDeck')
    for (let i = 0; i < 4; i++) E.moveCard(s, E.revealScenarioDeckCard(s, L), 'discard')
    expect(E.cardsInZone(s, 'encounterDiscard')).toHaveLength(4)
    expect(E.revealScenarioDeckCard(s, L)).toBeNull()
    expect(s.log.at(-1).text).toBe('Deck Armes Expérimentales vide.')
  })

  it('plusieurs sets modulaires au hasard : autant que le scénario, tous différents, jamais un set déjà là', () => {
    const s = rrs({ scenario: 'crossbones', modulars: 'random' })
    expect(s.setup.modulars).toHaveLength(3)
    expect(new Set(s.setup.modulars).size).toBe(3)
    expect(logText(s)).toContain('modules tirés au hasard')
    for (const id of s.setup.modulars) expect(E.cardsInZone(s, 'encounterDeck').some(c => E.definitionOf(c).set === id), id).toBe(true)
    // Taskmaster always plays Patrouille d'Hydra: never drawn as its modular set
    for (let i = 0; i < 20; i++) expect(rrs({ scenario: 'taskmaster', modulars: 'random' }).setup.modulars).not.toBe('hydra_patrol')
  })

  it('L\'Homme Absorbant : un environnement en jeu dès la mise en place, un seul à la fois', () => {
    const s = rrs({ scenario: 'absorbing_man', modulars: ['hydra_patrol'] })
    const [env] = ofType(s, 'table', 'environment')
    expect(ofType(s, 'table', 'environment')).toHaveLength(1)
    expect(ofType(s, 'encounterDeck', 'environment')).toHaveLength(3)
    expect(E.cardsInZone(s, 'encounterDiscard')).toHaveLength(0)
    expect(s.counters.map(counter => counter.value)).toEqual([9, 14, 2])
    expect(s.counters[2].label).toBe('Menace /12')
    // another environment entering play (revealed, or a boost turned face up) discards the one in play
    const next = ofType(s, 'encounterDeck', 'environment')[0]
    E.moveCard(s, next, 'deck', {}, true)
    E.revealEncounterCard(s, L)
    expect(env.zone).toBe('encounterDiscard')
    const boost = ofType(s, 'encounterDeck', 'environment')[0]
    E.moveCard(s, boost, 'table', { faceDown: true }, true)
    expect(next.zone).toBe('table')
    E.flipCard(s, boost)
    expect(next.zone).toBe('encounterDiscard')
    // Retard tokens on the main scheme (generic tokens), recalled at the villain phase once on 1B
    const scheme = ofType(s, 'table', 'main_scheme')[0]
    E.addTokens(s, scheme, 2)
    expect(scheme.tokens).toBe(2)
    expect(s.counters[2].value).toBe(2)
    E.flipCard(s, scheme)
    E.startVillainPhase(s, L)
    expect(s.log.at(-1).text).toMatch(/jeton Retard/)
  })

  it('les decks annexes du scénario (Armes, Alliés captifs, Manigance Annexe) sont mélangés avant de jouer, et le journal le dit', () => {
    for (const [scenario, zone, modulars] of [['crossbones', 'scenarioDeck', ['hydra_assault', 'weapon_master', 'legions_of_hydra']], ['taskmaster', 'captiveAllies', ['weapon_master']], ['red_skull', 'scenarioDeck', ['hydra_patrol']]]) {
      const orders = new Set()
      for (let seed = 1; seed <= 12; seed++) {
        E.setRandomSource(seeded(seed))
        const s = rrs({ scenario, modulars })
        orders.add(E.cardsInZone(s, zone).map(c => c.definitionId).join())
        if (seed === 1) expect(logTexts(s).join('\n')).toMatch(/deck [^,]+ de \d+ cartes, mélangé, à côté/)
      }
      expect(orders.size).toBeGreaterThan(3)
    }
  })

  it('Taskmaster : Patrouille d\'Hydra en jeu, deck Alliés captifs, Capturé par Hydra en garde un au hasard', () => {
    const s = rrs({ scenario: 'taskmaster', modulars: ['weapon_master'] })
    const [patrol] = named(s, 'table', 'Patrouille d\'Hydra')
    expect(patrol.threat).toBe(2)
    expect(E.hasCaptiveAllies(s)).toBe(true)
    const captives = E.cardsInZone(s, 'captiveAllies')
    expect(captives).toHaveLength(4)
    expect(captives.every(c => E.definitionOf(c).captive && c.owner === 'player' && !c.faceUp)).toBe(true) // player cards once freed
    expect(E.cardsInZone(s, 'setAside').some(c => E.definitionOf(c).captive)).toBe(false)
    expect(E.cardsInZone(s, 'encounterDeck').some(c => E.definitionOf(c).captive)).toBe(false)
    expect(E.cardsInZone(s, 'encounterDeck').filter(c => E.definitionOf(c).set === 'hydra_patrol')).toHaveLength(5)
    expect(E.cardsInZone(s, 'encounterDeck').some(c => E.definitionOf(c).set === 'weapon_master')).toBe(true)
    onTop(s, 'Capturé par Hydra')
    const scheme = E.revealEncounterCard(s, L)
    expect(scheme.threat).toBe(5)
    const held = E.cardsInZone(s, 'table').find(c => c.underSchemeId === scheme.id)
    expect(held).toMatchObject({ faceUp: false, owner: 'player', x: scheme.x + L.cardWidth * 0.2, y: scheme.y })
    expect(E.definitionOf(held).captive).toBe(true)
    expect(scheme.zIndex).toBeGreaterThan(held.zIndex)
    expect(E.cardsInZone(s, 'captiveAllies')).toHaveLength(3)
    // the held ally takes no place in the hero row; freed, it goes to the hand
    const before = E.nextHeroSpot(s, L)
    E.moveCard(s, held, 'hand')
    expect(held.underSchemeId).toBeUndefined()
    expect(E.nextHeroSpot(s, L)).toEqual(before)
  })

  it('Zola : Prison d\'Hydra avec l\'allié du héros dessous et sa menace, un Bio-Serviteur Ultime engagé', () => {
    const s = rrs({ scenario: 'zola', modulars: ['under_attack'] })
    const [prison] = named(s, 'table', 'Prison d\'Hydra')
    const [mockingbird] = named(s, 'table', 'Mockingbird')
    expect(mockingbird).toMatchObject({ faceUp: false, underSchemeId: prison.id })
    expect(prison.threat).toBe(1 + 3) // starting threat + Mockingbird's cost
    expect(E.cardsInZone(s, 'playerDeck').length + E.cardsInZone(s, 'hand').length).toBe(39)
    const [servant] = named(s, 'table', 'Bio-Serviteur Ultime')
    expect(servant.tough).toBe(true) // Ténacité
    expect(named(s, 'encounterDeck', 'Bio-Serviteur Ultime')).toHaveLength(3)
    expect(s.counters.map(counter => counter.value)).toEqual([9, 12, 0])
    // Hulk has no ally of his own: the prison keeps its starting threat
    const hulk = game({ hero: 'hulk', deckList: PRECON_DECKS.hulk, scenario: 'zola', modulars: ['under_attack'] })
    expect(named(hulk, 'table', 'Prison d\'Hydra')[0].threat).toBe(1)
  })

  it('Crâne Rouge : La Maison Rouge en jeu, deck Manigance Annexe, Le Dormeur de côté', () => {
    const s = rrs({ scenario: 'red_skull', modulars: ['hydra_assault', 'hydra_patrol'] })
    expect(named(s, 'table', 'La Maison Rouge')[0].threat).toBe(3)
    expect(E.cardsInZone(s, 'scenarioDeck')).toHaveLength(5)
    expect(E.cardsInZone(s, 'scenarioDeck').every(c => E.definitionOf(c).type === 'side_scheme' && E.definitionOf(c).set === 'red_skull')).toBe(true)
    expect(E.cardsInZone(s, 'encounterDeck').some(c => E.definitionOf(c).type === 'side_scheme' && E.definitionOf(c).set === 'red_skull')).toBe(false)
    expect(named(s, 'setAside', 'Le Dormeur')).toHaveLength(1)
    expect(named(s, 'encounterDeck', 'Le Dormeur')).toHaveLength(0)
    expect(E.cardsInZone(s, 'encounterDeck').some(c => E.definitionOf(c).set === 'hydra_patrol')).toBe(true)
    expect(logText(s)).toContain('deck Manigance Annexe de 5 cartes')
    // a side scheme from its deck enters play with its starting threat
    const side = E.revealScenarioDeckCard(s, L)
    expect(side.threat).toBe(E.definitionOf(side).startingThreat)
    // 1B: a side scheme each villain phase, recalled in the log
    E.flipCard(s, ofType(s, 'table', 'main_scheme')[0])
    E.startVillainPhase(s, L)
    expect(s.log.at(-1).text).toMatch(/deck Manigance Annexe/)
    // 2A: its "Une fois révélée" is recalled when it is put into play
    E.takeFromPile(s, L, ofType(s, 'setAside', 'main_scheme')[0], 'setAside')
    expect(s.log.at(-2).text).toMatch(/^Nouvelle manigance : « Nouvel Ordre Mondial d'Hydra » \(2A\)\. Une fois révélée : révélez la carte du dessus du deck Manigance Annexe/)
  })

  it('une manigance annexe révélée du paquet Rencontre arrive avec sa menace de départ', () => {
    const s = game()
    const side = ofType(s, 'encounterDeck', 'side_scheme')[0]
    E.moveCard(s, side, 'deck', {}, true)
    expect(E.revealEncounterCard(s, L)).toBe(side)
    expect(side.threat).toBe(E.definitionOf(side).startingThreat)
    expect(s.log.at(-1).text).toContain(`${E.definitionOf(side).startingThreat} menaces`)
  })
})

describe('Kang le Conquérant', () => {
  const kang = over => game({ hero: 'hawkeye', deckList: PRECON_DECKS.hawkeye, scenario: 'kang', modulars: ['temporal'], ...over })
  const ofType = (s, zone, t) => E.cardsInZone(s, zone).filter(c => E.definitionOf(c).type === t)
  const villain = s => ofType(s, 'table', 'villain')[0]
  const kill = s => E.addDamage(s, null, s.counters[1].value, L)

  it('les sets ont le nombre de cartes imprimé', () => {
    const sizes = { kang: 43, kang_expert: 6, temporal: 7, anachronauts: 9, master_of_time: 8 }
    for (const [set, n] of Object.entries(sizes)) expect(qty(d => d.set === set), set).toBe(n)
  })

  it('mise en place : Kang (I) Tenace, Kang (II) et (III) de côté, Empire de Kang de côté, sans obligation du héros', () => {
    const s = kang()
    expect(villain(s)).toMatchObject({ tough: true })
    expect(E.definitionOf(villain(s))).toMatchObject({ stage: 'I', set: 'kang' })
    expect(s.counters.map(counter => counter.value)).toEqual([9, 12, 0])
    expect(s.counters[2].label).toBe('Menace /7')
    const aside = E.cardsInZone(s, 'setAside')
    expect(aside.filter(c => E.definitionOf(c).type === 'villain').map(c => E.definitionOf(c).stage).sort()).toEqual(['II', 'II', 'II', 'II', 'III'])
    expect(aside.filter(c => E.definitionOf(c).type === 'main_scheme')).toHaveLength(6)
    expect(aside.filter(c => E.cardName(c) === 'Empire de Kang')).toHaveLength(4)
    expect(E.cardsInZone(s, 'encounterDeck').some(c => E.cardName(c) === 'Passé Criminel')).toBe(false)
    expect(s.log.map(e => e.text).join('\n')).toContain('« Passé Criminel » retirée de la partie')
    const enc = qty(d => ['kang', 'temporal', 'standard'].includes(d.set) && !['villain', 'main_scheme'].includes(d.type)) - 4
    expect(E.cardsInZone(s, 'encounterDeck')).toHaveLength(enc)
  })

  it('expert : les cartes Kang Expert à la place des Kang', () => {
    const s = kang({ expert: true })
    expect(E.definitionOf(villain(s))).toMatchObject({ stage: 'I', set: 'kang_expert', hitPoints: 15 })
    expect(E.cardsInZone(s, 'setAside').filter(c => E.definitionOf(c).type === 'villain').every(c => E.definitionOf(c).set === 'kang_expert')).toBe(true)
    expect(E.cardsInZone(s, 'encounterDeck').some(c => E.definitionOf(c).set === 'expert')).toBe(true)
  })

  // Kang (I) defeated in the hero phase: the stage change comes when the phase ends
  const toStage3 = s => { kill(s); return E.startVillainPhase(s, L) }

  it('Kang (I) vaincu : le changement de stade attend la fin de la phase', () => {
    const s = kang()
    const kangI = villain(s)
    const r = kill(s)
    expect(r).toMatchObject({ kind: 'pending', fromCardId: kangI.id })
    expect(kangI.zone).toBe('outOfGame')
    expect(villain(s)).toBeUndefined()
    expect(ofType(s, 'table', 'main_scheme').map(c => E.cardName(c))).toEqual(['L\'Arrivée de Kang'])
    expect(E.masterOfTimeScheme(s)).toBeNull()
    expect(s.pendingStageChange).toMatchObject({ step: 3 })
    // the end of the hero phase: stage 2, then stage 3 with its Kang (II); the phase still changes
    const end = E.startVillainPhase(s, L)
    expect(end).toMatchObject({ kind: 'stage', fromCardId: kangI.id, toCardId: villain(s).id })
    expect(s.phase).toBe('villain')
    expect(s.pendingStageChange).toBeUndefined()
    // defeated in the villain phase: the change comes at the end of it, when the next round starts
    const v = kang()
    E.startVillainPhase(v, L)
    expect(kill(v).kind).toBe('pending')
    const next = E.startHeroPhase(v, L)
    expect(next).toMatchObject({ kind: 'stage' })
    expect(v).toMatchObject({ phase: 'hero', turn: 2 })
    expect(E.kangStage3Scheme(v)).toBeTruthy()
  })

  it('fin de la phase après Kang (I) : stade 2 à côté avec les pions Accélération, un stade 3 au hasard avec son Kang (II), une carte Rencontre', () => {
    const s = kang()
    const side = ofType(s, 'encounterDeck', 'side_scheme').find(c => E.cardName(c) !== 'Empire de Kang')
    E.moveCard(s, side, 'table', {}, true)
    const r = toStage3(s)
    const third = E.kangStage3Scheme(s)
    const keeper = E.masterOfTimeScheme(s)
    expect(r).toMatchObject({ kind: 'stage', keptStatuses: [] })
    expect(E.cardById(s, r.toCardId)).toBe(villain(s))
    expect(E.cardName(villain(s))).toBe(E.definitionOf(third).bringsKang)
    expect(villain(s).tough).toBe(true)
    expect(keeper).toMatchObject({ side: 1, tokens: 1, ...E.SPOTS.masterOfTime(L) })
    expect(s.accelerationTokens).toBe(1)
    expect(side.zone).toBe('encounterDiscard')
    expect(E.cardsInZone(s, 'outOfGame').filter(c => E.definitionOf(c).stage === '3A')).toHaveLength(3)
    expect(E.cardsInZone(s, 'outOfGame').filter(c => E.definitionOf(c).stage === 'II')).toHaveLength(3)
    expect(E.cardsInZone(s, 'table').filter(c => !c.faceUp)).toHaveLength(1) // the encounter card dealt
    expect(s.counters[1]).toMatchObject({ value: 18, label: `${E.definitionOf(third).bringsKang} II` })
    expect(s.counters[2]).toMatchObject({ value: E.definitionOf(third).startingThreat, label: 'Menace /9' })
    // the acceleration tokens wait on Le Maître du Temps
    E.startHeroPhase(s, L)
    E.cardsInZone(s, 'encounterDeck').forEach(c => E.moveCard(s, c, 'discard', {}, true))
    E.shuffleDiscardIntoDeck(s, 'encounterDiscard', L)
    expect(keeper.tokens).toBe(2)
    E.startVillainPhase(s, L)
    expect(s.log.map(e => e.text).join('\n')).toContain('les 2 pions Accélération restent sur « Le Maître du Temps »')
    // the stage drawn changes from one game to the next
    const drawn = new Set(Array.from({ length: 12 }, () => { const kangGame = kang(); toStage3(kangGame); return E.kangStage3Scheme(kangGame).definitionId }))
    expect(drawn.size).toBeGreaterThan(1)
  })

  it('Kang (II) vaincu : son stade 3 quitte la partie, le stade 4 et Kang (III) à la fin de la phase ; Kang (III) vaincu : victoire', () => {
    const s = kang()
    toStage3(s)
    E.startHeroPhase(s, L)
    const third = E.kangStage3Scheme(s)
    expect(kill(s)).toMatchObject({ kind: 'pending' })
    expect(third.zone).toBe('outOfGame')
    expect(E.masterOfTimeScheme(s)).toBeTruthy()
    const r = E.startVillainPhase(s, L)
    expect(E.definitionOf(E.cardById(s, r.toCardId))).toMatchObject({ stage: 'III', hitPoints: 20 })
    expect(E.masterOfTimeScheme(s)).toBeNull()
    expect(E.kangStage3Scheme(s)).toBeNull()
    expect(ofType(s, 'table', 'main_scheme').map(c => E.cardName(c))).toEqual(['La Colère de Kang'])
    expect(s.counters[2].label).toBe('Menace /10')
    expect(E.cardsInZone(s, 'table').some(c => E.cardName(c) === 'Empire de Kang')).toBe(false)
    const end = kill(s)
    expect(end.kind).toBe('victory')
    expect(VICTORY_TEXTS[E.cardById(s, end.mainSchemeId).definitionId]).toMatch(/Kang/)
  })

  it('stade 3 achevé : à la fin de la phase, Kang (II) quitte la partie et une carte Empire de Kang est révélée au stade 4', () => {
    const s = kang()
    toStage3(s)
    const foe = villain(s)
    // la menace atteint le seuil : le stade est achevé tout seul (comme avec le menu « Stade achevé »)
    expect(E.addThreat(s, null, 9)).toMatchObject({ kind: 'pending', fromCardId: E.kangStage3Scheme(s).id })
    expect(s.log.at(-1).text).toMatch(/est achevé\. Une carte Empire de Kang passe sous le stade 4A/)
    expect(E.completeKangStage3(s)).toBeNull() // une seule fois
    expect(E.addThreat(s, null, 1)).toBeUndefined()
    expect(foe.zone).toBe('table') // until the end of the phase
    const r = E.startHeroPhase(s, L)
    expect(r).toMatchObject({ kind: 'stage', fromCardId: foe.id, stageLeft: true })
    expect(foe.zone).toBe('outOfGame')
    const empire = E.cardsInZone(s, 'table').filter(c => E.cardName(c) === 'Empire de Kang')
    expect(empire).toHaveLength(1)
    expect(empire[0].threat).toBe(3)
    expect(E.cardsInZone(s, 'setAside').filter(c => E.cardName(c) === 'Empire de Kang')).toHaveLength(3)
    expect(E.definitionOf(villain(s)).stage).toBe('III')
    expect(E.completeKangStage3(s)).toBeNull() // no stage 3 any more
  })
})

describe('The Hood', () => {
  const SEVEN = ['beasty_boys', 'brothers_grimm', 'crossfire_crew', 'mister_hyde', 'ransacked_armory', 'sinister_syndicate', 'streets_of_mayhem']
  const hood = over => game({ scenario: 'the_hood', modulars: SEVEN, ...over })
  const villain = s => E.cardsInZone(s, 'table').find(c => E.definitionOf(c).type === 'villain')
  const mainScheme = s => E.cardsInZone(s, 'table').find(c => E.definitionOf(c).type === 'main_scheme')
  const setsIn = (s, zone) => [...new Set(E.cardsInZone(s, zone).map(c => E.definitionOf(c).set))]
  const dealt = s => E.cardsInZone(s, 'table').filter(c => c.dealtToPlayer && !c.faceUp)
  const isHood = d => d.set === 'the_hood'
  const notHood = d => d.set !== 'the_hood'
  // une carte du paquet Rencontre (pas une de `skip`), et la poser sur le dessus du paquet
  const deckCard = (s, pred, skip = []) => E.cardsInZone(s, 'encounterDeck').find(c => pred(E.definitionOf(c)) && !skip.includes(c))
  const toTop = (s, ...cards) => { for (const c of [...cards].reverse()) E.moveCard(s, c, 'encounterDeck', {}, true) }
  const kill = s => E.addDamage(s, null, s.counters[1].value, L)

  it('les sets ont le nombre de cartes imprimé ; le scénario prend 7 sets modulaires, ses 9 conseillés', () => {
    const sizes = {
      the_hood: 16, beasty_boys: 4, brothers_grimm: 5, crossfire_crew: 6, expert_ii: 4, mister_hyde: 4, ransacked_armory: 7,
      sinister_syndicate: 7, standard_ii: 8, state_of_emergency: 6, streets_of_mayhem: 4, wrecking_crew_modular: 7
    }
    for (const [set, n] of Object.entries(sizes)) expect(qty(d => d.set === set), set).toBe(n)
    const scenario = SCENARIOS.find(v => v.id === 'the_hood')
    expect(scenario.advisedModulars).toHaveLength(9)
    expect(modularCountOf(scenario)).toBe(7)
    expect(modularCountOf(SCENARIOS.find(v => v.id === 'crossbones'))).toBe(3)
    expect(modularCountOf(SCENARIOS.find(v => v.id === 'wrecking_crew'))).toBe(1)
    // codes MarvelCDB de la boîte 24 : les manigances par leur face A
    expect(DEFINITION_BY_CODE['24001'].id).toBe('hod-01')
    expect(DEFINITION_BY_CODE['24004a'].id).toBe('hod-04')
    expect(DEFINITION_BY_CODE['24049a'].id).toBe('hod-49')
    expect(VICTORY_TEXTS['hod-04']).toBeTruthy()
  })

  it('mise en place : The Hood I, les 7 sets de côté dont un seul mélangé dans le paquet Rencontre', () => {
    const s = hood()
    expect(E.definitionOf(villain(s))).toMatchObject({ name: 'The Hood', stage: 'I', hitPoints: 14 })
    expect(s.counters[2].label).toBe('Menace /5')
    expect(E.asideModularSets(s)).toHaveLength(6)
    const inDeck = setsIn(s, 'encounterDeck').filter(set => SEVEN.includes(set))
    expect(inDeck).toHaveLength(1)
    expect(E.asideModularSets(s)).not.toContain(inDeck[0])
    const enc = qty(d => ['the_hood', 'standard', inDeck[0]].includes(d.set) && !['villain', 'main_scheme'].includes(d.type)) + 1
    expect(E.cardsInZone(s, 'encounterDeck')).toHaveLength(enc)
    expect(logTexts(s).join('\n')).toMatch(/7 sets modulaires de côté, dont le set « .+ » \(\d+ cartes?\) mélangé dans le paquet Rencontre/)
  })

  it('expert : The Hood II, révélé, mélange un deuxième set ; set Expert', () => {
    const s = hood({ expert: true })
    expect(E.definitionOf(villain(s))).toMatchObject({ stage: 'II', hitPoints: 16 })
    expect(E.asideModularSets(s)).toHaveLength(5)
    expect(setsIn(s, 'encounterDeck').filter(set => SEVEN.includes(set))).toHaveLength(2)
    expect(setsIn(s, 'encounterDeck')).toContain('expert')
    expect(logTexts(s).join('\n')).toContain('« The Hood » II, une fois révélé : le set « ')
  })

  it('sets au hasard : 7 sets différents', () => {
    const s = game({ scenario: 'the_hood', modulars: 'random' })
    expect(new Set(s.setup.modulars).size).toBe(7)
    expect(E.asideModularSets(s)).toHaveLength(6)
  })

  it('Tricherie de The Hood I : la carte du dessus défaussée, attribuée si elle n\'est pas de son set', () => {
    const s = hood()
    const other = deckCard(s, notHood)
    toTop(s, other)
    expect(E.resolveFoulPlay(s, L).dealt).toBe(1)
    expect(other).toMatchObject({ zone: 'table', faceUp: false, dealtToPlayer: true })
    const own = deckCard(s, isHood)
    toTop(s, own)
    const { dealt: count, text } = E.resolveFoulPlay(s, L)
    expect(count).toBe(0)
    expect(own.zone).toBe('encounterDiscard')
    expect(text).toContain('défaussée (set The Hood)')
  })

  it('Tricherie de The Hood II : la première des 2 qui n\'est pas de son set ; III : chacune', () => {
    const s = hood({ expert: true })
    const [own, other] = [deckCard(s, isHood), deckCard(s, notHood)]
    toTop(s, own, other)
    expect(E.resolveFoulPlay(s, L).dealt).toBe(1)
    expect([own.zone, other.dealtToPlayer]).toEqual(['encounterDiscard', true])
    const first = deckCard(s, notHood)
    const second = deckCard(s, notHood, [first])
    toTop(s, first, second)
    expect(E.resolveFoulPlay(s, L).dealt).toBe(1)
    expect([first.dealtToPlayer, second.zone]).toEqual([true, 'encounterDiscard'])
    // The Hood III : un set de plus, et chaque carte qui n'est pas de son set
    kill(s)
    expect(E.definitionOf(villain(s)).stage).toBe('III')
    expect(E.asideModularSets(s)).toHaveLength(4)
    const third = deckCard(s, notHood)
    const fourth = deckCard(s, notHood, [third])
    toTop(s, third, fourth)
    expect(E.resolveFoulPlay(s, L).dealt).toBe(2)
    expect([third.dealtToPlayer, fourth.dealtToPlayer]).toEqual([true, true])
  })

  it('Tricherie sur un paquet vide : sa défausse est remélangée, avec un pion Accélération', () => {
    const s = hood()
    for (const c of E.cardsInZone(s, 'encounterDeck')) E.moveCard(s, c, 'discard', {}, true)
    const { text } = E.resolveFoulPlay(s, L)
    expect(text).not.toContain('plus aucune carte')
    expect(s.accelerationTokens).toBe(1)
  })

  it('les stades de la manigance : 1B Tricherie ; 2A un set et un pion ; 2B Tricherie ou 2 menaces ; 3A ; 3B à chaque phase du méchant', () => {
    const s = hood()
    const processed = () => dealt(s).length + E.cardsInZone(s, 'encounterDiscard').length
    E.flipCard(s, mainScheme(s), L) // 1B
    expect(processed()).toBe(1)
    expect(logTexts(s).join('\n')).toContain('« Se Faire des Relations » (1B), une fois révélée : Tricherie de « The Hood » I')
    expect(E.addThreat(s, null, 10, L)).toMatchObject({ kind: 'schemeAdvance' })
    // 2A : un set de côté mélangé, un pion Accélération
    expect(E.definitionOf(mainScheme(s)).stage).toBe('2A')
    expect(E.asideModularSets(s)).toHaveLength(5)
    expect(s.accelerationTokens).toBe(1)
    expect(s.counters[2]).toMatchObject({ value: 2, label: 'Menace /8' })
    expect(logTexts(s).join('\n')).toContain('Une fois révélée, fait par la table : le set « ')
    // 2B : une carte du set The Hood sur le dessus, aucune attribuée : 2 menaces
    toTop(s, deckCard(s, isHood))
    E.flipCard(s, mainScheme(s), L)
    expect(s.counters[2].value).toBe(4)
    expect(logTexts(s).join('\n')).toContain('aucune carte ne vous a été attribuée : 2 menaces sur la manigance (4)')
    // 3A : un set, un pion, et la Tricherie
    const before = processed()
    E.addThreat(s, null, 10, L)
    expect(E.definitionOf(mainScheme(s)).stage).toBe('3A')
    expect([E.asideModularSets(s).length, s.accelerationTokens, processed()]).toEqual([4, 2, before + 1])
    // 3B : la Tricherie au début de chaque phase du méchant
    E.flipCard(s, mainScheme(s), L)
    E.startVillainPhase(s, L)
    expect(processed()).toBe(before + 2)
    expect(logTexts(s).join('\n')).toContain('« État Criminel » (3B), phase du méchant : Tricherie de « The Hood » I')
  })

  it('Ambition Démesurée en jeu : 4 menaces en solo, et la Tricherie au début de la phase du méchant', () => {
    const s = hood()
    const ambition = s.cards.find(c => c.definitionId === 'hod-11')
    E.moveCard(s, ambition, 'table', {}, true)
    expect(ambition.threat).toBe(4)
    E.startVillainPhase(s, L)
    expect(logTexts(s).join('\n')).toContain('« Ambition Démesurée », phase du méchant : Tricherie')
  })

  it('environnements SITUATION : un nouveau défausse les autres, pas Ennemi Redoutable', () => {
    const s = hood({ standardSet: 'standard_ii' })
    const [enclave, lair] = ['hod-60', 'hod-61'].map(id => s.cards.find(c => c.definitionId === id))
    E.moveCard(s, enclave, 'table', {}, true)
    E.moveCard(s, lair, 'table', {}, true)
    expect([enclave.zone, lair.zone]).toEqual(['encounterDiscard', 'table'])
    expect(s.cards.find(c => c.definitionId === 'hod-49').zone).toBe('table')
    expect(logTexts(s).join('\n')).toContain('un seul environnement SITUATION en jeu')
  })

  it('menu de The Hood : un set de côté mélangé, puis plus aucun', () => {
    const s = hood()
    for (let i = 0; i < 6; i++) E.shuffleAsideModularFromMenu(s)
    expect(E.asideModularSets(s)).toEqual([])
    expect(E.shuffleAsideModularIntoDeck(s)).toBe('plus aucun set modulaire de côté')
    // la Tricherie depuis le menu est écrite au journal
    E.foulPlayFromMenu(s, L)
    expect(logTexts(s).at(-1)).toMatch(/^Tricherie de « The Hood » I : /)
  })
})

describe('Standard II et Expert II', () => {
  const formidableFoe = s => s.cards.find(c => c.definitionId === 'hod-49')

  it('par défaut : les sets Standard et Expert, rien dans setup', () => {
    const s = game({ expert: true })
    expect(setsIn(s)).toEqual(expect.arrayContaining(['standard', 'expert']))
    expect(setsIn(s)).not.toContain('standard_ii')
    expect(s.setup).not.toHaveProperty('standardSet')
    expect(formidableFoe(s)).toBeUndefined()
  })

  it('Standard II : Ennemi Redoutable en jeu sur sa face Standard, les autres cartes dans le paquet', () => {
    const s = game({ standardSet: 'standard_ii' })
    expect(formidableFoe(s)).toMatchObject({ zone: 'table', faceUp: true, side: 0 })
    expect(setsIn(s)).toContain('standard_ii')
    expect(setsIn(s)).not.toContain('standard')
    expect(s.setup.standardSet).toBe('standard_ii')
    expect(E.setupSummary(s.setup)).toBe(', module Alerte à la Bombe, standard (Standard II)')
    expect(logTexts(s).join('\n')).toContain('« Ennemi Redoutable » en jeu, face Standard')
  })

  it('expert : Ennemi Redoutable sur sa face Expert ; Expert II à la place d\'Expert', () => {
    const s = game({ standardSet: 'standard_ii', expert: true, expertSet: 'expert_ii' })
    expect(formidableFoe(s)).toMatchObject({ zone: 'table', side: 1 })
    expect(setsIn(s)).toContain('expert_ii')
    expect(setsIn(s)).not.toContain('expert')
    expect(E.setupSummary(s.setup)).toBe(', module Alerte à la Bombe, expert (Standard II et Expert II)')
    // Expert II seul, avec le set Standard
    expect(E.setupSummary(game({ expert: true, expertSet: 'expert_ii' }).setup)).toBe(', module Alerte à la Bombe, expert (Expert II)')
  })

  it('Personne ne Passe : l\'environnement de la mise en place ne défausse pas Ennemi Redoutable', () => {
    const s = game({ scenario: 'absorbing_man', modulars: ['hydra_patrol'], standardSet: 'standard_ii' })
    const environments = E.cardsInZone(s, 'table').filter(c => E.definitionOf(c).type === 'environment')
    expect(environments).toHaveLength(2)
    expect(environments.map(c => c.definitionId)).toContain('hod-49')
  })

  it('L\'Ombre du Passé de Standard II : comme celle de la boîte de base', () => {
    expect(E.revealHint({ definitionId: 'hod-53' })).toContain('Mettre en jeu la Némésis')
  })

  // les sets des cartes de la partie, hors de la table
  function setsIn(s) {
    return [...new Set(s.cards.filter(c => c.owner === 'encounter' && c.zone !== 'table').map(c => E.definitionOf(c).set))]
  }
})

describe("L'Ère d'Apocalypse", () => {
  const villains = s => E.cardsInZone(s, 'table').filter(c => E.definitionOf(c).type === 'villain')
  const villain = s => villains(s)[0]
  const inZone = (s, zone, id) => E.cardsInZone(s, zone).filter(c => c.definitionId === id)
  const mainScheme = s => E.cardsInZone(s, 'table').find(c => E.definitionOf(c).type === 'main_scheme')
  const dealt = s => E.cardsInZone(s, 'table').filter(c => c.dealtToPlayer && !c.faceUp)
  const play = (scenario, over = {}) => game({ scenario, modulars: SCENARIOS.find(v => v.id === scenario).advisedModulars, ...over })
  const isPrelate = c => E.definitionOf(c).set === 'prelates'

  it('les sets ont le nombre de cartes imprimé ; codes MarvelCDB de la boîte 45 ; textes de victoire', () => {
    const sizes = {
      unus: 14, infinites: 8, dystopian_nightmare: 6, standard_iii: 8, four_horsemen: 16, war: 2, famine: 2, pestilence: 2, death: 2, hounds: 7,
      apocalypse: 18, prelates: 5, dark_riders: 6, dark_beast: 13, savage_land: 8, genosha: 8, blue_moon: 8, en_sabah_nur: 16, celestial_tech: 4,
      clan_akkaba: 7
    }
    for (const [set, n] of Object.entries(sizes)) expect(qty(d => d.set === set), set).toBe(n)
    expect(DEFINITION_BY_CODE['45059'].id).toBe('aoa-059')
    expect(DEFINITION_BY_CODE['45081a'].id).toBe('aoa-081a')
    expect(DEFINITION_BY_CODE['45103a'].id).toBe('aoa-103')
    expect(DEFINITION_BY_CODE['45179b'].id).toBe('aoa-179')
    expect(DEFINITION_BY_CODE['45184a']).toMatchObject({ id: 'aoa-184', forms: ['Biomorphe', 'Cyberpathe', 'Géant'] })
    for (const id of ['aoa-062', 'aoa-085', 'aoa-103', 'aoa-121', 'aoa-147', 'aoa-148']) expect(VICTORY_TEXTS[id], id).toBeTruthy()
  })

  it('Unus : la Réserve de Gènes en jeu, 1 menace à chaque phase du méchant (stade 1B) ; en expert, une carte attribuée', () => {
    const s = play('unus')
    expect(E.definitionOf(villain(s))).toMatchObject({ name: 'Unus', stage: 'I', hitPoints: 12 })
    expect(villain(s).tough).toBe(true)
    const [genePool] = inZone(s, 'table', 'aoa-071')
    expect(genePool.threat).toBe(4)
    expect(s.counters[2].label).toBe('Menace /11')
    expect(dealt(s)).toHaveLength(0)
    E.flipCard(s, mainScheme(s), L)
    E.startVillainPhase(s, L)
    expect(genePool.threat).toBe(5)
    const expert = play('unus', { expert: true })
    expect(E.definitionOf(villain(expert)).stage).toBe('II')
    expect(dealt(expert)).toHaveLength(1)
  })

  it('Les Quatre Cavaliers : quatre méchants dans un ordre tiré au hasard, un seul paquet Rencontre ; un Cavalier à 0 PV reste en jeu, le dernier donne la victoire', () => {
    const s = play('four_horsemen')
    expect(villains(s)).toHaveLength(4)
    expect([...s.crew].sort()).toEqual(['death', 'famine', 'pestilence', 'war'])
    expect(villains(s).every(v => E.definitionOf(v).stage === 'A')).toBe(true)
    expect(s.activeVillainSet).toBe(s.crew[0])
    expect(s.counters[1]).toMatchObject({ label: `${E.activeVillainName(s)} A`, value: 9 })
    // une de leurs manigances annexes, avec ses 6 menaces ; un seul paquet Rencontre, avec les sets modulaires ; la Némésis de côté
    const sideSchemes = E.cardsInZone(s, 'table').filter(c => E.definitionOf(c).type === 'side_scheme')
    expect(sideSchemes.map(c => [E.definitionOf(c).set, c.threat])).toEqual([['four_horsemen', 6]])
    expect(E.encounterPile(s, 'encounterDeck')).toHaveLength(E.cardsInZone(s, 'encounterDeck').length)
    expect(E.cardsInZone(s, 'encounterDeck').some(c => E.definitionOf(c).set === 'hounds')).toBe(true)
    expect(E.cardsInZone(s, 'setAside').some(c => E.definitionOf(c).set === 'spider_man_nemesis')).toBe(true)
    // le jeton Actif passe au suivant, à droite
    E.passActiveVillainToken(s)
    expect(s.activeVillainSet).toBe(s.crew[1])
    // à 0 PV, un Cavalier reste en jeu tant qu'un autre a des PV ; le dernier donne la victoire
    const ordered = s.crew.map(set => villains(s).find(v => E.definitionOf(v).set === set))
    for (const v of ordered.slice(0, 3)) expect(E.addDamage(s, v, 9, L)).toBeUndefined()
    expect(villains(s)).toHaveLength(4)
    expect(logTexts(s).at(-1)).toContain('ne peut pas être vaincu tant qu\'un autre méchant a des PV')
    expect(E.addDamage(s, ordered[3], 9, L)).toMatchObject({ kind: 'victory', villainId: ordered[3].id })
    // expert : la version B
    expect(villains(play('four_horsemen', { expert: true })).every(v => E.definitionOf(v).stage === 'B')).toBe(true)
  })

  it('Apocalypse : II en jeu, seuil X, Cœur de l\'Empire et un sbire PRÉLAT ; la manigance achevée le fait passer à l\'étape suivante, puis la défaite', () => {
    const s = play('apocalypse')
    expect(E.definitionOf(villain(s))).toMatchObject({ name: 'Apocalypse', stage: 'II', hitPoints: 9 })
    const stagesAside = E.cardsInZone(s, 'setAside').filter(c => E.definitionOf(c).type === 'villain').map(c => E.definitionOf(c).stage)
    expect(stagesAside.sort()).toEqual(['III', 'IV'])
    expect(s.counters[2]).toMatchObject({ label: 'Menace /9', value: 1 })
    expect(inZone(s, 'table', 'aoa-104')[0].threat).toBe(2)
    expect(E.cardsInZone(s, 'table').filter(isPrelate)).toHaveLength(1)
    expect(E.cardsInZone(s, 'setAside').filter(isPrelate)).toHaveLength(4)
    expect(inZone(s, 'setAside', 'aoa-105')).toHaveLength(1)
    expect(inZone(s, 'setAside', 'aoa-105b')).toHaveLength(1)
    expect(E.addThreat(s, null, 8, L)).toMatchObject({ kind: 'stage', stageLeft: true })
    expect(E.definitionOf(villain(s)).stage).toBe('III')
    expect(s.counters[2]).toMatchObject({ label: 'Menace /10', value: 0 })
    expect(E.addThreat(s, null, 10, L)).toMatchObject({ kind: 'stage' })
    expect(s.counters[2].label).toBe('Menace /11')
    expect(E.addThreat(s, null, 11, L)).toMatchObject({ kind: 'schemeDefeat' })
    // expert : III en jeu, IV de côté
    const expert = play('apocalypse', { expert: true })
    expect(E.definitionOf(villain(expert)).stage).toBe('III')
    expect(expert.counters[2].label).toBe('Menace /10')
  })

  it('Apocalypse se relève tant qu\'il n\'est pas Devenu Digne ; Cœur de l\'Empire → La Majestueuse Citadelle → Le Trône du Tyran → Devenu Digne', () => {
    const s = play('apocalypse')
    const discardPrelates = () => { for (const c of E.cardsInZone(s, 'table').filter(isPrelate)) E.moveCard(s, c, 'discard', {}, true) }
    // à 0 PV sans Devenu Digne : soigné, X menaces retirées de la manigance
    E.addThreat(s, null, 5, L)
    expect(E.addDamage(s, null, 9, L)).toBeUndefined()
    expect(s.counters[1].value).toBe(9)
    expect(s.counters[2].value).toBe(0)
    // pas de menace retirée tant qu'un sbire PRÉLAT est en jeu
    const [heart] = inZone(s, 'table', 'aoa-104')
    E.addThreat(s, heart, -2, L)
    expect(heart.threat).toBe(2)
    discardPrelates()
    E.stepCounter(s, heart, 'threat', -1, L)
    E.stepCounter(s, heart, 'threat', -1, L)
    // déjouée : un sbire PRÉLAT révélé, La Majestueuse Citadelle avec 3 menaces
    expect(heart).toMatchObject({ zone: 'table', side: 1, threat: 3 })
    expect(E.cardsInZone(s, 'table').filter(isPrelate)).toHaveLength(1)
    discardPrelates()
    E.addThreat(s, heart, -3, L)
    expect(heart.zone).toBe('outOfGame')
    const [throne] = inZone(s, 'table', 'aoa-105')
    expect(throne.threat).toBe(4)
    discardPrelates()
    E.addDamage(s, null, 6, L)
    E.addThreat(s, throne, -4, L)
    expect(throne.zone).toBe('outOfGame')
    expect(inZone(s, 'table', 'aoa-105b')[0].attachedToId).toBe(villain(s).id)
    expect(s.counters[1].value).toBe(8)
    // Devenu Digne : pas de dégâts tant qu'un sbire PRÉLAT est en jeu ; vaincu, la victoire
    expect(E.cardsInZone(s, 'table').filter(isPrelate)).toHaveLength(1)
    E.addDamage(s, null, 3, L)
    expect(s.counters[1].value).toBe(8)
    discardPrelates()
    expect(E.addDamage(s, null, 8, L)).toMatchObject({ kind: 'victory' })
  })

  it('mot-clé Victoire : un sbire PRÉLAT vaincu va dans la pile Victoire Rencontre ; en boost ou face cachée, dans la défausse Rencontre', () => {
    const s = play('apocalypse')
    // la pile est là dès la mise en place (les PRÉLAT ont Victoire 3) ; pas celle du joueur, ni dans un autre scénario
    expect(E.hasVictoryPile(s, E.ENCOUNTER_VICTORY_ZONE)).toBe(true)
    expect(E.hasVictoryPile(s)).toBe(false)
    expect(E.hasVictoryPile(game(), E.ENCOUNTER_VICTORY_ZONE)).toBe(false)
    const [prelate] = E.cardsInZone(s, 'table').filter(isPrelate)
    expect(E.definitionOf(prelate).victory).toBe(3)
    // vaincu (Suppr, « Défausser ») : dans la pile Victoire Rencontre, face visible, remis à zéro
    prelate.damage = 2
    E.moveCard(s, prelate, 'discard')
    expect(prelate).toMatchObject({ zone: 'encounterVictory', faceUp: true, damage: 0 })
    expect(logTexts(s).at(-1)).toBe(`« ${E.cardName(prelate)} » : table → pile Victoire Rencontre.`)
    // glissé sur la défausse Rencontre : pareil
    const [second, third] = E.cardsInZone(s, 'setAside').filter(isPrelate)
    E.moveCard(s, second, 'table')
    E.moveCard(s, second, 'encounterDiscard')
    expect(second.zone).toBe('encounterVictory')
    // révélé en boost, ou posé face cachée : il n'était pas en jeu, il va dans la défausse Rencontre
    E.moveCard(s, third, 'table')
    third.isBoost = true
    E.moveCard(s, third, 'discard')
    expect(third.zone).toBe('encounterDiscard')
    E.moveCard(s, third, 'table', { faceDown: true })
    E.moveCard(s, third, 'discard')
    expect(third).toMatchObject({ zone: 'encounterDiscard', faceUp: true })
    // une carte Rencontre sans le mot-clé : sa défausse
    const [heart] = inZone(s, 'table', 'aoa-104')
    E.moveCard(s, heart, 'discard')
    expect(heart.zone).toBe('encounterDiscard')
  })

  it('Le Fauve Noir : ses sets d\'environnements de côté, un environnement révélé au hasard à chaque étape ; en expert, Lunettes High-Tech', () => {
    const SETS = ['blue_moon', 'genosha', 'savage_land']
    const environmentsOf = s => E.cardsInZone(s, 'table').filter(c => E.definitionOf(c).type === 'environment')
    const s = play('dark_beast')
    expect(environmentsOf(s)).toHaveLength(1)
    const revealedSet = E.definitionOf(environmentsOf(s)[0]).set
    expect(SETS).toContain(revealedSet)
    // le reste de son set dans le paquet Rencontre, les deux autres sets de côté
    expect(E.cardsInZone(s, 'encounterDeck').filter(c => E.definitionOf(c).set === revealedSet)).toHaveLength(7)
    const aside = new Set(E.cardsInZone(s, 'setAside').map(c => E.definitionOf(c).set))
    expect(SETS.filter(set => aside.has(set))).toHaveLength(2)
    // Le Fauve Noir II : un autre environnement (SITUATION : le premier est défaussé), et une carte attribuée
    E.addDamage(s, null, s.counters[1].value, L)
    expect(E.definitionOf(villain(s)).stage).toBe('II')
    expect(environmentsOf(s)).toHaveLength(1)
    expect(E.definitionOf(environmentsOf(s)[0]).set).not.toBe(revealedSet)
    expect(dealt(s)).toHaveLength(1)
    const expert = play('dark_beast', { expert: true })
    expect(inZone(expert, 'table', 'aoa-122')[0].attachedToId).toBe(villain(expert).id)
    expect(dealt(expert)).toHaveLength(1)
  })

  it('En Sabah Nur : une carte attribuée, les formes d\'Apocalypse, les jetons Pouvoir et les cartes SUPER-POUVOIR', () => {
    const s = play('en_sabah_nur')
    const apocalypse = villain(s)
    expect(apocalypse.side).toBe(0)
    expect(dealt(s)).toHaveLength(1)
    expect(s.counters[2].label).toBe('Menace /8')
    // Géant : soigné de 1 (étape I) ; Cyberpathe : 1 menace sur chaque manigance
    E.addDamage(s, null, 3, L)
    E.setVillainForm(s, apocalypse, 2, L)
    expect(apocalypse.side).toBe(2)
    expect(s.counters[1].value).toBe(14)
    const threat = s.counters[2].value
    E.setVillainForm(s, apocalypse, 1, L)
    expect(s.counters[2].value).toBe(threat + 1)
    // stade 1B : 1 jeton Pouvoir par phase du méchant ; au 4e, une carte SUPER-POUVOIR révélée
    const scheme = mainScheme(s)
    E.flipCard(s, scheme, L)
    scheme.tokens = 3
    E.startVillainPhase(s, L)
    expect(scheme.tokens).toBe(0)
    const superPowers = E.cardsInZone(s, 'table').filter(c => c.faceUp && !c.dealtToPlayer && E.definitionOf(c).traits?.includes('super-pouvoir'))
    expect(superPowers).toHaveLength(1)
  })

  it('Standard III : Poursuivi par le Passé en jeu dès la mise en place ; au 4e jeton Poursuite, la Némésis, puis son activation', () => {
    const s = game({ standardSet: 'standard_iii' })
    const [pursued] = inZone(s, 'table', 'aoa-075')
    expect(pursued).toBeTruthy()
    expect(E.cardsInZone(s, 'encounterDeck').some(c => E.definitionOf(c).set === 'standard')).toBe(false)
    for (let i = 0; i < 3; i++) E.addTokens(s, pursued, 1, L)
    expect(pursued.tokens).toBe(3)
    E.addTokens(s, pursued, 1, L)
    // il reste sur sa face B : la face A, c'est à la main
    expect(pursued).toMatchObject({ zone: 'table', side: 1, tokens: 0 })
    const nemesis = E.cardsInZone(s, 'table').filter(c => E.definitionOf(c).set === 'spider_man_nemesis')
    expect(nemesis.some(c => E.definitionOf(c).type === 'minion')).toBe(true)
    expect(logTexts(s).at(-1)).toContain('retournez cet environnement sur sa face A')
    E.flipCard(s, pursued, L)
    expect(pursued.side).toBe(0)
    for (let i = 0; i < 4; i++) E.addTokens(s, pursued, 1, L)
    expect(pursued).toMatchObject({ side: 0, tokens: 0 })
    expect(logTexts(s).at(-1)).toContain('il s\'active contre vous')
  })

  it('Standard III : Poursuivi par le Passé retourné à la main sur sa face B amène la Némésis, et y reste ; sur sa face A, rien', () => {
    const s = game({ standardSet: 'standard_iii' })
    const [pursued] = inZone(s, 'table', 'aoa-075')
    const nemesisIn = zone => E.cardsInZone(s, zone).filter(c => E.definitionOf(c).set === 'spider_man_nemesis')
    const nemesisSetAside = nemesisIn('setAside').length
    E.flipCard(s, pursued, L)
    expect(pursued).toMatchObject({ zone: 'table', side: 1 })
    const types = nemesisIn('table').map(c => E.definitionOf(c).type)
    expect(types).toContain('minion')
    expect(types).toContain('side_scheme')
    expect(nemesisIn('setAside')).toHaveLength(0)
    expect(nemesisIn('encounterDeck')).toHaveLength(nemesisSetAside - 2)
    expect(logTexts(s).at(-1)).toContain('retournez cet environnement sur sa face A')
    // retourné à la main sur sa face A : rien
    const onTable = nemesisIn('table').length
    E.flipCard(s, pursued, L)
    expect(pursued.side).toBe(0)
    expect(nemesisIn('table')).toHaveLength(onTable)
    // de nouveau sur sa face B, sans Némésis de côté : pas de Renfort (L'Ombre du Passé), le sbire à trouver à la main
    E.flipCard(s, pursued, L)
    expect(pursued.side).toBe(1)
    expect(nemesisIn('table')).toHaveLength(onTable)
    expect(logTexts(s).at(-1)).toContain('aucun sbire Némésis de côté (s\'il n\'est pas en jeu')
    expect(logTexts(s).at(-1)).not.toContain('Renfort')
  })
})

describe('Kraven le Chasseur (fan-made)', () => {
  const kraven = over => game({ scenario: 'kraven', modulars: ['savage_six'], ...over })
  const villain = s => E.cardsInZone(s, 'table').find(c => E.definitionOf(c).type === 'villain')

  it('les sets ont le nombre de cartes imprimé, absents de MarvelCDB, marqués fan-made', () => {
    const sizes = { kraven: 21, kraven_traps: 16, savage_six: 7 }
    for (const [set, n] of Object.entries(sizes)) expect(qty(d => d.set === set), set).toBe(n)
    expect(Object.values(DEFINITION_BY_CODE).filter(d => d.pack === 'kraven')).toEqual([])
    expect(SCENARIOS.find(v => v.id === 'kraven')).toMatchObject({ fanMade: true, advisedModulars: ['savage_six'] })
    expect(MODULAR_SETS.find(m => m.id === 'savage_six').fanMade).toBe(true)
  })

  it('mise en place : Kraven I et II, deck Piège à côté du paquet Rencontre, ni Piège ni étape dans le paquet', () => {
    const s = kraven()
    expect(E.definitionOf(villain(s))).toMatchObject({ name: 'Kraven le Chasseur', stage: 'I', hitPoints: 15 })
    expect(s.counters[2].label).toBe('Menace /7')
    const enc = qty(d => d.faction === 'encounter' && ['kraven', 'savage_six', 'standard'].includes(d.set) && !['villain', 'main_scheme'].includes(d.type)) + 1
    expect(E.cardsInZone(s, 'encounterDeck')).toHaveLength(enc)
    expect(E.cardsInZone(s, 'scenarioDeck')).toHaveLength(16)
    expect(E.cardsInZone(s, 'scenarioDeck').every(c => !c.faceUp && E.definitionOf(c).set === 'kraven_traps')).toBe(true)
    expect(E.zoneLabel(s, 'scenarioDeck')).toBe('deck Piège')
    expect(logTexts(s).join('\n')).toContain('deck Piège de 16 cartes, mélangé, à côté du paquet Rencontre')
  })

  it('« attribuez-vous une carte PIÈGE » : face cachée devant l\'identité, retournée elle entre en jeu ; deck vide, rien', () => {
    const s = kraven()
    const trap = E.dealScenarioDeckCardToPlayer(s, L)
    expect(trap).toMatchObject({ zone: 'table', faceUp: false, dealtToPlayer: true })
    expect(E.definitionOf(trap).set).toBe('kraven_traps')
    expect(E.cardsInZone(s, 'scenarioDeck')).toHaveLength(15)
    E.flipCard(s, trap)
    expect(trap.faceUp).toBe(true)
    expect(trap.dealtToPlayer).toBeUndefined()
    while (E.cardsInZone(s, 'scenarioDeck').length) E.dealScenarioDeckCardToPlayer(s, L)
    expect(E.dealScenarioDeckCardToPlayer(s, L)).toBeNull()
    // sans deck du scénario (Rhino), rien n'est attribué
    expect(E.dealScenarioDeckCardToPlayer(game(), L)).toBeNull()
  })

  it('deck Piège : ses cartes défaussées vont dans sa propre défausse, remélangée dans le deck sans pénalité', () => {
    const s = kraven()
    const trap = E.dealScenarioDeckCardToPlayer(s, L)
    E.flipCard(s, trap)
    E.moveCard(s, trap, 'discard')
    expect(trap.zone).toBe('scenarioDiscard')
    expect(s.log.at(-1).text).toBe(`« ${E.cardName(trap)} » : table → défausse Piège.`)
    // déposée sur la défausse Rencontre, elle va quand même dans la sienne ; une carte Rencontre, dans la défausse Rencontre
    const next = E.dealScenarioDeckCardToPlayer(s, L)
    E.moveCard(s, next, 'encounterDiscard', {}, true)
    expect(next.zone).toBe('scenarioDiscard')
    const other = E.cardsInZone(s, 'encounterDeck').at(-1)
    E.moveCard(s, other, 'discard', {}, true)
    expect(other.zone).toBe('encounterDiscard')
    // deck vidé, puis reconstitué depuis sa défausse : pas de pion Accélération
    while (E.cardsInZone(s, 'scenarioDeck').length) E.moveCard(s, E.cardsInZone(s, 'scenarioDeck').at(-1), 'discard', {}, true)
    expect(E.cardsInZone(s, 'scenarioDiscard')).toHaveLength(16)
    const acceleration = s.accelerationTokens
    expect(E.shuffleDiscardIntoDeck(s, 'scenarioDiscard', L)).toBe(16)
    expect(E.cardsInZone(s, 'scenarioDeck')).toHaveLength(16)
    expect(E.cardsInZone(s, 'scenarioDeck').every(c => !c.faceUp)).toBe(true)
    expect(s.accelerationTokens).toBe(acceleration)
    expect(s.log.at(-1).text).toBe('La défausse Piège (16 cartes) est remélangée dans le deck Piège, qui compte maintenant 16 cartes.')
    // les autres decks du scénario n'ont pas de défausse à eux : Armes Expérimentales (Crossbones)
    const t = game({ hero: 'hawkeye', deckList: PRECON_DECKS.hawkeye, scenario: 'crossbones', modulars: ['hydra_assault', 'weapon_master', 'legions_of_hydra'] })
    const weapon = E.cardsInZone(t, 'scenarioDeck').at(-1)
    E.moveCard(t, weapon, 'discard', {}, true)
    expect(weapon.zone).toBe('encounterDiscard')
  })

  it('Kraven II révélé : le Collier de Dents cherché (paquet ou défausse) et attaché, dès la mise en place en expert', () => {
    const necklace = s => s.cards.find(c => E.definitionOf(c).id === 'krv-11')
    const s = kraven()
    expect(necklace(s).zone).toBe('encounterDeck')
    E.moveCard(s, necklace(s), 'discard', {}, true) // dans la défausse Rencontre
    E.defeatVillain(s, villain(s), L)
    expect(necklace(s)).toMatchObject({ zone: 'table', faceUp: true })
    expect(logTexts(s)).toContain('« Kraven le Chasseur » II, une fois révélé : « Collier de Dents » attachée au méchant (Attachement), paquet Rencontre mélangé.')
    // en expert, Kraven II commence la partie : le Collier est déjà attaché
    expect(necklace(kraven({ expert: true }))).toMatchObject({ zone: 'table', faceUp: true })
  })

  it('Kraven III révélé : une carte Piège pour vous, face cachée', () => {
    const s = kraven({ expert: true })
    expect(E.definitionOf(villain(s)).stage).toBe('II')
    E.defeatVillain(s, villain(s), L)
    expect(E.definitionOf(villain(s)).stage).toBe('III')
    expect(E.cardsInZone(s, 'scenarioDeck')).toHaveLength(15)
    expect(s.cards.filter(c => c.dealtToPlayer && E.definitionOf(c).set === 'kraven_traps')).toHaveLength(1)
    expect(logTexts(s)).toContain('« Kraven le Chasseur » III, une fois révélé : vous recevez une carte Piège face cachée, posée devant votre identité.')
  })

  it('stade 2A (La Grande Chasse) révélé : Le Sérum de Calypso cherché (paquet ou défausse) et révélé avec sa menace de départ', () => {
    const s = kraven()
    const serum = s.cards.find(c => c.definitionId === 'krv-12')
    E.moveCard(s, serum, 'discard', {}, true)
    expect(advanceMainScheme(s)).toMatchObject({ kind: 'schemeAdvance' })
    expect(serum).toMatchObject({ zone: 'table', faceUp: true, threat: 4 })
    expect(logTexts(s)).toContain('Nouvelle manigance : « La Grande Chasse » (2A). Une fois révélée, fait par la table : « Le Sérum de Calypso » révélée (Manigance annexe, 4 menaces), paquet Rencontre mélangé. Retournez-la (F).')
  })
})

describe('Vermine (fan-made)', () => {
  const vermine = over => game({ scenario: 'vermine', modulars: ['feral_instincts'], ...over })
  const villain = s => E.cardsInZone(s, 'table').find(c => E.definitionOf(c).type === 'villain')
  const named = (s, name) => E.cardsInZone(s, 'table').filter(c => E.cardName(c) === name)

  it('les sets ont le nombre de cartes imprimé, absents de MarvelCDB, marqués fan-made', () => {
    const sizes = { vermine: 29, feral_instincts: 5 }
    for (const [set, n] of Object.entries(sizes)) expect(qty(d => d.set === set), set).toBe(n)
    expect(Object.values(DEFINITION_BY_CODE).filter(d => d.pack === 'vermine')).toEqual([])
    expect(SCENARIOS.find(v => v.id === 'vermine')).toMatchObject({ fanMade: true, advisedModulars: ['feral_instincts'] })
    expect(MODULAR_SETS.find(m => m.id === 'feral_instincts')).toMatchObject({ name: 'Instincts Sauvages', fanMade: true })
    // Submergé par les Rats s'attache à votre identité, Instincts Sauvages et Force Primitive au méchant
    expect(['vrm-18', 'ins-01', 'ins-02'].map(id => DEFINITION_BY_ID[id].attachTo)).toEqual(['identity', 'villain', 'villain'])
  })

  it('mise en place : Vermine I à 12 PV, Encore Plus de Rats et un Rats Ordinaires en jeu, 1 menace sur 6', () => {
    const s = vermine()
    expect(E.definitionOf(villain(s))).toMatchObject({ name: 'Vermine', stage: 'I', hitPoints: 12 })
    expect(s.counters.map(counter => counter.value)).toEqual([10, 12, 1])
    expect(s.counters[2].label).toBe('Menace /6')
    expect(named(s, 'Encore Plus de Rats')).toHaveLength(1)
    expect(named(s, 'Rats Ordinaires')).toHaveLength(1)
    // le reste des deux sets et du set Standard dans le paquet Rencontre, avec l'obligation du héros
    const enc = qty(d => d.faction === 'encounter' && ['vermine', 'feral_instincts', 'standard'].includes(d.set) && !['villain', 'main_scheme'].includes(d.type)) - 2 + 1
    expect(E.cardsInZone(s, 'encounterDeck')).toHaveLength(enc)
    // en expert, Vermine II commence la partie
    expect(E.definitionOf(villain(vermine({ expert: true })))).toMatchObject({ stage: 'II', hitPoints: 14 })
  })

  it('les sbires RAT reçoivent de la menace, en plus de leurs dégâts ; elle part avec eux', () => {
    const s = vermine()
    const rats = named(s, 'Rats Ordinaires')[0]
    expect(E.characterTakesThreat(rats)).toBe(true)
    E.addThreat(s, rats, 2)
    E.addThreat(s, rats, -1)
    E.addDamage(s, rats, 1)
    expect(rats).toMatchObject({ threat: 1, damage: 1, zone: 'table' })
    expect(logTexts(s)).toContain('« Rats Ordinaires » : 1 menace.')
    expect(s.counters[2].value).toBe(1) // la manigance principale n'en reçoit pas
    // ses PV valent X : la table ne le défausse pas d'elle-même
    E.stepCounter(s, rats, 'damage', 1, L)
    expect(rats.zone).toBe('table')
    E.moveCard(s, rats, 'discard')
    expect(rats).toMatchObject({ zone: 'encounterDiscard', threat: 0, damage: 0 })
    // les autres sbires n'en reçoivent pas
    const other = game()
    const minion = onTable(other, 'minion')
    expect(E.characterTakesThreat(minion)).toBe(false)
    E.addThreat(other, minion, 1)
    expect(minion.threat).toBe(0)
  })

  it('le journal rappelle la menace sur les sbires RAT après l\'étape 1 de la phase du méchant ; au stade 2A, Porteur de Peste est révélé', () => {
    const s = vermine()
    E.flipCard(s, E.cardsInZone(s, 'table').find(c => E.definitionOf(c).type === 'main_scheme')) // stade 1B
    E.startVillainPhase(s, L)
    expect(logTexts(s).join('\n')).toContain('« Des Rats et Encore des Rats », après la menace : placez 1 menace sur chaque sbire RAT')
    E.addThreat(s, null, 5)
    // Porteur de Peste, cherché dans le paquet Rencontre, révélé avec sa menace de départ ; ses menaces en plus, à la main
    expect(s.cards.find(c => c.definitionId === 'vrm-21')).toMatchObject({ zone: 'table', faceUp: true, threat: 3 })
    expect(logTexts(s)).toContain('Nouvelle manigance : « Des Rats, des Rats et Encore des Rats » (2A). Une fois révélée, fait par la table : « Porteur de Peste » révélée (Manigance annexe, 3 menaces ; à faire : placez sur elle autant de menaces de plus qu\'il y en a sur les sbires RAT en jeu (clic droit → Menace +1, ou la touche M)), paquet Rencontre mélangé. Retournez-la (F).')
  })
})

describe('Scorpion (fan-made)', () => {
  const scorpion = over => game({ scenario: 'scorpion', modulars: ['feral_instincts'], ...over })
  const villain = s => E.cardsInZone(s, 'table').find(c => E.definitionOf(c).type === 'villain')
  const cardOf = (s, id) => s.cards.find(c => c.definitionId === id)
  const tail = s => cardOf(s, 'scp-07')
  const jameson = s => cardOf(s, 'scp-06')
  // une carte du paquet Rencontre, posée face visible sur la table puis attachée à cette cible
  const attached = (s, id, host) => {
    const card = cardOf(s, id)
    E.moveCard(s, card, 'table', {}, true)
    E.attachCard(s, card, host, L)
    return card
  }

  it('le set a ses 24 cartes, absentes de MarvelCDB, marqué fan-made ; les attachements QUEUE vont sur Scorpion, Enserré sur votre identité', () => {
    expect(qty(d => d.set === 'scorpion')).toBe(24)
    expect(Object.values(DEFINITION_BY_CODE).filter(d => d.pack === 'scorpion')).toEqual([])
    expect(SCENARIOS.find(v => v.id === 'scorpion')).toMatchObject({ fanMade: true, advisedModulars: ['feral_instincts'] })
    expect(['scp-07', 'scp-08', 'scp-09', 'scp-10', 'scp-11'].map(id => DEFINITION_BY_ID[id].attachTo)).toEqual(['villain', 'villain', 'villain', 'villain', 'identity'])
    expect(Object.keys(VICTORY_TEXTS)).toEqual(expect.arrayContaining(['scp-04', 'scp-05']))
  })

  it('mise en place : Scorpion I à 15 PV, 1 menace sur 6, J. Jonah Jameson dans votre rangée et la Queue du Scorpion attachée à Scorpion', () => {
    const s = scorpion()
    expect(E.definitionOf(villain(s))).toMatchObject({ name: 'Scorpion', stage: 'I', hitPoints: 15 })
    expect(s.counters.map(counter => counter.value)).toEqual([10, 15, 1])
    expect(s.counters[2].label).toBe('Menace /6')
    // J. Jonah Jameson reste une carte Rencontre, mais sous votre contrôle : à gauche de votre identité
    expect(jameson(s)).toMatchObject({ zone: 'table', faceUp: true, owner: 'encounter', tokens: 0 })
    expect(E.inHeroRow(jameson(s))).toBe(true)
    expect(jameson(s).x).toBeLessThan(E.identityCard(s).x)
    expect(jameson(s).y).toBeGreaterThan(villain(s).y + 200)
    expect(tail(s)).toMatchObject({ zone: 'table', faceUp: true, attachedToId: villain(s).id, damage: 0 })
    const start = logTexts(s).join('\n')
    expect(start).toContain('« J. Jonah Jameson » en jeu, sous votre contrôle')
    expect(start).toContain('« Queue du Scorpion » en jeu, attachée à « Scorpion »')
    // le reste du set, d'Instincts Sauvages et du set Standard dans le paquet Rencontre, avec l'obligation du héros
    const enc = qty(d => d.faction === 'encounter' && ['scorpion', 'feral_instincts', 'standard'].includes(d.set) && !['villain', 'main_scheme'].includes(d.type)) - 2 + 1
    expect(E.cardsInZone(s, 'encounterDeck')).toHaveLength(enc)
    // ni J. Jonah Jameson ni la Queue ne prennent la première place de la zone Rencontre
    expect(E.nextEncounterSpot(s, L)).toEqual(E.nextEncounterSpot({ ...s, cards: s.cards.filter(c => ![jameson(s), tail(s)].includes(c)) }, L))
    // en expert, Scorpion II commence la partie, avec la Queue
    const expert = scorpion({ expert: true })
    expect(E.definitionOf(villain(expert))).toMatchObject({ stage: 'II', hitPoints: 16 })
    expect(tail(expert).attachedToId).toBe(villain(expert).id)
  })

  it('la Queue du Scorpion reçoit des dégâts ; à 10, elle est mise de côté, les attachements QUEUE et Enserré défaussés, et Scorpion subit 8 dégâts', () => {
    const s = scorpion()
    const t = tail(s)
    expect(E.counterKindOf(t)).toBe('damage')
    expect(E.counterStepKindOf(s, t)).toBe('damage') // les boutons + et −, même à 0
    const stinger = attached(s, 'scp-09', villain(s))
    const coiled = attached(s, 'scp-11', E.identityCard(s))
    expect(E.addDamage(s, t, 6, L)).toBeUndefined()
    expect(E.stepCounter(s, t, 'damage', 1, L)).toBeUndefined()
    expect(E.stepCounter(s, t, 'damage', -1, L)).toBeUndefined()
    expect(t).toMatchObject({ zone: 'table', damage: 6, attachedToId: villain(s).id })
    expect(logTexts(s).at(-1)).toBe('« Queue du Scorpion » : 6 dégâts.')
    expect(E.addDamage(s, t, 4, L)).toBeUndefined()
    expect(t).toMatchObject({ zone: 'setAside', damage: 0 })
    expect(t.attachedToId).toBeUndefined()
    expect([stinger.zone, coiled.zone]).toEqual(['encounterDiscard', 'encounterDiscard'])
    expect(s.counters[1].value).toBe(7)
    expect(logTexts(s)).toContain('« Queue du Scorpion » a 10 dégâts : mise de côté, hors jeu ; « Dard Affûté » et « Enserré » à la défausse ; Scorpion subit 8 dégâts.')
    expect(logTexts(s).at(-1)).toBe('Dégât sur Scorpion I : 7 PV.')
  })

  it('les 8 dégâts de la Queue peuvent battre Scorpion : l\'étape suivante le remplace', () => {
    const s = scorpion()
    E.addDamage(s, null, 10, L) // Scorpion I à 5 PV
    const result = E.addDamage(s, tail(s), 10, L)
    expect(result).toMatchObject({ kind: 'stage' })
    expect(E.definitionOf(villain(s)).stage).toBe('II')
    expect(tail(s).zone).toBe('setAside')
  })

  it('l\'Armure Caudale reçoit aussi des dégâts : à 8, elle est défaussée, sans toucher à Scorpion', () => {
    const s = scorpion()
    const armor = attached(s, 'scp-08', villain(s))
    expect(E.counterStepKindOf(s, armor)).toBe('damage')
    expect(E.addDamage(s, armor, 8, L)).toBeUndefined()
    expect(armor).toMatchObject({ zone: 'encounterDiscard', damage: 0 })
    expect(s.counters[1].value).toBe(15)
    expect(tail(s).zone).toBe('table')
    expect(logTexts(s)).toContain('« Armure Caudale » a 8 dégâts : à la défausse.')
    // les autres attachements n'en reçoivent pas
    const stinger = attached(s, 'scp-09', villain(s))
    expect(E.counterKindOf(stinger)).toBe('tokens')
    E.addDamage(s, stinger, 1, L)
    expect(stinger.damage).toBe(0)
  })

  it('fin de la phase du méchant : la Queue du Scorpion revient, attachée à Scorpion, d\'où qu\'elle vienne', () => {
    const s = scorpion()
    E.addDamage(s, tail(s), 10, L) // de côté
    E.startVillainPhase(s, L)
    expect(tail(s).zone).toBe('setAside')
    E.startHeroPhase(s, L)
    expect(tail(s)).toMatchObject({ zone: 'table', faceUp: true, attachedToId: villain(s).id, damage: 0 })
    const returned = text => text.startsWith('Fin de la phase du méchant, interruption forcée')
    expect(logTexts(s).filter(returned)).toEqual(['Fin de la phase du méchant, interruption forcée de « Scorpion » : « Queue du Scorpion » (de côté) en jeu, attachée à « Scorpion ».'])
    // déjà attachée : rien
    E.startVillainPhase(s, L)
    E.startHeroPhase(s, L)
    expect(logTexts(s).filter(returned)).toHaveLength(1)
    // détachée sur la table, ou défaussée : elle revient aussi
    E.detachCard(s, tail(s), L)
    E.startVillainPhase(s, L)
    E.startHeroPhase(s, L)
    expect(tail(s).attachedToId).toBe(villain(s).id)
    E.moveCard(s, tail(s), 'discard', {}, true)
    E.startVillainPhase(s, L)
    E.startHeroPhase(s, L)
    expect(tail(s)).toMatchObject({ zone: 'table', attachedToId: villain(s).id })
    expect(logTexts(s).filter(returned).at(-1)).toContain('« Queue du Scorpion » (défausse Rencontre) en jeu')
    // elle passe à l'étape suivante avec les autres cartes attachées
    E.defeatVillain(s, villain(s), L)
    expect(E.definitionOf(villain(s)).stage).toBe('II')
    expect(tail(s).attachedToId).toBe(villain(s).id)
  })

  it('J. Jonah Jameson reçoit des jetons Blessure ; au 4e, les joueurs perdent la partie', () => {
    const s = scorpion()
    const j = jameson(s)
    expect(E.counterStepKindOf(s, j)).toBe('tokens') // les boutons + et −, même à 0
    expect(E.addTokens(s, j, 1)).toBeUndefined()
    expect(logTexts(s).at(-1)).toBe('« J. Jonah Jameson » : 1 jeton Blessure (4 : défaite).')
    expect(E.stepCounter(s, j, 'tokens', 1, L)).toBeUndefined()
    expect(E.stepCounter(s, j, 'tokens', -1, L)).toBeUndefined()
    expect(j).toMatchObject({ zone: 'table', tokens: 1 })
    E.addTokens(s, j, 2)
    const defeat = E.stepCounter(s, j, 'tokens', 1, L)
    expect(defeat).toMatchObject({ kind: 'scenarioDefeat', fromCardId: j.id, stamp: 'Blessé', text: SCENARIO_RULES.scorpion.woundCard.defeat })
    expect(defeat.detail).toBe('4 jetons Blessure sur « J. Jonah Jameson » au tour 1 : les joueurs perdent la partie.')
    expect(logTexts(s).at(-1)).toBe(defeat.detail)
    expect(j.zone).toBe('table')
    // au-delà, ou en retirant un jeton, plus de nouvelle défaite
    expect(E.addTokens(s, j, 1)).toBeUndefined()
    expect(E.addTokens(s, j, -2)).toBeUndefined()
    // ailleurs, un soutien n'a pas de jetons Blessure
    const other = game()
    const support = E.cardsInZone(other, 'playerDeck').find(c => E.definitionOf(c).type === 'support')
    E.moveCard(other, support, 'table', {}, true)
    expect(E.addTokens(other, support, 4)).toBeUndefined()
  })

  it('stade 1B achevé : 1 jeton Blessure sur J. Jonah Jameson, puis le stade 2 ; 2B censé être achevé : 1 jeton Blessure à la place, et sa menace revient à 0', () => {
    const s = scorpion()
    expect(E.addThreat(s, null, 5)).toMatchObject({ kind: 'schemeAdvance' })
    expect(jameson(s).tokens).toBe(1)
    expect(logTexts(s)).toContain('« Soif de Vengeance » est achevée (6/6) : 1 jeton Blessure sur « J. Jonah Jameson » (1 en tout ; 4 : défaite).')
    expect(E.definitionOf(E.mainSchemesInPlay(s)[0]).id).toBe('scp-05')
    expect(s.counters[2].label).toBe('Menace /3')
    // stade 2 : jamais achevé, une blessure à chaque fois
    expect(E.addThreat(s, null, 4)).toBeUndefined()
    expect(jameson(s).tokens).toBe(2)
    expect(s.counters[2].value).toBe(0)
    expect(E.definitionOf(E.mainSchemesInPlay(s)[0]).id).toBe('scp-05')
    expect(logTexts(s).slice(-2)).toEqual([
      '« Traque Vengeresse » est censée être achevée (4/3) : 1 jeton Blessure sur « J. Jonah Jameson » à la place (2 en tout ; 4 : défaite).',
      '« Traque Vengeresse » n\'est pas achevée : toute sa menace est retirée.'
    ])
    expect(E.addThreat(s, null, 3)).toBeUndefined()
    // la 4e blessure : défaite
    expect(E.addThreat(s, null, 3)).toMatchObject({ kind: 'scenarioDefeat', fromCardId: jameson(s).id })
    expect(jameson(s).tokens).toBe(4)
  })

  it('Scorpion III révélé : le Laser Caudal cherché (paquet ou défausse) et attaché à Scorpion', () => {
    const s = scorpion({ expert: true })
    const laser = cardOf(s, 'scp-10')
    E.moveCard(s, laser, 'discard', {}, true)
    E.defeatVillain(s, villain(s), L)
    expect(E.definitionOf(villain(s)).stage).toBe('III')
    expect(laser).toMatchObject({ zone: 'table', faceUp: true, attachedToId: villain(s).id })
    expect(tail(s).attachedToId).toBe(villain(s).id)
    expect(logTexts(s)).toContain('« Scorpion » III, une fois révélé : « Laser Caudal » attachée au méchant (Attachement), paquet Rencontre mélangé.')
  })
})

describe('Le Lézard (fan-made)', () => {
  const lizard = over => game({ scenario: 'lezard', modulars: ['lizard_thralls'], ...over })
  const villain = s => E.cardsInZone(s, 'table').find(c => E.definitionOf(c).type === 'villain')
  const cardOf = (s, id) => s.cards.find(c => c.definitionId === id)

  it('les sets ont le nombre de cartes imprimé, absents de MarvelCDB, marqués fan-made ; les attachements REPTILE vont sur le Lézard, l\'Étreinte du Boa sur votre identité', () => {
    const sizes = { lezard: 26, lizard_thralls: 5 }
    for (const [set, n] of Object.entries(sizes)) expect(qty(d => d.set === set), set).toBe(n)
    expect(Object.values(DEFINITION_BY_CODE).filter(d => d.pack === 'lezard')).toEqual([])
    expect(SCENARIOS.find(v => v.id === 'lezard')).toMatchObject({ villainName: 'Le Lézard', fanMade: true, advisedModulars: ['lizard_thralls'] })
    expect(MODULAR_SETS.find(m => m.id === 'lizard_thralls')).toMatchObject({ name: 'Esclaves du Lézard', fanMade: true })
    // les quatre Esclaves du Lézard, une fiche par illustration
    expect(CARD_DEFINITIONS.filter(d => d.name === 'Esclave du Lézard').map(d => d.id)).toEqual(['esl-02', 'esl-03', 'esl-04', 'esl-05'])
    expect(['lez-08', 'lez-10', 'lez-12', 'lez-13', 'lez-14', 'lez-15'].map(id => DEFINITION_BY_ID[id].attachTo))
      .toEqual(['villain', 'villain', 'villain', 'villain', 'villain', 'identity'])
    expect(Object.keys(VICTORY_TEXTS)).toEqual(expect.arrayContaining(['lez-04', 'lez-05', 'lez-06']))
    // chaque étape du méchant : Curtis Connors sur sa face A, le Lézard (BRUTE, REPTILE) sur sa face B
    for (const id of ['lez-01', 'lez-02', 'lez-03']) {
      expect(DEFINITION_BY_ID[id]).toMatchObject({ name: 'Curtis Connors', backName: 'Le Lézard', backType: 'villain', backTraits: ['brute', 'reptile'] })
    }
  })

  it('mise en place : Curtis Connors I à 14 PV, 0 menace sur 4, la Rage Reptilienne en jeu', () => {
    const s = lizard()
    expect(E.definitionOf(villain(s))).toMatchObject({ name: 'Curtis Connors', stage: 'I', hitPoints: 14 })
    expect(villain(s).side).toBe(0)
    expect(s.counters.map(counter => counter.value)).toEqual([10, 14, 0])
    expect(s.counters[2].label).toBe('Menace /4')
    expect(cardOf(s, 'lez-07')).toMatchObject({ zone: 'table', faceUp: true, tokens: 0 })
    // le reste du set, des Esclaves du Lézard et du set Standard dans le paquet Rencontre, avec l'obligation du héros
    const enc = qty(d => d.faction === 'encounter' && ['lezard', 'lizard_thralls', 'standard'].includes(d.set) && !['villain', 'main_scheme'].includes(d.type)) - 1 + 1
    expect(E.cardsInZone(s, 'encounterDeck')).toHaveLength(enc)
    // en expert, Curtis Connors II commence la partie
    expect(E.definitionOf(villain(lizard({ expert: true })))).toMatchObject({ name: 'Curtis Connors', stage: 'II', hitPoints: 16 })
  })

  it('Curtis Connors se retourne en Lézard (F), qui garde sa face à l\'étape suivante ; la Rage Reptilienne porte les jetons Honte', () => {
    const s = lizard()
    E.flipCard(s, villain(s), L)
    expect(villain(s).side).toBe(1)
    expect(E.cardName(villain(s))).toBe('Le Lézard')
    expect(s.counters[1].label).toBe('Le Lézard I')
    E.defeatVillain(s, villain(s), L)
    expect(E.definitionOf(villain(s)).stage).toBe('II')
    expect(villain(s).side).toBe(1)
    expect(E.cardName(villain(s))).toBe('Le Lézard')
    // les jetons Honte, posés à la main
    const rage = cardOf(s, 'lez-07')
    E.addTokens(s, rage, 3, L)
    expect(rage.tokens).toBe(3)
    expect(E.definitionOf(rage).entryTokenName).toBe('Honte')
  })

  it('le journal rappelle les stades 2A, 2B, 3A et 3B, et la menace en plus des Recherches sur les Reptiles', () => {
    const s = lizard()
    expect(E.addThreat(s, null, 4)).toMatchObject({ kind: 'schemeAdvance' })
    // les jetons Honte, à la main ; un exemplaire de Recherches sur les Reptiles, révélé par la table
    expect(logTexts(s)).toContain('Nouvelle manigance : « Le Cerveau Reptilien Prend le Dessus » (2A). Une fois révélée : le stade 1B achevé, placez des jetons Honte sur la Rage Reptilienne jusqu\'à ce qu\'elle en ait 3 et, si le Lézard n\'est pas en jeu, retournez Curtis Connors (F) ; fait par la table : « Recherches sur les Reptiles » révélée (Manigance annexe, 2 menaces ; à faire : placez 1 menace de plus sur elle pour chaque carte REPTILE en jeu (clic droit → Menace +1, ou la touche M)), paquet Rencontre mélangé. Retournez-la (F).')
    expect(s.cards.filter(c => c.definitionId === 'lez-25' && c.zone === 'table')).toHaveLength(1)
    expect(s.counters[2]).toMatchObject({ value: 0, label: 'Menace /10' })
    E.flipCard(s, E.mainSchemesInPlay(s)[0], L)
    expect(logTexts(s).join('\n')).toContain('« Le Cerveau Reptilien Prend le Dessus » (2B), une fois révélée : placez X menaces sur cette manigance')
    expect(E.addThreat(s, null, 10)).toMatchObject({ kind: 'schemeAdvance' })
    expect(logTexts(s).join('\n')).toContain('Nouvelle manigance : « Plus Rien d\'Humain » (3A). Une fois révélée : si le Lézard n\'est pas en jeu, retournez Curtis Connors')
    E.flipCard(s, E.mainSchemesInPlay(s)[0], L)
    expect(logTexts(s).join('\n')).toContain('« Plus Rien d\'Humain » (3B), une fois révélée : le Lézard ne peut plus être retourné')
    // Recherches sur les Reptiles : 2 menaces de départ, le reste à la main
    E.moveCard(s, cardOf(s, 'lez-25'), 'deck', {}, true)
    expect(E.revealEncounterCard(s, L)).toMatchObject({ definitionId: 'lez-25', threat: 2 })
    expect(logTexts(s).join('\n')).toContain('1 menace de plus sur elle pour chaque carte REPTILE en jeu')
  })

  it('Réveillez le Lézard en Vous : 4 menaces ; au début de chaque phase du méchant, un Esclave du Lézard mis en jeu, du paquet puis de la défausse', () => {
    const s = lizard()
    const thralls = () => E.cardsInZone(s, 'table').filter(c => E.cardName(c) === 'Esclave du Lézard')
    E.moveCard(s, cardOf(s, 'esl-01'), 'deck', {}, true)
    const wake = E.revealEncounterCard(s, L)
    expect(wake).toMatchObject({ definitionId: 'esl-01', threat: 4 })
    E.startVillainPhase(s, L)
    expect(thralls()).toHaveLength(1)
    expect(thralls()[0]).toMatchObject({ faceUp: true, threat: 0 })
    expect(logTexts(s)).toContain('« Réveillez le Lézard en Vous », phase du méchant : « Esclave du Lézard » mis en jeu, engagé avec vous (Sbire), paquet Rencontre mélangé.')
    // les autres : un dans la défausse, deux hors des piles Rencontre
    const [inDiscard, ...others] = ['esl-02', 'esl-03', 'esl-04', 'esl-05'].map(id => cardOf(s, id)).filter(c => c.zone !== 'table')
    E.moveCard(s, inDiscard, 'discard', {}, true)
    for (const other of others) E.moveCard(s, other, 'setAside', {}, true)
    E.startHeroPhase(s, L)
    E.startVillainPhase(s, L)
    expect(thralls()).toHaveLength(2)
    expect(inDiscard.zone).toBe('table')
    E.startHeroPhase(s, L)
    E.startVillainPhase(s, L)
    expect(thralls()).toHaveLength(2)
    expect(logTexts(s).at(-1)).toBe('« Réveillez le Lézard en Vous », phase du méchant : « Esclave du Lézard » n\'est ni dans le paquet Rencontre ni dans sa défausse.')
    // déjouée, elle n'en amène plus
    const wakeLines = () => logTexts(s).filter(t => t.startsWith('« Réveillez le Lézard en Vous », phase du méchant')).length
    expect(wakeLines()).toBe(3)
    E.moveCard(s, wake, 'discard', {}, true)
    E.startHeroPhase(s, L)
    E.startVillainPhase(s, L)
    expect(wakeLines()).toBe(3)
  })
})

describe('Le Vautour (fan-made)', () => {
  const vulture = over => game({ scenario: 'vautour', modulars: ['red_vulture'], ...over })
  const villain = s => E.cardsInZone(s, 'table').find(c => E.definitionOf(c).type === 'villain')
  const cardOf = (s, id) => s.cards.find(c => c.definitionId === id)
  const kidnapping = 'Enlèvement Aérien'

  it('les sets ont le nombre de cartes imprimé, absents de MarvelCDB, marqués fan-made ; les attachements vont sur le Vautour, Emporté dans les Airs sur votre identité', () => {
    const sizes = { vautour: 24, red_vulture: 6 }
    for (const [set, n] of Object.entries(sizes)) expect(qty(d => d.set === set), set).toBe(n)
    expect(Object.values(DEFINITION_BY_CODE).filter(d => d.pack === 'vautour')).toEqual([])
    expect(SCENARIOS.find(v => v.id === 'vautour')).toMatchObject({ villainName: 'Le Vautour', fanMade: true, advisedModulars: ['red_vulture'] })
    expect(MODULAR_SETS.find(m => m.id === 'red_vulture')).toMatchObject({ name: 'Vautour Rouge', fanMade: true })
    expect(DEFINITION_BY_ID['vro-01']).toMatchObject({ name: 'Le Vautour (James Natale)', type: 'minion', hitPoints: 4, traits: ['aérien', 'altéré'] })
    expect(['vtr-09', 'vtr-10', 'vtr-11', 'vtr-13'].map(id => DEFINITION_BY_ID[id].attachTo)).toEqual(['villain', 'villain', 'villain', 'identity'])
    expect(Object.keys(VICTORY_TEXTS)).toContain('vtr-04')
    for (const [id, stage, hitPoints] of [['vtr-01', 'I', 13], ['vtr-02', 'II', 16], ['vtr-03', 'III', 19]]) {
      expect(DEFINITION_BY_ID[id]).toMatchObject({ name: 'Le Vautour', stage, hitPoints, traits: ['aérien', 'criminel'] })
    }
  })

  it('mise en place : le Vautour I à 13 PV, 3 menaces sur 11, les Wingsuits du S.H.I.E.L.D. en jeu ; l\'obligation dans le paquet Rencontre', () => {
    const s = vulture()
    expect(E.definitionOf(villain(s))).toMatchObject({ name: 'Le Vautour', stage: 'I', hitPoints: 13 })
    expect(s.counters.map(counter => counter.value)).toEqual([10, 13, 3])
    expect(s.counters[2].label).toBe('Menace /11')
    expect(cardOf(s, 'vtr-05')).toMatchObject({ zone: 'table', faceUp: true })
    // le reste du set (Emporté dans les Airs compris), du Vautour Rouge et du set Standard, avec l'obligation du héros
    const enc = qty(d => d.faction === 'encounter' && ['vautour', 'red_vulture', 'standard'].includes(d.set) && !['villain', 'main_scheme'].includes(d.type)) - 1 + 1
    expect(E.cardsInZone(s, 'encounterDeck')).toHaveLength(enc)
    expect(E.cardsInZone(s, 'encounterDeck').filter(c => c.definitionId === 'vtr-13')).toHaveLength(2)
    // en expert, le Vautour II commence la partie
    expect(E.definitionOf(villain(vulture({ expert: true })))).toMatchObject({ name: 'Le Vautour', stage: 'II', hitPoints: 16 })
  })

  it(`${kidnapping} : au début de la phase du méchant, 3 menaces sur la manigance principale, puis défaussée ; déjouée, le journal rappelle le trait AÉRIEN perdu`, () => {
    const s = vulture()
    const [first, second] = s.cards.filter(c => c.definitionId === 'vtr-15')
    E.moveCard(s, first, 'deck', {}, true)
    expect(E.revealEncounterCard(s, L)).toMatchObject({ definitionId: 'vtr-15', threat: 3 })
    expect(E.startVillainPhase(s, L)).toBe(true)
    expect(s.counters[2].value).toBe(6)
    expect(first.zone).toBe('encounterDiscard')
    expect(logTexts(s)).toContain(`« ${kidnapping} », phase du méchant : 3 menaces sur la manigance principale (6), puis « ${kidnapping} » défaussée.`)
    // déjouée : rien n'est fait, le journal le rappelle
    E.startHeroPhase(s, L)
    E.moveCard(s, second, 'deck', {}, true)
    E.revealEncounterCard(s, L)
    E.addThreat(s, second, -3, L)
    expect(logTexts(s)).toContain(`« ${kidnapping} » déjouée : le Vautour perd le trait AÉRIEN jusqu'à la fin du tour du joueur actif.`)
    E.moveCard(s, second, 'discard', {}, true) // une manigance annexe déjouée se défausse à la main
    // la manigance principale à 9 : les 3 menaces l'achèvent, et la partie est perdue (un seul stade)
    E.moveCard(s, first, 'deck', {}, true)
    E.revealEncounterCard(s, L)
    E.addThreat(s, null, 3, L)
    expect(s.counters[2].value).toBe(9)
    expect(E.startVillainPhase(s, L)).toMatchObject({ kind: 'schemeDefeat', reachedThreat: 12, threshold: 11 })
  })

  it('Un Festin pour Vautours : 3 menaces de départ, et le rappel de la menace en plus', () => {
    const s = vulture()
    E.moveCard(s, cardOf(s, 'vtr-17'), 'deck', {}, true)
    expect(E.revealEncounterCard(s, L)).toMatchObject({ definitionId: 'vtr-17', threat: 3 })
    expect(logTexts(s).join('\n')).toContain('1 menace de plus sur elle pour chaque personnage qui a moins de la moitié de ses PV')
  })

  it('Le Vautour Rouge : 3 menaces de départ ; révélée, elle met en jeu le Vautour (James Natale), du paquet puis de la défausse', () => {
    const natale = 'Le Vautour (James Natale)'
    const done = `« Le Vautour Rouge », une fois révélée : « ${natale} » mis en jeu, engagé avec vous (Sbire), paquet Rencontre mélangé.`
    // du paquet Rencontre
    const s = vulture()
    const scheme = cardOf(s, 'vro-02')
    E.moveCard(s, scheme, 'deck', {}, true)
    expect(E.revealEncounterCard(s, L)).toMatchObject({ definitionId: 'vro-02', threat: 3 })
    expect(cardOf(s, 'vro-01')).toMatchObject({ zone: 'table', faceUp: true })
    expect(logTexts(s)).toContain(done)
    // déjà en jeu : rien de plus, le journal le dit
    E.moveCard(s, scheme, 'deck', {}, true)
    E.revealEncounterCard(s, L)
    expect(logTexts(s).at(-1)).toBe(`« Le Vautour Rouge », une fois révélée : « ${natale} » est déjà en jeu.`)
    // de la défausse Rencontre, la manigance reçue face cachée puis retournée
    const t = vulture()
    E.moveCard(t, cardOf(t, 'vro-01'), 'discard', {}, true)
    E.moveCard(t, cardOf(t, 'vro-02'), 'deck', {}, true)
    const dealt = E.dealEncounterCardToPlayer(t, L)
    expect(dealt).toMatchObject({ definitionId: 'vro-02', faceUp: false })
    E.flipCard(t, dealt, L)
    expect(dealt).toMatchObject({ faceUp: true, threat: 3 })
    expect(cardOf(t, 'vro-01')).toMatchObject({ zone: 'table', faceUp: true })
    expect(logTexts(t)).toContain(done)
  })
})

describe('boutons + et − d\'une carte (CardCounterSteps)', () => {
  const onTable = (s, card) => { E.moveCard(s, card, 'table', { x: 300, y: 200 }, true); return card }
  const findCard = (s, pred) => s.cards.find(c => !c.isPawn && pred(E.definitionOf(c), c))

  it('un allié : ses dégâts, même sans dégât (+ : un dégât de plus, − : un de moins) ; à 0 PV, il part à la défausse', () => {
    const s = game()
    const ally = onTable(s, findCard(s, (d, c) => d.type === 'ally' && c.zone !== 'table'))
    expect(E.counterStepKindOf(s, ally)).toBe('damage')
    const hitPoints = E.definitionOf(ally).hitPoints
    for (let i = 1; i < hitPoints; i++) E.stepCounter(s, ally, 'damage', 1, L)
    expect(ally).toMatchObject({ zone: 'table', damage: hitPoints - 1 })
    E.stepCounter(s, ally, 'damage', -1, L)
    expect(ally.damage).toBe(hitPoints - 2)
    E.stepCounter(s, ally, 'damage', 1, L)
    E.stepCounter(s, ally, 'damage', 1, L)
    expect(ally.zone).toBe('playerDiscard')
    expect(s.log.at(-1).text).toBe(`« ${E.cardName(ally)} » n'a plus de PV : à la défausse.`)
    // sans dégât : − ne fait rien de plus, il reste
    const other = onTable(s, findCard(s, (d, c) => d.type === 'ally' && c.zone !== 'table' && c.zone !== 'playerDiscard') ?? ally)
    E.stepCounter(s, other, 'damage', -1, L)
    expect(other).toMatchObject({ zone: 'table', damage: 0 })
  })

  it('Hawkeye allié et ses Flèches : les boutons visent ses PV ; ses jetons à 0 ne le défaussent pas', () => {
    const s = game({ hero: 'captain_marvel', deckList: PRECON_DECKS.captain_marvel })
    const hawkeye = onTable(s, findCard(s, d => d.type === 'ally' && d.name === 'Hawkeye'))
    expect(hawkeye.tokens).toBe(4)
    expect(E.counterStepKindOf(s, hawkeye)).toBe('damage')
    for (let i = 0; i < 4; i++) E.stepCounter(s, hawkeye, 'tokens', -1, L)
    expect(hawkeye).toMatchObject({ zone: 'table', tokens: 0 })
  })

  it('La Guêpe et Ant-Man alliés, imprimés à 0 PV : leurs PV sont leurs jetons Pym, que visent les boutons', () => {
    expect(DEFINITION_BY_ID['ant-11']).toMatchObject({ hitPoints: 0, hitPointsPerToken: 1, entryTokenName: 'Pym' })
    const s = game()
    const wasp = { id: 'test-wasp', definitionId: 'wsp-12', owner: 'player', zone: 'hand', side: 0, faceUp: true, exhausted: false, x: 0, y: 0, zIndex: 0, damage: 0, threat: 0, tokens: 0 }
    s.cards.push(wasp)
    onTable(s, wasp)
    expect(E.definitionOf(wasp)).toMatchObject({ hitPoints: 0, hitPointsPerToken: 1 })
    expect(E.counterStepKindOf(s, wasp)).toBe('tokens')
    expect(E.characterTakesTokens(wasp)).toBe(true)
    // − avant que ses jetons soient posés : elle reste
    E.stepCounter(s, wasp, 'tokens', -1, L)
    expect(wasp).toMatchObject({ zone: 'table', tokens: 0 })
    for (let i = 0; i < 3; i++) E.stepCounter(s, wasp, 'tokens', 1, L)
    expect(E.characterHitPoints(s, wasp)).toBe(3)
    expect(s.log.at(-1).text).toBe('« La Guêpe » : 3 jetons Pym, 3 PV.')
    // ses dégâts (menu, G) ne la défaussent pas ; un jeton retiré, ses PV ne dépassent plus ses dégâts : à la défausse
    E.addDamage(s, wasp, 2, L)
    expect(wasp).toMatchObject({ zone: 'table', damage: 2 })
    E.stepCounter(s, wasp, 'tokens', -1, L)
    expect(wasp.zone).toBe('playerDiscard')
    expect(s.log.at(-1).text).toBe('« La Guêpe » n\'a plus de PV : à la défausse.')
  })

  it('les PV d\'un allié comptent ses jetons Pym et ses cartes attachées : détachée, la carte qui lui en donnait le défausse', () => {
    const s = game()
    const card = (id, definitionId) => ({ id, definitionId, owner: 'player', zone: 'hand', side: 0, faceUp: true, exhausted: false, x: 0, y: 0, zIndex: 0, damage: 0, threat: 0, tokens: 0 })
    const antMan = card('test-ant-man', 'ant-11')
    const suit = card('test-suit', 'ant-18')
    s.cards.push(antMan, suit)
    onTable(s, antMan)
    E.addTokens(s, antMan, 1)
    E.attachCard(s, suit, antMan, L)
    expect(E.characterHitPoints(s, antMan)).toBe(3)
    E.addDamage(s, antMan, 2, L)
    E.detachCard(s, suit, L)
    expect(antMan.zone).toBe('playerDiscard')
  })

  it('les manigances : la menace, même à 0 ; une manigance annexe sans menace part à la défausse, pas la principale', () => {
    const s = game()
    const main = E.cardsInZone(s, 'table').find(c => E.definitionOf(c).type === 'main_scheme')
    expect(E.counterStepKindOf(s, main)).toBe('threat')
    s.counters[2].value = 1
    E.stepCounter(s, main, 'threat', -1, L)
    E.stepCounter(s, main, 'threat', -1, L)
    expect(main.zone).toBe('table')
    expect(s.counters[2].value).toBe(0)
    const side = onTable(s, findCard(s, d => d.type === 'side_scheme'))
    expect(E.counterStepKindOf(s, side)).toBe('threat')
    side.threat = 2
    E.stepCounter(s, side, 'threat', -1, L)
    expect(side.zone).toBe('table')
    E.stepCounter(s, side, 'threat', -1, L)
    expect(side.zone).toBe('encounterDiscard')
    expect(s.log.at(-1).text).toBe(`« ${E.cardName(side)} » n'a plus de menace : à la défausse.`)
  })

  it('une carte à Utilisations : ses jetons, défaussée sans jeton ; Entreprise Criminelle (environnement) reste', () => {
    const s = game({ hero: 'black_panther', deckList: PRECON_DECKS.black_panther })
    const team = onTable(s, findCard(s, d => d.name === 'Équipe Médicale'))
    expect(team.tokens).toBe(3)
    expect(E.counterStepKindOf(s, team)).toBe('tokens')
    for (let i = 0; i < 3; i++) E.stepCounter(s, team, 'tokens', -1, L)
    expect(team.zone).toBe('playerDiscard')
    expect(s.log.at(-1).text).toBe('« Équipe Médicale » n\'a plus de jeton : à la défausse.')
    const t = game({ scenario: 'risky_business', modulars: ['goblin_gimmicks'] })
    const enterprise = E.cardsInZone(t, 'table').find(c => E.definitionOf(c).type === 'environment')
    expect(E.counterStepKindOf(t, enterprise)).toBe('tokens')
    E.stepCounter(t, enterprise, 'tokens', -1, L)
    E.stepCounter(t, enterprise, 'tokens', -1, L)
    expect(enterprise).toMatchObject({ zone: 'table', tokens: 0 })
  })

  it('un sbire : ses dégâts, même sans dégât, défaussé à 0 PV ; l\'identité n\'en a pas (ses PV sont le grand compteur)', () => {
    const s = game()
    const minion = onTable(s, findCard(s, d => d.type === 'minion'))
    expect(E.counterStepKindOf(s, minion)).toBe('damage')
    for (let i = 0; i < E.definitionOf(minion).hitPoints; i++) E.stepCounter(s, minion, 'damage', 1, L)
    expect(minion.zone).toBe('encounterDiscard')
    expect(E.counterStepKindOf(s, E.identityCard(s))).toBeNull()
  })
})

describe('jetons d\'entrée en jeu', () => {
  const named = (s, name) => s.cards.find(c => c.zone !== 'table' && E.cardName(c) === name)

  it('les cartes qui entrent en jeu avec des jetons ont leur nombre et leur nom', () => {
    const tk = CARD_DEFINITIONS.filter(d => d.entryTokens)
    expect(tk.map(d => d.name)).toHaveLength(15)
    expect(tk.every(d => d.entryTokens > 0 && d.entryTokenName)).toBe(true)
    expect(DEFINITION_BY_CODE['01066']).toMatchObject({ name: 'Hawkeye', entryTokens: 4, entryTokenName: 'Flèche' })
    // l'allié prédateur Vermine (fan-made, Une saison de chasse) : « entre en jeu avec 3 jetons Rat »
    expect(DEFINITION_BY_ID['pdc-37']).toMatchObject({ name: 'Vermine', type: 'ally', entryTokens: 3, entryTokenName: 'Rat' })
  })

  it('Lance-toile joué : 3 jetons Toile ; quitte la table : tout est remis à zéro', () => {
    const s = game()
    const web = named(s, 'Lance-toile')
    E.moveCard(s, web, 'hand', {}, true)
    E.playToTable(s, L, web)
    expect(web.tokens).toBe(3)
    expect(s.log.at(-1).text).toBe('« Lance-toile » : main → table, avec 3 jetons Toile.')
    // used and exhausted, with a status card, then discarded: nothing left on it
    Object.assign(web, { tokens: 1, exhausted: true, damage: 2, stunned: true })
    E.moveCard(s, web, 'discard')
    expect(web).toMatchObject({ zone: 'playerDiscard', tokens: 0, exhausted: false, damage: 0, side: 0, faceUp: true })
    expect(web.stunned).toBeUndefined()
    // back into play: 3 again
    E.moveCard(s, web, 'table', { x: 200, y: 300 })
    expect(web.tokens).toBe(3)
  })

  it('joué face cachée puis retourné : ses jetons, une seule fois', () => {
    const s = game()
    const web = named(s, 'Lance-toile')
    E.moveCard(s, web, 'hand', {}, true)
    E.playToTable(s, L, web, true)
    expect(web.tokens).toBe(0)
    E.flipCard(s, web)
    expect(web.tokens).toBe(3)
    expect(s.log.at(-1).text).toBe('Retournée : « Lance-toile » (3 jetons Toile).')
    // turned face down and up again by mistake: its counters stay as they were
    web.tokens = 2
    E.flipCard(s, web)
    E.flipCard(s, web)
    expect(web.tokens).toBe(2)
    // face down on the table, taken back into the hand: face up there
    E.flipCard(s, web)
    E.moveCard(s, web, 'hand')
    expect(web).toMatchObject({ faceUp: true, tokens: 0 })
  })

  it('Mitrailleuse de Crossbones : révélée, reçue face cachée puis retournée, pas en boost', () => {
    const s = game({ hero: 'hawkeye', deckList: PRECON_DECKS.hawkeye, scenario: 'crossbones', modulars: ['hydra_assault', 'weapon_master', 'legions_of_hydra'] })
    const gun = s.cards.find(c => E.definitionOf(c).id === 'rrs-064')
    E.moveCard(s, gun, 'deck', {}, true) // on top of the encounter deck
    expect(E.revealEncounterCard(s, L)).toBe(gun)
    expect(gun.tokens).toBe(2)
    expect(s.log.at(-1).text).toContain('« Mitrailleuse de Crossbones » (')
    expect(s.log.at(-1).text).toContain(', 2 jetons Munition).')
    // dealt to you face down, then revealed
    E.moveCard(s, gun, 'deck', {}, true)
    E.dealEncounterCardToPlayer(s, L)
    expect(gun).toMatchObject({ faceUp: false, tokens: 0, dealtToPlayer: true })
    E.flipCard(s, gun)
    expect(gun.tokens).toBe(2)
    expect(gun.dealtToPlayer).toBeUndefined()
    expect(s.log.at(-1).text).toBe('Retournée : « Mitrailleuse de Crossbones » (2 jetons Munition).')
    // a boost turned face up is only looked at
    E.moveCard(s, gun, 'deck', {}, true)
    E.dealBoostCard(s, L)
    E.flipCard(s, gun)
    expect(gun.tokens).toBe(0)
  })
})

describe('règles spéciales (rules.js)', () => {
  const msgs = s => s.log.map(e => e.text)

  it('une entrée par héros et par scénario, des cartes qui existent, du bon type', () => {
    expect(Object.keys(HERO_RULES).sort()).toEqual(HEROES.map(h => h.id).sort())
    expect(Object.keys(SCENARIO_RULES).sort()).toEqual(SCENARIOS.map(v => v.id).sort())
    const missing = []
    const known = (id, t) => { if (!DEFINITION_BY_ID[id] || (t && DEFINITION_BY_ID[id].type !== t)) missing.push(`${id}${t ? ` (${t})` : ''}`) }
    for (const r of [...Object.values(HERO_RULES), ...Object.values(IMPORTED_HERO_RULES)]) {
      if (r.setupCard?.id) known(r.setupCard.id)
      if (r.setupCard?.trait && !CARD_DEFINITIONS.some(d => d.type === r.setupCard.type && d.traits?.includes(r.setupCard.trait))) missing.push(r.setupCard.trait)
    }
    for (const r of Object.values(SCENARIO_RULES)) {
      for (const step of r.setupSteps ?? []) if (step.cardId) known(step.cardId)
      for (const [id, rule] of Object.entries(r.damageCards ?? {})) {
        known(id, 'attachment')
        for (const other of rule.discards ?? []) known(other)
      }
      if (r.returnsToVillain) known(r.returnsToVillain, 'attachment')
      if (r.woundCard) known(r.woundCard.cardId, 'support')
      for (const id of Object.keys(r.schemeWounds ?? {})) known(id, 'main_scheme')
      for (const g of r.setAside ?? []) known(g)
      if (r.kang) known(r.kang.empireCardId, 'side_scheme')
      for (const id of Object.keys(r.mainSchemes ?? {})) known(id, 'main_scheme')
      for (const [id, st] of Object.entries(r.villainStages ?? {})) {
        known(id, 'villain')
        if (st.revealCardId) known(st.revealCardId)
      }
      for (const id of Object.keys(r.villainHitPointsFromSchemes ?? {})) known(id, 'side_scheme')
      for (const set of r.crew ?? []) if (!CARD_DEFINITIONS.some(d => d.type === 'villain' && d.set === set)) missing.push(set)
      for (const set of [...(r.extraSets ?? []), ...(r.expertSet ? [r.expertSet] : []), ...(r.scenarioDeck ? [r.scenarioDeck.set] : [])]) {
        if (!CARD_DEFINITIONS.some(d => d.set === set)) missing.push(set)
      }
    }
    known(SHADOW_OF_THE_PAST_ID, 'treachery')
    // les cartes qui commencent en jeu : par leur code MarvelCDB ; connues de la table pour ses héros
    // startsInPlay : des codes, ou {code | codes, faceDown?, tokens?, tokenName?}
    const startingCodes = r => (r.startsInPlay ?? []).flatMap(entry => (typeof entry === 'string' ? [entry] : entry.codes ?? [entry.code]))
    for (const r of Object.values(HERO_RULES)) for (const code of startingCodes(r)) if (!DEFINITION_BY_CODE[code]) missing.push(code)
    expect(missing).toEqual([])
    // les héros lus sur MarvelCDB ne sont pas ceux de la table ; leurs cartes, connues après l'import, ont un code valide
    expect(Object.keys(IMPORTED_HERO_RULES).filter(id => HEROES.some(hero => hero.id === id))).toEqual([])
    for (const r of Object.values(IMPORTED_HERO_RULES)) {
      for (const code of [...startingCodes(r), ...(r.setupCard?.code ? [r.setupCard.code] : []), ...(r.searchesMinion ?? []).map(entry => entry.code)]) expect(code).toMatch(/^\d{5}[a-z]?$/)
    }
    // every text is a sentence of its own
    const texts = [...Object.values(HERO_RULES), ...Object.values(IMPORTED_HERO_RULES), ...Object.values(SCENARIO_RULES)]
      .flatMap(r => [...(r.automated ?? []), ...(r.byHand ?? [])])
    expect(texts.filter(t => !/^[A-ZÀ-Ý«].*\.$/.test(t))).toEqual([])
  })

  it('Vision (lu sur MarvelCDB) commence avec Intangible en jeu, face A, hors du paquet et de la main', () => {
    const imported = [
      { id: 'cdb-26001a', code: '26001a', name: 'Vision', type: 'hero', faction: 'hero', set: 'vision', quantity: 1, hitPoints: 11, handSize: 5, backName: 'Vision', backType: 'alter_ego', backHandSize: 6 },
      { id: 'cdb-26002', code: '26002', name: 'Intangible', type: 'upgrade', faction: 'hero', set: 'vision', quantity: 1, backName: 'Dense', backType: 'upgrade' }
    ]
    const s = game({ hero: 'vision', deckList: [['cdb-26001a', 1], ['cdb-26002', 1], ...PRECON_DECKS.spider_man.filter(([id]) => DEFINITION_BY_ID[id].faction !== 'hero')], importedDefinitions: imported })
    const intangible = s.cards.filter(c => c.definitionId === 'cdb-26002')
    expect(intangible).toHaveLength(1)
    expect(intangible[0]).toMatchObject({ zone: 'table', side: 0, faceUp: true })
    expect(E.cardName(intangible[0])).toBe('Intangible')
    // à côté de l'identité, dans la rangée du héros
    const identity = s.cards.find(c => c.isIdentity)
    expect(Math.abs(intangible[0].y - identity.y)).toBeLessThan(L.cardWidth)
    expect(E.cardsInZone(s, 'hand')).toHaveLength(6)
    expect(s.mulliganTaken).toBe(false)
    expect(logTexts(s).some(t => t.includes('« Intangible » en jeu (mise en place de Vision)'))).toBe(true)
    // un autre héros n'a rien en jeu au départ
    expect(E.cardsInZone(game(), 'table').filter(c => c.owner === 'player' && !c.isIdentity)).toEqual([])
    expect(E.startingCardsInPlay(game())).toEqual([])
    expect(E.startingCardsInPlay(s)).toEqual(intangible)
  })

  it('héros lus sur MarvelCDB : leurs cartes de mise en place commencent en jeu, sur la bonne face, avec leurs jetons', () => {
    const basics = PRECON_DECKS.spider_man.filter(([id]) => DEFINITION_BY_ID[id].faction !== 'hero')
    const identity = (set, code, name, backName) => ({ id: `cdb-${code}`, code, name, type: 'hero', faction: 'hero', set, quantity: 1, hitPoints: 11, handSize: 5, backName, backType: 'alter_ego', backHandSize: 6 })
    const upgrade = (code, name, quantity = 1, extra = {}) => ({ id: `cdb-${code}`, code, name, type: 'upgrade', faction: 'hero', set: 'test', quantity, ...extra })
    const heroGame = (heroCard, cards) => game({
      hero: heroCard.set, deckList: [[heroCard.id, 1], ...cards.map(c => [c.id, c.quantity]), ...basics], importedDefinitions: [heroCard, ...cards]
    })
    const inPlay = (s, id) => s.cards.filter(c => c.definitionId === id && c.zone === 'table')

    // Wolverine : ses Griffes, face visible
    const wolverine = heroGame(identity('wolverine', '35001a', 'Wolverine', 'Logan'), [upgrade('35002', 'Griffes de Wolverine')])
    expect(inPlay(wolverine, 'cdb-35002')).toMatchObject([{ faceUp: true, side: 0, tokens: 0 }])
    expect(logTexts(wolverine).some(t => t.includes('et « Griffes de Wolverine » en jeu (mise en place de Wolverine)'))).toBe(true)
    // Psylocke : ses 2 exemplaires, face Psi-Couteau
    const psylocke = heroGame(identity('psylocke', '41001a', 'Psylocke', 'Betsy Braddock'),
      [upgrade('41002a', 'Psi-Couteau', 2, { backName: 'Psi-Katana', backType: 'upgrade' })])
    expect(inPlay(psylocke, 'cdb-41002a')).toHaveLength(2)
    expect(inPlay(psylocke, 'cdb-41002a').every(c => c.faceUp && c.side === 0)).toBe(true)
    expect(E.cardsInZone(psylocke, 'hand')).toHaveLength(6)
    expect(logTexts(psylocke).some(t => t.includes('et 2 « Psi-Couteau » en jeu'))).toBe(true)
    // Phénix : la Force Phénix, face Contenue, avec 4 jetons Pouvoir
    const phoenix = heroGame(identity('phoenix', '34001a', 'Phénix', 'Jean Grey'),
      [upgrade('34002a', 'Force Phénix', 1, { backName: 'Force Phénix', backType: 'upgrade' })])
    expect(inPlay(phoenix, 'cdb-34002a')).toMatchObject([{ faceUp: true, side: 0, tokens: 4 }])
    expect(logTexts(phoenix).some(t => t.includes('et « Force Phénix » avec 4 jetons Pouvoir en jeu'))).toBe(true)
    // Spectrum : ses 3 formes d'énergie, face cachée ; « retourner » en révèle une
    const forms = [upgrade('21002', 'Gamma'), upgrade('21003', 'Photon'), upgrade('21004', 'Pulsar')]
    const spectrum = heroGame(identity('spectrum', '21001a', 'Spectrum', 'Monica Rambeau'), forms)
    const formsInPlay = E.startingCardsInPlay(spectrum)
    expect(formsInPlay.map(c => c.definitionId).sort()).toEqual(['cdb-21002', 'cdb-21003', 'cdb-21004'])
    expect(formsInPlay.every(c => !c.faceUp)).toBe(true)
    expect(logTexts(spectrum).some(t => t.includes('et « Gamma », « Photon » et « Pulsar » (face cachée) en jeu (mise en place de Spectrum)'))).toBe(true)
    // le joueur voit leur face dans l'aperçu au survol, tant qu'elles sont face cachée sur la table
    expect(formsInPlay.every(c => E.previewsFaceDownCard(spectrum, c))).toBe(true)
    E.flipCard(spectrum, formsInPlay[0])
    expect(formsInPlay[0].faceUp).toBe(true)
    expect(E.previewsFaceDownCard(spectrum, formsInPlay[0])).toBe(false)
    // les autres cartes face cachée, non : une carte Rencontre attribuée, les cartes d'un autre héros
    E.dealEncounterCardToPlayer(spectrum, L)
    expect(E.previewsFaceDownCard(spectrum, E.cardsInZone(spectrum, 'table').find(c => c.dealtToPlayer))).toBe(false)
    expect(inPlay(psylocke, 'cdb-41002a').some(c => E.previewsFaceDownCard(psylocke, c))).toBe(false)
    // la mise en place ne ferme pas le mulligan
    for (const s of [wolverine, psylocke, phoenix, spectrum]) expect(s.mulliganTaken).toBe(false)
  })

  it('héros lus sur MarvelCDB : les cartes que leur identité met de côté vont dans la pile « De côté » du joueur', () => {
    const basics = PRECON_DECKS.spider_man.filter(([id]) => DEFINITION_BY_ID[id].faction !== 'hero')
    const identity = (set, code, name, backName) => ({ id: `cdb-${code}`, code, name, type: 'hero', faction: 'hero', set, quantity: 1, hitPoints: 12, handSize: 5, backName, backType: 'alter_ego', backHandSize: 6 })
    const upgrade = (code, name, quantity = 1) => ({ id: `cdb-${code}`, code, name, type: 'upgrade', faction: 'hero', set: 'test', quantity })
    const aside = s => E.cardsInZone(s, 'heroSetAside')

    // Valkyrie : l'Aura de la Mort de son deck
    const valkyrieCards = [identity('valk', '25001a', 'Valkyrie', 'Brunnhilde'), upgrade('25002', 'Aura de la Mort')]
    const valkyrie = game({ hero: 'valk', deckList: [['cdb-25001a', 1], ['cdb-25002', 1], ...basics], importedDefinitions: valkyrieCards })
    expect(E.heroPilesOf(valkyrie)).toMatchObject([{ zone: 'heroSetAside', label: 'De côté', faceDown: false, playsTop: false }])
    expect(aside(valkyrie)).toMatchObject([{ definitionId: 'cdb-25002', faceUp: true, owner: 'player' }])
    expect(valkyrie.cards.filter(c => c.definitionId === 'cdb-25002')).toHaveLength(1)
    expect(E.cardsInZone(valkyrie, 'hand')).toHaveLength(6)
    expect(valkyrie.mulliganTaken).toBe(false)
    expect(logTexts(valkyrie).some(t => t.includes('et « Aura de la Mort » de côté (mise en place de Valkyrie)'))).toBe(true)
    // jouée (glissée sur la table), puis « Mettre de côté » : elle revient dans sa pile, pas dans « De côté » de la Rencontre
    const deathGlow = aside(valkyrie)[0]
    E.takeFromPile(valkyrie, L, deathGlow, 'heroSetAside')
    expect(deathGlow).toMatchObject({ zone: 'table', faceUp: true })
    E.moveCard(valkyrie, deathGlow, 'setAside')
    expect(deathGlow.zone).toBe('heroSetAside')
    // une autre carte mise de côté va toujours dans « De côté » de la Rencontre
    const other = E.cardsInZone(valkyrie, 'hand')[0]
    E.moveCard(valkyrie, other, 'setAside')
    expect(other.zone).toBe('setAside')

    // Malicia : Touché
    const rogueCards = [identity('rogue', '38001a', 'Malicia', 'Anna Marie'), upgrade('38002', 'Touché')]
    const rogue = game({ hero: 'rogue', deckList: [['cdb-38001a', 1], ['cdb-38002', 1], ...basics], importedDefinitions: rogueCards })
    expect(aside(rogue).map(c => c.definitionId)).toEqual(['cdb-38002'])

    // Iceberg : 6 Pris Dans la Glace, absents du deck, créés par la mise en place et gardés avec la partie
    const icemanCards = [identity('iceman', '46001a', 'Iceberg', 'Bobby Drake'), { ...upgrade('46002', 'Pris Dans la Glace', 6), set: 'iceman_frostbite' }]
    const iceman = game({ hero: 'iceman', deckList: [['cdb-46001a', 1], ...basics], importedDefinitions: icemanCards })
    expect(aside(iceman)).toHaveLength(6)
    expect(aside(iceman).every(c => c.definitionId === 'cdb-46002' && c.faceUp)).toBe(true)
    expect(E.cardsInZone(iceman, 'playerDeck').length + E.cardsInZone(iceman, 'hand').length).toBe(basics.reduce((n, [, q]) => n + q, 0))
    expect(iceman.setup.importedDefinitions.map(d => d.id)).toContain('cdb-46002')
    expect(logTexts(iceman).some(t => t.includes("et 6 « Pris Dans la Glace » de côté (mise en place d'Iceberg)"))).toBe(true)

    expect(E.ofName('Iceberg')).toBe("d'Iceberg")
    expect(E.ofName('Spider-Man')).toBe('de Spider-Man')
    // h muet d'Hercule, h aspiré de Hulk
    expect(E.ofName('Hercule')).toBe("d'Hercule")
    expect(E.ofName('Hulk')).toBe('de Hulk')
    // un héros sans cartes mises de côté n'a pas cette pile
    expect(E.heroPilesOf(game())).toEqual([])
    expect(aside(game())).toEqual([])
  })

  it('mot-clé Victoire : une carte du joueur qui quitte le jeu pour la défausse va dans sa pile Victoire', () => {
    const schemes = [
      { id: 'cdb-40018', code: '40018', name: 'Appeler des Renforts', type: 'side_scheme', faction: 'leadership', set: '', quantity: 1, startingThreat: 2, victory: 0, revision: 10 },
      // une fiche lue avant que l'import ne connaisse le mot-clé (révision 9) : reconnue par son code
      { id: 'cdb-40027', code: '40027', name: 'Construire un Soutien', type: 'side_scheme', faction: 'basic', set: '', quantity: 1, startingThreat: 2, revision: 9 }
    ]
    const s = game({ deckList: [...PRECON_DECKS.spider_man, ['cdb-40018', 1], ['cdb-40027', 1]], importedDefinitions: schemes })
    // la pile n'est là que pour un deck qui a de telles cartes
    expect(E.hasVictoryPile(s)).toBe(true)
    expect(E.hasVictoryPile(game())).toBe(false)
    const [backup, support] = ['cdb-40018', 'cdb-40027'].map(id => s.cards.find(c => c.definitionId === id))
    expect(E.hasVictory(backup) && E.hasVictory(support)).toBe(true)
    // jouée puis défaussée (Suppr, ou glissée sur la défausse) : dans la pile Victoire, face visible
    E.moveCard(s, backup, 'hand')
    E.playToTable(s, L, backup)
    expect(backup.zone).toBe('table')
    E.moveCard(s, backup, 'discard')
    expect(backup).toMatchObject({ zone: 'playerVictory', faceUp: true, threat: 0 })
    expect(s.log.at(-1).text).toBe('« Appeler des Renforts » : table → pile Victoire.')
    E.moveCard(s, support, 'table', { faceDown: true })
    E.moveCard(s, support, 'playerDiscard')
    expect(support).toMatchObject({ zone: 'playerVictory', faceUp: true })
    // remise ailleurs depuis la pile, puis défaussée de la main (pour payer) : dans la défausse
    E.moveCard(s, support, 'hand')
    E.moveCard(s, support, 'discard')
    expect(support.zone).toBe('playerDiscard')
    // une autre carte du joueur, une carte Rencontre : leur défausse
    const other = E.cardsInZone(s, 'hand')[0]
    E.moveCard(s, other, 'table')
    E.moveCard(s, other, 'discard')
    expect(other.zone).toBe('playerDiscard')
    // vide, la pile reste là tant que le deck a de telles cartes ; sans elles, elle reste là si elle a des cartes
    const plain = game()
    E.moveCard(plain, E.cardsInZone(plain, 'hand')[0], 'playerVictory')
    expect(E.hasVictoryPile(plain)).toBe(true)
  })

  it('New Recruits dans le deck : ses 4 alliés Nouveau, liés à elle, commencent de côté, quel que soit le héros', () => {
    const basics = PRECON_DECKS.spider_man.filter(([id]) => DEFINITION_BY_ID[id].faction !== 'hero')
    const ally = (code, name) => ({ id: `cdb-${code}`, code, name, type: 'ally', faction: 'basic', set: '', quantity: 1 })
    const NEW_ALLIES = ['cdb-49033', 'cdb-49034', 'cdb-49035', 'cdb-49036']
    const linkedCards = [
      { id: 'cdb-49020', code: '49020', name: 'New Recruits', type: 'side_scheme', faction: 'leadership', set: '', quantity: 1 },
      ally('49033', 'Surge'), ally('49034', 'Anole'), ally('49035', 'Bling!'), ally('49036', 'Indra')
    ]
    const names = (s, zone) => E.cardsInZone(s, zone).map(c => E.cardName(c)).sort()

    // Spider-Man, sans pile à lui : une pile « De côté », face visible, dans l'ordre
    const spidey = game({ deckList: [...PRECON_DECKS.spider_man, ['cdb-49020', 1]], importedDefinitions: linkedCards })
    expect(E.heroPilesOf(spidey)).toMatchObject([{ zone: 'heroSetAside', label: 'De côté', isDeck: false, shuffled: false, faceDown: false }])
    expect(names(spidey, 'heroSetAside')).toEqual(['Anole', 'Bling!', 'Indra', 'Surge'])
    expect(E.cardsInZone(spidey, 'heroSetAside').every(c => c.faceUp && c.owner === 'player')).toBe(true)
    // ni dans le paquet ni dans la main ; New Recruits, elle, est dans le deck
    expect(spidey.cards.filter(c => NEW_ALLIES.includes(c.definitionId))).toHaveLength(4)
    expect(spidey.cards.filter(c => c.definitionId === 'cdb-49020').map(c => c.zone)).toEqual([expect.stringMatching(/^(playerDeck|hand)$/)])
    expect(spidey.setup.importedDefinitions.map(d => d.id)).toEqual(expect.arrayContaining(NEW_ALLIES))
    expect(logTexts(spidey).some(t => t.includes('« Surge », « Anole », « Bling! » et « Indra » de côté'))).toBe(true)
    // un allié pris dans la pile, puis « Mettre de côté » (X) : il y revient
    const surge = E.cardsInZone(spidey, 'heroSetAside').find(c => E.cardName(c) === 'Surge')
    E.takeFromPile(spidey, L, surge, 'heroSetAside')
    expect(surge.zone).toBe('table')
    E.moveCard(spidey, surge, 'setAside')
    expect(surge.zone).toBe('heroSetAside')
    // sans New Recruits, rien de côté
    expect(E.heroPilesOf(game())).toEqual([])

    // Malicia : avec Touché, dans sa pile « De côté »
    const identity = (set, code, name, backName) => ({ id: `cdb-${code}`, code, name, type: 'hero', faction: 'hero', set, quantity: 1, hitPoints: 12, handSize: 5, backName, backType: 'alter_ego', backHandSize: 6 })
    const rogueCards = [identity('rogue', '38001a', 'Malicia', 'Anna Marie'), { id: 'cdb-38002', code: '38002', name: 'Touché', type: 'upgrade', faction: 'hero', set: 'test', quantity: 1 }]
    const rogue = game({ hero: 'rogue', deckList: [['cdb-38001a', 1], ['cdb-38002', 1], ['cdb-49020', 1], ...basics], importedDefinitions: [...rogueCards, ...linkedCards] })
    expect(E.heroPilesOf(rogue).map(pile => pile.label)).toEqual(['De côté'])
    expect(names(rogue, 'heroSetAside')).toEqual(['Anole', 'Bling!', 'Indra', 'Surge', 'Touché'])

    // Tornade : son deck Climat garde sa place, les alliés forment une pile de plus
    const weather = (code, name) => ({ id: `cdb-${code}`, code, name, type: 'support', faction: 'hero', set: 'storm_weather_deck', quantity: 1 })
    const stormCards = [identity('storm', '36001a', 'Tornade', 'Ororo Munroe'), weather('36002', 'Ciel Dégagé'), weather('36003', 'Ouragan'), weather('36004', 'Orage'), weather('36005', 'Blizzard')]
    const storm = game({ hero: 'storm', deckList: [['cdb-36001a', 1], ['cdb-49020', 1], ...basics], importedDefinitions: [...stormCards, ...linkedCards] })
    expect(E.heroPilesOf(storm).map(({ zone, label }) => ({ zone, label }))).toEqual([{ zone: 'heroSetAside', label: 'Climat' }, { zone: 'heroSetAside2', label: 'De côté' }])
    expect(names(storm, 'heroSetAside')).toEqual(['Blizzard', 'Ciel Dégagé', 'Orage', 'Ouragan'])
    expect(names(storm, 'heroSetAside2')).toEqual(['Anole', 'Bling!', 'Indra', 'Surge'])
  })

  it('cartes liées : celles des 5 cartes de joueur de MarvelCDB ; les traîtrises de Double-Cross, de côté, sont des cartes Rencontre', () => {
    // les cartes de joueur qui amènent des cartes liées (docs/cartes-liees.md), une seule fois chacune
    expect(Object.keys(LINKED_CARDS).sort()).toEqual(['43021', '49020', '51017', '53023', '63034'])
    expect(linkedCardCodes(['63034', '63034', '01001'])).toEqual(['63035', '63036', '63037'])
    const treachery = (code, name) => ({ id: `cdb-${code}`, code, name, type: 'treachery', faction: 'justice', set: '', quantity: 1 })
    const doubleCross = [
      { id: 'cdb-63034', code: '63034', name: 'Double-Cross', type: 'side_scheme', faction: 'justice', set: '', quantity: 1, victory: 0 },
      treachery('63035', 'Backstab'), treachery('63036', 'Misdirect'), treachery('63037', 'Sabotage')
    ]
    const s = game({ deckList: [...PRECON_DECKS.spider_man, ['cdb-63034', 1]], importedDefinitions: doubleCross })
    const aside = E.cardsInZone(s, 'heroSetAside')
    expect(aside.map(c => E.cardName(c)).sort()).toEqual(['Backstab', 'Misdirect', 'Sabotage'])
    expect(aside.every(c => c.owner === 'encounter' && c.faceUp)).toBe(true)
    // glissée sur le paquet Rencontre : dessus, face cachée ; révélée puis défaussée : dans la défausse Rencontre
    const [backstab] = aside
    E.moveCard(s, backstab, 'encounterDeck')
    expect(backstab).toMatchObject({ zone: 'encounterDeck', faceUp: false })
    expect(E.cardsInZone(s, 'encounterDeck').at(-1)).toBe(backstab)
    E.moveCard(s, backstab, 'table')
    E.moveCard(s, backstab, 'discard')
    expect(backstab.zone).toBe('encounterDiscard')
    // « Mettre de côté » (X) : elle retourne dans la pile
    E.moveCard(s, backstab, 'setAside')
    expect(backstab.zone).toBe('heroSetAside')
    // les autres cartes liées restent des cartes du joueur (les Spécialistes d'Entraînement Spécialisé)
    const upgrade = (code, name) => ({ id: `cdb-${code}`, code, name, type: 'upgrade', faction: 'basic', set: '', quantity: 1 })
    const training = [
      { id: 'cdb-43021', code: '43021', name: 'Entraînement Spécialisé', type: 'side_scheme', faction: 'basic', set: '', quantity: 1, victory: 0 },
      upgrade('43034', 'Spécialiste du Combat'), upgrade('43035', 'Spécialiste de la Défense'),
      upgrade('43036', 'Spécialiste de la Première Ligne'), upgrade('43037', 'Spécialiste de la Surveillance')
    ]
    const x = game({ deckList: [...PRECON_DECKS.spider_man, ['cdb-43021', 1]], importedDefinitions: training })
    expect(E.cardsInZone(x, 'heroSetAside')).toHaveLength(4)
    expect(E.cardsInZone(x, 'heroSetAside').every(c => c.owner === 'player')).toBe(true)

    // Hercule, qui a déjà deux piles (Travaux, Dons) : ses cartes liées en forment une troisième
    const basics = PRECON_DECKS.spider_man.filter(([id]) => DEFINITION_BY_ID[id].faction !== 'hero')
    const heroCard = (code, name, type, set) => ({ id: `cdb-${code}`, code, name, type, faction: 'hero', set, quantity: 1 })
    const herculesCards = [
      { id: 'cdb-59001a', code: '59001a', name: 'Hercule', type: 'hero', faction: 'hero', set: 'hercules', quantity: 1, hitPoints: 12, handSize: 5, backName: 'Hercule', backType: 'alter_ego', backHandSize: 6 },
      heroCard('59002', 'Vaincre l\'Hydre', 'attachment', 'hercules_labor_deck'), heroCard('59003', 'Incarner le Pathos', 'attachment', 'hercules_labor_deck'),
      heroCard('59004', 'Protéger l\'Humanité', 'obligation', 'hercules_labor_deck'),
      heroCard('59005', 'Peau du Lion de Némée', 'upgrade', 'hercules_gift_deck'), heroCard('59006', 'Bouclier de Persée', 'upgrade', 'hercules_gift_deck'),
      heroCard('59007', 'Épée de Pélée', 'upgrade', 'hercules_gift_deck')
    ]
    const hercules = game({ hero: 'hercules', deckList: [['cdb-59001a', 1], ['cdb-43021', 1], ...basics], importedDefinitions: [...herculesCards, ...training] })
    expect(E.heroPilesOf(hercules).map(({ zone, label }) => ({ zone, label }))).toEqual([
      { zone: 'heroSetAside', label: 'Travaux' }, { zone: 'heroSetAside2', label: 'Dons' }, { zone: 'heroSetAside3', label: 'De côté' }
    ])
    expect(E.cardsInZone(hercules, 'heroSetAside3').map(c => E.cardName(c)).sort()).toEqual([
      'Spécialiste de la Défense', 'Spécialiste de la Première Ligne', 'Spécialiste de la Surveillance', 'Spécialiste du Combat'
    ])
    // posée sur la table, puis « Mettre de côté » (X) : elle y revient
    const specialist = E.cardsInZone(hercules, 'heroSetAside3')[0]
    E.takeFromPile(hercules, L, specialist, 'heroSetAside3')
    E.moveCard(hercules, specialist, 'setAside')
    expect(specialist.zone).toBe('heroSetAside3')
  })

  it('Double-Cross vaincue : ses traîtrises, de côté, sont mélangées dans les 10 cartes du dessus du paquet Rencontre, une fois', () => {
    const treachery = (code, name) => ({ id: `cdb-${code}`, code, name, type: 'treachery', faction: 'justice', set: '', quantity: 1 })
    const doubleCross = [
      { id: 'cdb-63034', code: '63034', name: 'Double-Cross', type: 'side_scheme', faction: 'justice', set: '', quantity: 1, startingThreat: 3, victory: 0 },
      treachery('63035', 'Backstab'), treachery('63036', 'Misdirect'), treachery('63037', 'Sabotage')
    ]
    const s = game({ deckList: [...PRECON_DECKS.spider_man, ['cdb-63034', 2]], importedDefinitions: doubleCross })
    const treacheries = () => s.cards.filter(c => ['cdb-63035', 'cdb-63036', 'cdb-63037'].includes(c.definitionId))
    const [first, second] = s.cards.filter(c => c.definitionId === 'cdb-63034')
    const deckBefore = E.cardsInZone(s, 'encounterDeck')
    expect(deckBefore.length).toBeGreaterThan(10)
    const bottom = deckBefore.slice(0, -10).map(c => c.id)
    // en jeu, puis déjouée et défaussée (Suppr) : dans la pile Victoire, et les 3 traîtrises dans le paquet Rencontre
    E.moveCard(s, first, 'table')
    E.moveCard(s, first, 'discard')
    expect(first.zone).toBe('playerVictory')
    expect(treacheries().every(c => c.zone === 'encounterDeck' && !c.faceUp)).toBe(true)
    const deck = E.cardsInZone(s, 'encounterDeck')
    expect(deck).toHaveLength(deckBefore.length + 3)
    // parmi les 13 du dessus : le reste du paquet n'a pas bougé
    expect(deck.slice(0, -13).map(c => c.id)).toEqual(bottom)
    expect(deck.slice(-13).filter(c => treacheries().includes(c))).toHaveLength(3)
    expect(logTexts(s).at(-1)).toBe('« Double-Cross » vaincue : « Backstab », « Misdirect » et « Sabotage », mises de côté, sont mélangées dans les 10 cartes du dessus du paquet Rencontre.')
    // révélées, elles se défaussent dans la défausse Rencontre ; remises de côté (X), elles retournent dans la pile
    for (const c of treacheries()) E.moveCard(s, c, 'setAside')
    expect(treacheries().every(c => c.zone === 'heroSetAside')).toBe(true)
    // le second exemplaire vaincu : une Double-Cross est déjà dans la pile Victoire, rien n'est mélangé
    E.moveCard(s, second, 'table')
    E.moveCard(s, second, 'discard')
    expect(second.zone).toBe('playerVictory')
    expect(treacheries().every(c => c.zone === 'heroSetAside')).toBe(true)
    expect(logTexts(s).at(-1)).toBe('« Double-Cross » vaincue : un autre exemplaire est déjà dans la pile Victoire, ses cartes liées restent de côté.')
    // un paquet Rencontre de moins de 10 cartes : mélangées dans tout le paquet
    const t = game({ deckList: [...PRECON_DECKS.spider_man, ['cdb-63034', 1]], importedDefinitions: doubleCross })
    for (const c of E.cardsInZone(t, 'encounterDeck').slice(4)) E.moveCard(t, c, 'discard', {}, true)
    const scheme = t.cards.find(c => c.definitionId === 'cdb-63034')
    E.moveCard(t, scheme, 'table')
    E.moveCard(t, scheme, 'discard')
    expect(E.cardsInZone(t, 'encounterDeck')).toHaveLength(7)
    expect(logTexts(t).at(-1)).toContain('sont mélangées dans tout le paquet Rencontre (4 cartes avant elles).')
  })

  describe('cartes qui font regarder les cartes du dessus du paquet Rencontre (rules.js PLAYER_CARD_ACTIONS, engine/encounterTop.js)', () => {
    /** Une carte de joueur lue sur MarvelCDB, reconnue par son code. */
    const playerCard = (code, name, type, extra = {}) => ({ id: `cdb-${code}`, code, name, type, faction: 'basic', set: '', quantity: 1, ...extra })
    /** Une partie avec cette carte, jouée de la main sur la table. */
    function withPlayed(definition) {
      const s = game({ deckList: [...PRECON_DECKS.spider_man, [definition.id, 1]], importedDefinitions: [definition] })
      const source = s.cards.find(c => c.definitionId === definition.id)
      if (source.zone !== 'hand') E.moveCard(s, source, 'hand', {}, true)
      E.playToTable(s, L, source)
      expect(source.zone).toBe('table')
      return { s, source }
    }
    const deckIds = s => E.cardsInZone(s, 'encounterDeck').map(c => c.id)
    const typeOf = c => E.definitionOf(c).type
    /** Pose sur le paquet Rencontre la première carte de ce type qui y est (pour l'avoir parmi les cartes regardées). */
    const putOnTop = (s, type) => {
      const card = E.cardsInZone(s, 'encounterDeck').find(c => typeOf(c) === type)
      E.moveToTop(s, card)
      return card
    }

    it('les cartes de la table, par leur code MarvelCDB, quel que soit le héros', () => {
      expect(Object.keys(PLAYER_CARD_ACTIONS).sort()).toEqual(['03011', '06020', '18011', '22008', '33014', '40004', '48021', '51016', '52021', '53017', '63023'])
      expect(playerCardActionOf({ code: '63023' }).encounterTop).toEqual({ count: 8, pick: 'onTop', rest: 'shuffle', afterwards: 'discard' })
      expect(playerCardActionOf({ code: '03011' }).encounterTop.count).toBe(3)
      expect(playerCardActionOf(DEFINITION_BY_CODE['01088'])).toBeNull()
      expect(playerCardActionOf({})).toBeNull()
      expect(E.encounterTopRuleOf(null)).toBeNull()
    })

    it('Chasser les Ombres : la carte choisie parmi les 8 du dessus est posée sur le paquet, mélangé ; elle est défaussée', () => {
      const { s, source } = withPlayed(playerCard('63023', 'Chasser les Ombres', 'event'))
      const deckBefore = E.cardsInZone(s, 'encounterDeck')
      expect(deckBefore.length).toBeGreaterThan(8)
      // les 8 du dessus, du dessus (la dernière carte de la pile) vers le dessous
      expect(E.encounterTopCount(s, source)).toBe(8)
      const top = E.encounterTopCards(s, 8)
      expect(top).toEqual(deckBefore.slice(-8).reverse())
      // il faut en choisir une, parmi les 8
      expect(E.resolveEncounterTop(s, source, {})).toBeNull()
      expect(E.resolveEncounterTop(s, source, { chosenId: deckBefore[0].id })).toBeNull()
      expect(deckIds(s)).toEqual(deckBefore.map(c => c.id))
      // la 6e choisie : le paquet est mélangé (les mêmes cartes, dans un autre ordre), puis elle est posée dessus, face cachée
      const chosen = top[5]
      expect(E.resolveEncounterTop(s, source, { chosenId: chosen.id })).toEqual({ looked: top, chosen })
      const deckAfter = E.cardsInZone(s, 'encounterDeck')
      expect(deckAfter.at(-1)).toBe(chosen)
      expect(chosen.faceUp).toBe(false)
      expect(deckAfter.map(c => c.id).sort()).toEqual(deckBefore.map(c => c.id).sort())
      const others = cards => cards.filter(c => c !== chosen).map(c => c.id)
      expect(others(deckAfter)).not.toEqual(others(deckBefore))
      // la carte jouée, son effet résolu, est défaussée
      expect(source.zone).toBe('playerDiscard')
      expect(logTexts(s).at(-1)).toBe(`« Chasser les Ombres » : « ${E.cardName(chosen)} », choisie parmi les 8 cartes du dessus du paquet Rencontre, est posée sur le paquet, mélangé ; la carte jouée est défaussée.`)
      // un paquet de moins de 8 cartes : toutes ; une seule carte : elle y reste (la carte jouée, déjà défaussée, ne bouge pas)
      for (const c of E.cardsInZone(s, 'encounterDeck').slice(3)) E.moveCard(s, c, 'discard', {}, true)
      expect(E.encounterTopCards(s, 8)).toHaveLength(3)
      for (const c of E.cardsInZone(s, 'encounterDeck').slice(1)) E.moveCard(s, c, 'discard', {}, true)
      const [last] = E.encounterTopCards(s, 8)
      expect(E.resolveEncounterTop(s, source, { chosenId: last.id }).chosen).toBe(last)
      expect(logTexts(s).at(-1)).toBe(`« Chasser les Ombres » : « ${E.cardName(last)} », seule carte du paquet Rencontre, y reste.`)
      expect(source.zone).toBe('playerDiscard')
      // un paquet vide : aucune carte à regarder
      E.moveCard(s, last, 'discard', {}, true)
      expect(E.encounterTopCards(s, 8)).toEqual([])
      expect(E.encounterTopCards(s, 0)).toEqual([])
      expect(E.resolveEncounterTop(s, source, {})).not.toBeNull()
      expect(logTexts(s).at(-1)).toBe('« Chasser les Ombres » : le paquet Rencontre est vide, aucune carte à regarder.')
    })

    it('Heimdall : 1 des 3 cartes du dessus défaussée, les autres remises dans l’ordre choisi ; il reste en jeu', () => {
      const { s, source } = withPlayed(playerCard('06020', 'Heimdall', 'ally'))
      const top = E.encounterTopCards(s, 3)
      const before = deckIds(s)
      // il faut en défausser une ; l'ordre donné reprend exactement les deux autres
      expect(E.resolveEncounterTop(s, source, { top: [top[0].id, top[2].id] })).toBeNull()
      expect(E.resolveEncounterTop(s, source, { chosenId: top[1].id, top: [top[2].id] })).toBeNull()
      expect(E.resolveEncounterTop(s, source, { chosenId: top[1].id, top: [top[2].id, top[2].id] })).toBeNull()
      expect(E.resolveEncounterTop(s, source, { chosenId: top[1].id, top: [top[2].id, top[1].id] })).toBeNull()
      expect(deckIds(s)).toEqual(before)
      expect(E.resolveEncounterTop(s, source, { chosenId: top[1].id, top: [top[2].id, top[0].id] })).not.toBeNull()
      expect(top[1].zone).toBe('encounterDiscard')
      expect(E.encounterTopCards(s, 2)).toEqual([top[2], top[0]])
      expect(source.zone).toBe('table')
      expect(logTexts(s).at(-1)).toBe(`« Heimdall » : parmi les 3 cartes du dessus du paquet Rencontre, « ${E.cardName(top[1])} » est défaussée, les 2 autres sont remises sur le paquet dans l'ordre choisi.`)
    })

    it('Blindfold : 1 des 5 cartes du dessus défaussée, les autres restent dans le même ordre', () => {
      const { s, source } = withPlayed(playerCard('33014', 'Blindfold', 'ally'))
      const top = E.encounterTopCards(s, 5)
      expect(E.resolveEncounterTop(s, source, { chosenId: top[2].id, top: [top[4].id, top[3].id, top[1].id, top[0].id] })).not.toBeNull()
      expect(top[2].zone).toBe('encounterDiscard')
      // l'ordre donné ne compte pas : elles restent comme elles étaient
      expect(E.encounterTopCards(s, 4)).toEqual([top[0], top[1], top[3], top[4]])
      expect(logTexts(s).at(-1)).toBe(`« Blindfold » : parmi les 5 cartes du dessus du paquet Rencontre, « ${E.cardName(top[2])} » est défaussée, les 4 autres restent sur le paquet dans le même ordre.`)
    })

    it('Précognition : X = les manigances annexes de la pile Victoire ; vous pouvez en défausser une ; elle est défaussée', () => {
      const precognition = playerCard('40004', 'Précognition', 'event', { faction: 'hero', set: 'cable' })
      const empty = withPlayed(precognition)
      expect(E.encounterTopCount(empty.s, empty.source)).toBe(0)
      expect(E.resolveEncounterTop(empty.s, empty.source, {})).not.toBeNull()
      expect(empty.source.zone).toBe('playerDiscard')
      expect(logTexts(empty.s).at(-1)).toBe('« Précognition » : aucune manigance annexe dans la pile Victoire (X = 0), aucune carte à regarder ; la carte jouée est défaussée.')
      // deux manigances annexes dans la pile Victoire Rencontre : X = 2
      const { s, source } = withPlayed(precognition)
      const schemes = E.cardsInZone(s, 'encounterDeck').filter(c => typeOf(c) === 'side_scheme').slice(0, 2)
      expect(schemes).toHaveLength(2)
      for (const c of schemes) E.moveCard(s, c, 'encounterVictory', {}, true)
      expect(E.sideSchemesInVictory(s)).toBe(2)
      expect(E.encounterTopCount(s, source)).toBe(2)
      const top = E.encounterTopCards(s, 2)
      // aucune défaussée, l'ordre inversé
      expect(E.resolveEncounterTop(s, source, { top: [top[1].id, top[0].id] })).not.toBeNull()
      expect(E.encounterTopCards(s, 2)).toEqual([top[1], top[0]])
      expect(source.zone).toBe('playerDiscard')
      expect(logTexts(s).at(-1)).toBe("« Précognition » : les 2 cartes du dessus du paquet Rencontre regardées, aucune défaussée, les 2 autres sont remises sur le paquet dans l'ordre choisi ; la carte jouée est défaussée.")
    })

    it('Madame Web : X se donne (au moins 1) ; vous pouvez en défausser une, les autres dans l’ordre choisi', () => {
      const { s, source } = withPlayed(playerCard('52021', 'Madame Web', 'ally'))
      expect(E.encounterTopCount(s, source)).toBe(1)
      expect(E.encounterTopCount(s, source, 0)).toBe(1)
      expect(E.encounterTopCount(s, source, 3)).toBe(3)
      const top = E.encounterTopCards(s, 3)
      expect(E.resolveEncounterTop(s, source, { count: 3, chosenId: top[0].id, top: [top[2].id, top[1].id] })).not.toBeNull()
      expect(top[0].zone).toBe('encounterDiscard')
      expect(E.encounterTopCards(s, 2)).toEqual([top[2], top[1]])
      expect(source.zone).toBe('table')
    })

    it('Le Faucon : les 3 cartes du dessus regardées, le journal compte les traîtrises ; rien ne bouge', () => {
      const { s, source } = withPlayed(playerCard('03011', 'Le Faucon', 'ally', { faction: 'leadership' }))
      putOnTop(s, 'treachery')
      const before = deckIds(s)
      const top = E.encounterTopCards(s, 3)
      const treacheries = top.filter(c => typeOf(c) === 'treachery').length
      expect(treacheries).toBeGreaterThan(0)
      // rien à choisir
      expect(E.resolveEncounterTop(s, source, { chosenId: top[0].id })).toBeNull()
      expect(E.resolveEncounterTop(s, source, {})).not.toBeNull()
      expect(deckIds(s)).toEqual(before)
      const counted = treacheries > 1 ? `${treacheries} traîtrises, retirez 1 menace d'une manigance pour chacune` : "1 traîtrise, retirez 1 menace d'une manigance"
      expect(logTexts(s).at(-1)).toBe(`« Le Faucon » : les 3 cartes du dessus du paquet Rencontre regardées : ${counted}.`)
    })

    it('Angela : un sbire des 10 du dessus entre en jeu engagé avec vous, paquet mélangé ; sans sbire, Angela est défaussée', () => {
      const angela = playerCard('18011', 'Angela', 'ally', { faction: 'aggression' })
      expect(E.encounterTopRuleOf({ definitionId: 'cdb-18011' })).toBeNull() // une fiche inconnue
      const { s, source } = withPlayed(angela)
      expect(E.encounterTopRuleOf(source).forced).toBe(true)
      const minion = putOnTop(s, 'minion')
      const top = E.encounterTopCards(s, 10)
      const other = top.find(c => typeOf(c) !== 'minion')
      // un sbire, et pas une autre carte ; il en faut un quand il y en a
      expect(E.canPickFromEncounterTop(s, E.encounterTopRuleOf(source), other)).toBe(false)
      expect(E.resolveEncounterTop(s, source, { chosenId: other.id })).toBeNull()
      expect(E.resolveEncounterTop(s, source, {})).toBeNull()
      const before = deckIds(s).filter(id => id !== minion.id)
      expect(E.resolveEncounterTop(s, source, { chosenId: minion.id }, L)).not.toBeNull()
      expect(minion.zone).toBe('table')
      expect(minion.faceUp).toBe(true)
      expect(deckIds(s).sort()).toEqual([...before].sort())
      expect(deckIds(s)).not.toEqual(before)
      expect(source.zone).toBe('table')
      expect(logTexts(s).at(-1)).toMatch(new RegExp(`^« Angela » : « ${E.cardName(minion)} » \\(sbire\\), trouvé parmi les 10 cartes du dessus du paquet Rencontre, entre en jeu engagé avec vous.* ; paquet Rencontre mélangé\\.$`))
      // aucun sbire parmi les 10 du dessus : Angela est défaussée
      const none = withPlayed(angela)
      for (const c of E.cardsInZone(none.s, 'encounterDeck').filter(c => typeOf(c) === 'minion')) E.moveCard(none.s, c, 'discard', {}, true)
      expect(E.resolveEncounterTop(none.s, none.source, {})).not.toBeNull()
      expect(none.source.zone).toBe('playerDiscard')
      expect(logTexts(none.s).at(-1)).toBe('« Angela » : aucun sbire parmi les 10 cartes du dessus du paquet Rencontre ; paquet Rencontre mélangé ; « Angela » est défaussée.')
    })

    it('Hugin & Munin : un sbire des 10 du dessus entre en jeu ; le journal rappelle de redresser vos personnages ; sans sbire, ils restent', () => {
      const hugin = playerCard('53017', 'Hugin & Munin', 'ally', { faction: 'leadership' })
      const { s, source } = withPlayed(hugin)
      const minion = putOnTop(s, 'minion')
      expect(E.resolveEncounterTop(s, source, { chosenId: minion.id }, L)).not.toBeNull()
      expect(minion.zone).toBe('table')
      expect(logTexts(s).at(-1)).toContain(' : redressez 1 personnage que vous contrôlez par icône (étoile et boost) de son champ de boost ; paquet Rencontre mélangé.')
      const none = withPlayed(hugin)
      for (const c of E.cardsInZone(none.s, 'encounterDeck').filter(c => typeOf(c) === 'minion')) E.moveCard(none.s, c, 'discard', {}, true)
      expect(E.resolveEncounterTop(none.s, none.source, {})).not.toBeNull()
      expect(none.source.zone).toBe('table')
    })

    it('Gambit : la carte choisie parmi les 3 du dessus est glissée sous lui, face visible, sans entrer en jeu ; elle part avec lui', () => {
      const { s, source } = withPlayed(playerCard('48021', 'Gambit', 'ally'))
      const scheme = putOnTop(s, 'side_scheme')
      const top = E.encounterTopCards(s, 3)
      expect(top[0]).toBe(scheme)
      expect(E.resolveEncounterTop(s, source, {})).toBeNull()
      expect(E.resolveEncounterTop(s, source, { chosenId: scheme.id }, L)).not.toBeNull()
      expect(scheme.zone).toBe('table')
      expect(scheme.faceUp).toBe(true)
      expect(scheme.attachedToId).toBe(source.id)
      expect(scheme.threat || 0).toBe(0) // une manigance glissée sous Gambit ne prend pas sa menace de départ
      expect(E.attachmentsOf(s, source)).toEqual([scheme])
      // elle dépasse par le bas de Gambit, sans décalage à gauche : seul son champ de boost se voit
      expect(scheme.tucked).toBe(true)
      expect(scheme.x).toBe(source.x)
      expect(scheme.y).toBeGreaterThan(source.y)
      expect(E.encounterTopCards(s, 2)).toEqual([top[1], top[2]])
      expect(logTexts(s).at(-1)).toBe(`« Gambit » : « ${E.cardName(scheme)} », choisie parmi les 3 cartes du dessus du paquet Rencontre, est glissée sous « Gambit », seul son champ de boost visible, les 2 autres restent sur le paquet dans le même ordre.`)
      // Gambit quitte le jeu : la carte glissée sous lui va dans la défausse Rencontre
      E.moveCard(s, source, 'discard', {}, true)
      expect(scheme.zone).toBe('encounterDiscard')
      expect(scheme.tucked).toBeUndefined()
    })

    it('Going Undercover vaincue : 1 des 5 du dessus (pas du set du méchant) dans la pile Victoire, les autres dessus ou dessous ; elle va dans la pile Victoire', () => {
      const undercover = playerCard('51016', 'Going Undercover', 'side_scheme', { faction: 'justice', startingThreat: 4, victory: 0 })
      const { s, source } = withPlayed(undercover)
      const rule = E.encounterTopRuleOf(source)
      expect(rule.whenDefeated).toBe(true)
      // une carte du set du méchant (propre au scénario) ne se choisit pas
      const villainSetCard = s.cards.find(c => c.owner === 'encounter' && E.definitionOf(c).set === s.setup.scenario)
      expect(E.canPickFromEncounterTop(s, rule, villainSetCard)).toBe(false)
      const top = E.encounterTopCards(s, 5)
      const chosen = top.find(c => E.canPickFromEncounterTop(s, rule, c))
      const rest = top.filter(c => c !== chosen)
      // une sur le paquet, trois dessous : la dernière tout au fond
      expect(E.resolveEncounterTop(s, source, { chosenId: chosen.id, top: [rest[0].id], bottom: [rest[1].id, rest[2].id, rest[3].id] })).not.toBeNull()
      expect(chosen.zone).toBe('encounterVictory')
      const deck = E.cardsInZone(s, 'encounterDeck')
      expect(deck.at(-1)).toBe(rest[0])
      expect(deck.slice(0, 3)).toEqual([rest[3], rest[2], rest[1]])
      expect(source.zone).toBe('playerVictory')
      expect(logTexts(s).at(-1)).toBe(`« Going Undercover » : parmi les 5 cartes du dessus du paquet Rencontre, « ${E.cardName(chosen)} » va dans la pile Victoire Rencontre, 1 carte remise sur le paquet et 3 dessous, dans l'ordre choisi ; « Going Undercover » va dans votre pile Victoire.`)
    })
  })

  it('Tornade (lue sur MarvelCDB) : son deck Climat est sa pile du bandeau ; après le mulligan, elle choisit le soutien qui entre en jeu', () => {
    const basics = PRECON_DECKS.spider_man.filter(([id]) => DEFINITION_BY_ID[id].faction !== 'hero')
    const weather = (code, name) => ({ id: `cdb-${code}`, code, name, type: 'support', faction: 'hero', set: 'storm_weather_deck', quantity: 1 })
    const stormCards = [
      { id: 'cdb-36001a', code: '36001a', name: 'Tornade', type: 'hero', faction: 'hero', set: 'storm', quantity: 1, hitPoints: 10, handSize: 5, backName: 'Ororo Munroe', backType: 'alter_ego', backHandSize: 6 },
      weather('36002', 'Ciel Dégagé'), weather('36003', 'Ouragan'), weather('36004', 'Orage'), weather('36005', 'Blizzard')
    ]
    // le deck Climat n'est pas dans la liste du deck : la mise en place crée ses 4 soutiens
    const storm = game({ hero: 'storm', deckList: [['cdb-36001a', 1], ...basics], importedDefinitions: stormCards })
    expect(E.heroPilesOf(storm).map(pile => pile.label)).toEqual(['Climat'])
    // un deck à part, mélangé à la mise en place comme tous les autres (sans `shuffled` dans rules.js)
    expect(E.heroPilesOf(storm)[0]).toMatchObject({ isDeck: true, shuffled: true })
    expect(logTexts(storm).some(t => t.includes("et le deck Climat mélangé (4 cartes) (mise en place de Tornade)"))).toBe(true)
    const deck = E.cardsInZone(storm, 'heroSetAside')
    expect(deck.map(c => E.cardName(c)).sort()).toEqual(['Blizzard', 'Ciel Dégagé', 'Orage', 'Ouragan'])
    expect(E.identitySetupOf(storm)).toMatchObject({ alterEgoName: 'Ororo Munroe', label: 'un soutien Climat', fromText: 'du deck Climat', intoPlay: true, shufflesDeck: false })
    const deckOrder = E.cardsInZone(storm, 'playerDeck').map(c => c.id)
    E.mulligan(storm, L, [])
    expect(storm.identitySetupChoice).toBe(true)
    expect(E.identitySetupOf(storm).candidates).toHaveLength(4)
    const thunderstorm = deck.find(c => E.cardName(c) === 'Orage')
    expect(E.chooseIdentitySetupCard(storm, L, thunderstorm.id)).toBe(thunderstorm)
    expect(thunderstorm).toMatchObject({ zone: 'table', faceUp: true, side: 0, threat: 0 })
    // à côté de l'identité, dans la rangée du héros ; le paquet n'a pas été fouillé, ni mélangé
    expect(Math.abs(thunderstorm.y - E.identityCard(storm).y)).toBeLessThan(L.cardWidth)
    expect(E.cardsInZone(storm, 'playerDeck').map(c => c.id)).toEqual(deckOrder)
    expect(E.cardsInZone(storm, 'heroSetAside')).toHaveLength(3)
    expect(logTexts(storm).at(-1)).toBe("Mise en place d'Ororo Munroe : « Orage » entre en jeu.")
    // Contrôle Climatique : un autre soutien en jeu, l'ancien rangé dans la pile (X)
    E.takeFromPile(storm, L, E.cardsInZone(storm, 'heroSetAside').find(c => E.cardName(c) === 'Blizzard'), 'heroSetAside')
    E.moveCard(storm, thunderstorm, 'setAside')
    expect(E.cardsInZone(storm, 'heroSetAside').map(c => E.cardName(c)).sort()).toEqual(['Ciel Dégagé', 'Orage', 'Ouragan'])
  })

  it('Hercule et Daredevil (lus sur MarvelCDB) : leurs decks à part sont leurs piles du bandeau ; un clic joue la carte du dessus', () => {
    const basics = PRECON_DECKS.spider_man.filter(([id]) => DEFINITION_BY_ID[id].faction !== 'hero')
    const identity = (set, code, name, backName) => ({ id: `cdb-${code}`, code, name, type: 'hero', faction: 'hero', set, quantity: 1, hitPoints: 12, handSize: 5, backName, backType: 'alter_ego', backHandSize: 6 })
    const card = (code, name, type, set) => ({ id: `cdb-${code}`, code, name, type, faction: 'hero', set, quantity: 1 })

    // Hercule : Travaux et Dons, 3 cartes chacun, mélangés, face cachée
    const herculesCards = [
      identity('hercules', '59001a', 'Hercule', 'Hercule'),
      card('59002', 'Vaincre l\'Hydre', 'attachment', 'hercules_labor_deck'), card('59003', 'Incarner le Pathos', 'attachment', 'hercules_labor_deck'),
      card('59004', 'Protéger l\'Humanité', 'obligation', 'hercules_labor_deck'),
      card('59005', 'Peau du Lion de Némée', 'upgrade', 'hercules_gift_deck'), card('59006', 'Bouclier de Persée', 'upgrade', 'hercules_gift_deck'),
      card('59007', 'Épée de Pélée', 'upgrade', 'hercules_gift_deck')
    ]
    const hercules = game({ hero: 'hercules', deckList: [['cdb-59001a', 1], ...basics], importedDefinitions: herculesCards })
    expect(E.heroPilesOf(hercules).map(({ zone, label, faceDown, playsTop }) => ({ zone, label, faceDown, playsTop }))).toEqual([
      { zone: 'heroSetAside', label: 'Travaux', faceDown: true, playsTop: true },
      { zone: 'heroSetAside2', label: 'Dons', faceDown: true, playsTop: true }
    ])
    const labors = E.cardsInZone(hercules, 'heroSetAside')
    const gifts = E.cardsInZone(hercules, 'heroSetAside2')
    expect(labors.map(c => c.definitionId).sort()).toEqual(['cdb-59002', 'cdb-59003', 'cdb-59004'])
    expect(gifts.map(c => c.definitionId).sort()).toEqual(['cdb-59005', 'cdb-59006', 'cdb-59007'])
    expect([...labors, ...gifts].every(c => !c.faceUp && c.owner === 'player')).toBe(true)
    // l'obligation des Travaux n'est pas une obligation du paquet Rencontre
    expect(E.cardsInZone(hercules, 'encounterDeck').some(c => c.definitionId === 'cdb-59004')).toBe(false)
    expect(logTexts(hercules).some(t => t.includes("et le deck Travaux mélangé (3 cartes), le deck Dons mélangé (3 cartes) (mise en place d'Hercule)"))).toBe(true)
    // Nouveaux Travaux d'Hercule : la carte du dessus est révélée, face visible, à côté de l'identité
    const topLabor = labors.at(-1)
    expect(E.playTopOfHeroPile(hercules, L, 'heroSetAside')).toBe(topLabor)
    expect(topLabor).toMatchObject({ zone: 'table', faceUp: true })
    expect(logTexts(hercules).at(-1)).toBe(`« ${E.cardName(topLabor)} » : deck Travaux → table.`)
    expect(E.cardsInZone(hercules, 'heroSetAside')).toHaveLength(2)
    // « Mettre de côté » la range dans son deck, face cachée
    E.moveCard(hercules, topLabor, 'setAside')
    expect(topLabor).toMatchObject({ zone: 'heroSetAside', faceUp: false })

    // Daredevil : Sens, 5 cartes, mélangé, face visible ; une amélioration Sens qui quitte le jeu retourne dessous
    const daredevilCards = [identity('daredevil', '60001a', 'Daredevil', 'Matt Murdock'),
      ...['60002', '60003', '60004', '60005', '60006'].map((code, index) => card(code, `Sens ${index + 1}`, 'upgrade', 'daredevil_sense_deck'))]
    const daredevil = game({ hero: 'daredevil', deckList: [['cdb-60001a', 1], ...basics], importedDefinitions: daredevilCards })
    const senses = E.cardsInZone(daredevil, 'heroSetAside')
    expect(senses).toHaveLength(5)
    expect(senses.every(c => c.faceUp)).toBe(true)
    expect(E.heroPilesOf(daredevil)).toMatchObject([{ label: 'Sens', faceDown: false, shuffled: true, playsTop: true, returnsUnder: true }])
    const played = E.playTopOfHeroPile(daredevil, L, 'heroSetAside')
    expect(played).toMatchObject({ zone: 'table', faceUp: true })
    E.moveCard(daredevil, played, 'discard')
    expect(played.zone).toBe('heroSetAside')
    expect(E.cardsInZone(daredevil, 'heroSetAside')[0]).toBe(played)
    expect(logTexts(daredevil).at(-1)).toBe(`« ${E.cardName(played)} » : table → sous le deck Sens.`)
    // glissée sur le deck Sens (le pointeur la déplace dans sa zone) : dessous aussi, comme toute carte qu'on y glisse
    const dragged = E.playTopOfHeroPile(daredevil, L, 'heroSetAside')
    E.moveCard(daredevil, dragged, 'heroSetAside')
    expect(E.cardsInZone(daredevil, 'heroSetAside')[0]).toBe(dragged)
    const fromHand = E.cardsInZone(daredevil, 'hand')[0]
    E.moveCard(daredevil, fromHand, 'heroSetAside')
    expect(E.cardsInZone(daredevil, 'heroSetAside')[0]).toBe(fromHand)
    E.moveCard(daredevil, fromHand, 'hand', {}, true)
    // de la main aussi : elle quitte le jeu, elle retourne dessous ; mais prise du deck en main, non
    const second = E.playTopOfHeroPile(daredevil, L, 'heroSetAside')
    E.moveCard(daredevil, second, 'hand')
    expect(E.cardsInZone(daredevil, 'heroSetAside')[0]).toBe(second)
    // une pile qui ne joue pas sa carte du dessus (Valkyrie) ne fait rien au clic du moteur
    expect(E.playTopOfHeroPile(game(), L, 'heroSetAside')).toBeNull()
    // le deck Sens est mélangé à chaque mise en place : son ordre change d'une partie à l'autre
    const orders = new Set()
    for (let seed = 1; seed <= 12; seed++) {
      E.setRandomSource(seeded(seed))
      const again = game({ hero: 'daredevil', deckList: [['cdb-60001a', 1], ...basics], importedDefinitions: daredevilCards })
      orders.add(E.cardsInZone(again, 'heroSetAside').map(c => c.definitionId).join())
    }
    expect(orders.size).toBeGreaterThan(6)
  })

  it('Ironheart (lue sur MarvelCDB) : ses versions 2 et 3 attendent dans sa pile ; Level Up! remplace l\'identité par la suivante', () => {
    const basics = PRECON_DECKS.spider_man.filter(([id]) => DEFINITION_BY_ID[id].faction !== 'hero')
    const version = (code, handSize) => ({ id: `cdb-${code}`, code, name: 'Ironheart', type: 'hero', faction: 'hero', set: 'ironheart', quantity: 1, hitPoints: 10, handSize, backName: 'Riri Williams', backType: 'alter_ego', backHandSize: 6 })
    // les versions 2 et 3 connues avant la version 1 : la partie prend quand même l'identité du deck
    const ironheartCards = [version('29002a', 5), version('29003a', 6), version('29001a', 4)]
    const ironheart = game({ hero: 'ironheart', deckList: [['cdb-29001a', 1], ...basics], importedDefinitions: ironheartCards })
    const v1 = E.identityCard(ironheart)
    expect(v1.definitionId).toBe('cdb-29001a')
    // une pile et non un deck : ses versions gardent leur ordre
    expect(E.heroPilesOf(ironheart)).toMatchObject([{ label: 'Versions', isDeck: false, shuffled: false }])
    expect(logTexts(ironheart).some(t => t.includes("et la pile Versions (2 cartes) (mise en place d'Ironheart)"))).toBe(true)
    expect(E.zoneLabel(ironheart, 'heroSetAside')).toBe('pile Versions')
    expect(E.cardsInZone(ironheart, 'heroSetAside').map(c => c.definitionId).sort()).toEqual(['cdb-29002a', 'cdb-29003a'])
    expect(E.nextIdentityVersion(ironheart)).toMatchObject({ version: 2, card: { definitionId: 'cdb-29002a' } })
    // en héros, inclinée, avec des jetons de progrès et Tenace : la version 2 prend sa place, redressée
    E.flipCard(ironheart, v1)
    v1.exhausted = true
    v1.tokens = 2
    v1.tough = true
    const { x, y } = v1
    const v2 = E.levelUpIdentity(ironheart)
    expect(v2).toMatchObject({ definitionId: 'cdb-29002a', zone: 'table', isIdentity: true, side: 0, exhausted: false, tokens: 2, tough: true, x, y })
    expect(E.identityCard(ironheart)).toBe(v2)
    expect(v1.zone).toBe('outOfGame')
    expect(v1.isIdentity).toBeUndefined()
    expect(E.handSize(ironheart)).toBe(5)
    expect(logTexts(ironheart).at(-1)).toBe('Level Up! : la version 2 remplace la version 1, sur sa face héros (Ironheart (héros)), redressée.')
    // puis la version 3, et plus rien après
    expect(E.nextIdentityVersion(ironheart)).toMatchObject({ version: 3 })
    expect(E.levelUpIdentity(ironheart).definitionId).toBe('cdb-29003a')
    expect(E.handSize(ironheart)).toBe(6)
    expect(E.nextIdentityVersion(ironheart)).toBeNull()
    expect(E.levelUpIdentity(ironheart)).toBeNull()
    expect(E.cardsInZone(ironheart, 'heroSetAside')).toEqual([])
    // un héros sans versions n'en a pas
    expect(E.nextIdentityVersion(game())).toBeNull()
  })

  it('Deadpool (lu sur MarvelCDB) : sous forme de héros, tombé à 0 PV, il n\'est pas battu ; en alter ego, si', () => {
    const basics = PRECON_DECKS.spider_man.filter(([id]) => DEFINITION_BY_ID[id].faction !== 'hero')
    const deadpoolCards = [{ id: 'cdb-44001a', code: '44001a', name: 'Deadpool', type: 'hero', faction: 'hero', set: 'deadpool', quantity: 1, hitPoints: 14, handSize: 5, backName: 'Wade Wilson', backType: 'alter_ego', backHandSize: 6 }]
    const deadpool = game({ hero: 'deadpool', deckList: [['cdb-44001a', 1], ...basics], importedDefinitions: deadpoolCards })
    const identity = E.identityCard(deadpool)
    E.flipCard(deadpool, identity)
    expect(E.isAlterEgo(identity)).toBe(false)
    // tombé à 0 PV en héros : 1 PV, alter ego, 1 pion Accélération ; la fenêtre l'explique
    const result = E.addDamage(deadpool, identity, 20)
    expect(result).toEqual({ kind: 'heroRegenerates', fromCardId: identity.id, text: 'Deadpool n\'est pas mort !', accelerationTokens: 1 })
    expect(deadpool.counters[0].value).toBe(1)
    expect(E.isAlterEgo(identity)).toBe(true)
    expect(deadpool.accelerationTokens).toBe(1)
    expect(logTexts(deadpool).at(-1)).toBe('Deadpool tombe à 0 PV mais n\'est pas battu (Le Dégénéré qui Régénère) : 1 PV, alter ego (Wade Wilson), pion Accélération 1 sur la manigance principale.')
    // en alter ego, il est battu comme un autre héros
    expect(E.addDamage(deadpool, identity, 1)).toMatchObject({ kind: 'heroDefeat' })
    // un autre héros, sous forme de héros, est battu
    const other = game()
    E.flipCard(other, E.identityCard(other))
    expect(E.addDamage(other, E.identityCard(other), 99)).toMatchObject({ kind: 'heroDefeat' })
    expect(other.accelerationTokens).toBe(0)
  })

  it('Magik et Faucon (lus sur MarvelCDB) : sous forme de héros, la carte du dessus de leur pioche se montre', () => {
    const basics = PRECON_DECKS.spider_man.filter(([id]) => DEFINITION_BY_ID[id].faction !== 'hero')
    const identity = (set, code, name, backName) => ({ id: `cdb-${code}`, code, name, type: 'hero', faction: 'hero', set, quantity: 1, hitPoints: 10, handSize: 5, backName, backType: 'alter_ego', backHandSize: 6 })
    // Magik : son paquet, sous forme de héros seulement ; l'état de la carte ne change pas
    const magik = game({ hero: 'magik', deckList: [['cdb-45030a', 1], ...basics], importedDefinitions: [identity('magik', '45030a', 'Magik', 'Illyana Rasputin')] })
    expect(E.showsTopCardOf(magik, 'playerDeck')).toBe(false)
    E.flipCard(magik, E.identityCard(magik))
    expect(E.showsTopCardOf(magik, 'playerDeck')).toBe(true)
    expect(E.showsTopCardOf(magik, 'encounterDeck')).toBe(false)
    expect(E.cardsInZone(magik, 'playerDeck').at(-1).faceUp).toBe(false)
    // Faucon : le paquet Rencontre, sous forme de héros, pendant la phase du joueur
    const falcon = game({ hero: 'falcon', deckList: [['cdb-53001a', 1], ...basics], importedDefinitions: [identity('falcon', '53001a', 'Faucon', 'Sam Wilson')] })
    E.flipCard(falcon, E.identityCard(falcon))
    expect(E.showsTopCardOf(falcon, 'encounterDeck')).toBe(true)
    expect(E.showsTopCardOf(falcon, 'playerDeck')).toBe(false)
    E.mulligan(falcon, L, [])
    E.startVillainPhase(falcon, L)
    expect(E.showsTopCardOf(falcon, 'encounterDeck')).toBe(false)
    // un autre héros ne montre rien
    const other = game()
    E.flipCard(other, E.identityCard(other))
    expect(E.showsTopCardOf(other, 'playerDeck')).toBe(false)
  })

  it('Klaw : Réseau de Défense révélée à la mise en place ; Ultron : Drones d\'Ultron en jeu', () => {
    const klaw = game({ scenario: 'klaw', modulars: ['masters_of_evil'] })
    const net = E.cardsInZone(klaw, 'table').find(c => E.cardName(c) === 'Réseau de Défense')
    // 2 menaces de départ, plus 1 par héros (son « Une fois révélée »)
    expect(net.threat).toBe(3)
    expect(msgs(klaw).at(-1)).toContain('« Réseau de Défense » avec 3 menaces en jeu')
    expect(E.cardsInZone(klaw, 'encounterDeck').some(c => E.cardName(c) === 'Réseau de Défense')).toBe(false)
    const ultron = game({ scenario: 'ultron', modulars: ['under_attack'] })
    expect(E.cardsInZone(ultron, 'table').some(c => E.cardName(c) === 'Drones d\'Ultron')).toBe(true)
    expect(msgs(ultron).at(-1)).toContain('« Drones d\'Ultron » en jeu')
  })

  const villainOn = s => E.cardsInZone(s, 'table').find(c => E.definitionOf(c).type === 'villain')
  const named = (s, n, zone = 'table') => E.cardsInZone(s, zone).filter(c => E.cardName(c) === n)

  it('Rhino II révélé : Casser et Emporter cherchée (paquet ou défausse) et révélée', () => {
    const s = game()
    E.defeatVillain(s, villainOn(s), L)
    const [side] = named(s, 'Casser et Emporter')
    // 2 menaces de départ, plus 1 par héros (son « Une fois révélée »)
    expect(side).toMatchObject({ faceUp: true, threat: 3 })
    expect(named(s, 'Casser et Emporter', 'encounterDeck')).toHaveLength(0)
    expect(msgs(s).at(-1)).toBe('« Rhino » II, une fois révélé : « Casser et Emporter » révélée (Manigance annexe, 3 menaces), paquet Rencontre mélangé.')
    // from the encounter discard pile; nowhere to be found
    const t = game()
    const [card] = named(t, 'Casser et Emporter', 'encounterDeck')
    E.moveCard(t, card, 'discard', {}, true)
    E.defeatVillain(t, villainOn(t), L)
    expect(card.zone).toBe('table')
    const u = game()
    E.moveCard(u, named(u, 'Casser et Emporter', 'encounterDeck')[0], 'outOfGame', {}, true)
    E.defeatVillain(u, villainOn(u), L)
    expect(msgs(u).at(-1)).toBe('« Rhino » II, une fois révélé : « Casser et Emporter » n\'est ni dans le paquet Rencontre ni dans sa défausse.')
  })

  it('expert : Rhino II commence la partie et révèle Casser et Emporter dès la mise en place', () => {
    const s = game({ expert: true })
    expect(E.definitionOf(villainOn(s)).stage).toBe('II')
    const [side] = named(s, 'Casser et Emporter')
    expect(side).toMatchObject({ faceUp: true, threat: 3 })
    expect([...named(s, 'Casser et Emporter', 'encounterDeck'), ...named(s, 'Casser et Emporter', 'encounterDiscard')]).toHaveLength(0)
    const texts = msgs(s)
    const revealIndex = texts.indexOf('« Rhino » II, une fois révélé : « Casser et Emporter » révélée (Manigance annexe, 3 menaces), paquet Rencontre mélangé.')
    // après le résumé et les paquets, avant ce qui reste à faire
    expect(revealIndex).toBe(2)
    expect(texts[1]).toMatch(/^Paquet : /)
    // en standard, Rhino I n'a pas d'« Une fois révélé » : rien de plus
    expect(named(game(), 'Casser et Emporter')).toHaveLength(0)
  })

  it("l'« Une fois révélé » de l'étape suivante est rendu pour la fenêtre du méchant", () => {
    const s = game()
    const result = E.defeatVillain(s, villainOn(s), L)
    expect(result).toMatchObject({ kind: 'stage', hitPoints: 15, note: '« Rhino » II, une fois révélé : « Casser et Emporter » révélée (Manigance annexe, 3 menaces), paquet Rencontre mélangé.' })
    const t = game({ scenario: 'ultron', modulars: ['under_attack'] })
    expect(E.defeatVillain(t, villainOn(t), L).note).toBeUndefined() // Ultron II : rien à faire
  })

  it('Rhino III révélé : votre héros sonné, pas votre alter ego', () => {
    const s = game({ expert: true })
    E.setIdentityForm(s, E.identityCard(s), 0)
    E.defeatVillain(s, villainOn(s), L)
    expect(E.identityCard(s).stunned).toBe(true)
    expect(msgs(s).at(-1)).toBe('« Rhino » III, une fois révélé : Spider-Man reçoit une carte d\'état Sonné.')
    const t = game({ expert: true })
    E.defeatVillain(t, villainOn(t), L)
    expect(E.identityCard(t).stunned).toBeUndefined()
    expect(msgs(t).at(-1)).toContain('Peter Parker est en alter ego : aucun héros à sonner')
  })

  it('cartes Rencontre pour vous : Taskmaster II (1), Le Bouffon Vert II (2), devant votre identité', () => {
    const s = game({ scenario: 'taskmaster', modulars: ['weapon_master'] })
    E.defeatVillain(s, villainOn(s), L)
    expect(s.cards.filter(c => c.dealtToPlayer && !c.faceUp)).toHaveLength(1)
    expect(msgs(s).at(-1)).toBe('« Taskmaster » II, une fois révélé : vous recevez une carte Rencontre face cachée, posée devant votre identité.')
    const t = game({ scenario: 'mutagen_formula', modulars: ['goblin_gimmicks'] })
    E.defeatVillain(t, villainOn(t), L)
    expect(t.cards.filter(c => c.dealtToPlayer && !c.faceUp)).toHaveLength(2)
    expect(msgs(t).at(-1)).toContain('vous recevez 2 cartes Rencontre face cachée, posées devant votre identité')
  })

  it('Crossbones : la Mitrailleuse attachée avec ses jetons (II), la carte du dessus du deck Armes (III)', () => {
    const scenario = { hero: 'hawkeye', deckList: PRECON_DECKS.hawkeye, scenario: 'crossbones', modulars: ['hydra_assault', 'weapon_master', 'legions_of_hydra'] }
    const s = game(scenario)
    E.defeatVillain(s, villainOn(s), L)
    const [gun] = named(s, 'Mitrailleuse de Crossbones')
    expect(gun.tokens).toBe(2)
    expect(msgs(s).at(-1)).toContain('« Mitrailleuse de Crossbones » attachée au méchant (Attachement, 2 jetons Munition)')
    const t = game({ ...scenario, expert: true })
    const weapons = E.cardsInZone(t, 'scenarioDeck').length
    E.defeatVillain(t, villainOn(t), L)
    expect(E.cardsInZone(t, 'scenarioDeck')).toHaveLength(weapons - 1)
    expect(msgs(t).at(-2)).toBe('« Crossbones » III, une fois révélé : la carte du dessus du deck Armes Expérimentales est révélée.')
    expect(msgs(t).at(-1)).toMatch(/^Deck Armes Expérimentales : « .+ » révélée/)
  })

  it('L\'Homme Absorbant II : Pouvoir Super Absorbant révélé, ou une carte Rencontre s\'il est déjà en jeu', () => {
    const scenario = { scenario: 'absorbing_man', modulars: ['hydra_patrol'] }
    const s = game(scenario)
    E.defeatVillain(s, villainOn(s), L)
    expect(named(s, 'Pouvoir Super Absorbant')).toHaveLength(1)
    const t = game(scenario)
    E.moveCard(t, named(t, 'Pouvoir Super Absorbant', 'encounterDeck')[0], 'table', { x: 500, y: 30 }, true)
    E.defeatVillain(t, villainOn(t), L)
    expect(t.cards.filter(c => c.dealtToPlayer)).toHaveLength(1)
    expect(msgs(t).at(-1)).toBe('« L\'Homme Absorbant » II, une fois révélé : « Pouvoir Super Absorbant » est déjà en jeu, vous recevez une carte Rencontre face cachée, posée devant votre identité.')
  })

  it('une étape posée à la main depuis « De côté » fait aussi son « Une fois révélée » (Klaw II)', () => {
    const s = game({ scenario: 'klaw', modulars: ['masters_of_evil'] })
    const klaw2 = E.cardsInZone(s, 'setAside').find(c => E.definitionOf(c).type === 'villain')
    E.takeFromPile(s, L, klaw2, 'setAside')
    expect(named(s, 'Klaw "l\'Immortel"')).toHaveLength(1)
  })

  it('une étape retournée rappelle son « Une fois révélée » (Le Bouffon Vert)', () => {
    const osborn = game({ scenario: 'risky_business', modulars: ['goblin_gimmicks'] })
    const norman = E.cardsInZone(osborn, 'table').find(c => E.definitionOf(c).type === 'villain')
    E.flipCard(osborn, norman)
    expect(msgs(osborn).at(-1)).toBe('« Le Bouffon Vert » I, une fois révélé : infligez 3 dégâts indirects à chaque joueur sous forme de héros.')
  })

  it('Les Démolisseurs : le stade 1B rappelle la menace sur les manigances annexes et le jeton Actif', () => {
    const s = game({ scenario: 'wrecking_crew' })
    const scheme = E.cardsInZone(s, 'table').find(c => E.definitionOf(c).type === 'main_scheme')
    E.flipCard(s, scheme)
    E.startVillainPhase(s, L)
    expect(msgs(s).at(-1)).toContain('placez 1 menace sur chaque manigance annexe')
  })

  it('T\'Challa : après le mulligan, il choisit une amélioration Black Panther de son paquet, qui rejoint sa main', () => {
    const isBlackPantherUpgrade = c => E.definitionOf(c).type === 'upgrade' && !!E.definitionOf(c).traits?.includes('black panther')
    const panther = game({ hero: 'black_panther', deckList: PRECON_DECKS.black_panther })
    keepOutOfHand(panther, isBlackPantherUpgrade)
    expect(E.identitySetupOf(panther)).toMatchObject({ alterEgoName: 'T\'Challa', label: 'une amélioration Black Panther' })
    expect(E.identitySetupOf(panther).candidates).toHaveLength(4)
    E.mulligan(panther, L, E.cardsInZone(panther, 'hand').slice(0, 1).map(c => c.id))
    expect(msgs(panther).at(-1)).toMatch(/^Mulligan : 1 carte défaussée/)
    // several upgrades in the deck: the player chooses
    expect(panther.identitySetupChoice).toBe(true)
    const candidates = E.identitySetupOf(panther).candidates
    expect(candidates.length).toBeGreaterThan(1)
    expect(candidates.every(c => c.zone === 'playerDeck' && isBlackPantherUpgrade(c))).toBe(true)
    const handCount = E.cardsInZone(panther, 'hand').length
    expect(E.chooseIdentitySetupCard(panther, L, E.cardsInZone(panther, 'hand')[0].id)).toBeNull()
    const chosen = candidates[1]
    expect(E.chooseIdentitySetupCard(panther, L, chosen.id)).toBe(chosen)
    expect(chosen.zone).toBe('hand')
    expect(E.cardsInZone(panther, 'hand')).toHaveLength(handCount + 1)
    expect(panther.identitySetupChoice).toBeUndefined()
    expect(msgs(panther).at(-1)).toBe(`Mise en place de T'Challa : « ${E.cardName(chosen)} » rejoint votre main ; le paquet est mélangé.`)
    // only once
    expect(E.chooseIdentitySetupCard(panther, L, candidates[0].id)).toBeNull()
    // a single upgrade left in the deck: taken without asking
    const lone = game({ hero: 'black_panther', deckList: PRECON_DECKS.black_panther })
    const upgrades = lone.cards.filter(isBlackPantherUpgrade)
    for (const c of upgrades.slice(1)) E.moveCard(lone, c, 'outOfGame', {}, true)
    keepOutOfHand(lone, isBlackPantherUpgrade)
    E.mulligan(lone, L, [])
    expect(lone.identitySetupChoice).toBeUndefined()
    expect(upgrades[0].zone).toBe('hand')
  })

  it('Star-Lord et Colossus (lus sur MarvelCDB) : leur carte de mise en place rejoint la main après le mulligan', () => {
    const basics = PRECON_DECKS.spider_man.filter(([id]) => DEFINITION_BY_ID[id].faction !== 'hero')
    const starLordCards = [
      { id: 'cdb-17001a', code: '17001a', name: 'Star-Lord', type: 'hero', faction: 'hero', set: 'stld', quantity: 1, hitPoints: 10, handSize: 5, backName: 'Peter Quill', backType: 'alter_ego', backHandSize: 6 },
      { id: 'cdb-17007', code: '17007', name: 'Pistolet Élémentaire', type: 'upgrade', faction: 'hero', set: 'stld', quantity: 2 }
    ]
    const isGun = c => c.definitionId === 'cdb-17007'
    const starLord = game({ hero: 'stld', deckList: [['cdb-17001a', 1], ['cdb-17007', 2], ...basics], importedDefinitions: starLordCards })
    keepOutOfHand(starLord, isGun)
    E.mulligan(starLord, L, [])
    expect(E.cardsInZone(starLord, 'hand').filter(isGun)).toHaveLength(1)
    expect(E.cardsInZone(starLord, 'hand')).toHaveLength(7)
    expect(msgs(starLord).at(-1)).toBe('Mise en place de Peter Quill : « Pistolet Élémentaire » rejoint votre main ; le paquet est mélangé.')
    // the other copy, even if one was drawn; and from the discard pile too
    const drawn = game({ hero: 'stld', deckList: [['cdb-17001a', 1], ['cdb-17007', 2], ...basics], importedDefinitions: starLordCards })
    keepOutOfHand(drawn, isGun)
    const guns = drawn.cards.filter(isGun)
    E.moveCard(drawn, E.cardsInZone(drawn, 'hand')[0], 'playerDeck', {}, true)
    E.moveCard(drawn, guns[0], 'hand', {}, true)
    E.mulligan(drawn, L, [guns[0].id])
    expect(guns.filter(c => c.zone === 'hand')).toHaveLength(1)

    const colossusCards = [
      { id: 'cdb-32001a', code: '32001a', name: 'Colossus', type: 'hero', faction: 'hero', set: 'colossus', quantity: 1, hitPoints: 13, handSize: 5, backName: 'Piotr Rasputin', backType: 'alter_ego', backHandSize: 6 },
      { id: 'cdb-32006', code: '32006', name: 'Acier Organique', type: 'upgrade', faction: 'hero', set: 'colossus', quantity: 2 }
    ]
    const isSteel = c => c.definitionId === 'cdb-32006'
    const colossus = game({ hero: 'colossus', deckList: [['cdb-32001a', 1], ['cdb-32006', 2], ...basics], importedDefinitions: colossusCards })
    keepOutOfHand(colossus, isSteel)
    E.mulligan(colossus, L, [])
    expect(E.cardsInZone(colossus, 'hand').filter(isSteel)).toHaveLength(1)
    expect(msgs(colossus).at(-1)).toBe('Mise en place de Piotr Rasputin : « Acier Organique » rejoint votre main ; le paquet est mélangé.')
    // the deck only: both copies discarded at the mulligan stay in the discard pile
    const steelDiscarded = game({ hero: 'colossus', deckList: [['cdb-32001a', 1], ['cdb-32006', 2], ...basics], importedDefinitions: colossusCards })
    keepOutOfHand(steelDiscarded, isSteel)
    for (const steel of steelDiscarded.cards.filter(isSteel)) {
      E.moveCard(steelDiscarded, E.cardsInZone(steelDiscarded, 'hand')[0], 'playerDeck', {}, true)
      E.moveCard(steelDiscarded, steel, 'hand', {}, true)
    }
    E.mulligan(steelDiscarded, L, steelDiscarded.cards.filter(isSteel).map(c => c.id))
    expect(steelDiscarded.cards.filter(isSteel).every(c => c.zone === 'playerDiscard')).toBe(true)
    expect(E.cardsInZone(steelDiscarded, 'hand')).toHaveLength(6)
  })

  it('Cable (lu sur MarvelCDB) : après le mulligan, il choisit une manigance annexe de joueur, qui entre en jeu avec sa menace', () => {
    const basics = PRECON_DECKS.spider_man.filter(([id]) => DEFINITION_BY_ID[id].faction !== 'hero')
    const sideScheme = (code, name, faction, startingThreat) => ({ id: `cdb-${code}`, code, name, type: 'side_scheme', faction, set: '', quantity: 1, landscape: true, startingThreat })
    const cableCards = [
      { id: 'cdb-40001a', code: '40001a', name: 'Cable', type: 'hero', faction: 'hero', set: 'cable', quantity: 1, hitPoints: 13, handSize: 5, backName: 'Nathan Summers', backType: 'alter_ego', backHandSize: 6 },
      sideScheme('40006', 'Technovirus Purge', 'hero', 5),
      sideScheme('40019', 'Lock and Load', 'aggression', 2)
    ]
    const isPlayerScheme = c => E.definitionOf(c).type === 'side_scheme'
    const cableGame = () => game({ hero: 'cable', deckList: [['cdb-40001a', 1], ['cdb-40006', 1], ['cdb-40019', 1], ...basics], importedDefinitions: cableCards })
    const cable = cableGame()
    keepOutOfHand(cable, isPlayerScheme)
    expect(E.identitySetupOf(cable)).toMatchObject({ alterEgoName: 'Nathan Summers', label: 'une manigance annexe de joueur', fromDiscard: true, intoPlay: true })
    E.mulligan(cable, L, [])
    // deux manigances : le joueur choisit
    expect(cable.identitySetupChoice).toBe(true)
    const candidates = E.identitySetupOf(cable).candidates
    expect(candidates.map(c => c.definitionId).sort()).toEqual(['cdb-40006', 'cdb-40019'])
    const lockAndLoad = candidates.find(c => c.definitionId === 'cdb-40019')
    expect(E.chooseIdentitySetupCard(cable, L, lockAndLoad.id)).toBe(lockAndLoad)
    expect(lockAndLoad).toMatchObject({ zone: 'table', faceUp: true, side: 0, threat: 2 })
    expect(E.cardsInZone(cable, 'hand')).toHaveLength(6)
    expect(cable.identitySetupChoice).toBeUndefined()
    expect(logTexts(cable).at(-1)).toBe('Mise en place de Nathan Summers : « Lock and Load » entre en jeu avec 2 menaces ; le paquet est mélangé.')
    // une seule dans le paquet, l'autre défaussée au mulligan : la défausse compte aussi, le joueur choisit encore
    const discarded = cableGame()
    keepOutOfHand(discarded, isPlayerScheme)
    const purge = discarded.cards.find(c => c.definitionId === 'cdb-40006')
    E.moveCard(discarded, E.cardsInZone(discarded, 'hand')[0], 'playerDeck', {}, true)
    E.moveCard(discarded, purge, 'hand', {}, true)
    E.mulligan(discarded, L, [purge.id])
    expect(E.identitySetupOf(discarded).candidates).toContain(purge)
    expect(E.chooseIdentitySetupCard(discarded, L, purge.id)).toBe(purge)
    expect(purge).toMatchObject({ zone: 'table', threat: 5 })
    // une seule possible : elle entre en jeu sans question
    const lone = game({ hero: 'cable', deckList: [['cdb-40001a', 1], ['cdb-40019', 1], ...basics], importedDefinitions: cableCards })
    keepOutOfHand(lone, isPlayerScheme)
    E.mulligan(lone, L, [])
    expect(lone.identitySetupChoice).toBeUndefined()
    expect(lone.cards.find(c => c.definitionId === 'cdb-40019')).toMatchObject({ zone: 'table', threat: 2 })
  })

  it('Iron Man : +1 taille de main par amélioration Tech sur la table, sous forme de héros, 7 au plus', () => {
    // a few Tech upgrades of other packs, to reach the limit
    const extra = [['bw-07', 1], ['bw-09', 1], ['wsp-09', 1], ['wsp-10', 1], ['hlk-31', 1]]
    const s = game({ hero: 'iron_man', deckList: [...PRECON_DECKS.iron_man, ...extra] })
    const id = E.identityCard(s)
    const tech = s.cards.filter(c => !c.isIdentity && E.definitionOf(c).type === 'upgrade' && E.traitsOf(c).includes('tech'))
    expect(tech.length).toBeGreaterThanOrEqual(8)
    const play = n => tech.slice(0, n).forEach(c => E.moveCard(s, c, 'table', { x: 300, y: 300 }, true))
    expect(E.handSize(s)).toBe(6) // Tony Stark
    E.setIdentityForm(s, id, 0)
    expect(E.handSize(s)).toBe(1)
    play(3)
    expect(E.handSize(s)).toBe(4)
    E.cardsInZone(s, 'hand').forEach(c => E.moveCard(s, c, 'discard', {}, true))
    E.startVillainPhase(s, L)
    expect(E.cardsInZone(s, 'hand')).toHaveLength(4)
    expect(msgs(s).find(m => m.startsWith('Fin de la phase du héros'))).toBe('Fin de la phase du héros : +4 cartes (main de 4 en Iron Man : 1 + 3 améliorations Tech), vos cartes sont redressées.')
    // an upgrade face down or under a scheme does not count; 7 at most
    tech[0].faceUp = false
    expect(E.handSize(s)).toBe(3)
    tech[0].faceUp = true
    play(8)
    expect(E.handSize(s)).toBe(7)
    E.startHeroPhase(s, L)
    E.startVillainPhase(s, L)
    expect(msgs(s).filter(m => m.startsWith('Fin de la phase du héros')).at(-1)).toContain('(main de 7 en Iron Man : 1 + 8 améliorations Tech, 7 au plus)')
    // Tony Stark again: his own hand size
    E.setIdentityForm(s, id, 1)
    expect(E.handSize(s)).toBe(6)
  })

  it('les améliorations joueur ont leurs traits (Tech : 24 cartes)', () => {
    expect(CARD_DEFINITIONS.filter(d => d.type === 'upgrade' && d.faction !== 'encounter' && d.traits?.includes('tech')).map(d => d.name)).toHaveLength(24)
    expect(DEFINITION_BY_CODE['01008']).toMatchObject({ name: 'Lance-toile', traits: ['objet', 'tech'] })
  })
})

describe('Ténacité', () => {
  it('les cartes de la boîte de base qui ont Ténacité', () => {
    expect(CARD_DEFINITIONS.filter(d => d.pack === 'core' && d.toughness).map(d => d.name).sort()).toEqual(['Garde Blindé', 'Klaw', 'L\'Homme-Sable', 'Luke Cage', 'Rhino'])
  })

  it('L\'Homme-Sable entre en jeu Tenace (révélé, glissé du paquet puis retourné, reçu face cachée), plus dès qu\'il quitte la table', () => {
    const s = game()
    const sand = s.cards.find(c => E.cardName(c) === 'L\'Homme-Sable')
    E.moveCard(s, sand, 'deck', {}, true) // on top of the encounter deck
    expect(E.revealEncounterCard(s, L)).toBe(sand)
    expect(sand.tough).toBe(true)
    E.moveCard(s, sand, 'discard')
    expect(sand).toMatchObject({ zone: 'encounterDiscard' })
    expect(sand.tough).toBeUndefined()
    // put face down on the table from the encounter deck, then turned face up
    E.moveCard(s, sand, 'deck', {}, true)
    E.moveCard(s, sand, 'table', { x: 300, y: 200, faceDown: true })
    expect(sand.tough).toBeUndefined()
    E.flipCard(s, sand)
    expect(sand.tough).toBe(true)
    // back into the encounter deck: no status card; dealt to you, then revealed
    E.moveCard(s, sand, 'deck', {}, true)
    expect(sand.tough).toBeUndefined()
    E.dealEncounterCardToPlayer(s, L)
    E.flipCard(s, sand)
    expect(sand.tough).toBe(true)
    // a boost turned face up is only looked at
    E.moveCard(s, sand, 'deck', {}, true)
    E.dealBoostCard(s, L)
    expect(sand.isBoost).toBe(true)
    E.flipCard(s, sand)
    expect(sand.tough).toBeUndefined()
    E.moveCard(s, sand, 'discard')
    expect(sand.isBoost).toBeUndefined()
  })

  it('Rhino III (expert) entre en jeu Tenace', () => {
    const s = game({ expert: true })
    const rhino = E.cardsInZone(s, 'table').find(c => E.definitionOf(c).type === 'villain')
    expect(E.definitionOf(rhino).stage).toBe('II')
    expect(rhino.tough).toBeFalsy()
    const next = E.cardById(s, E.defeatVillain(s, rhino).toCardId)
    expect(E.definitionOf(next).stage).toBe('III')
    expect(next.tough).toBe(true)
  })
})

describe('manigance principale achevée', () => {
  const mainSchemeOf = s => E.cardsInZone(s, 'table').find(c => E.definitionOf(c).type === 'main_scheme')

  it('Klaw : au seuil, le stade 2 remplace le stade 1 à sa place, avec sa menace de départ et son seuil', () => {
    const s = game({ scenario: 'klaw', modulars: ['masters_of_evil'] })
    const stage1 = mainSchemeOf(s)
    const stage2 = E.cardsInZone(s, 'setAside').find(c => E.definitionOf(c).type === 'main_scheme')
    const threshold = E.threatThreshold(s)
    expect(E.addThreat(s, null, threshold - 1)).toBeUndefined()
    const result = E.addThreat(s, null, 1)
    expect(result).toMatchObject({ kind: 'schemeAdvance', fromCardId: stage1.id, toCardId: stage2.id, reachedThreat: threshold, threshold })
    expect(stage1.zone).toBe('outOfGame')
    expect(stage2).toMatchObject({ zone: 'table', faceUp: true, side: 0, x: stage1.x, y: stage1.y })
    const definition = E.definitionOf(stage2)
    expect(s.counters[2]).toMatchObject({ value: definition.startingThreat ?? 0, label: `Menace /${definition.threshold}` })
    const log = s.log.map(e => e.text)
    expect(log).toContain(`« ${E.cardName(stage1)} » est achevée (${threshold}/${threshold}) : le stade suivant la remplace.`)
    expect(log.at(-1)).toMatch(/^Nouvelle manigance : « Rendez-Vous Secret » \(2A\)\. Une fois révélée : défaussez des cartes du paquet Rencontre jusqu'à défausser un sbire/)
  })

  it('Rhino : un seul stade, l\'achever est une défaite ; rien sous le seuil ni en retirant de la menace', () => {
    const s = game()
    const scheme = mainSchemeOf(s)
    expect(E.addThreat(s, null, 6)).toBeUndefined()
    expect(E.addThreat(s, null, -2)).toBeUndefined()
    expect(E.addThreat(s, null, 3)).toMatchObject({ kind: 'schemeDefeat', fromCardId: scheme.id, reachedThreat: 7, threshold: 7 })
    expect(scheme.zone).toBe('table')
    expect(s.log.at(-1).text).toBe('« L\'Effraction ! » est achevée (7/7) : les joueurs perdent la partie.')
    // une manigance annexe n'achève rien
    const side = onTable(s, 'side_scheme')
    expect(E.addThreat(s, side, 20)).toBeUndefined()
  })

  it('chaque scénario (hors Kang, Scorpion et Apocalypse, testés à part) : au seuil, le stade suivant à chaque fois, puis la défaite au dernier', () => {
    for (const scenario of SCENARIOS.filter(v => !['kang', 'scorpion', 'apocalypse'].includes(v.id))) {
      for (const expert of [false, true]) {
        const s = game({ scenario: scenario.id, modulars: scenario.advisedModulars.length ? scenario.advisedModulars : ['bomb_scare'], expert })
        const stageCount = CARD_DEFINITIONS.filter(d => d.type === 'main_scheme' && d.set === scenario.id).length
        const results = []
        for (let stage = 0; stage < stageCount; stage++) {
          const threshold = E.threatThreshold(s)
          const scheme = mainSchemeOf(s)
          expect(threshold, `${scenario.id} : seuil de « ${E.cardName(scheme)} »`).toBe(E.definitionOf(scheme).threshold)
          expect(s.counters[2].value, scenario.id).toBeLessThan(threshold)
          results.push(E.addThreat(s, null, threshold - s.counters[2].value)?.kind)
        }
        expect(results, `${scenario.id}${expert ? ' expert' : ''}`).toEqual([...Array(stageCount - 1).fill('schemeAdvance'), 'schemeDefeat'])
      }
    }
  })
})

describe('placement', () => {
  // une grande table : les PV du méchant sur 200 px à gauche, son illustration sur 150 px en haut. L'identité au
  // milieu de ce qui reste (de 216 à 1284), en 710 ; toutes les cartes voisines à 16 px l'une de l'autre (par pas
  // de 96 dans une rangée) ; les rangées, de 112 px de haut, par pas de 128 : méchant en 34, sbires en 162, deux
  // rangées au milieu (centrées entre 274 et 626 : 330 et 458), alliés en 626, identité en 754
  const T = { width: 1300, height: 900, cardWidth: 80, villainInset: 150, heroInset: 200 }
  const rhino = (layout = T) => E.newGame({ hero: 'spider_man', deckList: PRECON_DECKS.spider_man, scenario: 'rhino', modulars: ['bomb_scare'], expert: false }, layout)
  const ofType = (s, zone, t) => E.cardsInZone(s, zone).filter(c => E.definitionOf(c).type === t)
  const playerCards = (s, pred) => [...E.cardsInZone(s, 'hand'), ...E.cardsInZone(s, 'playerDeck')].filter(c => pred(E.definitionOf(c)))
  // révèle cette carte Rencontre : posée sur le paquet, puis révélée
  const reveal = (s, card) => { E.moveCard(s, card, 'deck', {}, true); return E.revealEncounterCard(s, T) }
  const at = c => ({ x: c.x, y: c.y })

  it('l\'identité en bas, au milieu de la partie libre de la table ; le méchant en haut, en face d\'elle, et la manigance principale à sa droite', () => {
    // sans PV du méchant sur la table : au milieu de la table
    expect(E.identityCard(game())).toMatchObject({ x: (L.width - L.cardWidth) / 2, y: L.height - L.cardWidth * 1.4 - 34 })
    const s = rhino()
    expect(at(E.identityCard(s))).toEqual({ x: 710, y: 754 })
    expect(at(ofType(s, 'table', 'villain')[0])).toEqual({ x: 710, y: 34 })
    expect(at(ofType(s, 'table', 'main_scheme')[0])).toEqual({ x: 710 + 80 + 16, y: 34 })
  })

  it('les alliés au-dessus de l\'identité : le premier juste au-dessus, puis à sa gauche et à sa droite, tour à tour ; une place libérée resert', () => {
    const s = rhino()
    const allies = playerCards(s, d => d.type === 'ally')
    for (const ally of allies.slice(0, 4)) E.playToTable(s, T, ally)
    expect(allies.slice(0, 4).map(at)).toEqual([{ x: 710, y: 626 }, { x: 614, y: 626 }, { x: 806, y: 626 }, { x: 518, y: 626 }])
    // l'allié de gauche quitte la table : le suivant prend sa place, la plus proche de l'identité
    E.moveCard(s, allies[1], 'discard', {}, true)
    E.playToTable(s, T, allies[4])
    expect(at(allies[4])).toEqual({ x: 614, y: 626 })
  })

  it('les rangées suivent l\'identité où elle est posée : la table ou les cartes ont changé de taille depuis la mise en place, le premier allié est juste au-dessus d\'elle', () => {
    const s = rhino()
    // la colonne de droite élargie, les cartes agrandies : l'identité, posée au début, reste en 710
    const later = { ...T, width: 1100, cardWidth: 90 }
    const [first, second] = playerCards(s, d => d.type === 'ally')
    E.playToTable(s, later, first)
    E.playToTable(s, later, second)
    // une rangée de 126 px (90 × 1,4) plus 16 px au-dessus de l'identité ; la suivante à 16 px à sa gauche
    expect(at(first)).toEqual({ x: 710, y: 754 - 126 - 16 })
    expect(at(second)).toEqual({ x: 710 - 16 - 90, y: 754 - 126 - 16 })
    // l'identité déplacée à la main : les cartes suivantes s'alignent sur elle
    const support = playerCards(s, d => d.type === 'support')[0]
    Object.assign(E.identityCard(s), { x: 400, y: 700 })
    E.playToTable(s, T, support)
    expect(at(support)).toEqual({ x: 400 - 16 - 80, y: 700 })
  })

  it('vos autres cartes sur la rangée de l\'identité, à sa gauche puis à sa droite, tour à tour, entre les PV du méchant et le bord ; puis une rangée plus haut, sans prendre la place des alliés', () => {
    const s = rhino()
    const cards = playerCards(s, d => d.type !== 'ally' && !d.landscape).slice(0, 12)
    for (const card of cards) E.playToTable(s, T, card)
    // à gauche de 614 à 230 (les PV du méchant finissent en 216), à droite de 806 à 1190 (16 px du bord) : 10 cartes
    expect(cards.slice(0, 10).map(c => c.x)).toEqual([614, 806, 518, 902, 422, 998, 326, 1094, 230, 1190])
    expect(cards.slice(0, 10).every(c => c.y === 754)).toBe(true)
    // les suivantes une rangée plus haut, de part et d'autre de la colonne de l'identité, gardée pour les alliés
    expect(cards.slice(10).map(at)).toEqual([{ x: 614, y: 626 }, { x: 806, y: 626 }])
    const ally = playerCards(s, d => d.type === 'ally')[0]
    E.playToTable(s, T, ally)
    expect(at(ally)).toEqual({ x: 710, y: 626 })
  })

  it('une carte inclinée ne décale pas les places de ses voisines', () => {
    const s = rhino()
    const [first, second, third] = playerCards(s, d => d.type === 'ally')
    E.playToTable(s, T, first)
    E.playToTable(s, T, second)
    first.exhausted = true
    second.exhausted = true
    E.playToTable(s, T, third)
    expect(at(third)).toEqual({ x: 806, y: 626 })
  })

  it('les cartes Rencontre révélées : les sbires sous le méchant, en face des alliés ; les manigances annexes à droite de la manigance principale ; les autres au milieu, dans la colonne de l\'identité, vers la droite', () => {
    const s = rhino()
    const minions = ofType(s, 'encounterDeck', 'minion').slice(0, 3).map(card => reveal(s, card))
    // le premier sous le méchant, puis à sa gauche, puis à sa droite
    expect(minions.map(at)).toEqual([{ x: 710, y: 162 }, { x: 614, y: 162 }, { x: 806, y: 162 }])
    // couchée, 16 px après la manigance principale (806 + 112 + 16)
    const sideScheme = reveal(s, ofType(s, 'encounterDeck', 'side_scheme')[0])
    expect(at(sideScheme)).toEqual({ x: 934, y: 34 })
    // la rangée du milieu la plus haute
    const [first, second] = ofType(s, 'encounterDeck', 'treachery').slice(0, 2).map(card => reveal(s, card))
    expect(at(first)).toEqual({ x: 710, y: 330 })
    expect(at(second)).toEqual({ x: 710 + E.cardSize(first, 80).width + 16, y: 330 })
    // une place prise, même par une carte posée à la main, est sautée
    const [moved] = playerCards(s, d => d.type === 'support')
    E.moveCard(s, moved, 'table', { x: 980, y: 330 }, true)
    expect(E.nextEncounterSpot(s, T)).toEqual({ x: 980 + 80 + 16, y: 330 })
  })

  it('les cartes reçues face cachée devant l\'identité, au-dessus des alliés, vers la gauche ; révélé, un sbire reçu rejoint la rangée des sbires', () => {
    const s = rhino()
    const minion = ofType(s, 'encounterDeck', 'minion')[0]
    const treachery = ofType(s, 'encounterDeck', 'treachery')[0]
    E.moveCard(s, minion, 'deck', {}, true)
    const dealtMinion = E.dealEncounterCardToPlayer(s, T)
    // la rangée du milieu la plus basse, dans la colonne de l'identité
    expect(dealtMinion).toMatchObject({ dealtToPlayer: true, faceUp: false, x: 710, y: 458 })
    E.moveCard(s, treachery, 'deck', {}, true)
    const dealtTreachery = E.dealEncounterCardToPlayer(s, T)
    expect(at(dealtTreachery)).toEqual({ x: 614, y: 458 })
    E.flipCard(s, dealtMinion, T)
    expect(dealtMinion).toMatchObject({ faceUp: true, x: 710, y: 162 })
    expect(dealtMinion.dealtToPlayer).toBeUndefined()
    // une traîtrise révélée reste où elle est, devant l'identité
    E.flipCard(s, dealtTreachery, T)
    expect(dealtTreachery).toMatchObject({ faceUp: true, x: 614, y: 458 })
  })

  it('sur une table basse, les cartes reçues et la zone Rencontre se partagent la rangée du milieu sans se recouvrir', () => {
    // sbires de 162 à 274, alliés de 306 à 418 : une seule rangée au milieu, à mi-chemin, en 234
    const s = game()
    expect(at(E.dealEncounterCardToPlayer(s, L))).toEqual({ x: 510, y: 234 })
    expect(E.nextEncounterSpot(s, L)).toEqual({ x: 510 + 80 + 16, y: 234 })
  })

  it('zone Rencontre sur une table étroite : à droite de l\'identité, puis à sa gauche, puis une rangée plus bas, sans jamais deux cartes l\'une sur l\'autre', () => {
    const layout = { width: 700, height: 900, cardWidth: 80, villainInset: 150, heroInset: 150 }
    const s = E.newGame({ hero: 'spider_man', deckList: PRECON_DECKS.spider_man, scenario: 'klaw', modulars: ['masters_of_evil'], expert: false }, layout)
    for (let i = 0; i < 10; i++) E.revealEncounterCard(s, layout)
    const placed = E.cardsInZone(s, 'table').filter(c => E.isEncounterCard(c) && !['villain', 'main_scheme'].includes(E.definitionOf(c).type))
    const box = c => ({ ...E.cardSize(c, 80), x: c.x, y: c.y })
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const [a, b] = [box(placed[i]), box(placed[j])]
        const overlap = a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
        expect(overlap, `${E.cardName(placed[i])} / ${E.cardName(placed[j])}`).toBe(false)
      }
    }
    // la place à gauche de l'identité sert avant la rangée suivante ; rien sur l'illustration du méchant
    const identityX = E.identityCard(s).x
    const firstRowY = Math.min(...placed.map(c => c.y))
    expect(placed.some(c => c.y === firstRowY && c.x < identityX)).toBe(true)
    expect(Math.min(...placed.map(c => c.x))).toBeGreaterThanOrEqual(16 + 150)
  })

  it('une carte posée à la main reste entière sur la table : remontée si elle dépasse du bas ou passe sous les PV du méchant', () => {
    const layout = { ...L, heroInset: 200, villainHud: { right: 200, top: 400 } }
    const s = game()
    const [card, other, third] = E.cardsInZone(s, 'hand')
    const height = L.cardWidth * 1.4
    // lâchée tout en bas à droite : ramenée dans la table
    E.moveCard(s, card, 'table', { x: L.width - 10, y: L.height - 10, layout })
    expect(card).toMatchObject({ x: L.width - L.cardWidth - 4, y: L.height - height - 4 })
    // lâchée sur les PV du méchant : remontée au-dessus
    E.moveCard(s, other, 'table', { x: 50, y: 450, layout })
    expect(other).toMatchObject({ x: 50, y: 400 - height - 4 })
    // inclinée au bord gauche : elle pivote sur son centre, sa boîte reste dans la table
    E.moveCard(s, third, 'table', { x: 0, y: 100, layout })
    third.exhausted = true
    E.keepCardOnTable(third, layout)
    expect(third.x).toBeCloseTo(L.cardWidth * 0.2)
    // sans disposition (moteur, tests), la position demandée est gardée
    E.moveCard(s, card, 'table', { x: -30, y: 2000 })
    expect(card).toMatchObject({ x: -30, y: 2000 })
  })

  it('un pion de la liste « Pions » se pose où on le lâche, entier sur la table, à la taille de sa sorte', () => {
    const s = game()
    // lâché en haut à droite, à moitié hors de la table : ramené dedans (la bulle fait 0,9 carte de large)
    const ready = E.addPawn(s, L, 'ready', { x: L.width - 20, y: -50 })
    expect(ready).toMatchObject({ isPawn: true, pawn: 'ready', zone: 'table', x: L.width - L.cardWidth * 0.9 - 4, y: 0 })
    expect(E.cardName(ready)).toBe('Bulle « Ready !! »')
    expect(s.log.some(entry => entry.text === 'Sur la table : Bulle « Ready !! ».')).toBe(true)
    // sans endroit : au milieu de la table, les suivants en ligne de part et d'autre
    const pink = E.addPawn(s, L, 'rose')
    expect(pink.y).toBeCloseTo(L.height / 2 - L.cardWidth * 0.42 / 2)
    expect(pink.x).toBeCloseTo(L.width / 2 - L.cardWidth * 0.42 / 2 - L.cardWidth * 0.6)
    // une sorte inconnue : rien
    expect(E.addPawn(s, L, 'licorne')).toBeUndefined()
    // déplacé, il reste entier sur la table ; sorti de la table, il disparaît
    E.moveCard(s, pink, 'table', { x: -40, y: 100, layout: L })
    expect(pink.x).toBe(0)
    E.moveCard(s, ready, 'discard')
    expect(E.cardsInZone(s, 'table').map(c => c.id)).not.toContain(ready.id)
    expect(s.log.some(entry => entry.text === 'Retiré de la table : Bulle « Ready !! ».')).toBe(true)
  })
})

describe('partie enregistrée (savedGame.js)', () => {
  it('une partie de l\'ancien format (clés courtes) est mise au format actuel, et reste jouable', () => {
    const identityId = PRECON_DECKS.spider_man[0][0]
    const old = {
      cards: [
        { id: 'a', g: identityId, o: 'p', zone: 'table', side: 1, faceUp: true, tapped: true, x: 16, y: 400, z: 1, dmg: 0, thr: 0, tok: 0, hero: true },
        { id: 'b', g: PRECON_DECKS.spider_man[1][0], o: 'p', zone: 'deck', side: 0, faceUp: false, tapped: false, x: 0, y: 0, z: 0, dmg: 0, thr: 0, tok: 0 },
        { id: 'c', g: 'gob-06', o: 'e', zone: 'table', side: 0, faceUp: true, tapped: false, x: 200, y: 26, z: 3, dmg: 0, thr: 0, tok: 2, under: 'x', dealt: true },
        { id: 'd', kind: 'token', color: '#d9705c', zone: 'table', faceUp: true, x: 40, y: 200, z: 4, dmg: 0, thr: 0, tok: 0 }
      ],
      log: [{ t: '10:02', msg: 'Partie : Spider-Man contre Rhino.', sys: true }],
      counters: [{ l: 'SPIDER-MAN', v: 10, c: 'var(--hero)' }, { l: 'Rhino I', v: 14, c: 'var(--enc)' }, { l: 'Menace /7', v: 0, c: 'var(--threat)' }],
      opt: { hero: 'spider_man', villain: 'rhino', modular: 'bomb_scare', expert: false, label: 'précon Justice', drawn: [] },
      accel: 1, mull: true, zTop: 12, pending: { step: 4, from: 'k', x: 1, y: 2, empires: 1, left: true }
    }
    const game = migrateSavedGame(old)
    expect(game).toMatchObject({
      version: SAVED_GAME_VERSION, turn: 1, phase: 'hero', accelerationTokens: 1, mulliganTaken: true, topZIndex: 12,
      setup: { hero: 'spider_man', scenario: 'rhino', modulars: ['bomb_scare'], expert: false, deckLabel: 'précon Justice', randomChoices: [] },
      pendingStageChange: { step: 4, fromVillainId: 'k', empires: 1, stageLeft: true }
    })
    // sans liste de deck, la partie rejoue le précon du héros
    expect(game.setup.deckList).toBe(PRECON_DECKS.spider_man)
    expect(game.log[0]).toEqual({ time: '10:02', text: 'Partie : Spider-Man contre Rhino.', important: true })
    expect(game.counters[1]).toEqual({ label: 'Rhino I', value: 14, color: 'var(--enc)' })
    const [identity, inDeck, environment, pawn] = game.cards
    expect(identity).toMatchObject({ definitionId: identityId, owner: 'player', isIdentity: true, exhausted: true, zIndex: 1 })
    expect(inDeck.zone).toBe('playerDeck')
    expect(environment).toMatchObject({ owner: 'encounter', tokens: 2, underSchemeId: 'x', dealtToPlayer: true })
    expect(pawn).toMatchObject({ isPawn: true, color: '#d9705c' })
    expect(pawn.kind).toBeUndefined()
    // une partie à jour n'est pas touchée
    expect(migrateSavedGame(game)).toBe(game)
    // et la partie convertie se joue
    expect(E.drawCard(game, L)).toBe(true)
    expect(E.cardsInZone(game, 'hand')).toHaveLength(1)
  })

  it('une partie de Taskmaster d\'avant le deck Alliés captifs : ses Captifs de côté y passent, face cachée', () => {
    const taskmaster = game({ scenario: 'taskmaster', modulars: ['weapon_master'] })
    const [held, ...waiting] = E.cardsInZone(taskmaster, 'captiveAllies')
    for (const card of waiting) Object.assign(card, { zone: 'setAside', faceUp: true })
    E.moveCard(taskmaster, held, 'hand', {}, true)
    expect(migrateSavedGame(taskmaster)).toBe(taskmaster)
    // ils y passent mélangés (de côté, ils étaient dans l'ordre de la boîte)
    const byId = cards => cards.map(card => card.id).sort()
    expect(byId(E.cardsInZone(taskmaster, 'captiveAllies'))).toEqual(byId(waiting))
    const orders = new Set()
    for (let seed = 1; seed <= 8; seed++) {
      E.setRandomSource(seeded(seed))
      for (const card of waiting) Object.assign(card, { zone: 'setAside', faceUp: true })
      migrateSavedGame(taskmaster)
      orders.add(E.cardsInZone(taskmaster, 'captiveAllies').map(card => card.id).join())
    }
    expect(orders.size).toBeGreaterThan(1)
    expect(waiting.every(card => !card.faceUp)).toBe(true)
    expect(held.zone).toBe('hand')
    // un allié secouru, mis de côté dans un scénario suivant de la campagne, reste de côté
    const zola = game({ scenario: 'zola', modulars: ['under_attack'], campaignCards: { allies: ['rrs-100'] } })
    const [rescued] = zola.cards.filter(card => E.definitionOf(card).captive)
    Object.assign(rescued, { zone: 'setAside', faceUp: true })
    migrateSavedGame(zola)
    expect(rescued.zone).toBe('setAside')
    expect(E.hasCaptiveAllies(zola)).toBe(false)
  })
})

describe('statuts', () => {
  it('sonné et désorienté se cumulent, et restent quand l\'identité change de forme', () => {
    const s = game()
    const id = E.identityCard(s)
    E.toggleStatus(s, id, 'stunned')
    E.toggleStatus(s, id, 'confused')
    E.flipCard(s, id)
    expect(id).toMatchObject({ stunned: true, confused: true })
    E.toggleStatus(s, id, 'stunned')
    expect(id.stunned).toBe(false)
    expect(id.confused).toBe(true)
  })

  it('seulement sur un personnage face visible, retirés quand il quitte la table', () => {
    const s = game()
    const villain = E.cardsInZone(s, 'table').find(c => E.definitionOf(c).type === 'villain')
    const scheme = E.cardsInZone(s, 'table').find(c => E.definitionOf(c).type === 'main_scheme')
    E.toggleStatus(s, villain, 'tough')
    E.toggleStatus(s, scheme, 'tough')
    expect(villain.tough).toBe(true)
    expect(scheme.tough).toBeUndefined()
    E.moveCard(s, villain, 'discard')
    expect(villain.tough).toBeUndefined()
    const minion = E.cardsInZone(s, 'encounterDeck').find(c => E.definitionOf(c).type === 'minion')
    E.moveCard(s, minion, 'table', { faceDown: true })
    E.toggleStatus(s, minion, 'stunned')
    expect(minion.stunned).toBeUndefined()
  })
})

describe('identité', () => {
  it('changer de forme change la taille de main', () => {
    const s = game()
    E.flipCard(s, E.identityCard(s))
    expect(E.identityCard(s).side).toBe(0)
    expect(E.handSize(s)).toBe(5)
  })
})

describe('import .o8d', () => {
  it('lit les quantités et repère le héros', () => {
    const [heroId] = PRECON_DECKS.she_hulk.find(([g]) => DEFINITION_BY_ID[g].type === 'hero')
    const ally = PRECON_DECKS.she_hulk.find(([g]) => DEFINITION_BY_ID[g].type === 'ally')[0]
    const xml = `<?xml version="1.0"?><deck game="055c536f"><section name="Hero"><card qty="1" id="${heroId}">She-Hulk</card></section>
      <section name="Main"><card id="${ally}" qty="2">Allié</card><card qty="3" id="00000000-0000-0000-0000-000000000000">Inconnue</card></section></deck>`
    const r = E.parseDeckFile(xml)
    expect(r.hero).toBe('she_hulk')
    expect(r.deckList).toEqual([[heroId, 1], [ally, 2]])
    expect(r.unknownCount).toBe(3)
  })
})

describe('import texte MarvelCDB', () => {
  // export "Text file" of a MarvelCDB deck, as downloaded
  const POKER = `Playing Poker with Natasha Romanoff

Black Widow
Packs: From Core Set to Hulk

Upgrades
1x Under Surveillance (Thor)
2x Attacrobatics (Black Widow)
2x Black Widow's Gauntlet (Black Widow)
2x Grappling Hook (Black Widow)
1x Synth-Suit (Black Widow)
2x Widow's Bite (Black Widow)
2x Counterintelligence (Black Widow)
3x Spycraft (Black Widow)
3x Espionage (Black Widow)

Events
2x Covert Ops (Black Widow)
2x Dance of Death (Black Widow)
3x Foiled! (Doctor Strange)

Supports
3x Beat Cop (Hulk)
1x Safe House #29 (Black Widow)

Resources
2x The Power of Justice (Core Set)
1x Energy (Core Set)
1x Genius (Core Set)
1x Strength (Core Set)


Allies
1x Daredevil (Core Set)
1x Nick Fury (Core Set)
1x Lockjaw (Ms. Marvel)
1x Winter Soldier (Black Widow)
1x Agent Coulson (Black Widow)
1x Quake (Black Widow)
`

  it('lit le héros, le titre et les 40 cartes, noms anglais et paquets', () => {
    const r = E.parseDeckFile(POKER.replace(/\n/g, '\r\n'))
    expect(r).toMatchObject({ hero: 'black_widow', title: 'Playing Poker with Natasha Romanoff', unknownCount: 0, missing: [] })
    expect(r.deckList.reduce((n, [id, q]) => n + (DEFINITION_BY_ID[id].type === 'hero' ? 0 : q), 0)).toBe(40)
    const name = n => r.deckList.find(([id]) => DEFINITION_BY_ID[id].englishName === n)
    expect(DEFINITION_BY_ID[name('Lockjaw')[0]].name).toBe("Gueule d'Or")
    expect(DEFINITION_BY_ID[name('Under Surveillance')[0]].name).toBe('Sous Surveillance')
    expect(name('Spycraft')[1]).toBe(3)
    const s = game({ hero: r.hero, deckList: r.deckList })
    expect(E.cardsInZone(s, 'playerDeck').length + E.cardsInZone(s, 'hand').length).toBe(40)
  })

  it('le paquet entre parenthèses départage les homonymes, les cartes inconnues sont listées', () => {
    const r = E.parseDeckFile(`Test\n\nDoctor Strange\nPacks: Core Set\n\nAllies\n1x Iron Man (Doctor Strange)\n1x Black Widow (Core Set)\n2x Inconnue (Ant-Man)\n`)
    expect(r.hero).toBe('doctor_strange')
    expect(r.deckList.slice(1).map(([id, q]) => [DEFINITION_BY_ID[id].name, DEFINITION_BY_ID[id].type, q])).toEqual([['Iron Man', 'ally', 1], ['Black Widow', 'ally', 1]])
    expect(r).toMatchObject({ unknownCount: 2, missing: ['Inconnue (Ant-Man)'] })
  })

  it('sans héros connu : pas d\'identité', () => {
    expect(E.parseDeckFile('Deck\n\nStar-Lord\nPacks: Star-Lord\n\n1x Energy (Core Set)').hero).toBeNull()
  })
})

describe('deck MarvelCDB (API)', () => {
  it('chaque carte a son propre code MarvelCDB : numéro de boîte, numéro de carte, face', () => {
    // les cartes fan-made (Kraven, Vermine, Scorpion, Le Lézard, Le Vautour, Une saison de chasse) ne sont pas sur MarvelCDB : pas de code
    const fanMade = PACKS.filter(pack => pack.fanMade).map(pack => pack.id)
    expect(fanMade).toEqual(['kraven', 'vermine', 'scorpion', 'lezard', 'vautour', 'saison_de_chasse'])
    const local = CARD_DEFINITIONS.filter(d => d.pack !== 'marvelcdb' && !fanMade.includes(d.pack))
    // every card is reached (no code shadows another); a reprint may answer to a second code (orig)
    expect(new Set(Object.values(DEFINITION_BY_CODE).filter(d => d.pack !== 'marvelcdb')).size).toBe(local.length)
    expect(DEFINITION_BY_CODE['01043a'].name).toBe('Wakanda Éternel !')
    expect(DEFINITION_BY_CODE['08001a']).toMatchObject({ type: 'hero', set: 'black_widow' })
    expect(DEFINITION_BY_CODE['08012'].name).toBe('Quake')
    expect(DEFINITION_BY_CODE['07014']).toMatchObject({ set: 'wrecker', quantity: 2 })
  })

  it('lit le héros, le nom et les cartes ; une réimpression passe par sa carte d\'origine ; les inconnues sont listées', () => {
    const r = E.parseMarvelCdbDeck(
      { name: 'Natasha', hero_code: '08001a', hero_name: 'Black Widow', slots: { '08002': 1, '08012': 1, 12019: 2, '01088': 1, 99001: 3, '08025': 1 } },
      { 12019: { code: '12019', name: 'Premiers Soins', duplicate_of_code: '01086' }, 99001: { code: '99001', name: 'Carte Future' } }
    )
    expect(r).toMatchObject({ hero: 'black_widow', title: 'Natasha', unknownCount: 3, missing: ['Carte Future'] })
    // the identity first, its obligation (08025) left to the setup
    expect(DEFINITION_BY_ID[r.deckList[0][0]].type).toBe('hero')
    expect(r.deckList.slice(1).map(([id, q]) => `${q}x ${DEFINITION_BY_ID[id].name}`).sort()).toEqual(['1x Le Soldat de l\'Hiver', '1x Quake', '1x Énergie', '2x Premiers Soins'])
    const s = game({ hero: r.hero, deckList: r.deckList })
    expect(E.cardsInZone(s, 'playerDeck').length + E.cardsInZone(s, 'hand').length).toBe(5)
  })

  it('héros absent de la table : pas d\'identité', () => {
    // Venom : aucun test ne lit ses cartes (Star-Lord et Colossus y sont lus pour leur mise en place)
    expect(E.parseMarvelCdbDeck({ name: 'A', hero_code: '20001a', slots: { '01088': 1 } }).hero).toBeNull()
  })
})

describe('manigances annexes : 1 menace de plus par héros, une fois révélées', () => {
  const bombScare = s => s.cards.find(c => E.definitionOf(c).set === 'bomb_scare' && E.definitionOf(c).type === 'side_scheme')

  it('les manigances annexes dont l\'« Une fois révélée » ajoute 1 menace par héros', () => {
    // les sets des paquets héros, lus sur MarvelCDB : les trois manigances d'Arcade (Entrave 1), Tous Contre Tous (Entrave 2)
    expect(CARD_DEFINITIONS.filter(d => d.extraThreatPerHero && d.pack === 'hero_modulars').map(d => `${d.name} ${d.extraThreatPerHero}`))
      .toEqual(['Bienvenue à Cauchemar Land 1', "Parc d'Attraction d'Arcade 1", 'Galerie des Glaces 1', 'Tous Contre Tous 2'])
    const extra = CARD_DEFINITIONS.filter(d => d.extraThreatPerHero && d.pack !== 'hero_modulars')
    // The Hood : Entrave 2 par héros (Ambition Démesurée, Les Meilleurs Talents)
    expect(extra.every(d => d.type === 'side_scheme' && d.extraThreatPerHero === (d.pack === 'the_hood' ? 2 : 1))).toBe(true)
    expect(extra.filter(d => d.pack === 'the_hood').map(d => d.name)).toEqual(['Ambition Démesurée', 'Les Meilleurs Talents'])
    expect(extra.map(d => d.id).filter(id => !/^(krv|scp|hod|esl)-/.test(id)).map(id => DEFINITION_BY_ID[id].code).sort())
      .toEqual(['01107', '01109', '01125', '01126', '01161', '01171', '01176', '27', '55'])
    expect(extra.map(d => d.name)).toEqual(expect.arrayContaining(['Réseau de Défense', 'Casser et Emporter', 'Tueur à Louer', 'Les Ambitions de la Vipère']))
    // Kraven (fan-made) : Le Sérum de Calypso et Gaz Toxique
    expect(extra.filter(d => d.pack === 'kraven').map(d => d.name)).toEqual(['Le Sérum de Calypso', 'Gaz Toxique'])
    // Scorpion (fan-made) : Attirer la Proie
    expect(extra.filter(d => d.pack === 'scorpion').map(d => d.name)).toEqual(['Attirer la Proie'])
    // Le Lézard (fan-made) : Réveillez le Lézard en Vous, du set modulaire Esclaves du Lézard
    expect(extra.filter(d => d.pack === 'lezard').map(d => d.name)).toEqual(['Réveillez le Lézard en Vous'])
  })

  it('révélée, reprise de la défausse ou retournée face visible : sa menace de départ plus 1', () => {
    const s = game() // module Alerte à la Bombe : 2 menaces de départ, plus 1 par héros
    E.moveCard(s, bombScare(s), 'deck', {}, true)
    expect(E.revealEncounterCard(s, L)).toMatchObject({ threat: 3 })
    expect(logTexts(s).at(-1)).toBe(`Carte Rencontre révélée : « ${E.cardName(bombScare(s))} » (Manigance annexe, 3 menaces).`)
    E.moveCard(s, bombScare(s), 'discard', {}, true)
    E.takeFromPile(s, L, bombScare(s), 'encounterDiscard')
    expect(bombScare(s).threat).toBe(3)
    E.moveCard(s, bombScare(s), 'deck', {}, true)
    const dealt = E.dealEncounterCardToPlayer(s, L)
    E.flipCard(s, dealt, L)
    expect(dealt.threat).toBe(3)
  })
})

describe('Klaw « l\'Immortel » : Klaw a +10 PV tant qu\'elle est en jeu', () => {
  const klawGame = over => game({ scenario: 'klaw', modulars: ['masters_of_evil'], ...over })
  const villainOn = s => E.cardsInZone(s, 'table').find(c => E.definitionOf(c).type === 'villain')
  const immortal = s => s.cards.find(c => E.cardName(c) === 'Klaw "l\'Immortel"')

  it('révélée par Klaw II : il a 10 PV de plus, montrés dans la fenêtre du méchant', () => {
    const s = klawGame()
    const result = E.defeatVillain(s, villainOn(s), L)
    expect(immortal(s)).toMatchObject({ zone: 'table', faceUp: true, threat: 3 })
    expect(s.counters[1]).toMatchObject({ value: 28, label: 'Klaw II' }) // 18 + 10
    expect(result).toMatchObject({ kind: 'stage', hitPoints: 28 })
    expect(result.note).toBe('« Klaw » II, une fois révélé : « Klaw "l\'Immortel" » révélée (Manigance annexe, 3 menaces, Klaw gagne 10 PV (28 PV)), paquet Rencontre mélangé.')
  })

  it('sortie du jeu, Klaw perd ces PV et peut en être vaincu ; revenue, il les regagne', () => {
    const s = klawGame()
    E.defeatVillain(s, villainOn(s), L)
    E.addDamage(s, null, 15, L)
    expect(E.moveCard(s, immortal(s), 'discard', { layout: L })).toBeUndefined()
    expect(s.counters[1].value).toBe(3)
    expect(logTexts(s).at(-1)).toBe('« Klaw "l\'Immortel" » : table → défausse Rencontre. Klaw perd ses 10 PV de plus (3 PV).')
    E.takeFromPile(s, L, immortal(s), 'encounterDiscard')
    expect(s.counters[1].value).toBe(13)
    expect(logTexts(s).at(-1)).toContain('Klaw gagne 10 PV (13 PV).')
    // 20 dégâts sur 28 PV : sans ses 10 PV de plus, Klaw II est vaincu (la dernière étape en standard)
    E.addDamage(s, null, 5, L)
    expect(E.moveCard(s, immortal(s), 'discard', { layout: L })).toMatchObject({ kind: 'victory' })
    // en expert, Klaw III arrive, sans les 10 PV : la manigance n'est plus en jeu
    const t = klawGame({ expert: true })
    E.addDamage(t, null, 20, L)
    expect(E.moveCard(t, immortal(t), 'discard', { layout: L })).toMatchObject({ kind: 'stage', hitPoints: 22 })
    expect(E.definitionOf(villainOn(t)).stage).toBe('III')
  })

  it('une nouvelle étape de Klaw arrive avec ces PV ; retournée face cachée, la manigance les reprend', () => {
    const s = klawGame({ expert: true }) // Klaw II et III
    expect(E.defeatVillain(s, villainOn(s), L)).toMatchObject({ kind: 'stage', hitPoints: 32 }) // Klaw III : 22 + 10
    expect(logTexts(s)).toContain('Nouvelle étape du méchant : Klaw III, 32 PV (+10 : « Klaw "l\'Immortel" »).')
    E.flipCard(s, immortal(s), L)
    expect(s.counters[1].value).toBe(22)
    E.flipCard(s, immortal(s), L)
    expect(s.counters[1].value).toBe(32)
    expect(immortal(s).threat).toBe(3) // retournée deux fois, elle garde sa menace
  })

  it('expert : Klaw II commence avec elle en jeu, et ses 10 PV ; en boost, elle ne donne rien', () => {
    const s = klawGame({ expert: true })
    expect(s.counters[1]).toMatchObject({ value: 28, label: 'Klaw II' })
    expect(logTexts(s)[2]).toBe('« Klaw » II, une fois révélé : « Klaw "l\'Immortel" » révélée (Manigance annexe, 3 menaces, Klaw gagne 10 PV (28 PV)), paquet Rencontre mélangé.')
    const t = klawGame()
    E.moveCard(t, immortal(t), 'deck', {}, true)
    const boost = E.dealBoostCard(t, L)
    E.flipCard(t, boost, L)
    E.moveCard(t, boost, 'discard')
    expect(t.counters[1].value).toBe(12)
  })
})

describe('personnages qui portent des jetons (Hawkeye)', () => {
  it('Hawkeye entre en jeu avec 4 jetons Flèche : il prend dégâts et jetons', () => {
    const s = game({ hero: 'captain_marvel', deckList: PRECON_DECKS.captain_marvel })
    const hawkeye = s.cards.find(c => E.definitionOf(c).type === 'ally' && E.cardName(c) === 'Hawkeye')
    E.moveCard(s, hawkeye, 'hand', {}, true)
    E.playToTable(s, L, hawkeye)
    expect(hawkeye.tokens).toBe(4)
    expect(E.takesTokens(hawkeye)).toBe(true)
    E.addTokens(s, hawkeye, -1)
    E.addDamage(s, hawkeye, 2)
    expect(hawkeye).toMatchObject({ tokens: 3, damage: 2 })
    // sans jeton, il en prend encore : sa carte entre en jeu avec
    E.addTokens(s, hawkeye, -3)
    expect(E.characterTakesTokens(hawkeye)).toBe(true)
    // un allié qui n'entre pas en jeu avec des jetons n'en prend pas
    const ally = E.cardsInZone(s, 'playerDeck').find(c => E.definitionOf(c).type === 'ally' && !E.definitionOf(c).entryTokens)
    E.moveCard(s, ally, 'table', {}, true)
    expect(E.takesTokens(ally)).toBe(false)
    E.addTokens(s, ally, 1)
    expect(ally.tokens).toBe(0)
  })

  it('l\'identité prend des jetons sur sa carte (jetons Charge de Gambit) ; ses dégâts restent au grand compteur', () => {
    const s = game({ hero: 'captain_marvel', deckList: PRECON_DECKS.captain_marvel })
    const identity = E.identityCard(s)
    expect(E.takesTokens(identity)).toBe(true)
    expect(E.characterTakesTokens(identity)).toBe(true)
    // sans jeton, pas de boutons + et − : le premier se pose par le menu (Jeton +1), J ou →
    expect(E.counterStepKindOf(s, identity)).toBeNull()
    E.addTokens(s, identity, 2)
    expect(identity.tokens).toBe(2)
    expect(E.counterStepKindOf(s, identity)).toBe('tokens')
    // un dégât baisse ses PV, rien sur la carte
    const hitPoints = s.counters[0].value
    E.addDamage(s, identity, 1, L)
    expect(s.counters[0].value).toBe(hitPoints - 1)
    expect(identity).toMatchObject({ damage: 0, tokens: 2 })
    // elle garde ses jetons en changeant de forme, et sa carte quand il n'y en a plus
    E.flipCard(s, identity, L)
    expect(identity.tokens).toBe(2)
    E.stepCounter(s, identity, 'tokens', -1, L)
    E.stepCounter(s, identity, 'tokens', -1, L)
    expect(identity).toMatchObject({ zone: 'table', isIdentity: true, tokens: 0 })
  })
})

describe('L\'Ombre du Passé : mettre en jeu la Némésis', () => {
  const shadowOf = s => s.cards.find(c => c.definitionId === SHADOW_OF_THE_PAST_ID)
  const nemesisCards = (s, hero) => s.cards.filter(c => E.definitionOf(c).set === `${hero}_nemesis`)

  it('le sbire engagé avec vous, la manigance annexe avec sa menace, le reste mélangé dans le paquet Rencontre', () => {
    const s = game()
    const shadow = shadowOf(s)
    E.moveCard(s, shadow, 'deck', {}, true)
    E.revealEncounterCard(s, L)
    expect(logTexts(s).at(-1)).toBe('Carte Rencontre révélée : « L\'Ombre du Passé » (Traîtrise). Clic droit sur la carte → Mettre en jeu la Némésis.')
    const deckSize = E.cardsInZone(s, 'encounterDeck').length
    const { minion, sideScheme } = E.putNemesisIntoPlay(s, L, shadow)
    expect(minion).toMatchObject({ zone: 'table', faceUp: true })
    expect(E.cardName(minion)).toBe('Le Vautour')
    expect(sideScheme).toMatchObject({ zone: 'table', faceUp: true, threat: 3 })
    expect(E.cardName(sideScheme)).toBe('Cambriolage de Haut Vol')
    expect(nemesisCards(s, 'spider_man').filter(c => c.zone === 'setAside')).toHaveLength(0)
    expect(nemesisCards(s, 'spider_man').filter(c => c.zone === 'encounterDeck')).toHaveLength(3)
    expect(E.cardsInZone(s, 'encounterDeck')).toHaveLength(deckSize + 3)
    expect(shadow.zone).toBe('encounterDiscard')
    expect(logTexts(s).at(-1)).toBe('« L\'Ombre du Passé » : « Le Vautour » entre en jeu, engagé avec vous ; « Cambriolage de Haut Vol » en jeu (manigance annexe, 3 menaces) ; les 3 autres cartes du set Némésis sont mélangées dans le paquet Rencontre ; elle est défaussée.')
    // plus rien de côté : elle gagne Renfort
    E.takeFromPile(s, L, shadow, 'encounterDiscard')
    expect(E.putNemesisIntoPlay(s, L, shadow)).toEqual({ minion: null, sideScheme: null })
    expect(logTexts(s).at(-1)).toBe('« L\'Ombre du Passé » : aucun sbire Némésis de côté, elle gagne Renfort (révélez une autre carte Rencontre, E) ; elle est défaussée.')
  })

  it('le sbire Némésis est celui en un exemplaire ; la manigance compte son « Une fois révélée »', () => {
    const widow = game({ hero: 'black_widow', deckList: PRECON_DECKS.black_widow })
    const { minion, sideScheme } = E.putNemesisIntoPlay(widow, L)
    expect(E.cardName(minion)).toBe('Taskmaster') // pas un Mercenaire d'Hydra
    expect(E.cardName(sideScheme)).toBe('Tueur à Louer')
    expect(sideScheme.threat).toBe(4) // 3, plus 1 par héros
    expect(nemesisCards(widow, 'black_widow').filter(c => c.zone === 'encounterDeck').map(E.cardName).sort()).toEqual(['Mercenaire d\'Hydra', 'Mercenaire d\'Hydra', 'Tir Mortel'])
    const kamala = game({ hero: 'ms_marvel', deckList: PRECON_DECKS.ms_marvel })
    expect(E.cardName(E.putNemesisIntoPlay(kamala, L).minion)).toBe('Thomas Edison') // pas son Robot Géant
  })

  it('la manigance du set Némésis, glissée de « De côté » sur la table, entre en jeu avec sa menace de départ', () => {
    const widow = game({ hero: 'black_widow', deckList: PRECON_DECKS.black_widow })
    const sideScheme = nemesisCards(widow, 'black_widow').find(c => E.definitionOf(c).type === 'side_scheme')
    expect(sideScheme.zone).toBe('setAside')
    E.moveCard(widow, sideScheme, 'table', { x: 300, y: 200 })
    expect(sideScheme.threat).toBe(4) // 3, plus 1 par héros
    expect(logTexts(widow).at(-1)).toBe('« Tueur à Louer » : de côté → table, avec 4 menaces.')
    // déplacée sur la table, ou revenue avec de la menace : sa menace ne change pas
    E.addThreat(widow, sideScheme, -3)
    E.moveCard(widow, sideScheme, 'table', { x: 500, y: 200 })
    expect(sideScheme.threat).toBe(1)
  })
})

describe('cartes attachées', () => {
  // une carte de n'importe quelle boîte, ajoutée à la partie, face visible (dans la main, sauf autre zone)
  const addCard = (s, name, zone = 'hand') => {
    const definition = CARD_DEFINITIONS.find(d => d.name === name)
    const owner = definition.faction === 'encounter' ? 'encounter' : 'player'
    const card = { id: `test-${s.cards.length}`, definitionId: definition.id, owner, zone, side: 0, faceUp: true, exhausted: false, x: 0, y: 0, zIndex: 0, damage: 0, threat: 0, tokens: 0 }
    s.cards.push(card)
    return card
  }
  const tableCardOfType = (s, type) => E.cardsInZone(s, 'table').find(c => E.definitionOf(c).type === type)

  it('les règles : à quoi chaque carte s\'attache, ce qu\'elle donne (attachments.json, lu dans le texte anglais)', () => {
    for (const [id, rule] of Object.entries(ATTACHMENTS)) {
      expect(DEFINITION_BY_ID[id], id).toBeTruthy()
      expect(ATTACH_TARGETS, id).toContain(rule.attachTo)
    }
    expect(CARD_DEFINITIONS.find(d => d.name === 'Sous Surveillance')).toMatchObject({ attachTo: 'main_scheme', attachBonus: { threshold: 4 } })
    expect(CARD_DEFINITIONS.find(d => d.name === 'Pris dans la Toile').attachTo).toBe('enemy')
    expect(CARD_DEFINITIONS.find(d => d.name === 'Costume Renforcé')).toMatchObject({ attachTo: 'ally', attachBonus: { hitPoints: 2 } })
    expect(attachRuleOf('attachment', 'Attach to the minion with the highest printed hit points. Attached minion gets +3 hit points.'))
      .toEqual({ attachTo: 'minion', attachBonus: { hitPoints: 3 } })
    expect(attachRuleOf('attachment', '<b>Forced Response</b>: After the villain attacks, deal 1 damage to you.')).toEqual({ attachTo: 'villain' })
    expect(attachRuleOf('upgrade', 'Choose to exhaust your identity or attach this card to your identity.')).toEqual({ attachTo: 'identity' })
    expect(attachRuleOf('attachment', 'Attach to Crossfire.')).toEqual({ attachTo: 'enemy' })
    expect(attachRuleOf('upgrade', 'Hero Action: draw 1 card.')).toBeNull()
    expect(attachRuleOf('event', 'Attach to the villain.')).toBeNull()
  })

  it('lâchée sur sa cible, elle glisse dessous, décalée vers la gauche et le bas, et la suit', () => {
    const s = game()
    const rhino = tableCardOfType(s, 'villain')
    const webbed = addCard(s, 'Pris dans la Toile')
    expect(E.canAttach(s, webbed, rhino)).toBe(true)
    expect(E.canAttach(s, webbed, tableCardOfType(s, 'main_scheme'))).toBe(false) // un ennemi seulement
    E.attachCard(s, webbed, rhino, L)
    expect(webbed).toMatchObject({ zone: 'table', attachedToId: rhino.id })
    expect(webbed.x).toBeCloseTo(Math.max(0, rhino.x - 80 * 0.14))
    expect(webbed.y).toBeCloseTo(rhino.y + 80 * 0.13)
    expect(webbed.zIndex).toBeLessThan(rhino.zIndex)
    expect(logTexts(s).at(-1)).toContain('attachée à « Rhino »')
    // la cible bouge : la carte attachée la suit, juste dessous
    E.moveCard(s, rhino, 'table', { x: 300, y: 120, layout: L }, true)
    expect(webbed.x).toBeCloseTo(300 - 80 * 0.14)
    expect(webbed.y).toBeCloseTo(120 + 80 * 0.13)
    expect(webbed.zIndex).toBeLessThan(rhino.zIndex)
    // une deuxième s'étage un cran plus loin, plus bas dans l'empilement
    const charge = addCard(s, 'Charge', 'encounterDiscard')
    E.attachCard(s, charge, rhino, L)
    expect(E.attachmentsOf(s, rhino)).toEqual([webbed, charge])
    expect(charge.x).toBeCloseTo(300 - 2 * 80 * 0.14)
    expect(charge.zIndex).toBeLessThan(webbed.zIndex)
  })

  it('une carte face cachée (le dessus d\'une pioche) ne s\'attache pas', () => {
    const s = game()
    const hidden = E.cardsInZone(s, 'encounterDeck').find(c => E.definitionOf(c).attachTo)
    expect(hidden).toBeTruthy()
    expect(E.canAttach(s, hidden, tableCardOfType(s, 'villain'))).toBe(false)
  })

  it('« Détacher », glissée ailleurs, ou défaussée avec sa cible qui quitte le jeu', () => {
    const s = game()
    const rhino = tableCardOfType(s, 'villain')
    const webbed = addCard(s, 'Pris dans la Toile')
    E.attachCard(s, webbed, rhino, L)
    E.detachCard(s, webbed, L)
    expect(webbed.attachedToId).toBeUndefined()
    expect(webbed.zone).toBe('table')
    expect(webbed.x).toBeGreaterThan(rhino.x)
    expect(webbed.zIndex).toBeGreaterThan(rhino.zIndex)
    expect(logTexts(s).at(-1)).toBe('« Pris dans la Toile » détachée de « Rhino ».')
    // glissée ailleurs sur la table : détachée
    E.attachCard(s, webbed, rhino, L)
    E.moveCard(s, webbed, 'table', { x: 500, y: 300, layout: L })
    expect(webbed.attachedToId).toBeUndefined()
    // un sbire qui quitte le jeu emmène ses cartes attachées dans leur défausse
    const minion = onTable(s, 'minion')
    E.attachCard(s, webbed, minion, L)
    E.moveCard(s, minion, 'discard', { layout: L })
    expect(webbed.zone).toBe('playerDiscard')
    expect(logTexts(s).at(-1)).toContain('« Pris dans la Toile » : défaussée avec')
  })

  it('le méchant vaincu : ses cartes attachées passent à l\'étape suivante', () => {
    const s = game()
    const webbed = addCard(s, 'Pris dans la Toile')
    E.attachCard(s, webbed, tableCardOfType(s, 'villain'), L)
    const result = E.addDamage(s, null, 14, L)
    expect(result.kind).toBe('stage')
    expect(webbed).toMatchObject({ zone: 'table', attachedToId: result.toCardId })
    expect(logTexts(s)).toContain('« Pris dans la Toile » : attachée à « Rhino ».')
  })

  it('Sous Surveillance : +4 au seuil de la manigance principale', () => {
    const s = game()
    const surveillance = addCard(s, 'Sous Surveillance')
    expect(E.canAttach(s, surveillance, tableCardOfType(s, 'villain'))).toBe(false)
    E.attachCard(s, surveillance, tableCardOfType(s, 'main_scheme'), L)
    expect([E.threatThreshold(s), E.threatThresholdBonus(s), E.effectiveThreatThreshold(s)]).toEqual([7, 4, 11])
    expect(E.addThreat(s, null, 10 - s.counters[2].value)).toBeUndefined() // 10 : pas encore achevée
    expect(E.addThreat(s, null, 1).kind).toBe('schemeDefeat') // 11 : achevée (L'Effraction ! est le dernier stade)
  })

  it('Sous Surveillance détachée : le seuil redescend, et la manigance peut être achevée aussitôt', () => {
    const s = game()
    const surveillance = addCard(s, 'Sous Surveillance')
    E.attachCard(s, surveillance, tableCardOfType(s, 'main_scheme'), L)
    s.counters[2].value = 8
    expect(E.detachCard(s, surveillance, L).kind).toBe('schemeDefeat')
  })

  it('la manigance principale achevée : Sous Surveillance passe au stade suivant', () => {
    const s = game({ scenario: 'klaw', modulars: ['masters_of_evil'] })
    const surveillance = addCard(s, 'Sous Surveillance')
    E.attachCard(s, surveillance, tableCardOfType(s, 'main_scheme'), L)
    const result = E.addThreat(s, null, E.effectiveThreatThreshold(s) - s.counters[2].value)
    expect(result.kind).toBe('schemeAdvance')
    expect(surveillance.attachedToId).toBe(result.toCardId)
    expect(E.threatThresholdBonus(s)).toBe(4)
  })

  it('PV en plus : un sbire n\'est vaincu qu\'avec eux ; le compteur du méchant les gagne, puis les perd', () => {
    const s = game()
    const minion = onTable(s, 'minion')
    const hitPoints = E.definitionOf(minion).hitPoints
    const enhanced = addCard(s, 'Génétiquement Amélioré', 'encounterDiscard')
    E.attachCard(s, enhanced, minion, L)
    E.stepCounter(s, minion, 'damage', hitPoints, L)
    expect(minion.zone).toBe('table')
    E.stepCounter(s, minion, 'damage', 3, L)
    expect(minion.zone).toBe('encounterDiscard')
    expect(enhanced.zone).toBe('encounterDiscard')
    const rhino = tableCardOfType(s, 'villain')
    const armor = addCard(s, 'Armure MK IV du Scarabée', 'encounterDiscard')
    const before = s.counters[1].value
    E.attachCard(s, armor, rhino, L)
    expect([s.counters[1].value, E.counterHitPointsBonus(s, 1)]).toEqual([before + 4, 4])
    E.moveCard(s, armor, 'discard', { layout: L })
    expect([s.counters[1].value, E.counterHitPointsBonus(s, 1)]).toEqual([before, 0])
  })
})
