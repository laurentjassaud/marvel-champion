// Le registre de campagne de L'Avènement de Crâne Rouge (campaignLog.js) : ce que note chaque scénario gagné (Zola et
// la campagne experte compris), le registre déduit des parties, et la mise en place d'une partie avec les cartes du
// registre (engine/setup.js : Crâne Rouge, PV gardés, obligation secrète).
import { describe, it, expect } from 'vitest'
import * as E from './engine.js'
import { CARD_DEFINITIONS, DEFINITION_BY_ID, PRECON_DECKS } from './data.js'
import {
  scenarioRecord, campaignLog, campaignBoard, campaignSetupCards, drawCampaignObligation, TECH_UPGRADES, BASIC_UPGRADES, HYDRA_PRISON,
  CAMPAIGN_OBLIGATIONS_SET, campaignDeckCheck, campaignDeckProblem, MIN_DECK_SIZE
} from './campaignLog.js'

const L = { width: 1100, height: 580, cardWidth: 80 }
const game = over => E.newGame({ hero: 'spider_man', deckList: PRECON_DECKS.spider_man, modulars: [], expert: false, deckLabel: 'test', ...over }, L)
const ofDefinition = (s, definitionId) => s.cards.filter(card => card.definitionId === definitionId)
const OBLIGATION_IDS = CARD_DEFINITIONS.filter(definition => definition.set === CAMPAIGN_OBLIGATIONS_SET).map(definition => definition.id)

describe('registre de campagne : ce que note une partie gagnée', () => {
  it('Crossbones : les Armes Expérimentales sorties de leur deck, rien à la défaite', () => {
    const s = game({ scenario: 'crossbones' })
    expect(scenarioRecord(s, 'victory')).toEqual({ weapons: [] })
    const [rifle] = ofDefinition(s, 'rrs-072')
    const [gauntlets] = ofDefinition(s, 'rrs-074')
    E.moveCard(s, rifle, 'table', {}, true)
    E.moveCard(s, gauntlets, 'encounterDiscard', {}, true)
    expect(scenarioRecord(s, 'victory')).toEqual({ weapons: ['rrs-072', 'rrs-074'] })
    expect(scenarioRecord(s, 'defeat')).toEqual({})
  })

  it('L\'Homme Absorbant : les jetons Retard de la manigance principale', () => {
    const s = game({ scenario: 'absorbing_man', modulars: ['hydra_patrol'] })
    const scheme = E.cardsInZone(s, 'table').find(card => E.definitionOf(card).type === 'main_scheme')
    scheme.tokens = 4
    expect(scenarioRecord(s, 'victory')).toEqual({ delay: 4 })
  })

  it('Taskmaster : les alliés Captifs secourus, pas ceux encore sous une manigance ni dans leur deck', () => {
    const s = game({ scenario: 'taskmaster', modulars: ['weapon_master'] })
    const captives = s.cards.filter(card => E.definitionOf(card).captive)
    expect(captives.map(card => card.zone)).toEqual(['captiveAllies', 'captiveAllies', 'captiveAllies', 'captiveAllies'])
    const [moonKnight, shangChi, whiteTiger] = captives
    const scheme = E.cardsInZone(s, 'table').find(card => E.definitionOf(card).type === 'main_scheme')
    // Moon Knight en main ; Shang-Chi sous une manigance encore en jeu ; Tigre Blanc sous une manigance déjouée
    E.moveCard(s, moonKnight, 'hand', {}, true)
    E.moveCard(s, shangChi, 'table', {}, true)
    shangChi.underSchemeId = scheme.id
    E.moveCard(s, whiteTiger, 'table', {}, true)
    whiteTiger.underSchemeId = 'manigance-deja-defaussee'
    expect(scenarioRecord(s, 'victory')).toEqual({ rescued: [moonKnight.definitionId, whiteTiger.definitionId].sort() })
  })

  it('une amélioration Tech du registre utilisée (défaussée) est notée, victoire ou défaite, et ne revient plus', () => {
    const s = game({ scenario: 'zola', modulars: ['under_attack'], campaignCards: { upgrades: ['rrs-158', 'rrs-160'] } })
    expect(scenarioRecord(s, 'defeat')).toEqual({})
    const [cannon] = ofDefinition(s, 'rrs-158')
    E.moveCard(s, cannon, 'playerDiscard', {}, true)
    expect(s.discardedUpgrades).toEqual(['rrs-158'])
    expect(scenarioRecord(s, 'defeat')).toEqual({ usedUpgrades: ['rrs-158'] })
    // ressortie de la défausse (remélangée dans le paquet, reprise en main) : elle a quand même été utilisée
    E.moveCard(s, cannon, 'playerDeck', {}, true)
    expect(scenarioRecord(s, 'victory')).toMatchObject({ usedUpgrades: ['rrs-158'] })
    // la Basique défaussée reste : seules les Tech s'utilisent ainsi
    E.moveCard(s, ofDefinition(s, 'rrs-160')[0], 'playerDiscard', {}, true)
    expect(scenarioRecord(s, 'defeat')).toEqual({ usedUpgrades: ['rrs-158'] })
    const games = [
      { uid: 'a', scenario: 'crossbones', result: 'victory', choice: 'rrs-158' },
      { uid: 'b', scenario: 'absorbing_man', result: 'victory', choice: 'rrs-160', delay: 0 },
      { uid: 'c', scenario: 'taskmaster', result: 'victory', rescued: [] },
      { uid: 'd', scenario: 'zola', result: 'defeat', ...scenarioRecord(s, 'defeat') }
    ]
    const cards = campaignSetupCards(campaignLog(games), { scenario: 'zola', expert: false })
    expect(cards.upgrades).toEqual(['rrs-160'])
    // le scénario rejoué : sans le Canon Laser
    expect(ofDefinition(game({ scenario: 'zola', modulars: ['under_attack'], campaignCards: cards }), 'rrs-158')).toEqual([])
  })

  it('Zola : les sbires engagés, et Prison d\'Hydra encore en jeu avec ses alliés prisonniers, ou plus en jeu', () => {
    const s = game({ scenario: 'zola', modulars: ['under_attack'] })
    const [prison] = ofDefinition(s, HYDRA_PRISON)
    const [prisoner] = s.cards.filter(card => card.underSchemeId === prison.id)
    expect(E.definitionOf(prisoner).type).toBe('ally')
    // le Bio-Serviteur Ultime de la mise en place, engagé avec vous ; un sbire face cachée (un boost) ne compte pas
    expect(scenarioRecord(s, 'victory')).toEqual({ minions: 1, hydraPrison: true, prisoners: [prisoner.definitionId] })
    expect(scenarioRecord(s, 'defeat')).toEqual({})
    // déjouée : la manigance quitte la partie, son allié revient en main
    E.moveCard(s, prison, 'encounterDiscard', {}, true)
    E.moveCard(s, prisoner, 'hand', {}, true)
    delete prisoner.underSchemeId
    expect(scenarioRecord(s, 'victory')).toEqual({ minions: 1, hydraPrison: false, prisoners: [] })
  })

  it('en expert : les dégâts du héros (avec les PV des Basiques) à la victoire, l\'obligation prise à la mise en place même à la défaite', () => {
    const s = game({ scenario: 'taskmaster', modulars: ['weapon_master'], expert: true, campaignCards: { upgrades: ['rrs-161'], heal: true } })
    const heroHitPoints = E.definitionOf(s.cards.find(card => card.isIdentity)).hitPoints
    expect(s.counters[0].value).toBe(heroHitPoints + 3)
    s.counters[0].value -= 5
    const obligation = s.setup.campaignCards.healObligation
    expect(scenarioRecord(s, 'victory')).toMatchObject({ heroHitPoints, damage: 5, obligation })
    // perdue, la partie garde son obligation (elle reste d'une partie à l'autre), sans les PV
    expect(scenarioRecord(s, 'defeat')).toEqual({ obligation })
    // en standard, rien de tout cela
    expect(scenarioRecord(game({ scenario: 'taskmaster', modulars: ['weapon_master'] }), 'victory')).not.toHaveProperty('damage')
  })
})

describe('registre de campagne : déduit des parties', () => {
  const entry = (scenario, result, extra = {}) => ({ uid: `${scenario}-${result}`, scenario, result, finishedAt: '2026-12-07T10:00:00.000Z', ...extra })

  it('les victoires notent, l’amélioration utilisée sort, la dernière victoire compte', () => {
    const games = [
      entry('crossbones', 'defeat', { usedUpgrades: [] }),
      entry('crossbones', 'victory', { choice: 'rrs-158', weapons: ['rrs-072'] }),
      entry('absorbing_man', 'victory', { choice: 'rrs-161', delay: 3 }),
      entry('taskmaster', 'defeat', { usedUpgrades: ['rrs-158'] }),
      entry('taskmaster', 'victory', { rescued: ['rrs-100'] })
    ]
    expect(campaignLog(games)).toEqual({
      upgrades: ['rrs-161'], advanced: false, weapons: ['rrs-072'], delay: 3, rescued: ['rrs-100'], minions: null, prisoners: [],
      obligations: [], healed: null, hitPoints: null, pending: null
    })
  })

  it('Zola : les sbires ; Prison d\'Hydra en jeu, ses prisonniers quittent le paquet ; sinon, la Basique passe Avancée', () => {
    const before = [
      entry('crossbones', 'victory', { choice: 'rrs-158' }),
      entry('absorbing_man', 'victory', { choice: 'rrs-161', delay: 2 }),
      entry('taskmaster', 'victory', { rescued: ['rrs-097', 'rrs-100'] })
    ]
    const jailed = campaignLog([...before, entry('zola', 'victory', { minions: 2, hydraPrison: true, prisoners: ['core-054'] })])
    expect(jailed).toMatchObject({ minions: 2, prisoners: ['core-054'], advanced: false, rescued: ['rrs-097', 'rrs-100'] })
    const freed = campaignLog([...before, entry('zola', 'victory', { minions: 0, hydraPrison: false, prisoners: [] })])
    expect(freed).toMatchObject({ minions: 0, prisoners: [], advanced: true })
    // une victoire notée avant ces règles : ni Avancée, ni prisonniers
    expect(campaignLog([...before, entry('zola', 'victory')])).toMatchObject({ minions: null, prisoners: [], advanced: false })
  })

  it('en expert : les PV de la dernière victoire, avec ceux d\'une Basique choisie depuis ; les obligations des victoires', () => {
    const games = [
      entry('crossbones', 'victory', { choice: 'rrs-158', heroHitPoints: 10, damage: 0 }),
      entry('absorbing_man', 'victory', { choice: 'rrs-161', delay: 1, heroHitPoints: 10, damage: 4, obligation: 'rrs-165' })
    ]
    // Amélioration de Défense Basique, choisie à la fin de L'Homme Absorbant : +3 PV, les dégâts restent
    expect(campaignLog(games).hitPoints).toEqual({ current: 9, max: 13, damage: 4 })
    expect(campaignLog(games).obligations).toEqual(['rrs-165'])
    // une défaite sans retour aux PV ne change ni les PV ni les obligations
    expect(campaignLog([...games, entry('taskmaster', 'defeat', { heroHitPoints: 10, damage: 13 })]))
      .toMatchObject({ hitPoints: { current: 9, max: 13, damage: 4 }, obligations: ['rrs-165'], healed: null })
    // perdue après être revenu à tous ses PV : l'obligation reste (secrète, pas encore parmi les obligations révélées)
    // et le héros garde tous ses PV pour rejouer le scénario
    const lost = [...games, entry('taskmaster', 'defeat', { obligation: 'rrs-163' })]
    expect(campaignLog(lost)).toMatchObject({ hitPoints: { current: 13, max: 13, damage: 0 }, obligations: ['rrs-165'], healed: 'rrs-163' })
    const replay = campaignSetupCards(campaignLog(lost), { scenario: 'taskmaster', expert: true })
    expect(replay).toMatchObject({ obligations: ['rrs-165'], heal: true, healObligation: 'rrs-163' })
    expect(replay).not.toHaveProperty('damage')
    // rejouée et gagnée : l'obligation est révélée, au registre ; plus rien en attente
    const won = campaignLog([...lost, { ...entry('taskmaster', 'victory', { rescued: [], heroHitPoints: 10, damage: 2, obligation: 'rrs-163' }), uid: 'rejouee' }])
    expect(won).toMatchObject({ obligations: ['rrs-165', 'rrs-163'], healed: null, hitPoints: { current: 11, max: 13, damage: 2 } })
  })

  it('une victoire sans amélioration choisie attend ce choix', () => {
    const log = campaignLog([entry('crossbones', 'victory', { weapons: [] })])
    expect(log.pending).toEqual({ uid: 'crossbones-victory', scenario: 'crossbones', choice: { label: 'amélioration Tech', cardIds: TECH_UPGRADES } })
    expect(campaignLog([entry('crossbones', 'victory', { choice: 'rrs-156' }), entry('absorbing_man', 'victory', { delay: 0 })]).pending.choice.cardIds).toBe(BASIC_UPGRADES)
  })

  it('rangé par place (fenêtre « Campagnes ») : une place de cartes par scénario, les armes, les obligations', () => {
    expect(campaignBoard([])).toEqual({ cards: [[], [], [], []], weapons: [], obligations: [[], [], [], []] })
    const games = [
      entry('crossbones', 'victory', { choice: 'rrs-158', weapons: ['rrs-072', 'rrs-073'] }),
      entry('absorbing_man', 'victory', { choice: 'rrs-161', delay: 3, usedUpgrades: ['rrs-158'] }),
      entry('taskmaster', 'victory', { rescued: ['rrs-097', 'rrs-100'], obligation: 'rrs-164' })
    ]
    expect(campaignBoard(games)).toEqual({
      cards: [[{ id: 'rrs-158', used: true }], [{ id: 'rrs-161' }], [{ id: 'rrs-097' }, { id: 'rrs-100' }], []],
      weapons: ['rrs-072', 'rrs-073'],
      obligations: [[], [{ id: 'rrs-164' }], [], []]
    })
    // Zola : la Basique sur sa face Avancée, ou les alliés restés en prison
    expect(campaignBoard([...games, entry('zola', 'victory', { minions: 1, hydraPrison: false, prisoners: [] })]).cards[3]).toEqual([{ id: 'rrs-161', back: true }])
    expect(campaignBoard([...games, entry('zola', 'victory', { minions: 1, hydraPrison: true, prisoners: ['core-054'] })]).cards[3]).toEqual([{ id: 'core-054', prisoner: true }])
    // l'obligation d'une partie perdue reste secrète : elle n'est pas encore montrée au registre
    expect(campaignBoard([...games, entry('zola', 'defeat', { obligation: 'rrs-163' })]).obligations[2]).toEqual([])
  })

  it('les cartes de la partie suivante ; aucune : null', () => {
    expect(campaignSetupCards(campaignLog([]))).toBeNull()
    expect(campaignSetupCards({ upgrades: ['rrs-158'], weapons: ['rrs-072'], rescued: ['rrs-100', 'inconnue'], delay: 2, pending: null }))
      .toEqual({ upgrades: ['rrs-158'], encounter: ['rrs-072'], allies: ['rrs-100'] })
  })

  it('Crâne Rouge : la menace des jetons Retard, et en expert une carte Rencontre par sbire noté ; Zola : prisonniers, Avancée', () => {
    const log = {
      ...campaignLog([]), upgrades: ['rrs-158', 'rrs-161'], advanced: true, delay: 3, minions: 2, prisoners: ['core-054'],
      obligations: ['rrs-165'], hitPoints: { current: 9, max: 13, damage: 4 }
    }
    const common = { upgrades: ['rrs-158', 'rrs-161'], encounter: [], allies: [], advanced: true, excluded: ['core-054'], obligations: ['rrs-165'], damage: 4 }
    expect(campaignSetupCards(log, { scenario: 'zola', expert: true })).toEqual(common)
    expect(campaignSetupCards(log, { scenario: 'red_skull', expert: false })).toEqual({ ...common, threat: 3 })
    expect(campaignSetupCards(log, { scenario: 'red_skull', expert: true })).toEqual({ ...common, threat: 3, dealt: 2 })
  })

  it('l\'obligation de campagne tirée au hasard : parmi celles que la campagne n\'a pas encore prises, jamais deux fois la même', () => {
    expect(OBLIGATION_IDS).toEqual(['rrs-163', 'rrs-164', 'rrs-165', 'rrs-166'])
    expect(drawCampaignObligation([], () => 0)).toBe('rrs-163')
    // Algorithme de Zola déjà pris (malgré les 4 exemplaires de la boîte) : il ne sort plus
    expect(drawCampaignObligation(['rrs-163'], () => 0)).toBe('rrs-164')
    // le tirage se fait parmi les restantes, chacune une fois
    const counts = []
    expect(drawCampaignObligation(['rrs-163', 'rrs-165'], count => { counts.push(count); return 1 })).toBe('rrs-166')
    expect(counts).toEqual([2])
    // les quatre prises : il n'en reste plus
    expect(drawCampaignObligation(OBLIGATION_IDS, () => 0)).toBeNull()
  })
})

describe('registre de campagne : la mise en place de la partie suivante', () => {
  it('améliorations en jeu avec leurs PV, armes dans le paquet Rencontre, alliés secourus dans le paquet', () => {
    const plain = game({ scenario: 'zola', modulars: ['under_attack'] })
    const s = game({ scenario: 'zola', modulars: ['under_attack'], campaignCards: { upgrades: ['rrs-158', 'rrs-161'], encounter: ['rrs-072', 'rrs-075'], allies: ['rrs-100'] } })
    expect(ofDefinition(s, 'rrs-158').map(card => [card.zone, card.owner, card.faceUp])).toEqual([['table', 'player', true]])
    expect(ofDefinition(s, 'rrs-161').map(card => card.zone)).toEqual(['table'])
    // Amélioration de Défense Basique : +3 PV
    expect(s.counters[0].value).toBe(plain.counters[0].value + 3)
    expect([...ofDefinition(s, 'rrs-072'), ...ofDefinition(s, 'rrs-075')].map(card => [card.zone, card.owner])).toEqual([['encounterDeck', 'encounter'], ['encounterDeck', 'encounter']])
    expect(E.cardsInZone(s, 'encounterDeck').length).toBe(E.cardsInZone(plain, 'encounterDeck').length + 2)
    const [elektra] = ofDefinition(s, 'rrs-100')
    expect(['playerDeck', 'hand']).toContain(elektra.zone)
    expect(elektra.owner).toBe('player')
    expect(s.setup.campaignCards).toEqual({ upgrades: ['rrs-158', 'rrs-161'], encounter: ['rrs-072', 'rrs-075'], allies: ['rrs-100'] })
    expect(E.startingCardsInPlay(s).map(card => card.definitionId).sort()).toEqual(['rrs-158', 'rrs-161'])
    expect(s.log.map(line => line.text)).toContain('Registre de campagne : « Canon Laser » et « Amélioration de Défense Basique » en jeu (+3 PV), « Fusil Laser » et « Exo-Costume » dans le paquet Rencontre, « Elektra » dans votre paquet.')
  })

  it('Crâne Rouge en expert : Basique Avancée, prisonnier hors du paquet, obligations, dégâts gardés, Retard, une carte Rencontre par sbire', () => {
    const ownAlly = PRECON_DECKS.spider_man.map(([definitionId]) => definitionId)
      .find(definitionId => DEFINITION_BY_ID[definitionId]?.type === 'ally' && DEFINITION_BY_ID[definitionId]?.set === 'spider_man')
    const plain = game({ scenario: 'red_skull', expert: true, campaignCards: { upgrades: ['rrs-158', 'rrs-161'] } })
    const s = game({
      scenario: 'red_skull', expert: true,
      campaignCards: { upgrades: ['rrs-158', 'rrs-161'], encounter: [], allies: [], advanced: true, excluded: [ownAlly], obligations: ['rrs-165'], damage: 4, threat: 3, dealt: 2 }
    })
    // la Basique sur sa face Avancée (mêmes PV) ; la Tech sur sa face A
    expect(ofDefinition(s, 'rrs-161').map(card => [card.zone, card.side])).toEqual([['table', 1]])
    expect(ofDefinition(s, 'rrs-158').map(card => card.side)).toEqual([0])
    // l'allié resté sous Prison d'Hydra n'est plus dans le paquet
    expect(ofDefinition(plain, ownAlly).length).toBeGreaterThan(0)
    expect(ofDefinition(s, ownAlly)).toEqual([])
    // l'obligation déjà prise, dans le paquet du joueur (dos bleu ; la main de départ a pu la piocher) ; les cartes
    // Rencontre reçues n'en sont pas
    const [taken, ...others] = ofDefinition(s, 'rrs-165')
    expect(others).toEqual([])
    expect(taken.owner).toBe('player')
    expect(['playerDeck', 'hand']).toContain(taken.zone)
    // les dégâts gardés, sur les PV avec la Basique ; la menace des jetons Retard ; deux cartes Rencontre pour vous
    expect(s.counters[0].value).toBe(plain.counters[0].value - 4)
    expect(s.counters[2].value).toBe(plain.counters[2].value + 3)
    // (Crâne Rouge (II), premier en expert, vous en donne déjà une)
    const dealtCount = state => state.cards.filter(card => card.dealtToPlayer && !card.faceUp).length
    expect(dealtCount(s)).toBe(dealtCount(plain) + 2)
    expect(E.cardsInZone(s, 'encounterDeck').length).toBe(E.cardsInZone(plain, 'encounterDeck').length - 2)
    const note = s.log.map(line => line.text).find(text => text.startsWith('Registre de campagne'))
    expect(note).toContain('« Amélioration de Défense Avancée » en jeu')
    expect(note).toContain('prisonnier d\'Hydra, hors de votre paquet')
    expect(note).toContain(`${plain.counters[0].value - 4} PV sur ${plain.counters[0].value}`)
    expect(note).toContain('3 menaces sur la manigance principale (jetons Retard)')
    expect(note).toContain('(2 sbires engagés à la fin de Zola)')
  })

  it('en expert, retour à tous ses PV : une obligation de campagne tirée au hasard, secrète, la même à « Recommencer »', () => {
    const options = { scenario: 'taskmaster', modulars: ['weapon_master'], expert: true, campaignCards: { upgrades: [], encounter: [], allies: [], obligations: ['rrs-165'], heal: true } }
    const s = game(options)
    const drawn = s.setup.campaignCards.healObligation
    expect(OBLIGATION_IDS).toContain(drawn)
    // jamais celle que la campagne a déjà
    expect(drawn).not.toBe('rrs-165')
    // les deux dans le paquet du joueur (la main de départ a pu en piocher une)
    const obligations = s.cards.filter(card => OBLIGATION_IDS.includes(card.definitionId))
    expect(obligations).toHaveLength(2)
    expect(obligations.every(card => card.owner === 'player' && ['playerDeck', 'hand'].includes(card.zone))).toBe(true)
    expect(E.cardsInZone(s, 'encounterDeck').some(card => OBLIGATION_IDS.includes(card.definitionId))).toBe(false)
    expect(s.counters[0].value).toBe(E.definitionOf(s.cards.find(card => card.isIdentity)).hitPoints)
    const note = s.log.map(line => line.text).find(text => text.startsWith('Registre de campagne'))
    expect(note).toContain('gardée secrète')
    if (drawn !== 'rrs-165') expect(note).not.toContain(DEFINITION_BY_ID[drawn].name)
    // « Recommencer » : la mise en place de la partie, avec la même obligation
    expect(game({ ...options, campaignCards: s.setup.campaignCards }).setup.campaignCards.healObligation).toBe(drawn)
  })
})

describe('le deck de la campagne : 40 cartes, sans les alliés prisonniers d’Hydra', () => {
  // l'allié du héros, dans son précon (Black Cat pour Spider-Man)
  const ownAlly = PRECON_DECKS.spider_man.map(([definitionId]) => definitionId)
    .find(definitionId => DEFINITION_BY_ID[definitionId]?.type === 'ally' && DEFINITION_BY_ID[definitionId]?.set === 'spider_man')
  const copiesOfAlly = PRECON_DECKS.spider_man.find(([definitionId]) => definitionId === ownAlly)[1]

  it('un précon compte ses 40 cartes, sans son identité, son obligation ni son set Némésis', () => {
    expect(campaignDeckCheck(PRECON_DECKS.spider_man)).toEqual({ size: MIN_DECK_SIZE, removed: [], valid: true })
    // un prisonnier qui n'est pas dans le deck ne change rien
    expect(campaignDeckCheck(PRECON_DECKS.spider_man, ['core-054'].filter(id => id !== ownAlly))).toMatchObject({ size: MIN_DECK_SIZE, valid: true })
  })

  it('son allié en prison : le deck n’a plus ses 40 cartes, il faut en changer', () => {
    const check = campaignDeckCheck(PRECON_DECKS.spider_man, [ownAlly])
    expect(check).toEqual({ size: MIN_DECK_SIZE - copiesOfAlly, removed: [ownAlly], valid: false })
    const problem = campaignDeckProblem(check, 'précon Justice')
    expect(problem).toContain(`Le deck « précon Justice » n'a plus que ${MIN_DECK_SIZE - copiesOfAlly} cartes`)
    expect(problem).toContain(`« ${DEFINITION_BY_ID[ownAlly].name} »`)
    expect(problem).toContain('Changez de deck')
  })

  it('un deck qui a encore 40 cartes sans le prisonnier reste valide ; sans lui, rien à dire', () => {
    const other = PRECON_DECKS.spider_man.map(([definitionId]) => definitionId)
      .find(definitionId => definitionId !== ownAlly && ['event', 'support', 'upgrade', 'resource'].includes(DEFINITION_BY_ID[definitionId]?.type))
    const bigger = [...PRECON_DECKS.spider_man, [other, copiesOfAlly]]
    expect(campaignDeckCheck(bigger, [ownAlly])).toEqual({ size: MIN_DECK_SIZE, removed: [ownAlly], valid: true })
    const without = PRECON_DECKS.spider_man.filter(([definitionId]) => definitionId !== ownAlly).concat([[other, copiesOfAlly]])
    expect(campaignDeckCheck(without, [ownAlly])).toEqual({ size: MIN_DECK_SIZE, removed: [], valid: true })
    expect(campaignDeckProblem(campaignDeckCheck(without, [ownAlly]))).toBe('')
  })
})
