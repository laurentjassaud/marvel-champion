import { describe, it, expect } from 'vitest'
import { parseMarvelCdbLink, marvelCdbDefinition, entryTokensFromCardText, carriesTokensFromCardText, fetchMarvelCdbDeck, readMissingSetAsideCards, IMPORT_REVISION } from './marvelcdb.js'
import { DEFINITION_BY_ID, DEFINITION_BY_CODE, PRECON_DECKS, addImportedDefinitions } from './data.js'
import * as E from './engine.js'

const SITE = 'https://fr.marvelcdb.com'
const API = `${SITE}/api/public/`
const DECK = { id: 69334, name: 'Natasha', hero_code: '08001a', hero_name: 'Black Widow', slots: { '08002': 1, 12019: 2, 99001: 1 } }

// a fake MarvelCDB: known paths answer their JSON, the others an empty body (as an unknown decklist
// does); an Error value is thrown, as fetch does when a private deck redirects to the login page
function fakeApi(routes) {
  const calls = []
  const fetchFn = async url => {
    const path = url.replace(API, '')
    calls.push(path)
    const body = routes[path]
    if (body instanceof Error) throw body
    return { ok: true, text: async () => (body ? JSON.stringify(body) : '') }
  }
  return { fetchFn, calls }
}

// Gambit as the API describes it (abridged): identity with its alter ego, pack with obligation and nemesis
const GAMBIT = {
  code: '37001a', type_code: 'hero', faction_code: 'hero', card_set_code: 'gambit', pack_code: 'gambit', name: 'Gambit', real_name: 'Gambit',
  quantity: 1, health: 9, hand_size: 5, imagesrc: '/bundles/cards/37001a.png',
  linked_card: { code: '37001b', type_code: 'alter_ego', name: 'Remy LeBeau', hand_size: 6, health: 9, imagesrc: '/bundles/cards/37001b.png' }
}
const card = (code, type, faction, set, name, extra = {}) => ({ code, type_code: type, faction_code: faction, card_set_code: set, name, real_name: name, quantity: 1, imagesrc: `/bundles/cards/${code}.png`, ...extra })
const GAMBIT_PACK = [
  GAMBIT,
  card('37006', 'event', 'hero', 'gambit', 'Carte Chargée', { quantity: 3 }),
  card('37025', 'obligation', 'encounter', 'gambit', 'Les Affaires de la Guilde'),
  card('37026', 'minion', 'encounter', 'gambit_nemesis', 'Belladonna', { health: 5, traits: 'Assassin. Élite.', text: 'Coup Rapide. Ténacité.\n[star] Réponse forcée…' }),
  card('37027', 'side_scheme', 'encounter', 'gambit_nemesis', 'La Guilde des Assassins', { base_threat: 4 }),
  card('37028', 'minion', 'encounter', 'gambit_nemesis', 'Assassin de la Guilde', { quantity: 2, health: 3 }),
  card('37032', 'minion', 'encounter', 'exodus', 'Exodus') // a modular set of the pack: not the hero's
]

describe('MarvelCDB : lien ou numéro', () => {
  it('reconnaît les liens de decklist et de deck, et un numéro seul', () => {
    expect(parseMarvelCdbLink('https://fr.marvelcdb.com/decklist/view/69334/black-widow-cc-campaign-1.0')).toEqual({ kind: 'decklist', id: '69334' })
    expect(parseMarvelCdbLink('  marvelcdb.com/deck/view/123456 ')).toEqual({ kind: 'deck', id: '123456' })
    expect(parseMarvelCdbLink('https://marvelcdb.com/deck/edit/42')).toEqual({ kind: 'deck', id: '42' })
    expect(parseMarvelCdbLink('69334')).toEqual({ kind: null, id: '69334' })
    expect(parseMarvelCdbLink('https://example.com/decklist/view/1')).toBeNull()
    expect(parseMarvelCdbLink('')).toBeNull()
  })
})

describe('MarvelCDB : cartes lues sur le site', () => {
  it('identité : alter ego au dos, tailles de main, PV, images du site', () => {
    expect(marvelCdbDefinition(GAMBIT)).toMatchObject({
      id: 'cdb-37001a', code: '37001a', name: 'Gambit', type: 'hero', set: 'gambit', hitPoints: 9, handSize: 5, landscape: false,
      backName: 'Remy LeBeau', backType: 'alter_ego', backHandSize: 6, imageUrl: `${SITE}/bundles/cards/37001a.png`, backImageUrl: `${SITE}/bundles/cards/37001b.png`
    })
  })

  it('carte recto verso sous un seul code (Intangible / Dense de Vision) : sa face B, qui se retourne sur la table', () => {
    const intangible = card('26002', 'upgrade', 'hero', 'vision', 'Intangible', {
      double_sided: true, back_name: 'Dense', imagesrc: '/bundles/cards/26002a.jpg', backimagesrc: '/bundles/cards/26002b.png'
    })
    const definition = marvelCdbDefinition(intangible)
    expect(definition).toMatchObject({
      backName: 'Dense', backType: 'upgrade', imageUrl: `${SITE}/bundles/cards/26002a.jpg`, backImageUrl: `${SITE}/bundles/cards/26002b.png`
    })
    // une carte simple n'a pas de face B
    expect(marvelCdbDefinition(card('26003', 'ally', 'hero', 'vision', 'Vivian')).backName).toBeUndefined()
    // une ancienne fiche (sans `revision`, sans face B), gardée avec un deck : la nouvelle la remplace sur place
    const { backName, backType, backImageUrl, revision, ...oldDefinition } = definition
    addImportedDefinitions([oldDefinition])
    const sameObject = DEFINITION_BY_ID['cdb-26002']
    expect(sameObject.backName).toBeUndefined()
    addImportedDefinitions([definition])
    expect(DEFINITION_BY_ID['cdb-26002']).toBe(sameObject)
    expect(DEFINITION_BY_CODE['26002']).toMatchObject({ backName: 'Dense', revision: definition.revision })
    // l'inverse ne se fait pas : une fiche plus ancienne ne remplace pas une plus récente
    addImportedDefinitions([oldDefinition])
    expect(DEFINITION_BY_ID['cdb-26002'].backName).toBe('Dense')
    // sur la table, « retourner » passe d'une face à l'autre, au lieu de la mettre face cachée
    const game = { cards: [{ id: 'v1', definitionId: 'cdb-26002', owner: 'player', zone: 'table', side: 0, faceUp: true, x: 0, y: 0 }], log: [] }
    E.flipCard(game, game.cards[0])
    expect(game.cards[0]).toMatchObject({ side: 1, faceUp: true })
    expect(E.cardName(game.cards[0])).toBe('Dense')
  })

  it('manigance annexe à l\'horizontale avec sa menace de départ, Ténacité, traits, manigance annexe de joueur', () => {
    const [, , , bella, guild] = GAMBIT_PACK
    expect(marvelCdbDefinition(guild)).toMatchObject({ type: 'side_scheme', landscape: true, startingThreat: 4 })
    expect(marvelCdbDefinition(guild).extraThreatPerHero).toBeUndefined()
    // the threat its "When Revealed" adds per hero, or its Hinder keyword; not under a condition
    const extra = realText => marvelCdbDefinition(card('99014', 'side_scheme', 'encounter', 'x_nemesis', 'Plan', { base_threat: 3, real_text: realText })).extraThreatPerHero
    expect(extra('<b>When Revealed</b>: Place an additional 1[per_hero] threat here.')).toBe(1)
    expect(extra('Hinder 2[per_hero]. <i>(When revealed, place 2[per_hero] threat here.)</i>')).toBe(2)
    expect(extra('<b>When Revealed (Norman Osborn)</b>: Place an additional 1[per_hero] threat here.')).toBeUndefined()
    expect(marvelCdbDefinition(bella)).toMatchObject({ type: 'minion', hitPoints: 5, toughness: true, traits: ['assassin', 'élite'] })
    expect(marvelCdbDefinition(card('99010', 'player_side_scheme', 'hero', 'x', 'Plan'))).toMatchObject({ type: 'side_scheme', landscape: true })
    expect(marvelCdbDefinition({ ...card('99011', 'event', 'basic', null, 'Sans image'), imagesrc: null }).imageUrl).toBeNull()
    // the player upgrades keep their traits (Iron Man counts the Tech ones), not the other player cards
    expect(marvelCdbDefinition(card('99012', 'upgrade', 'basic', null, 'Gadget', { traits: 'Objet. Tech.' })).traits).toEqual(['objet', 'tech'])
    expect(marvelCdbDefinition(card('99013', 'event', 'basic', null, 'Coup', { traits: 'Attaque.' })).traits).toBeUndefined()
  })

  it('jetons d\'entrée en jeu : Utilisations, « entre en jeu avec », par joueur, texte anglais', () => {
    const team = card('99020', 'support', 'basic', null, 'Équipe', { text: 'Utilisations (3 jetons Soin). <i>(Entre en jeu avec 3 jetons. Quand il n\'y en a plus, défaussez cette carte)</i>' })
    expect(marvelCdbDefinition(team)).toMatchObject({ entryTokens: 3, entryTokenName: 'Soin' })
    expect(entryTokensFromCardText({ text: 'Hawkeye entre en jeu avec 4 jetons Flèche sur lui.' })).toEqual({ entryTokens: 4, entryTokenName: 'Flèche' })
    expect(entryTokensFromCardText({ text: 'Attachez cette carte à Crossbones. Utilisations (2[per_hero] jetons Munition).' })).toEqual({ entryTokens: 2, entryTokenName: 'Munition' })
    expect(entryTokensFromCardText({ text: 'Utilisations (1 jeton Fureur, plus 1[per_hero] jeton Fureur supplémentaire).' })).toEqual({ entryTokens: 2, entryTokenName: 'Fureur' })
    // the French text not translated yet: the number from the English one
    expect(entryTokensFromCardText({ text: 'Attach to Batroc. Uses (4 leap counters).', real_text: 'Attach to Batroc. Uses (4 leap counters).' })).toEqual({ entryTokens: 4 })
    // Ténacité is a status card, not counters
    expect(entryTokensFromCardText({ text: 'Ténacité. <i>(Ce personnage entre en jeu avec une carte d\'état Tenace.)</i>', real_text: 'Toughness. <i>(This character enters play with a tough status card.)</i>' })).toEqual({})
    expect(marvelCdbDefinition(card('99021', 'event', 'basic', null, 'Rien')).entryTokens).toBeUndefined()
    // Ténacité without its period (Kang I), and a mere Tenace status card given by an effect
    expect(marvelCdbDefinition(card('99022', 'villain', 'encounter', 'x', 'Kang', { text: 'Ténacité [star] <b>Interruption forcée</b> : …' })).toughness).toBe(true)
    expect(marvelCdbDefinition(card('99023', 'event', 'basic', null, 'Bouclier', { text: 'Donnez une carte d\'état Tenace à un allié.' })).toughness).toBeUndefined()
  })

  it('allié qui reçoit des jetons pendant la partie (Bishop) : lu dans le texte anglais, il prend des jetons sur la table', () => {
    const bishop = card('37011', 'ally', 'justice', null, 'Bishop', {
      health: 3,
      real_text: 'Response: After an enemy attacks you, place 1 energy counter here.\n[star] Interrupt: When Bishop attacks, remove each energy counter from him → for each counter discarded this way, he gets +2 ATK for this attack (to a maximum of +6 ATK).'
    })
    expect(marvelCdbDefinition(bishop)).toMatchObject({ carriesTokens: true, revision: IMPORT_REVISION })
    const text = (name, realText, type = 'ally') => carriesTokensFromCardText(type, { real_name: name, real_text: realText })
    expect(text('Jack Flag', 'Response: After Jack Flag thwarts, place 1 ammo counter on him.')).toEqual({ carriesTokens: true })
    expect(text('Boom Boom', 'Action: Exhaust Boom Boom → add 1 boom counter to her.')).toEqual({ carriesTokens: true })
    expect(text('Jolt', 'Hero Action: Exhaust your hero → place 1 parley counter on Jolt.', 'minion')).toEqual({ carriesTokens: true })
    // ses jetons sur une autre carte : pas sur lui (Bang Bang sur un ennemi, Cyclope sur la Force Phénix, Malicia sur l'identité)
    expect(text('Boom Boom', 'Response: After Boom Boom attacks an enemy, place 1 bomb counter on it.')).toEqual({})
    expect(text('Cyclops', 'Response: After Cyclops enters play, place 2 power counters on Phoenix Force.')).toEqual({})
    expect(text('Rogue', 'Reduce the cost to play Rogue by 1 for each charge counter on your identity.')).toEqual({})
    // une autre sorte de carte : ses jetons passent déjà par le menu
    expect(text('Bishop', 'Place 1 energy counter here.', 'support')).toEqual({})
    // sur la table : dégâts (boutons + et −) et jetons (menu, J), à leur place
    addImportedDefinitions([marvelCdbDefinition(bishop)])
    const ally = { id: 'test-bishop', definitionId: 'cdb-37011', owner: 'player', zone: 'table', side: 0, faceUp: true, exhausted: false, x: 0, y: 0, zIndex: 0, damage: 0, threat: 0, tokens: 0 }
    expect(E.characterTakesTokens(ally)).toBe(true)
    const game = { cards: [ally], counters: [], log: [] }
    expect(E.counterStepKindOf(game, ally)).toBe('damage')
  })
})

describe('MarvelCDB : import', () => {
  it('lit la decklist, ne demande que les cartes inconnues, suit les réimpressions, lit les autres sur le site', async () => {
    const api = fakeApi({
      'decklist/69334.json': DECK,
      'card/12019.json': { code: '12019', name: 'Premiers Soins', duplicate_of_code: '01086' },
      'card/99001.json': card('99001', 'event', 'justice', null, 'Carte Future', { quantity: 2 })
    })
    const r = await fetchMarvelCdbDeck('https://marvelcdb.com/decklist/view/69334/natasha-1.0', api.fetchFn)
    expect(r).toMatchObject({ hero: 'black_widow', heroName: 'Black Widow', title: 'Natasha', unknownCount: 0, missing: [] })
    expect(r.deckList.map(([id, q]) => `${q}x ${DEFINITION_BY_ID[id].name}`).sort()).toEqual(['1x Black Widow', '1x Carte Future', '1x Le Soldat de l\'Hiver', '2x Premiers Soins'])
    expect(DEFINITION_BY_CODE['99001']).toMatchObject({ id: 'cdb-99001', pack: 'marvelcdb', imageUrl: `${SITE}/bundles/cards/99001.png` })
    expect(api.calls.sort()).toEqual(['card/12019.json', 'card/99001.json', 'decklist/69334.json'])
  })

  it('héros absent de la table : son identité, son obligation et son set Némésis viennent de sa boîte', async () => {
    const api = fakeApi({
      'decklist/7.json': { name: 'Ragin\' Cajun', hero_code: '37001a', hero_name: 'Gambit', slots: { 37006: 3, '01088': 1, 37020: 2 } },
      'card/37001a.json': GAMBIT,
      'cards/gambit.json': GAMBIT_PACK,
      'card/37006.json': GAMBIT_PACK[1],
      // a reprint of a card not in the game: the original printing (which has the image)
      'card/37020.json': { ...card('37020', 'event', 'basic', null, 'Frappe et Court'), duplicate_of_code: '18020', imagesrc: null },
      'card/18020.json': card('18020', 'event', 'basic', null, 'Frappe et Court', { quantity: 3 })
    })
    const r = await fetchMarvelCdbDeck('7', api.fetchFn)
    expect(r).toMatchObject({ hero: 'gambit', title: 'Ragin\' Cajun', unknownCount: 0 })
    expect(r.deckList.map(([id, q]) => `${q}x ${id}`).sort()).toEqual(['1x cdb-37001a', '2x cdb-18020', '3x cdb-37006', `1x ${DEFINITION_BY_CODE['01088'].id}`].sort())
    expect(DEFINITION_BY_CODE['37025']).toMatchObject({ type: 'obligation', set: 'gambit' })
    // Exodus, du set modulaire du paquet : pas importé, la table a déjà sa fiche (sets des paquets héros, data.js)
    expect(DEFINITION_BY_CODE['37032']).toMatchObject({ id: 'cdb-37032', pack: 'hero_modulars' })

    // the game: alter ego Remy LeBeau, obligation in the encounter deck, nemesis aside; the cards stay with it
    const s = E.newGame({ hero: r.hero, deckList: r.deckList, scenario: 'rhino', modulars: ['bomb_scare'], expert: false, label: 'Ragin\' Cajun' }, { w: 1200, h: 700, cw: 80 })
    const id = E.identityCard(s)
    expect(E.cardName(id)).toBe('Remy LeBeau')
    expect(s.counters[0]).toMatchObject({ label: 'GAMBIT', value: 9 })
    expect(E.cardsInZone(s, 'hand')).toHaveLength(6)
    expect(E.cardsInZone(s, 'encounterDeck').some(c => c.definitionId === 'cdb-37025')).toBe(true)
    expect(E.cardsInZone(s, 'setAside').filter(c => E.definitionOf(c).set === 'gambit_nemesis').map(c => c.definitionId).sort()).toEqual(['cdb-37026', 'cdb-37027', 'cdb-37028', 'cdb-37028'])
    expect(s.setup.importedDefinitions.map(d => d.id).sort()).toEqual(['cdb-18020', 'cdb-37001a', 'cdb-37006', 'cdb-37025', 'cdb-37026', 'cdb-37027', 'cdb-37028'])
    expect(s.setup.importedDefinitions[0].pack).toBeUndefined()
  })

  it('Iceberg : ses Pris Dans la Glace, hors de la liste du deck, sont lus dans sa boîte et mis de côté au début de la partie', async () => {
    const iceman = {
      code: '46001a', type_code: 'hero', faction_code: 'hero', card_set_code: 'iceman', pack_code: 'iceman', name: 'Iceberg', real_name: 'Iceman',
      quantity: 1, health: 11, hand_size: 5, imagesrc: '/bundles/cards/46001a.png',
      linked_card: { code: '46001b', type_code: 'alter_ego', name: 'Bobby Drake', hand_size: 6, health: 11, imagesrc: '/bundles/cards/46001b.png' }
    }
    const frostbite = card('46002', 'upgrade', 'hero', 'iceman_frostbite', 'Pris Dans la Glace', { quantity: 6, traits: 'Condition. Glace.' })
    const api = fakeApi({
      'decklist/8.json': { name: 'Glaçon', hero_code: '46001a', hero_name: 'Iceman', slots: { 46003: 2, '01088': 1 } },
      'card/46001a.json': iceman,
      'cards/iceman.json': [iceman, frostbite, card('46003', 'event', 'hero', 'iceman', 'Mur de Glace', { quantity: 2 })],
      'card/46003.json': card('46003', 'event', 'hero', 'iceman', 'Mur de Glace', { quantity: 2 })
    })
    const r = await fetchMarvelCdbDeck('8', api.fetchFn)
    expect(r.hero).toBe('iceman')
    expect(r.deckList.some(([id]) => id === 'cdb-46002')).toBe(false)
    expect(DEFINITION_BY_CODE['46002']).toMatchObject({ id: 'cdb-46002', name: 'Pris Dans la Glace', set: 'iceman_frostbite' })
    const s = E.newGame({ hero: r.hero, deckList: r.deckList, scenario: 'rhino', modulars: ['bomb_scare'], expert: false, deckLabel: 'Glaçon' }, { width: 1200, height: 700, cardWidth: 80 })
    expect(E.cardsInZone(s, 'heroSetAside').map(c => c.definitionId)).toEqual(Array(6).fill('cdb-46002'))
    expect(s.setup.importedDefinitions.map(d => d.id)).toContain('cdb-46002')
  })

  it('Angel et SP//dr : leur identité est assemblée avec d\'autres cartes de leur boîte (troisième face, alter ego, combinaison)', async () => {
    const hero = (code, set, name, linked, extra = {}) => ({ ...card(code, 'hero', 'hero', set, name, { hand_size: 5, health: 12, ...extra }), pack_code: set, linked_card: linked })
    // Angel : Archangel, sa troisième face, est une carte à part (42001c)
    const angel = hero('42001a', 'angel', 'Angel', { code: '42001b', type_code: 'alter_ego', name: 'Warren Worthington III', hand_size: 6, imagesrc: '/bundles/cards/42001b.png' })
    const archangel = card('42001c', 'hero', 'hero', 'angel', 'Archangel', { hand_size: 5, health: 12 })
    const angelApi = fakeApi({
      'decklist/10.json': { name: 'Ailes', hero_code: '42001a', hero_name: 'Angel', slots: { '01088': 1 } },
      'card/42001a.json': angel,
      'cards/angel.json': [angel, archangel]
    })
    expect((await fetchMarvelCdbDeck('10', angelApi.fetchFn)).hero).toBe('angel')
    expect(DEFINITION_BY_CODE['42001a']).toMatchObject({ backName: 'Warren Worthington III', thirdName: 'Archangel', thirdHandSize: 5, thirdCode: '42001c', forms: ['Angel', 'Archangel'] })
    const layout = { width: 1200, height: 700, cardWidth: 80 }
    const angelGame = E.newGame({ hero: 'angel', deckList: [['cdb-42001a', 1], [DEFINITION_BY_CODE['01088'].id, 3]], scenario: 'rhino', modulars: ['bomb_scare'], expert: false, deckLabel: 'Ailes' }, layout)
    E.setIdentityForm(angelGame, E.identityCard(angelGame), 2)
    expect(E.cardName(E.identityCard(angelGame))).toBe('Archangel')
    expect(E.handSize(angelGame)).toBe(5)

    // SP//dr : la carte héros (SP//dr Suit) a la combinaison Inactive au dos ; l'alter ego est Peni Parker, au dos de
    // laquelle est la carte « SP//dr »
    const suit = hero('31001a', 'spdr', 'SP//dr Suit', { code: '31001b', type_code: 'support', name: 'SP//dr Suit', imagesrc: '/bundles/cards/31001b.png' }, { hand_size: 3, health: 14 })
    const suitBack = card('31001b', 'support', 'hero', 'spdr', 'SP//dr Suit')
    const peni = card('31002a', 'alter_ego', 'hero', 'spdr', 'Peni Parker', { hand_size: 4, health: 14, linked_card: { code: '31002b', type_code: 'upgrade', name: 'SP//dr' } })
    const spdrBack = card('31002b', 'upgrade', 'hero', 'spdr', 'SP//dr')
    const spdrApi = fakeApi({
      'decklist/11.json': { name: 'Pilote', hero_code: '31001a', hero_name: 'SP//dr', slots: { '01088': 1 } },
      'card/31001a.json': suit,
      'cards/spdr.json': [suit, suitBack, peni, spdrBack]
    })
    expect((await fetchMarvelCdbDeck('11', spdrApi.fetchFn)).hero).toBe('spdr')
    expect(DEFINITION_BY_CODE['31001a']).toMatchObject({ name: 'SP//dr Suit', handSize: 3, backName: 'Peni Parker', backType: 'alter_ego', backHandSize: 4, backCode: '31002a' })
    expect(DEFINITION_BY_CODE['31002b']).toMatchObject({ name: 'SP//dr', type: 'upgrade', backName: 'SP//dr Suit', backType: 'support', backCode: '31001b' })
    const spdr = E.newGame({ hero: 'spdr', deckList: [['cdb-31001a', 1], [DEFINITION_BY_CODE['01088'].id, 3]], scenario: 'rhino', modulars: ['bomb_scare'], expert: false, deckLabel: 'Pilote' }, layout)
    expect(E.cardName(E.identityCard(spdr))).toBe('Peni Parker')
    expect(E.cardsInZone(spdr, 'hand')).toHaveLength(3) // le deck n'a que 3 cartes : la main de 4 de Peni n'est pas pleine
    const [combinaison] = E.companionCards(spdr)
    expect(combinaison).toMatchObject({ side: 1, faceUp: true, zone: 'table' })
    expect(E.cardName(combinaison)).toBe('SP//dr Suit')
    expect(spdr.log.some(entry => entry.text.includes('et « SP//dr Suit » en jeu (mise en place de SP//dr Suit)'))).toBe(true)
    // en héros : SP//dr Suit, et la carte « SP//dr » de Peni ; retour en alter ego : Peni et la combinaison Inactive
    E.flipCard(spdr, E.identityCard(spdr))
    expect(E.cardName(E.identityCard(spdr))).toBe('SP//dr Suit')
    expect(E.handSize(spdr)).toBe(3)
    expect(combinaison.side).toBe(0)
    expect(E.cardName(combinaison)).toBe('SP//dr')
    expect(spdr.log.at(-1).text).toBe('Changement de forme : SP//dr Suit (héros) ; « SP//dr » se retourne avec elle.')
    E.flipCard(spdr, E.identityCard(spdr))
    expect(combinaison.side).toBe(1)
  })

  it('Elektra : son deck Ninja, de cartes Rencontre, dans le bandeau ; un clic en mélange une dans le paquet Rencontre ; Vilenie', () => {
    const layout = { width: 1200, height: 700, cardWidth: 80 }
    const elektra = marvelCdbDefinition(card('63001a', 'hero', 'hero', 'elektra', 'Elektra', { health: 10, hand_size: 5, linked_card: { code: '63001b', type_code: 'alter_ego', name: 'Elektra Natchios', hand_size: 6, health: 10 } }))
    const ninjaCards = ['63002', '63003', '63004'].map(code => marvelCdbDefinition(card(code, 'treachery', 'hero', 'elektra_ninja_deck', `Ninja ${code}`, { quantity: 2 })))
    addImportedDefinitions([elektra, ...ninjaCards])
    const deck = E.newGame({ hero: 'spider_man', deckList: [['01001a', 1], ['01088', 3]], scenario: 'rhino', modulars: ['bomb_scare'], expert: false, deckLabel: 'x' }, layout).setup.deckList.slice(1)
    const game = E.newGame({ hero: 'elektra', deckList: [['cdb-63001a', 1], ...deck], scenario: 'rhino', modulars: ['bomb_scare'], expert: false, deckLabel: 'Elektra' }, layout)
    // 2 exemplaires de chaque carte NINJA, des cartes Rencontre, face cachée
    const ninjaDeck = E.cardsInZone(game, 'heroSetAside')
    expect(ninjaDeck).toHaveLength(6)
    expect(ninjaDeck.every(c => c.owner === 'encounter' && !c.faceUp)).toBe(true)
    expect(E.heroPilesOf(game)[0]).toMatchObject({ label: 'Ninja', encounter: true, shufflesIn: true, toEncounter: true })
    // clic sur la pile : sa carte du dessus est mélangée dans le paquet Rencontre
    const encounterCount = E.cardsInZone(game, 'encounterDeck').length
    const ninja = E.shuffleTopOfHeroPileIntoEncounter(game, 'heroSetAside')
    expect(ninja.zone).toBe('encounterDeck')
    expect(E.cardsInZone(game, 'encounterDeck')).toHaveLength(encounterCount + 1)
    expect(game.log.at(-1).text).toBe('La carte du dessus du deck Ninja est mélangée dans le paquet Rencontre (deck Ninja : 5 cartes).')
    // défaussée, dans la défausse Rencontre ; mise de côté (X), mélangée dans le deck Ninja, face cachée
    E.moveCard(game, ninja, 'discard')
    expect(ninja.zone).toBe('encounterDiscard')
    E.moveCard(game, ninja, 'setAside')
    expect(ninja.zone).toBe('heroSetAside')
    expect(ninja.faceUp).toBe(false)
    expect(E.cardsInZone(game, 'heroSetAside')).toHaveLength(6)
    // Vilenie : la carte du dessus du paquet Rencontre, face cachée devant l'identité, comme boost
    const boost = E.dealVillainousBoost(game, layout)
    expect(boost).toMatchObject({ zone: 'table', faceUp: false, isBoost: true })
    expect(game.log.at(-1).text).toBe('Vilenie : une carte de boost face cachée pour « Elektra Natchios ».')
  })

  it('Elektra : un deck gardé sans son set Némésis (« elektra_by_ffg_nemesis » chez MC4DB) le fait relire dans sa boîte avant la partie', async () => {
    const layout = { width: 1200, height: 700, cardWidth: 80 }
    // un deck gardé avant : l'identité et le deck Ninja, ni l'obligation ni le set Némésis
    addImportedDefinitions([
      marvelCdbDefinition(card('63001a', 'hero', 'hero', 'elektra', 'Elektra', { health: 10, hand_size: 5, linked_card: { code: '63001b', type_code: 'alter_ego', name: 'Elektra Natchios', hand_size: 6, health: 10 } })),
      ...['63002', '63003', '63004'].map(code => marvelCdbDefinition(card(code, 'treachery', 'hero', 'elektra_ninja_deck', `Ninja ${code}`, { quantity: 2 })))
    ])
    // la boîte comme MC4DB la donne (abrégée), par le relais
    const french = (code, type, faction, set, name, extra = {}) => ({
      ...card(code, type, faction, set, name, extra), pack_code: 'elektra_by_ffg', creator: 'FFG', imagesrc: `/bundles/cards/FR/elektra_by_ffg/${code}.webp`
    })
    const relayPack = '/api/mc4db.php?pack=elektra_by_ffg'
    const api = fakeApi({
      [relayPack]: [
        french('63001a', 'hero', 'hero', 'elektra_by_ffg', 'Elektra', { health: 10, hand_size: 5, linked_to_code: '63001b' }),
        french('63001b', 'alter_ego', 'hero', 'elektra_by_ffg', 'Elektra Natchios', { health: 10, hand_size: 6 }),
        ...['63002', '63003', '63004'].map(code => french(code, 'treachery', 'encounter', 'ninja_by_ffg', `Ninja ${code}`, { quantity: 2 })),
        french('63007', 'event', 'hero', 'elektra_by_ffg', 'Coup Fatal', { quantity: 2 }),
        french('63028', 'obligation', 'encounter', 'elektra_by_ffg', 'Endoctrinée par la Main'),
        french('63029', 'minion', 'encounter', 'elektra_by_ffg_nemesis', 'Aka', { health: 6 }),
        french('63030', 'side_scheme', 'encounter', 'elektra_by_ffg_nemesis', 'Le Poing Logé dans la Main', { base_threat: 3 })
      ]
    })
    // l'obligation et le set Némésis, rangés dans les sets de MarvelCDB, en une demande ; une seule fois
    expect((await readMissingSetAsideCards('elektra', api.fetchFn)).map(d => d.id).sort()).toEqual(['cdb-63028', 'cdb-63029', 'cdb-63030'])
    expect(DEFINITION_BY_ID['cdb-63029']).toMatchObject({ name: 'Aka', set: 'elektra_nemesis' })
    expect(await readMissingSetAsideCards('elektra', api.fetchFn)).toEqual([])
    expect(api.calls).toEqual([relayPack])
    // la partie : le set Némésis de côté, l'obligation dans le paquet Rencontre
    const deck = E.newGame({ hero: 'spider_man', deckList: [['01001a', 1], ['01088', 3]], scenario: 'rhino', modulars: ['bomb_scare'], expert: false, deckLabel: 'x' }, layout).setup.deckList.slice(1)
    const game = E.newGame({ hero: 'elektra', deckList: [['cdb-63001a', 1], ...deck], scenario: 'rhino', modulars: ['bomb_scare'], expert: false, deckLabel: 'Elektra' }, layout)
    const ofZone = zone => E.cardsInZone(game, zone).map(c => c.definitionId).filter(id => id.startsWith('cdb-'))
    expect(ofZone('setAside').sort()).toEqual(['cdb-63029', 'cdb-63030'])
    expect(ofZone('encounterDeck')).toEqual(['cdb-63028'])
  })

  it('mot-clé Victoire : sa valeur, lue en tête du texte ou d\'une phrase, en anglais ou en français', () => {
    const victoryOf = (realText, text = realText) => marvelCdbDefinition(card('99003', 'player_side_scheme', 'leadership', null, 'Z', { real_text: realText, text })).victory
    expect(victoryOf('Victory 0.\nPlay only if your identity has the [[X-Men]] trait.')).toBe(0)
    expect(victoryOf('Linked (Show of Empathy). Victory 0.\nTake control of attached minion.')).toBe(0)
    expect(victoryOf('Victory -1. Does not count against your ally limit.')).toBe(-1)
    // le texte français seul (« Entrave 2[per_hero]. Victoire 2. »)
    expect(victoryOf('', 'Entrave 2[per_hero]. Victoire 2.\n<b>Une fois révélée</b> : …')).toBe(2)
    // la pile de victoire nommée dans un texte, le nom d'une carte : pas le mot-clé
    expect(victoryOf('Forced Interrupt: add Show of Empathy to the victory display.')).toBeUndefined()
    expect(victoryOf('<b>Interrupt</b>: When Major Victory is defeated, ready that character.')).toBeUndefined()
  })

  it('mot-clé Départ (Innate Reflexes) : proposé avant le mulligan ; ajouté, il est la première carte de la main et compte dans sa taille', () => {
    const layout = { width: 1200, height: 700, cardWidth: 80 }
    const startingText = 'Starting. <i>(You may add this card to your hand before drawing your starting hand.)</i> Your hero gets +1 DEF.'
    const reflexes = marvelCdbDefinition(card('60038', 'upgrade', 'protection', null, 'Innate Reflexes', { text: startingText, real_text: startingText }))
    expect(reflexes.starting).toBe(true)
    // « Départ. » en tête de phrase est le mot-clé ; « … votre main de départ. » ne l'est pas
    expect(marvelCdbDefinition(card('99002', 'upgrade', 'justice', null, 'Y', { text: 'Départ. <i>(…)</i> +1 RÉF.' })).starting).toBe(true)
    expect(marvelCdbDefinition(card('99001', 'event', 'justice', null, 'X', { text: 'Ajoutez-la avant de piocher votre main de départ.' })).starting).toBeUndefined()
    // une fiche lue avant que l'import ne connaisse le mot-clé (révision 8) : reconnue par son code
    const { starting, ...oldReflexes } = reflexes
    addImportedDefinitions([{ ...oldReflexes, revision: 8 }])
    expect(E.isStartingCard({ definitionId: 'cdb-60038' })).toBe(true)
    addImportedDefinitions([reflexes])
    expect(DEFINITION_BY_ID['cdb-60038'].starting).toBe(true)

    const newGame = seed => {
      let state = seed
      E.setRandomSource(() => (state = (state * 1664525 + 1013904223) % 4294967296) / 4294967296)
      return E.newGame({
        hero: 'spider_man', deckList: [...PRECON_DECKS.spider_man, ['cdb-60038', 1]], importedDefinitions: [reflexes],
        scenario: 'rhino', modulars: ['bomb_scare'], expert: false, deckLabel: 'test'
      }, layout)
    }
    const isReflexes = c => c.definitionId === 'cdb-60038'
    const seeds = Array.from({ length: 40 }, (_, index) => index + 1)
    const deckSeed = seeds.find(seed => E.cardsInZone(newGame(seed), 'playerDeck').some(isReflexes))
    const handSeed = seeds.find(seed => E.cardsInZone(newGame(seed), 'hand').some(isReflexes))

    // dans le paquet : la question attend la réponse, avant le mulligan
    const game = newGame(deckSeed)
    expect(game.startingCardChoice).toBe(true)
    const [proposed] = E.startingCardsOf(game)
    expect(E.startingCardsOf(game)).toHaveLength(1)
    expect(proposed).toMatchObject({ definitionId: 'cdb-60038', zone: 'playerDeck' })
    const handBefore = E.cardsInZone(game, 'hand').map(c => c.id)
    const deckSize = E.cardsInZone(game, 'playerDeck').length
    expect(E.chooseStartingCards(game, layout, [proposed.id])).toEqual([proposed])
    // la première carte de la main, qui garde sa taille : la dernière carte piochée retourne dans le paquet
    const hand = E.cardsInZone(game, 'hand')
    expect(hand.map(c => c.id)).toEqual([proposed.id, ...handBefore.slice(0, -1)])
    expect(hand).toHaveLength(E.handSize(game))
    expect(proposed.faceUp).toBe(true)
    expect(E.cardsInZone(game, 'playerDeck')).toHaveLength(deckSize)
    expect(E.cardById(game, handBefore.at(-1)).zone).toBe('playerDeck')
    expect(game.startingCardChoice).toBeUndefined()
    expect(game.mulliganTaken).toBe(false)
    expect(game.log.at(-1).text).toBe('Départ : « Innate Reflexes » rejoint votre main de départ, à la place d\'une carte piochée, remise dans le paquet ; le paquet est mélangé.')
    // une seule réponse
    expect(E.chooseStartingCards(game, layout, [proposed.id])).toEqual([])
    // le mulligan peut la défausser
    E.mulligan(game, layout, [proposed.id])
    expect(proposed.zone).toBe('playerDiscard')
    expect(E.cardsInZone(game, 'hand')).toHaveLength(E.handSize(game))

    // laissée dans le paquet : la main ne change pas
    const declined = newGame(deckSeed)
    const declinedHand = E.cardsInZone(declined, 'hand').map(c => c.id)
    expect(E.chooseStartingCards(declined, layout, [])).toEqual([])
    expect(E.cardsInZone(declined, 'hand').map(c => c.id)).toEqual(declinedHand)
    expect(declined.log.at(-1).text).toBe('Départ : « Innate Reflexes » reste dans le paquet.')
    // le mulligan fait sans répondre : la question tombe
    const skipped = newGame(deckSeed)
    E.mulligan(skipped, layout, [])
    expect(skipped.startingCardChoice).toBeUndefined()
    // piochée dans la main de départ : déjà en main, pas de question
    expect(newGame(handSeed).startingCardChoice).toBeUndefined()
    E.setRandomSource(Math.random)
  })

  it('Iron Fist : jetons Chi (cartes jouées, Manque de Chi, fin de la phase du joueur) et cartes Technique Temporaires', () => {
    const layout = { width: 1200, height: 700, cardWidth: 80 }
    const ironFist = marvelCdbDefinition(card('64001a', 'hero', 'hero', 'iron_fist', 'Iron Fist', { health: 11, hand_size: 5, linked_card: { code: '64001b', type_code: 'alter_ego', name: 'Danny Rand', hand_size: 6, health: 11 } }))
    // comme MC4DB les donne, en français (mc4dbRelay.js MC4DB_FRENCH_PACKS)
    const technique = marvelCdbDefinition(card('64008', 'upgrade', 'hero', 'iron_fist', 'Canaliser le Poing d\'Acier', {
      real_name: 'Channel the Iron Fist', traits: 'Technique.', text: 'Temporaire. <b>Interruption de héros</b> : quand vous attaquez…',
      real_text: 'Temporary.\n<b>Hero Interrupt</b>: When you attack…'
    }))
    const lackOfChi = marvelCdbDefinition(card('64026', 'obligation', 'encounter', 'iron_fist', 'Manque de Chi', { real_name: 'Lack of Chi' }))
    const fists = marvelCdbDefinition(card('64004', 'event', 'hero', 'iron_fist', 'Fureur de Vaincre', { real_name: 'Fists of Fury', quantity: 3 }))
    // Temporaire : lu dans le texte ; « lose temporary » (Danny Rand) n'en fait pas une carte Temporaire
    expect(technique.temporary).toBe(true)
    expect(marvelCdbDefinition(card('64099', 'event', 'hero', 'iron_fist', 'X', { real_text: 'Your [[Technique]] cards lose temporary.' })).temporary).toBeUndefined()
    addImportedDefinitions([ironFist, technique, lackOfChi, fists])
    const deck = E.newGame({ hero: 'spider_man', deckList: [['01001a', 1], ['01088', 3]], scenario: 'rhino', modulars: ['bomb_scare'], expert: false, deckLabel: 'x' }, layout).setup.deckList.slice(1)
    const game = E.newGame({ hero: 'iron_fist', deckList: [['cdb-64001a', 1], ['cdb-64008', 1], ['cdb-64004', 3], ...deck], scenario: 'rhino', modulars: ['bomb_scare'], expert: false, deckLabel: 'Iron Fist' }, layout)
    const identity = E.identityCard(game)
    const ofId = id => game.cards.find(c => c.definitionId === id)
    const playFromHand = c => {
      E.moveCard(game, c, 'hand', {}, true)
      E.playToTable(game, layout, c)
    }
    // en alter ego : pas de jeton Chi
    const handCard = () => [...E.cardsInZone(game, 'hand'), ...E.cardsInZone(game, 'playerDeck')].find(c => c.definitionId === 'cdb-64004')
    playFromHand(handCard())
    expect(identity.tokens).toBe(0)
    // en héros : 1 jeton Chi par carte jouée de la main sur la table
    E.flipCard(game, identity)
    playFromHand(ofId('cdb-64008'))
    expect(identity.tokens).toBe(1)
    expect(game.log.at(-1).text).toBe('« Canaliser le Poing d\'Acier » jouée : 1 jeton Chi sur « Iron Fist » (1).')
    // fin de la phase du joueur : au-delà de 4, les jetons en trop soignent l'identité, jusqu'à ses PV imprimés
    identity.tokens = 7
    game.counters[0].value = 9
    E.startVillainPhase(game, layout)
    expect(identity.tokens).toBe(4)
    expect(game.counters[0].value).toBe(11)
    expect(game.log.map(line => line.text)).toContain('Maître des Arts Martiaux : 3 jetons Chi retirés de « Iron Fist » (4 gardés), soin de 2 : 11 PV.')
    // fin du round : la Technique, Temporaire, est défaussée
    E.startHeroPhase(game, layout)
    expect(ofId('cdb-64008').zone).toBe('playerDiscard')
    expect(game.log.map(line => line.text)).toContain('Fin du round : « Canaliser le Poing d\'Acier » (Temporaire) défaussée.')
    // Danny Rand : ses Technique perdent Temporaire
    E.flipCard(game, identity)
    playFromHand(ofId('cdb-64008'))
    E.startVillainPhase(game, layout)
    E.startHeroPhase(game, layout)
    expect(ofId('cdb-64008').zone).toBe('table')
    // Manque de Chi en jeu : les jetons Chi y vont à la place ; à 4, elle est défaussée
    E.flipCard(game, identity)
    const obligation = ofId('cdb-64026')
    E.moveCard(game, obligation, 'table', { x: 300, y: 300 }, true)
    obligation.tokens = 3
    playFromHand(handCard())
    expect(identity.tokens).toBe(4)
    expect(obligation.zone).toBe('encounterDiscard')
    expect(game.log.at(-1).text).toMatch(/1 jeton Chi sur « Manque de Chi » à la place ; à 4, elle est défaussée\.$/)
  })

  it('Tigra : Traqué et Moon Knight, joués de la main, mettent en jeu un sbire du paquet Rencontre ou de sa défausse ; Traqué s\'attache à lui', () => {
    const layout = { width: 1200, height: 700, cardWidth: 80 }
    const tigra = marvelCdbDefinition(card('56001a', 'hero', 'hero', 'tigra', 'Tigra', { health: 11, hand_size: 5, linked_card: { code: '56001b', type_code: 'alter_ego', name: 'Greer Nelson', hand_size: 6, health: 11 } }))
    const hunted = marvelCdbDefinition(card('56007', 'upgrade', 'hero', 'tigra', 'Traqué', {
      real_name: 'Hunted', quantity: 3, traits: 'Condition.',
      real_text: '[star] As an additional cost to play this upgrade, search the encounter deck and discard pile for a minion and put it into play engaged with you. Attach Hunted to that minion and stun it.\n<b>Interrupt</b>: When attached minion is defeated, ready Tigra.'
    }))
    const moonKnight = marvelCdbDefinition(card('56002', 'ally', 'hero', 'tigra', 'Moon Knight', {
      health: 3, real_text: '<b>Forced Response</b>: After Moon Knight enters play, search the encounter deck and discard pile for a minion and put it into play engaged with you. Stun and confuse that minion.'
    }))
    // sa fiche ne dit pas « Attach to » : elle ne se lâche pas sur un sbire, c'est la table qui l'attache
    expect(hunted.attachTo).toBeUndefined()
    addImportedDefinitions([tigra, hunted, moonKnight])
    const deck = E.newGame({ hero: 'spider_man', deckList: [['01001a', 1], ['01088', 3]], scenario: 'rhino', modulars: ['bomb_scare'], expert: false, deckLabel: 'x' }, layout).setup.deckList.slice(1)
    const game = E.newGame({ hero: 'tigra', deckList: [['cdb-56001a', 1], ['cdb-56007', 3], ['cdb-56002', 1], ...deck], scenario: 'rhino', modulars: ['bomb_scare'], expert: false, deckLabel: 'Tigra' }, layout)
    const knight = game.cards.find(c => c.definitionId === 'cdb-56002')
    const [first, second, third] = game.cards.filter(c => c.definitionId === 'cdb-56007')
    const isMinion = c => DEFINITION_BY_ID[c.definitionId].type === 'minion'
    const toHand = c => E.moveCard(game, c, 'hand', {}, true)
    // jouée (double-clic) : le sbire du dessus du paquet Rencontre, sonné, porte Traqué
    const top = E.cardsInZone(game, 'encounterDeck').filter(isMinion).at(-1)
    toHand(first)
    E.playToTable(game, layout, first)
    expect(top).toMatchObject({ zone: 'table', faceUp: true, stunned: true })
    expect(first).toMatchObject({ zone: 'table', faceUp: true, attachedToId: top.id })
    expect(game.log.at(-1).text).toBe(`« Traqué » jouée : « ${E.cardName(top)} » (sbire), pris dans le paquet Rencontre, entre en jeu engagé avec vous, avec une carte d'état Sonné ; « Traqué » lui est attachée ; paquet Rencontre mélangé.`)
    // le sbire vaincu emmène Traqué dans la défausse du joueur
    E.moveCard(game, top, 'discard', { layout })
    expect(top.zone).toBe('encounterDiscard')
    expect(first.zone).toBe('playerDiscard')
    // plus de sbire dans le paquet : glissée sur la table, elle prend celui de la défausse Rencontre
    for (const minion of E.cardsInZone(game, 'encounterDeck').filter(isMinion)) E.moveCard(game, minion, 'setAside', {}, true)
    toHand(second)
    E.moveCard(game, second, 'table', { x: 500, y: 500, layout })
    expect(top).toMatchObject({ zone: 'table', stunned: true })
    expect(second.attachedToId).toBe(top.id)
    expect(game.log.at(-1).text).toMatch(/\(sbire\), pris dans la défausse Rencontre, entre en jeu/)
    // Moon Knight, réponse forcée : le sbire entre en jeu sonné et désorienté, sans rien d'attaché
    E.moveCard(game, top, 'discard', { layout })
    toHand(knight)
    E.playToTable(game, layout, knight)
    expect(top).toMatchObject({ zone: 'table', stunned: true, confused: true })
    expect(E.cardsInZone(game, 'table').filter(c => c.attachedToId === top.id)).toEqual([])
    expect(game.log.at(-1).text).toBe(`« Moon Knight » jouée : « ${E.cardName(top)} » (sbire), pris dans la défausse Rencontre, entre en jeu engagé avec vous, avec les cartes d'état Sonné et Désorienté ; paquet Rencontre mélangé.`)
    // sans sbire, Moon Knight reste en jeu : ce n'est pas un coût
    E.moveCard(game, top, 'setAside', {}, true)
    toHand(knight)
    E.playToTable(game, layout, knight)
    expect(knight.zone).toBe('table')
    expect(game.log.at(-1).text).toBe('« Moon Knight » jouée : aucun sbire dans le paquet Rencontre ni dans sa défausse.')
    // Traqué, sans sbire : son coût ne se paie pas, elle revient dans la main
    toHand(third)
    E.playToTable(game, layout, third)
    expect(third.zone).toBe('hand')
    expect(game.log.at(-1).text).toBe('« Traqué » jouée : aucun sbire dans le paquet Rencontre ni dans sa défausse, son coût additionnel ne peut être payé ; elle revient dans la main.')
  })

  it('New Recruits : ses 4 alliés Nouveau, hors de la liste du deck, sont lus avec lui, ou avant la partie pour un deck gardé', async () => {
    const newAlly = (code, name) => card(code, 'ally', 'basic', null, name, { traits: 'New. X-Men.', text: 'Linked (New Recruits).' })
    const allies = [newAlly('49033', 'Surge'), newAlly('49034', 'Anole'), newAlly('49035', 'Bling!'), newAlly('49036', 'Indra')]
    const newRecruits = card('49020', 'player_side_scheme', 'leadership', null, 'New Recruits', { base_threat: 2 })
    // un deck gardé avant : New Recruits sans ses alliés ; les fiches manquantes sont lues, une seule fois
    addImportedDefinitions([marvelCdbDefinition(newRecruits)])
    const savedApi = fakeApi(Object.fromEntries(allies.slice(0, 2).map(apiCard => [`card/${apiCard.code}.json`, apiCard])))
    const savedDeck = [['01001a', 1], ['cdb-49020', 1]]
    expect((await readMissingSetAsideCards('spider_man', savedApi.fetchFn, savedDeck)).map(d => d.name)).toEqual(['Surge', 'Anole'])
    expect(await readMissingSetAsideCards('spider_man', savedApi.fetchFn)).toEqual([])
    // un deck lu par son lien : les deux autres sont lues avec lui, sans entrer dans sa liste
    const api = fakeApi({
      'decklist/12.json': { name: 'Recrues', hero_code: '01001a', hero_name: 'Spider-Man', slots: { 49020: 1, '01088': 2 } },
      ...Object.fromEntries([newRecruits, ...allies].map(apiCard => [`card/${apiCard.code}.json`, apiCard]))
    })
    const r = await fetchMarvelCdbDeck('12', api.fetchFn)
    expect(api.calls.sort()).toEqual(['card/49035.json', 'card/49036.json', 'decklist/12.json'])
    expect(r.deckList.map(([id]) => id)).not.toContain('cdb-49035')
    expect(DEFINITION_BY_CODE['49036']).toMatchObject({ id: 'cdb-49036', name: 'Indra', type: 'ally' })
    const s = E.newGame({ hero: r.hero, deckList: r.deckList, scenario: 'rhino', modulars: ['bomb_scare'], expert: false, deckLabel: 'Recrues' }, { width: 1200, height: 700, cardWidth: 80 })
    expect(E.cardsInZone(s, 'heroSetAside').map(c => c.definitionId).sort()).toEqual(['cdb-49033', 'cdb-49034', 'cdb-49035', 'cdb-49036'])
  })

  it('Tornade : un deck sauvegardé sans ses cartes Climat les fait lire sur MarvelCDB avant la partie', async () => {
    const storm = { id: 'cdb-36001a', code: '36001a', name: 'Tornade', type: 'hero', faction: 'hero', set: 'storm', quantity: 1, hitPoints: 10, handSize: 5, backName: 'Ororo Munroe', backType: 'alter_ego', backHandSize: 6 }
    // gardé avec son set Némésis, comme tout deck lu par son lien : seules les cartes Climat manquent
    const nemesis = { id: 'cdb-36031', code: '36031', name: 'Callisto', type: 'minion', faction: 'encounter', set: 'storm_nemesis', quantity: 1, hitPoints: 6 }
    addImportedDefinitions([storm, nemesis])
    const deckList = [['cdb-36001a', 1], ...E.newGame({ hero: 'spider_man', deckList: [['01001a', 1], ['01088', 3]], scenario: 'rhino', modulars: ['bomb_scare'], expert: false, deckLabel: 'x' }, { width: 1200, height: 700, cardWidth: 80 }).setup.deckList.slice(1)]
    const options = { hero: 'storm', deckList, scenario: 'rhino', modulars: ['bomb_scare'], expert: false, deckLabel: 'Tornade' }
    const layout = { width: 1200, height: 700, cardWidth: 80 }
    // sans les fiches : la pile Climat reste vide, et le journal le dit
    const without = E.newGame(options, layout)
    expect(E.cardsInZone(without, 'heroSetAside')).toEqual([])
    expect(without.log.at(-1).text).toBe('Mise en place de Tornade : 4 cartes à mettre de côté manquent (MarvelCDB injoignable) ; relancez la partie une fois en ligne, ou rechargez le deck depuis son lien.')
    // lues sur MarvelCDB, une seule fois
    const weather = ['36002', '36003', '36004', '36005'].map((code, index) => card(code, 'support', 'hero', 'storm_weather_deck', ['Ciel Dégagé', 'Ouragan', 'Orage', 'Blizzard'][index]))
    const api = fakeApi(Object.fromEntries(weather.map(apiCard => [`card/${apiCard.code}.json`, apiCard])))
    expect((await readMissingSetAsideCards('storm', api.fetchFn)).map(d => d.id)).toEqual(['cdb-36002', 'cdb-36003', 'cdb-36004', 'cdb-36005'])
    expect(await readMissingSetAsideCards('storm', api.fetchFn)).toEqual([])
    expect(api.calls).toHaveLength(4)
    const withCards = E.newGame(options, layout)
    expect(E.cardsInZone(withCards, 'heroSetAside').map(c => E.cardName(c)).sort()).toEqual(['Blizzard', 'Ciel Dégagé', 'Orage', 'Ouragan'])
    // un héros sans cartes à lire ne demande rien
    expect(await readMissingSetAsideCards('spider_man', api.fetchFn)).toEqual([])
  })

  it('nos scans en français passent avant le site : identité, cartes et réimpressions de nos boîtes ne sont pas demandées', async () => {
    // a game saved with a card read online, which our packs have since (here Quake, 08012): ours stays the one used
    addImportedDefinitions([marvelCdbDefinition(card('08012', 'ally', 'justice', null, 'Quake (site)'))])
    const api = fakeApi({ 'decklist/3.json': { name: 'Locale', hero_code: '08001a', slots: { '08002': 1, '08012': 1, '01086': 2 } } })
    const r = await fetchMarvelCdbDeck('3', api.fetchFn)
    expect(api.calls).toEqual(['decklist/3.json'])
    expect(r.deckList.map(([id]) => DEFINITION_BY_ID[id].pack)).toEqual(['black_widow', 'black_widow', 'black_widow', 'core'])
    expect(DEFINITION_BY_CODE['08012'].name).toBe('Quake')
  })

  it('une carte lue par une version plus ancienne de l\'import est redemandée au site, et sa fiche mise à jour', async () => {
    // gardée avec un deck avant que l'import connaisse les cartes recto verso sous un seul code : sans revision ni face B
    addImportedDefinitions([{ id: 'cdb-95002', code: '95002', name: 'Recto', type: 'upgrade', faction: 'hero', set: 'test', quantity: 1 }])
    const stale = DEFINITION_BY_ID['cdb-95002']
    const api = fakeApi({
      'decklist/5.json': { name: 'Recto verso', hero_code: '08001a', slots: { 95002: 1 } },
      'card/95002.json': card('95002', 'upgrade', 'hero', 'test', 'Recto', { double_sided: true, back_name: 'Verso', backimagesrc: '/bundles/cards/95002b.png' })
    })
    await fetchMarvelCdbDeck('5', api.fetchFn)
    expect(api.calls).toContain('card/95002.json')
    expect(DEFINITION_BY_ID['cdb-95002']).toBe(stale)
    expect(stale).toMatchObject({ backName: 'Verso', backImageUrl: `${SITE}/bundles/cards/95002b.png` })
    // à jour, elle n'est plus redemandée
    const again = fakeApi({ 'decklist/5.json': { name: 'Recto verso', hero_code: '08001a', slots: { 95002: 1 } } })
    await fetchMarvelCdbDeck('5', again.fetchFn)
    expect(again.calls).toEqual(['decklist/5.json'])
  })

  it('un numéro seul : decklist publiée, sinon deck partagé', async () => {
    const api = fakeApi({ 'deck/69334.json': DECK })
    const r = await fetchMarvelCdbDeck('69334', api.fetchFn)
    expect(r.hero).toBe('black_widow')
    expect(api.calls.slice(0, 2)).toEqual(['decklist/69334.json', 'deck/69334.json'])
  })

  it('deck privé ou inexistant, saisie illisible : un message en clair', async () => {
    const api = fakeApi({ 'deck/7.json': new TypeError('Failed to fetch') })
    await expect(fetchMarvelCdbDeck('https://marvelcdb.com/deck/view/7', api.fetchFn)).rejects.toThrow(/Deck introuvable sur MarvelCDB/)
    await expect(fetchMarvelCdbDeck('mon deck', api.fetchFn)).rejects.toThrow(/Collez le lien/)
  })

  it('carte que l\'API ne décrit pas : son code est listé', async () => {
    const api = fakeApi({ 'decklist/1.json': { ...DECK, slots: { 99002: 2 } } })
    expect(await fetchMarvelCdbDeck('1', api.fetchFn)).toMatchObject({ unknownCount: 2, missing: ['99002'] })
  })

  it('suit la lecture pour le loader : le héros absent de la table, puis chaque carte absente lue', async () => {
    // un héros que la table n'a pas (et qu'aucun autre test ne lit) : son identité et sa boîte se lisent d'abord
    const hero = { ...GAMBIT, code: '99300a', card_set_code: 'heros_suivi', pack_code: 'heros_suivi', name: 'Héros Suivi', linked_card: { ...GAMBIT.linked_card, code: '99300b' } }
    const api = fakeApi({
      'decklist/13.json': { name: 'Suivi', hero_code: '99300a', slots: { 99301: 1, 99302: 2 } },
      'card/99300a.json': hero,
      'cards/heros_suivi.json': [hero],
      'card/99301.json': card('99301', 'event', 'basic', null, 'Première'),
      'card/99302.json': card('99302', 'event', 'basic', null, 'Seconde')
    })
    const steps = []
    await fetchMarvelCdbDeck('13', api.fetchFn, step => steps.push(step))
    expect(steps).toEqual([
      { step: 'hero' },
      { step: 'cards', done: 0, total: 2 }, { step: 'cards', done: 1, total: 2 }, { step: 'cards', done: 2, total: 2 }
    ])
    // un deck dont toutes les cartes sont sur la table : rien à suivre
    const known = []
    await fetchMarvelCdbDeck('13', fakeApi({ 'decklist/13.json': { ...DECK, slots: { '01088': 1 } } }).fetchFn, step => known.push(step))
    expect(known).toEqual([])
  })
})
