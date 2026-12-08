// Les campagnes gardées dans le navigateur, et leur synchronisation avec l'espace connecté : la fusion des deux listes,
// et ce que le store envoie au compte (un faux client d'API : ni réseau ni serveur ; un faux localStorage).
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { mergeCampaigns } from './campaigns.js'

const campaign = (id, updatedAt, extra = {}) => ({
  id, campaign: 'rise_of_red_skull', hero: 'spider_man', deckKey: 'precon:spider_man', deckLabel: 'précon Justice', expert: false,
  startedAt: '2026-11-30T09:00:00.000Z', abandonedAt: null, games: [], updatedAt, ...extra
})

describe('campagnes du compte : mergeCampaigns', () => {
  it('la plus récente de chaque campagne l’emporte ; celles qui manquent au compte lui sont envoyées', () => {
    const local = [campaign('a', '2026-11-30T10:00:00.000Z', { deckLabel: 'a ici' }), campaign('b', '2026-11-30T12:00:00.000Z'), campaign('c', '2026-11-30T09:30:00.000Z')]
    const remote = [campaign('a', '2026-11-30T11:00:00.000Z', { deckLabel: 'a compte' }), campaign('b', '2026-11-30T08:00:00.000Z'), campaign('d', '2026-11-30T13:00:00.000Z')]
    const { campaigns, upload } = mergeCampaigns(local, remote, [])
    expect(campaigns.map(entry => entry.id)).toEqual(['d', 'b', 'a', 'c'])
    expect(campaigns.find(entry => entry.id === 'a').deckLabel).toBe('a compte')
    expect(upload.map(entry => entry.id)).toEqual(['b', 'c'])
  })

  it('une campagne effacée ailleurs après son dernier changement ici disparaît', () => {
    const local = [campaign('a', '2026-11-30T10:00:00.000Z'), campaign('b', '2026-11-30T14:00:00.000Z')]
    const deleted = [{ id: 'a', deletedAt: '2026-11-30T12:00:00.000Z' }, { id: 'b', deletedAt: '2026-11-30T12:00:00.000Z' }]
    const { campaigns, upload } = mergeCampaigns(local, [], deleted)
    expect(campaigns.map(entry => entry.id)).toEqual(['b'])
    expect(upload.map(entry => entry.id)).toEqual(['b'])
  })
})

describe('campagnes du compte : ce que le store envoie', () => {
  let calls
  let remote
  beforeEach(() => {
    calls = []
    remote = { campaigns: [], deleted: [] }
    vi.resetModules()
    vi.doMock('../api/account.js', async original => ({
      ...(await original()),
      fetchCampaigns: async () => remote,
      saveCampaign: async entry => { calls.push(['saveCampaign', entry.id, entry.games.length]); return { status: 'saved' } },
      deleteCampaign: async id => { calls.push(['deleteCampaign', id]); return {} }
    }))
    const items = new Map()
    globalThis.localStorage = { getItem: key => items.get(key) ?? null, setItem: (key, value) => items.set(key, String(value)), removeItem: key => items.delete(key) }
    setActivePinia(createPinia())
  })

  it('sans compte, rien ne part ; connecté, chaque changement part au compte', async () => {
    const { useCampaignsStore } = await import('./campaigns.js')
    const { useAccountStore } = await import('./account.js')
    const campaigns = useCampaignsStore()
    const offline = campaigns.start({ campaign: 'rise_of_red_skull', hero: 'hulk', deckKey: 'precon:hulk', deckLabel: 'précon Agressivité', expert: false })
    expect(calls).toEqual([])
    expect(offline.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/)
    useAccountStore().account = { id: 1, email: 'peter@example.com', name: 'Peter', verified: true, createdAt: '' }
    const online = campaigns.start({ campaign: 'rise_of_red_skull', hero: 'spider_man', deckKey: 'precon:spider_man', deckLabel: 'précon Justice', expert: true })
    campaigns.recordGameEnd({ setup: { campaignId: online.id, uid: 'partie-0001', scenario: 'crossbones' } }, 'victory')
    campaigns.abandon(online.id)
    campaigns.remove(offline.id)
    await Promise.resolve()
    expect(calls).toEqual([['saveCampaign', online.id, 0], ['saveCampaign', online.id, 1], ['saveCampaign', online.id, 1], ['deleteCampaign', offline.id]])
  })

  it('le registre : ce que note la victoire, l’amélioration choisie, les cartes de la partie suivante', async () => {
    const { useCampaignsStore } = await import('./campaigns.js')
    const campaigns = useCampaignsStore()
    const started = campaigns.start({ campaign: 'rise_of_red_skull', hero: 'spider_man', deckKey: 'precon:spider_man', deckLabel: 'précon Justice', expert: false })
    const weapon = { id: 'c1', definitionId: 'rrs-073', zone: 'table' }
    const crossbonesWin = { setup: { campaignId: started.id, uid: 'partie-0001', scenario: 'crossbones' }, cards: [weapon] }
    campaigns.recordGameEnd(crossbonesWin, 'victory')
    expect(started.games[0]).toMatchObject({ uid: 'partie-0001', result: 'victory', weapons: ['rrs-073'] })
    expect(campaigns.logOfGame('partie-0001').log.pending).toMatchObject({ uid: 'partie-0001', scenario: 'crossbones' })
    await expect(campaigns.nextGameOptions(started)).resolves.toMatchObject({ scenario: 'absorbing_man', campaignCards: { upgrades: [], encounter: ['rrs-073'], allies: [] } })
    campaigns.chooseUpgrade('partie-0001', 'rrs-157')
    expect(campaigns.rows[0].log).toMatchObject({ upgrades: ['rrs-157'], weapons: ['rrs-073'], pending: null })
    // finie de nouveau (la même partie), elle garde l'amélioration choisie
    campaigns.recordGameEnd(crossbonesWin, 'victory')
    expect(started.games).toHaveLength(1)
    expect(started.games[0].choice).toBe('rrs-157')
    const options = await campaigns.nextGameOptions(started)
    expect(options.campaignCards).toEqual({ upgrades: ['rrs-157'], encounter: ['rrs-073'], allies: [] })
    // « Annuler » : la partie et ce qu'elle avait noté disparaissent
    campaigns.cancelGameEnd('partie-0001')
    expect(campaigns.rows[0].log).toMatchObject({ upgrades: [], weapons: [], pending: null })
  })

  it('en expert, la partie suivante garde les dégâts du héros, ou revient à tous ses PV contre une obligation (heal)', async () => {
    const { useCampaignsStore } = await import('./campaigns.js')
    const campaigns = useCampaignsStore()
    const started = campaigns.start({ campaign: 'rise_of_red_skull', hero: 'spider_man', deckKey: 'precon:spider_man', deckLabel: 'précon Justice', expert: true })
    started.games = [{ uid: 'partie-0001', scenario: 'crossbones', result: 'victory', finishedAt: '2026-12-08T10:00:00.000Z', choice: 'rrs-157', heroHitPoints: 10, damage: 3 }]
    expect(campaigns.rows[0].log.hitPoints).toEqual({ current: 7, max: 10, damage: 3 })
    expect((await campaigns.nextGameOptions(started)).campaignCards).toEqual({ upgrades: ['rrs-157'], encounter: [], allies: [], damage: 3 })
    expect((await campaigns.nextGameOptions(started, { heal: true })).campaignCards).toEqual({ upgrades: ['rrs-157'], encounter: [], allies: [], heal: true })
    // perdue après être revenu à tous ses PV : la partie suivante garde tous ses PV et la même obligation
    started.games = [...started.games, { uid: 'partie-0002', scenario: 'absorbing_man', result: 'defeat', finishedAt: '2026-12-08T11:00:00.000Z', obligation: 'rrs-164' }]
    expect(campaigns.rows[0].log.hitPoints).toEqual({ current: 10, max: 10, damage: 0 })
    expect((await campaigns.nextGameOptions(started)).campaignCards).toEqual({ upgrades: ['rrs-157'], encounter: [], allies: [], heal: true, healObligation: 'rrs-164' })
  })

  it('entre deux scénarios, le deck change (le même héros) ; un deck sans ses 40 cartes, prisonniers retirés, ne joue pas', async () => {
    const { useCampaignsStore } = await import('./campaigns.js')
    const { useDecksStore } = await import('./decks.js')
    const { PRECON_DECKS, DEFINITION_BY_ID } = await import('../game/data.js')
    const campaigns = useCampaignsStore()
    const decks = useDecksStore()
    const precon = PRECON_DECKS.spider_man
    const ownAlly = precon.map(([id]) => id).find(id => DEFINITION_BY_ID[id]?.type === 'ally' && DEFINITION_BY_ID[id]?.set === 'spider_man')
    const other = precon.map(([id]) => id).find(id => id !== ownAlly && DEFINITION_BY_ID[id]?.type === 'event')
    decks.saveDeck({ key: 'marvelcdb:deck:1:spider_man', label: 'Spidey 41', hero: 'spider_man', deckList: [...precon, [other, 1]], importedDefinitions: [] })
    decks.saveDeck({ key: 'marvelcdb:deck:2:hulk', label: 'Hulk', hero: 'hulk', deckList: PRECON_DECKS.hulk, importedDefinitions: [] })
    const started = campaigns.start({ campaign: 'rise_of_red_skull', hero: 'spider_man', deckKey: 'precon:spider_man', deckLabel: 'précon Justice', expert: false })
    // les decks du héros seulement : son précon, puis ceux de Mes decks
    expect(campaigns.deckChoices(started).map(deck => deck.key)).toEqual(['precon:spider_man', 'marvelcdb:deck:1:spider_man'])
    expect(campaigns.deckOf(started)).toMatchObject({ key: 'precon:spider_man', deckList: precon })
    // Zola gagné, son allié resté en prison : le précon n'a plus ses 40 cartes
    const finishedAt = '2026-12-08T10:00:00.000Z'
    started.games = [
      { uid: 'p1', scenario: 'crossbones', result: 'victory', finishedAt, choice: 'rrs-158' },
      { uid: 'p2', scenario: 'absorbing_man', result: 'victory', finishedAt, choice: 'rrs-161', delay: 1 },
      { uid: 'p3', scenario: 'taskmaster', result: 'victory', finishedAt, rescued: [] },
      { uid: 'p4', scenario: 'zola', result: 'victory', finishedAt, minions: 1, hydraPrison: true, prisoners: [ownAlly] }
    ]
    await expect(campaigns.nextGameOptions(started)).rejects.toThrow(/Le deck « précon Justice » n'a plus que \d+ cartes .*il en faut 40/)
    // un deck d'un autre héros ne se prend pas ; un deck du même héros, si
    expect(campaigns.changeDeck(started, { key: 'marvelcdb:deck:2:hulk', label: 'Hulk' })).toBe(false)
    expect(started.deckKey).toBe('precon:spider_man')
    expect(campaigns.changeDeck(started, { key: 'marvelcdb:deck:1:spider_man', label: 'Spidey 41' })).toBe(true)
    expect(started).toMatchObject({ hero: 'spider_man', deckKey: 'marvelcdb:deck:1:spider_man', deckLabel: 'Spidey 41' })
    const options = await campaigns.nextGameOptions(started)
    expect(options).toMatchObject({ hero: 'spider_man', scenario: 'red_skull', deckKey: 'marvelcdb:deck:1:spider_man', deckLabel: 'Spidey 41', deckList: [...precon, [other, 1]] })
    expect(options.campaignCards.excluded).toEqual([ownAlly])
    // le deck retiré de Mes decks : la campagne le dit
    decks.removeDeck('marvelcdb:deck:1:spider_man')
    expect(campaigns.deckOf(started)).toBe(null)
    await expect(campaigns.nextGameOptions(started)).rejects.toThrow(/n’est plus dans Mes decks/)
  })

  it('la synchronisation : les campagnes du compte arrivent, celles d’ici partent, les effacées disparaissent', async () => {
    const { useCampaignsStore } = await import('./campaigns.js')
    const campaigns = useCampaignsStore()
    const kept = campaigns.start({ campaign: 'rise_of_red_skull', hero: 'hulk', deckKey: 'precon:hulk', deckLabel: 'précon Agressivité', expert: false })
    const erased = campaigns.start({ campaign: 'rise_of_red_skull', hero: 'thor', deckKey: 'precon:thor', deckLabel: 'précon Agressivité', expert: false })
    remote = {
      campaigns: [campaign('autre-appareil', '2099-01-01T00:00:00.000Z', { games: [{ uid: 'partie-0002', scenario: 'crossbones', result: 'victory', finishedAt: '2099-01-01T00:00:00.000Z' }] })],
      deleted: [{ id: erased.id, deletedAt: '2099-01-01T00:00:00.000Z' }]
    }
    await campaigns.syncWithAccount()
    expect(campaigns.campaigns.map(entry => entry.id)).toEqual(['autre-appareil', kept.id])
    expect(calls).toEqual([['saveCampaign', kept.id, 0]])
    expect(campaigns.rows[0].progress).toMatchObject({ status: 'active', nextScenario: 'absorbing_man' })
    // gardées dans le navigateur
    expect(JSON.parse(localStorage.getItem('mc-table-campaigns')).map(entry => entry.id)).toEqual(['autre-appareil', kept.id])
  })
})
