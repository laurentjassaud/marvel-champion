// Les decks sauvegardés (« Mes decks ») : ce qui est gardé avec un deck, l'ordre de la liste, son stockage dans
// le navigateur (un faux localStorage ici : les tests tournent sous Node).
import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { addImportedDefinitions, PRECON_DECKS, DEFINITION_BY_ID } from '../game/data.js'
import { useDecksStore, importedDefinitionsOf, mergeDecks } from './decks.js'

/** Un faux localStorage, vide à chaque test. */
function fakeStorage() {
  const items = new Map()
  return { getItem: key => items.get(key) ?? null, setItem: (key, value) => items.set(key, String(value)), removeItem: key => items.delete(key) }
}

// un héros d'une boîte absente de la table, lu sur MarvelCDB : son identité, son obligation, son set Némésis,
// et une carte de son deck
addImportedDefinitions([
  { id: 'cdb-98001a', code: '98001a', name: 'Héros Test', type: 'hero', faction: 'hero', set: 'heros_test', quantity: 1 },
  { id: 'cdb-98002', code: '98002', name: 'Obligation Test', type: 'obligation', faction: 'encounter', set: 'heros_test', quantity: 1 },
  { id: 'cdb-98003', code: '98003', name: 'Némésis Test', type: 'minion', faction: 'encounter', set: 'heros_test_nemesis', quantity: 1 },
  { id: 'cdb-98004', code: '98004', name: 'Allié Test', type: 'ally', faction: 'basic', set: '', quantity: 1 },
  { id: 'cdb-98005', code: '98005', name: 'Hors du deck', type: 'event', faction: 'basic', set: '', quantity: 1 }
])

describe('decks sauvegardés', () => {
  beforeEach(() => {
    globalThis.localStorage = fakeStorage()
    setActivePinia(createPinia())
  })

  it('garde les fiches lues sur MarvelCDB dont le deck a besoin : ses cartes, le set et le Némésis de son héros', () => {
    const deckList = [['cdb-98001a', 1], ['cdb-98004', 2], [PRECON_DECKS.spider_man[1][0], 1]]
    const kept = importedDefinitionsOf('heros_test', deckList).map(definition => definition.id).sort()
    expect(kept).toEqual(['cdb-98001a', 'cdb-98002', 'cdb-98003', 'cdb-98004'])
    // sans ce que la table leur ajoute : comme setup.importedDefinitions d'une partie
    expect(importedDefinitionsOf('heros_test', deckList).every(definition => !('pack' in definition) && !('imageFolder' in definition))).toBe(true)
    // un deck des boîtes de la table n'en garde aucune
    expect(importedDefinitionsOf('spider_man', PRECON_DECKS.spider_man)).toEqual([])
  })

  it('garde aussi les cartes liées qu\'amène une carte du deck, hors de sa liste (les alliés Nouveau de New Recruits)', () => {
    addImportedDefinitions([
      { id: 'cdb-49020', code: '49020', name: 'New Recruits', type: 'side_scheme', faction: 'leadership', set: '', quantity: 1 },
      ...['49033', '49034', '49035', '49036'].map(code => ({ id: `cdb-${code}`, code, name: `Nouveau ${code}`, type: 'ally', faction: 'basic', set: '', quantity: 1 }))
    ])
    const kept = importedDefinitionsOf('spider_man', [...PRECON_DECKS.spider_man, ['cdb-49020', 1]]).map(definition => definition.id).sort()
    expect(kept).toEqual(['cdb-49020', 'cdb-49033', 'cdb-49034', 'cdb-49035', 'cdb-49036'])
  })

  it("« Mes decks » propose aussi Elektra et Iron Fist, refusés un temps", () => {
    const decks = useDecksStore()
    decks.saveDeck({ key: 'marvelcdb:deck:1:spider_man', label: 'Toile', hero: 'spider_man', deckList: PRECON_DECKS.spider_man, importedDefinitions: [] })
    decks.saveDeck({ key: 'marvelcdb:deck:2:elektra', label: 'Ninja', hero: 'elektra', deckList: [], importedDefinitions: [] })
    decks.saveDeck({ key: 'marvelcdb:deck:3:iron_fist', label: 'Poing', hero: 'iron_fist', deckList: [], importedDefinitions: [] })
    expect(decks.playableDecks.map(deck => deck.label)).toEqual(['Poing', 'Ninja', 'Toile'])
    expect(decks.decks).toHaveLength(3)
  })

  it('un deck sauvegardé passe en tête ; rechargé (même clé), il remplace l\'ancien ; la croix le retire', () => {
    const decks = useDecksStore()
    expect(decks.decks).toEqual([])
    decks.saveDeck({ key: 'fichier:A:spider_man', label: 'A', hero: 'spider_man', deckList: PRECON_DECKS.spider_man, importedDefinitions: [] })
    decks.saveDeck({ key: 'marvelcdb:deck:1:hulk', label: 'B', hero: 'hulk', deckList: PRECON_DECKS.hulk, importedDefinitions: [] })
    expect(decks.decks.map(deck => deck.label)).toEqual(['B', 'A'])
    decks.saveDeck({ key: 'fichier:A:spider_man', label: 'A bis', hero: 'spider_man', deckList: PRECON_DECKS.spider_man, importedDefinitions: [] })
    expect(decks.decks.map(deck => deck.label)).toEqual(['A bis', 'B'])
    expect(decks.decks[0].savedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/)
    decks.removeDeck('marvelcdb:deck:1:hulk')
    expect(decks.decks.map(deck => deck.label)).toEqual(['A bis'])
  })

  it('la liste survit au rechargement de la page, avec les cartes lues sur MarvelCDB ; un stockage abîmé ne casse rien', () => {
    useDecksStore().saveDeck({
      key: 'marvelcdb:deck:7:heros_test', label: 'Test', hero: 'heros_test', deckList: [['cdb-98001a', 1], ['cdb-98004', 2]],
      importedDefinitions: importedDefinitionsOf('heros_test', [['cdb-98001a', 1], ['cdb-98004', 2]])
    })
    // une nouvelle page : un nouveau store, qui relit le stockage
    setActivePinia(createPinia())
    const reloaded = useDecksStore()
    expect(reloaded.decks.map(deck => deck.label)).toEqual(['Test'])
    expect(DEFINITION_BY_ID['cdb-98004'].pack).toBe('marvelcdb')
    // un contenu illisible : une liste vide, sans erreur
    globalThis.localStorage.setItem('mc-table-decks', '{pas du JSON')
    setActivePinia(createPinia())
    expect(useDecksStore().decks).toEqual([])
  })
})

describe('decks du compte (espace connecté) : mergeDecks', () => {
  const deck = (key, savedAt, label = key) => ({ key, label, hero: 'spider_man', deckList: [], importedDefinitions: [], savedAt })

  it('réunit les decks du navigateur et du compte : le plus récent de chaque clé l’emporte', () => {
    const local = [deck('a', '2026-11-30T10:00:00.000Z', 'a ici'), deck('b', '2026-11-30T12:00:00.000Z', 'b ici'), deck('c', '2026-11-30T09:00:00.000Z')]
    const remote = [deck('a', '2026-11-30T11:00:00.000Z', 'a compte'), deck('b', '2026-11-30T08:00:00.000Z', 'b compte'), deck('d', '2026-11-30T13:00:00.000Z')]
    const { decks, upload } = mergeDecks(local, remote, [])
    expect(decks.map(entry => entry.label)).toEqual(['d', 'b ici', 'a compte', 'c'])
    // à envoyer au compte : ce qu'il n'a pas, ou dans une version plus ancienne
    expect(upload.map(entry => entry.key)).toEqual(['b', 'c'])
  })

  it('un deck supprimé ailleurs après l’avoir été gardé ici disparaît ; gardé ici après, il revient au compte', () => {
    const local = [deck('a', '2026-11-30T10:00:00.000Z'), deck('b', '2026-11-30T14:00:00.000Z')]
    const deleted = [{ key: 'a', deletedAt: '2026-11-30T12:00:00.000Z' }, { key: 'b', deletedAt: '2026-11-30T12:00:00.000Z' }]
    const { decks, upload } = mergeDecks(local, [], deleted)
    expect(decks.map(entry => entry.key)).toEqual(['b'])
    expect(upload.map(entry => entry.key)).toEqual(['b'])
  })

  it('le même deck des deux côtés : rien à envoyer', () => {
    const same = deck('a', '2026-11-30T10:00:00.000Z')
    expect(mergeDecks([same], [{ ...same }], [])).toEqual({ decks: [same], upload: [] })
  })
})
