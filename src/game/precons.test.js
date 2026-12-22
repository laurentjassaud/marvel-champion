// Les précons des héros que la table n'a pas (game/precons.js) : la liste proposée, et leur lecture sur un faux
// MarvelCDB (comme marvelcdb.test.js).
import { describe, it, expect, vi, afterEach } from 'vitest'
import { ONLINE_PRECONS, fetchOnlinePrecon } from './precons.js'
import { AVAILABLE_HEROES, DEFINITION_BY_ID } from './data.js'
import { heroPileCodes } from './rules.js'
import { marvelCdbCards, MARVELCDB_ORIGIN } from './marvelcdb.js'
import { MC4DB_SITE_URL } from './mc4dbRelay.js'
import { cardImageUrl, frenchImageUrl, imageUrlOfDefinition } from '../composables/useAssets.js'
import * as E from './engine.js'
import MARVELCDB_PRECONS from '../data/precons-marvelcdb.json'

const API = 'https://fr.marvelcdb.com/api/public/'
// un faux MarvelCDB : les chemins connus répondent leur JSON, les autres un corps vide (carte introuvable)
function fakeApi(routes) {
  const calls = []
  const fetchFn = async url => {
    const path = url.replace(API, '')
    calls.push(path)
    const body = routes[path]
    return { ok: true, text: async () => (body ? JSON.stringify(body) : '') }
  }
  return { fetchFn, calls }
}
const card = (code, type, faction, set, name, extra = {}) => ({ code, type_code: type, faction_code: faction, card_set_code: set, pack_code: set, name, real_name: name, quantity: 1, imagesrc: `/bundles/cards/${code}.png`, ...extra })
const STORM = card('36001a', 'hero', 'hero', 'storm', 'Tornade', { health: 10, hand_size: 5, linked_card: { code: '36001b', type_code: 'alter_ego', name: 'Ororo Munroe', hand_size: 6, health: 10 } })

afterEach(() => vi.unstubAllGlobals())

describe('Précons lus sur MarvelCDB', () => {
  it('tous les héros que la table n\'a pas, dans l\'ordre des boîtes, Elektra et Iron Fist compris', () => {
    const ids = ONLINE_PRECONS.map(precon => precon.id)
    expect(ids[0]).toBe('groot')
    expect(ids).toEqual(expect.arrayContaining(['storm', 'colossus', 'gambit', 'spdr', 'deadpool', 'luke_cage']))
    expect(ids).toEqual(expect.arrayContaining(['elektra', 'iron_fist']))
    expect(new Set(ids).size).toBe(ids.length)
    // les héros de la table gardent leur précon hors ligne : ni Captain America, ni Black Widow, ni Ant-Man (« ant »)
    for (const id of ['captain_america', 'black_widow', 'hawkeye', 'ant', 'wsp', 'qsv', 'scw']) expect(ids).not.toContain(id)
    expect(AVAILABLE_HEROES).toHaveLength(17)
    expect(ONLINE_PRECONS.length + AVAILABLE_HEROES.length).toBe(Object.keys(MARVELCDB_PRECONS).length + 5) // + la boîte de base
    // chacun : son identité, son affinité, un deck de 39 à 43 cartes (cartes permanentes ou de mise en place comprises)
    for (const precon of ONLINE_PRECONS) {
      expect(precon.heroCode, precon.id).toMatch(/^\d{5}a?$/)
      expect(precon.name && precon.aspect, precon.id).toBeTruthy()
      const size = Object.values(precon.slots).reduce((total, copies) => total + copies, 0)
      expect(size, precon.id).toBeGreaterThanOrEqual(39)
      expect(size, precon.id).toBeLessThanOrEqual(43)
    }
  })

  it('lu comme un deck MarvelCDB : identité, cartes, sans les cartes que le héros garde hors de son deck', async () => {
    const [weatherCode] = heroPileCodes('storm', { outsideDeck: true })
    const precon = { id: 'storm', name: 'Tornade', aspect: 'Commandement', heroCode: '36001a', slots: { 36006: 2, [weatherCode]: 1 } }
    const api = fakeApi({
      'card/36001a.json': STORM,
      'cards/storm.json': [STORM, card(weatherCode, 'support', 'hero', 'storm', 'Ciel Dégagé'), card('36030', 'obligation', 'encounter', 'storm', 'Obligation')],
      'card/36006.json': card('36006', 'event', 'hero', 'storm', 'Éclair', { quantity: 2 })
    })
    const deck = await fetchOnlinePrecon(precon, api.fetchFn)
    expect(deck).toMatchObject({ hero: 'storm', unknownCount: 0 })
    const codes = deck.deckList.map(([id]) => DEFINITION_BY_ID[id].code)
    expect(codes).toContain('36006')
    expect(codes).not.toContain(weatherCode)
    expect(api.calls).not.toContain(`card/${weatherCode}.json`)
  })

  it('hors connexion, ou MarvelCDB muet : un message qui le dit', async () => {
    const precon = ONLINE_PRECONS.find(candidate => candidate.id === 'colossus')
    vi.stubGlobal('navigator', { onLine: false })
    await expect(fetchOnlinePrecon(precon, fakeApi({}).fetchFn)).rejects.toThrow('Le précon de Colossus se lit sur MarvelCDB, injoignable pour l\'instant')
    vi.stubGlobal('navigator', { onLine: true })
    await expect(fetchOnlinePrecon(precon, fakeApi({}).fetchFn)).rejects.toThrow(/injoignable/)
  })

  it('Iron Fist, que MarvelCDB n\'a qu\'en anglais : lu en français sur MC4DB, toute sa boîte en une demande au relais', async () => {
    // la boîte comme MC4DB la donne (abrégée) : la face B de l'identité à part, désignée par linked_to_code
    const french = (code, type, faction, set, name, extra = {}) => ({
      ...card(code, type, faction, set, name, extra), pack_code: 'iron_fist', creator: 'FFG', imagesrc: `/bundles/cards/FR/iron_fist/${code}.webp`
    })
    const relayPack = '/api/mc4db.php?pack=iron_fist'
    const api = fakeApi({
      [relayPack]: [
        french('64001a', 'hero', 'hero', 'iron_fist', 'Iron Fist', { health: 10, hand_size: 5, linked_to_code: '64001b' }),
        french('64001b', 'alter_ego', 'hero', 'iron_fist', 'Danny Rand', { health: 10, hand_size: 6 }),
        french('64002', 'event', 'hero', 'iron_fist', 'Respiration Profonde', { real_name: 'Deep Breathing', quantity: 3 }),
        french('64015', 'event', 'protection', null, 'Défiance', { duplicate_of_code: '26018' }),
        french('64026', 'obligation', 'encounter', 'iron_fist', 'Manque de Chi'),
        french('64027', 'minion', 'encounter', 'iron_fist_nemesis', 'Davos', { health: 5 })
      ],
      // une réimpression : la carte d'origine, d'une autre boîte, se lit sur MarvelCDB
      'card/26018.json': card('26018', 'event', 'protection', null, 'Défiance')
    })
    const precon = { id: 'iron_fist', name: 'Iron Fist', aspect: 'Protection', heroCode: '64001a', slots: { 64002: 3, 64015: 2 } }
    const deck = await fetchOnlinePrecon(precon, api.fetchFn)
    expect(deck).toMatchObject({ hero: 'iron_fist', unknownCount: 0 })
    expect(api.calls).toEqual([relayPack, 'card/26018.json'])
    expect(DEFINITION_BY_ID['cdb-64002']).toMatchObject({
      name: 'Respiration Profonde', englishName: 'Deep Breathing', imageUrl: `${MC4DB_SITE_URL}/bundles/cards/FR/iron_fist/64002.webp`
    })
    expect(DEFINITION_BY_ID['cdb-64001a']).toMatchObject({ backName: 'Danny Rand', backType: 'alter_ego', backHandSize: 6 })
    expect(DEFINITION_BY_ID['cdb-64026']?.type).toBe('obligation')
    expect(DEFINITION_BY_ID['cdb-64027']?.set).toBe('iron_fist_nemesis')
    expect(deck.deckList.map(([id]) => id)).toEqual(expect.arrayContaining(['cdb-64002', 'cdb-26018']))
    // les scans français de MC4DB, par le relais du site, face B comprise
    expect(imageUrlOfDefinition('cdb-64002')).toBe('/api/mc4db.php?image=fr/iron_fist/64002')
    expect(cardImageUrl({ definitionId: 'cdb-64001a', side: 1 })).toBe('/api/mc4db.php?image=fr/iron_fist/64001b')
    expect(frenchImageUrl('64002')).toBe('/api/mc4db.php?image=fr/iron_fist/64002')
    // une carte d'une autre boîte sans scan de cgbuilder : pas cherchée chez MC4DB
    expect(frenchImageUrl('65001a')).toBeNull()
  })

  it('Elektra : lue en français sur MC4DB, ses sets traduits en ceux de MarvelCDB ; la partie a son deck Ninja', async () => {
    // la boîte comme MC4DB la donne (abrégée) : sous son code à elle, et ses sets aussi
    const french = (code, type, faction, set, name, extra = {}) => ({
      ...card(code, type, faction, set, name, extra), pack_code: 'elektra_by_ffg', creator: 'FFG',
      imagesrc: `/bundles/cards/FR/elektra_by_ffg/${code}.webp`
    })
    const api = fakeApi({
      '/api/mc4db.php?pack=elektra_by_ffg': [
        french('63001a', 'hero', 'hero', 'elektra_by_ffg', 'Elektra', { health: 10, hand_size: 5, linked_to_code: '63001b' }),
        french('63001b', 'alter_ego', 'hero', 'elektra_by_ffg', 'Elektra Natchios', { health: 10, hand_size: 6 }),
        ...['63002', '63003', '63004'].map(code => french(code, 'treachery', 'encounter', 'ninja_by_ffg', `Ninja ${code}`, { quantity: 2, traits: 'Ninja.' })),
        french('63007', 'event', 'hero', 'elektra_by_ffg', 'Coup Fatal', { real_name: 'Killer Blow', quantity: 2 }),
        french('63028', 'obligation', 'encounter', 'elektra_by_ffg', 'Endoctrinée par la Main'),
        french('63029', 'minion', 'encounter', 'elektra_by_ffg_nemesis', 'Aka', { health: 6 })
      ]
    })
    const precon = ONLINE_PRECONS.find(candidate => candidate.id === 'elektra')
    const deck = await fetchOnlinePrecon({ ...precon, slots: { 63007: 2 } }, api.fetchFn)
    expect(deck).toMatchObject({ hero: 'elektra', unknownCount: 0 })
    expect(api.calls).toEqual(['/api/mc4db.php?pack=elektra_by_ffg'])
    expect(DEFINITION_BY_ID['cdb-63001a']).toMatchObject({ set: 'elektra', backName: 'Elektra Natchios' })
    expect(DEFINITION_BY_ID['cdb-63007']).toMatchObject({ name: 'Coup Fatal', set: 'elektra' })
    expect(DEFINITION_BY_ID['cdb-63028']).toMatchObject({ type: 'obligation', set: 'elektra' })
    expect(DEFINITION_BY_ID['cdb-63029']?.set).toBe('elektra_nemesis')
    expect(DEFINITION_BY_ID['cdb-63002']?.set).toBe('elektra_ninja_deck')
    expect(imageUrlOfDefinition('cdb-63007')).toBe('/api/mc4db.php?image=fr/elektra_by_ffg/63007')
    // la partie : le deck Ninja (6 cartes) dans le bandeau, l'obligation dans le paquet Rencontre, le Némésis de côté
    const game = E.newGame({ hero: deck.hero, deckList: deck.deckList, scenario: 'rhino', modulars: ['bomb_scare'], expert: false, deckLabel: 'Elektra' }, { width: 1200, height: 700, cardWidth: 80 })
    const ofZone = zone => E.cardsInZone(game, zone).map(c => c.definitionId).filter(id => id.startsWith('cdb-'))
    expect(E.heroPilesOf(game)[0].label).toBe('Ninja')
    expect(ofZone(E.heroPilesOf(game)[0].zone).sort()).toEqual(['cdb-63002', 'cdb-63002', 'cdb-63003', 'cdb-63003', 'cdb-63004', 'cdb-63004'])
    expect(ofZone('encounterDeck')).toEqual(['cdb-63028'])
    expect(ofZone('setAside')).toEqual(['cdb-63029'])
  })

  it('Iron Fist, relais muet : ses cartes se lisent sur MarvelCDB, en anglais', async () => {
    const cards = marvelCdbCards(fakeApi({ 'card/64003.json': card('64003', 'event', 'hero', 'iron_fist', 'Dragon Punch') }).fetchFn)
    expect(await cards.cardOf('64003')).toMatchObject({ apiCard: { name: 'Dragon Punch' }, origin: MARVELCDB_ORIGIN })
  })
})
