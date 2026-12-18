// Les parties finies : ce que le compte en garde (les affinités d'un deck, la partie envoyée), les campagnes gardées
// dans le navigateur (leurs résultats, leur état), et ce que fait le store de la partie à la fin d'une partie (un
// faux client d'API : ni réseau ni serveur ; un faux localStorage).
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { PRECON_DECKS, CAMPAIGNS, AVAILABLE_CAMPAIGNS, AVAILABLE_SCENARIOS } from './data.js'
import { newGame } from './engine.js'
import {
  deckAspects, gameRecordOf, deckKeyOf, campaignProgress, campaignResults, newGameUid,
  statsOfGames, statsScenarios, heroBoard, decksAgainst, isPreconKey, winRate, STATS_MODES, statsOfMode
} from './playerStats.js'

const LAYOUT = { width: 1400, height: 700, cardWidth: 110, villainInset: 0, heroInset: 0, villainHud: null }
const aGame = (options = {}) => newGame({
  hero: 'spider_man', deckList: PRECON_DECKS.spider_man, scenario: 'rhino', modulars: ['bomb_scare'], expert: false,
  deckLabel: 'précon Justice', uid: 'partie-test-1', ...options
}, LAYOUT)
const redSkull = CAMPAIGNS.find(campaign => campaign.id === 'rise_of_red_skull')

describe('espace connecté : parties, decks, campagnes', () => {
  it('les affinités d’un deck : celles de ses cartes, ni héros ni basiques, de la plus présente à la moins présente', () => {
    expect(deckAspects(PRECON_DECKS.spider_man)).toEqual(['justice'])
    expect(deckAspects(PRECON_DECKS.iron_man)).toEqual(['aggression'])
    // un deck à deux affinités : la plus présente en tête
    const mixed = [...PRECON_DECKS.spider_man, ...PRECON_DECKS.iron_man.filter((_, index) => index % 3 === 0)]
    expect(deckAspects(mixed)[0]).toBe('justice')
    expect(deckAspects([])).toEqual([])
  })

  it('la partie finie envoyée au compte : victoire ou défaite, deck, affinité, scénario, tours (pas sa campagne)', () => {
    const game = aGame()
    game.turn = 6
    expect(gameRecordOf(game, 'victory')).toEqual({
      uid: 'partie-test-1', hero: 'spider_man', deckKey: 'precon:spider_man', deckLabel: 'précon Justice', aspects: ['justice'],
      scenario: 'rhino', modulars: ['bomb_scare'], expert: false, result: 'victory', turns: 6
    })
    expect(gameRecordOf(game, 'heroDefeat').result).toBe('defeat')
    expect(gameRecordOf(game, 'schemeDefeat').result).toBe('defeat')
    // la défaite propre au scénario : J. Jonah Jameson et son 4e jeton Blessure (Scorpion)
    expect(gameRecordOf(game, 'scenarioDefeat').result).toBe('defeat')
    // ni un changement d'étape, ni Deadpool qui se relève ; ni une partie sans identifiant
    expect(gameRecordOf(game, 'heroRegenerates')).toBeNull()
    expect(gameRecordOf(game, 'stage')).toBeNull()
    expect(gameRecordOf(aGame({ uid: undefined }), 'victory')).toBeNull()
    // un deck perso garde sa clé ; la campagne reste dans le navigateur
    const custom = aGame({ deckKey: 'marvelcdb:deck:7:spider_man', deckLabel: 'Toile', campaignId: 'campagne-1' })
    expect(gameRecordOf(custom, 'victory')).toMatchObject({ deckKey: 'marvelcdb:deck:7:spider_man', deckLabel: 'Toile' })
    expect(gameRecordOf(custom, 'victory')).not.toHaveProperty('campaignId')
    expect(deckKeyOf({ hero: 'hulk' })).toBe('precon:hulk')
    // un identifiant que le serveur accepte (UID_PATTERN de private/player.php)
    expect(newGameUid()).toMatch(/^[A-Za-z0-9_-]{8,64}$/)
  })

  it('la mise en place garde la clé du deck, la campagne et l’identifiant ; « Recommencer » les reprend', () => {
    const game = aGame({ deckKey: 'precon:spider_man', campaignId: 'campagne-3' })
    expect(game.setup).toMatchObject({ deckKey: 'precon:spider_man', campaignId: 'campagne-3', uid: 'partie-test-1' })
    // une partie d'avant : rien de plus dans sa mise en place
    expect(Object.keys(aGame({ uid: undefined }).setup)).not.toContain('uid')
  })

  it('l’état d’une campagne : le premier scénario pas encore gagné, dans l’ordre ; gagnée avec le dernier', () => {
    expect(AVAILABLE_CAMPAIGNS.map(campaign => campaign.id)).toEqual(['rise_of_red_skull'])
    for (const id of redSkull.scenarios) expect(AVAILABLE_SCENARIOS.map(scenario => scenario.id)).toContain(id)
    expect(campaignProgress(redSkull, [])).toMatchObject({ status: 'active', step: 0, nextScenario: 'crossbones', scenariosWon: 0, wins: 0, played: 0, total: 5 })
    const results = [
      { scenario: 'crossbones', played: 1, wins: 1 },
      { scenario: 'absorbing_man', played: 3, wins: 1 },
      { scenario: 'taskmaster', played: 2, wins: 0 }
    ]
    const progress = campaignProgress(redSkull, results)
    expect(progress).toMatchObject({ status: 'active', step: 2, nextScenario: 'taskmaster', scenariosWon: 2, wins: 2, played: 6 })
    expect(progress.scenarios.map(scenario => scenario.state)).toEqual(['won', 'won', 'next', 'todo', 'todo'])
    const all = redSkull.scenarios.map(scenario => ({ scenario, played: 1, wins: 1 }))
    expect(campaignProgress(redSkull, all)).toMatchObject({ status: 'won', step: 5, nextScenario: null, scenariosWon: 5 })
    expect(campaignProgress(redSkull, results, '2026-11-30T12:00:00Z')).toMatchObject({ status: 'abandoned', step: 2, nextScenario: null })
    // les résultats, d'après les parties notées dans la campagne
    expect(campaignResults([
      { uid: 'a', scenario: 'crossbones', result: 'victory' },
      { uid: 'b', scenario: 'absorbing_man', result: 'defeat' },
      { uid: 'c', scenario: 'absorbing_man', result: 'victory' }
    ])).toEqual([{ scenario: 'crossbones', played: 1, wins: 1 }, { scenario: 'absorbing_man', played: 2, wins: 1 }])
  })
})

describe('la page « Tableau de chasse » : héros × méchants, decks d’un héros contre un méchant', () => {
  // des parties gardées dans le navigateur (gameRecordOf, avec finishedAt)
  const played = (hero, deckKey, deckLabel, aspects, scenario, result, finishedAt) =>
    ({ uid: `${hero}-${scenario}-${finishedAt}`, hero, deckKey, deckLabel, aspects, scenario, modulars: [], expert: false, result, turns: 5, finishedAt })
  const GAMES = [
    played('spider_man', 'precon:spider_man', 'précon Justice', ['justice'], 'rhino', 'victory', '2026-12-01T10:00:00Z'),
    played('spider_man', 'precon:spider_man', 'précon Justice', ['justice'], 'rhino', 'defeat', '2026-12-02T10:00:00Z'),
    played('spider_man', 'perso-1', 'Spidey agressif', ['aggression'], 'rhino', 'victory', '2026-12-03T10:00:00Z'),
    played('spider_man', 'perso-1', 'Spidey agressif v2', ['aggression', 'justice'], 'klaw', 'defeat', '2026-12-04T10:00:00Z'),
    played('hulk', 'precon:hulk', 'précon Agressivité', ['aggression'], 'wrecking_crew', 'defeat', '2026-12-05T10:00:00Z')
  ]

  it('les parties du navigateur, dans la forme des statistiques du compte : totaux, decks du plus récent au plus ancien', () => {
    const stats = statsOfGames(GAMES)
    expect(stats.totals).toEqual({ played: 5, wins: 2 })
    expect(stats.decks.map(deck => deck.key)).toEqual(['precon:hulk', 'perso-1', 'precon:spider_man'])
    // le nom et l'affinité de sa dernière partie, comme le serveur ; ses adversaires, du plus joué au moins joué
    expect(stats.decks[1]).toEqual({
      key: 'perso-1', label: 'Spidey agressif v2', hero: 'spider_man', aspects: ['aggression', 'justice'], played: 2, wins: 1,
      lastPlayedAt: '2026-12-04T10:00:00Z', opponents: [
        { scenario: 'klaw', played: 1, wins: 0, expertPlayed: 0, expertWins: 0 },
        { scenario: 'rhino', played: 1, wins: 1, expertPlayed: 0, expertWins: 0 }
      ]
    })
    expect(statsOfGames([])).toEqual({ totals: { played: 0, wins: 0 }, decks: [] })
  })

  it('le sélecteur Standard / Expert : rien que les parties de la difficulté, totaux recomptés', () => {
    expect(STATS_MODES).toEqual(['standard', 'expert'])
    const expert = (game, result = game.result) => ({ ...game, uid: `${game.uid}-expert`, expert: true, result })
    const stats = statsOfGames([...GAMES, expert(GAMES[0]), expert(GAMES[0], 'defeat'), expert(GAMES[4], 'victory')])
    // Spider-Man contre Rhino (précon) : 2 parties en standard, 2 en expert
    expect(stats.decks.find(deck => deck.key === 'precon:spider_man').opponents.find(opponent => opponent.scenario === 'rhino'))
      .toEqual({ scenario: 'rhino', played: 4, wins: 2, expertPlayed: 2, expertWins: 1 })

    const standard = statsOfMode(stats, 'standard')
    expect(standard.totals).toEqual({ played: 5, wins: 2 })
    expect(heroBoard(standard).find(row => row.hero === 'spider_man').cells.find(cell => cell.scenario === 'rhino'))
      .toMatchObject({ played: 3, wins: 2, losses: 1, beaten: true })

    const hard = statsOfMode(stats, 'expert')
    expect(hard.totals).toEqual({ played: 3, wins: 2 })
    // en expert, les decks sans partie de cette difficulté disparaissent, et leurs adversaires aussi
    expect(hard.decks.map(deck => deck.key)).toEqual(['precon:hulk', 'precon:spider_man'])
    expect(hard.decks[1]).toMatchObject({ played: 2, wins: 1, opponents: [{ scenario: 'rhino', played: 2, wins: 1 }] })
    expect(decksAgainst(hard, 'spider_man', 'klaw')).toEqual([])
    expect(decksAgainst(hard, 'hulk', 'wrecking_crew')).toMatchObject([{ played: 1, wins: 1, losses: 0 }])

    // un serveur d'avant expertPlayed : tout en standard ; pas encore lues : null
    const older = { totals: { played: 3, wins: 2 }, decks: [{ key: 'precon:thor', hero: 'thor', played: 3, wins: 2, opponents: [{ scenario: 'zola', played: 3, wins: 2 }] }] }
    expect(statsOfMode(older, 'standard').totals).toEqual({ played: 3, wins: 2 })
    expect(statsOfMode(older, 'expert')).toEqual({ totals: { played: 0, wins: 0 }, decks: [] })
    expect(statsOfMode(null, 'standard')).toBeNull()
  })

  it('les méchants en colonnes : ceux de « Nouvelle partie », puis ceux d’une partie finie qui n’y sont plus', () => {
    const available = AVAILABLE_SCENARIOS.map(scenario => scenario.id)
    expect(statsScenarios(statsOfGames([]))).toEqual(available)
    expect(statsScenarios(null)).toEqual(available)
    // tous les scénarios de la table sont proposés, Les Démolisseurs compris ; un scénario inconnu d'une partie jouée
    // (une autre version de l'appli), à la fin
    const withUnknown = statsOfGames([...GAMES, played('hulk', 'precon:hulk', 'précon Agressivité', ['aggression'], 'inconnu', 'victory', '2026-12-06T10:00:00Z')])
    expect(available).toContain('wrecking_crew')
    expect(statsScenarios(withUnknown)).toEqual([...available, 'inconnu'])
  })

  it('une ligne par héros, du plus joué au moins joué ; chaque méchant de la ligne : score, battu ou non', () => {
    const stats = statsOfGames(GAMES)
    const rows = heroBoard(stats, ['rhino', 'klaw', 'ultron', 'wrecking_crew'])
    expect(rows.map(row => [row.hero, row.played, row.wins, row.beatenCount])).toEqual([['spider_man', 4, 2, 1], ['hulk', 1, 0, 0]])
    expect(rows[0].cells).toEqual([
      { scenario: 'rhino', played: 3, wins: 2, losses: 1, beaten: true },
      { scenario: 'klaw', played: 1, wins: 0, losses: 1, beaten: false },
      { scenario: 'ultron', played: 0, wins: 0, losses: 0, beaten: false },
      { scenario: 'wrecking_crew', played: 0, wins: 0, losses: 0, beaten: false }
    ])
    expect(heroBoard(null, ['rhino'])).toEqual([])
  })

  it('les decks d’un héros contre un méchant : précons signalés, affinités, victoires et défaites', () => {
    const stats = statsOfGames(GAMES)
    expect(decksAgainst(stats, 'spider_man', 'rhino')).toEqual([
      { key: 'precon:spider_man', label: 'précon Justice', aspects: ['justice'], precon: true, played: 2, wins: 1, losses: 1 },
      { key: 'perso-1', label: 'Spidey agressif v2', aspects: ['aggression', 'justice'], precon: false, played: 1, wins: 1, losses: 0 }
    ])
    expect(decksAgainst(stats, 'spider_man', 'ultron')).toEqual([])
    expect(decksAgainst(stats, 'hulk', 'rhino')).toEqual([])
    expect(isPreconKey('precon:storm')).toBe(true)
    expect(isPreconKey('deck-123')).toBe(false)
    expect(winRate({ played: 3, wins: 2 })).toBe(67)
    expect(winRate({ played: 0, wins: 0 })).toBe(0)
  })

  it('les statistiques du compte (player.php stats) donnent la même grille', () => {
    // la forme que rend le serveur : des decks et leurs adversaires (et d'autres champs que la page ne lit pas)
    const fromServer = {
      totals: { played: 3, wins: 2 },
      decks: [
        { key: 'precon:thor', label: 'précon Agressivité', hero: 'thor', aspects: ['aggression'], played: 3, wins: 2, lastPlayedAt: '2026-12-01 10:00:00',
          opponents: [{ scenario: 'crossbones', played: 2, wins: 2 }, { scenario: 'zola', played: 1, wins: 0 }] }
      ],
      opponents: []
    }
    const [row] = heroBoard(fromServer, statsScenarios(fromServer))
    expect(row).toMatchObject({ hero: 'thor', played: 3, wins: 2, beatenCount: 1 })
    expect(row.cells.find(cell => cell.scenario === 'crossbones')).toMatchObject({ wins: 2, losses: 0, beaten: true })
    expect(decksAgainst(fromServer, 'thor', 'zola')).toEqual([
      { key: 'precon:thor', label: 'précon Agressivité', aspects: ['aggression'], precon: true, played: 1, wins: 0, losses: 1 }
    ])
  })
})

describe('la fin d’une partie : notée dans sa campagne, envoyée au compte (store de la partie)', () => {
  let calls
  beforeEach(async () => {
    calls = []
    vi.resetModules()
    vi.doMock('../api/account.js', async original => ({
      ...(await original()),
      recordGame: async record => { calls.push(['recordGame', record]); return {} },
      cancelGame: async uid => { calls.push(['cancelGame', uid]); return {} }
    }))
    const items = new Map()
    globalThis.localStorage = { getItem: key => items.get(key) ?? null, setItem: (key, value) => items.set(key, String(value)), removeItem: key => items.delete(key) }
    setActivePinia(createPinia())
  })

  it('connecté : la victoire part au compte, « Annuler » la retire ; déconnecté : rien', async () => {
    const { useGameStore } = await import('../stores/game.js')
    const { useAccountStore } = await import('../stores/account.js')
    const gameStore = useGameStore()
    const accountStore = useAccountStore()
    gameStore.game = aGame()
    accountStore.account = { id: 1, email: 'peter@example.com', name: 'Peter', verified: true, createdAt: '' }
    // le méchant à 0 PV, deux fois : étape II, puis victoire
    gameStore.addDamage(null, 99)
    expect(calls).toEqual([]) // un changement d'étape ne compte pas
    gameStore.addDamage(null, 99)
    expect(calls.map(([kind]) => kind)).toEqual(['recordGame'])
    expect(calls[0][1]).toMatchObject({ uid: 'partie-test-1', result: 'victory', scenario: 'rhino' })
    gameStore.cancelPresentedChange()
    expect(calls.at(-1)).toEqual(['cancelGame', 'partie-test-1'])
    // déconnecté : la même victoire ne part pas
    accountStore.account = null
    calls.length = 0
    gameStore.addDamage(null, 99)
    expect(calls).toEqual([])
  })

  it('sans compte : la partie finie est gardée dans le navigateur (page « Tableau de chasse »), « Annuler » la retire ; connecté, non', async () => {
    const { useGameStore } = await import('../stores/game.js')
    const { useAccountStore } = await import('../stores/account.js')
    const { useFinishedGamesStore } = await import('../stores/finishedGames.js')
    const gameStore = useGameStore()
    const finishedGames = useFinishedGamesStore()
    gameStore.game = aGame()
    // le méchant à 0 PV, deux fois : étape II, puis victoire
    gameStore.addDamage(null, 99)
    expect(finishedGames.games).toEqual([])
    gameStore.addDamage(null, 99)
    expect(calls).toEqual([]) // rien ne part au serveur
    expect(finishedGames.games).toMatchObject([{ uid: 'partie-test-1', hero: 'spider_man', deckKey: 'precon:spider_man', scenario: 'rhino', result: 'victory' }])
    expect(finishedGames.games[0].finishedAt).toMatch(/^\d{4}-\d\d-\d\dT/)
    expect(JSON.parse(localStorage.getItem('mc-table-games'))).toHaveLength(1)
    gameStore.cancelPresentedChange()
    expect(finishedGames.games).toEqual([])
    expect(JSON.parse(localStorage.getItem('mc-table-games'))).toEqual([])
    // connecté : la partie part au compte, rien n'est gardé ici
    useAccountStore().account = { id: 1, email: 'peter@example.com', name: 'Peter', verified: true, createdAt: '' }
    gameStore.addDamage(null, 99)
    expect(calls.map(([kind]) => kind)).toEqual(['recordGame'])
    expect(finishedGames.games).toEqual([])
  })

  it('une partie de campagne, même sans compte : notée dans sa campagne, gardée dans le navigateur ; « Annuler » la retire', async () => {
    const { useGameStore } = await import('../stores/game.js')
    const { useCampaignsStore } = await import('../stores/campaigns.js')
    const gameStore = useGameStore()
    const campaignsStore = useCampaignsStore()
    const campaign = campaignsStore.start({ campaign: 'rise_of_red_skull', hero: 'spider_man', deckKey: 'precon:spider_man', deckLabel: 'précon Justice', expert: false })
    gameStore.game = aGame({ scenario: 'crossbones', modulars: ['hydra_assault', 'weapon_master', 'legions_of_hydra'], campaignId: campaign.id, uid: 'partie-campagne-1' })
    for (let i = 0; i < 3 && campaignsStore.campaigns[0].games.length === 0; i++) gameStore.addDamage(null, 999)
    expect(calls).toEqual([]) // pas de compte : rien n'est envoyé
    expect(campaignsStore.campaigns[0].games).toMatchObject([{ uid: 'partie-campagne-1', scenario: 'crossbones', result: 'victory' }])
    expect(campaignsStore.rows[0].progress).toMatchObject({ status: 'active', step: 1, nextScenario: 'absorbing_man', scenariosWon: 1 })
    // gardée dans le navigateur : un nouveau store la relit
    expect(JSON.parse(localStorage.getItem('mc-table-campaigns'))[0].games).toHaveLength(1)
    gameStore.cancelPresentedChange()
    expect(campaignsStore.campaigns[0].games).toEqual([])
    // la partie suivante : le scénario suivant, avec le même héros, le même deck, la même difficulté
    campaignsStore.campaigns[0].games = [{ uid: 'x', scenario: 'crossbones', result: 'victory' }]
    expect(await campaignsStore.nextGameOptions(campaignsStore.campaigns[0])).toMatchObject({
      hero: 'spider_man', scenario: 'absorbing_man', modulars: ['hydra_patrol'], expert: false, deckKey: 'precon:spider_man', campaignId: campaign.id
    })
    // abandonnée : plus de scénario à jouer, plus de partie notée
    campaignsStore.abandon(campaign.id)
    await expect(campaignsStore.nextGameOptions(campaignsStore.campaigns[0])).rejects.toThrow('plus de scénario')
    campaignsStore.remove(campaign.id)
    expect(campaignsStore.campaigns).toEqual([])
  })
})

describe('les parties d’un navigateur, ajoutées au compte (store des parties finies)', () => {
  let calls
  let answer
  const local = count => Array.from({ length: count }, (_, index) => ({
    uid: `local-${String(index).padStart(4, '0')}`, hero: 'spider_man', deckKey: 'precon:spider_man', deckLabel: 'précon Justice', aspects: ['justice'],
    scenario: 'rhino', modulars: ['bomb_scare'], expert: false, result: index % 2 ? 'defeat' : 'victory', turns: 7, finishedAt: '2026-01-02T03:04:05.000Z'
  }))
  const peter = { id: 7, email: 'peter@example.com', name: 'Peter', verified: true, createdAt: '' }
  beforeEach(async () => {
    calls = []
    answer = games => ({ added: games.length, invalid: 0, full: 0 })
    vi.resetModules()
    vi.doMock('../api/account.js', async original => ({
      ...(await original()),
      importGames: async games => { calls.push(['importGames', games.map(game => game.uid)]); return answer(games) },
      fetchStats: async () => { calls.push(['fetchStats']); return { totals: { played: 250, wins: 125 }, decks: [] } }
    }))
    const items = new Map()
    globalThis.localStorage = { getItem: key => items.get(key) ?? null, setItem: (key, value) => items.set(key, String(value)), removeItem: key => items.delete(key) }
    setActivePinia(createPinia())
  })

  it('par lots de 100, avec l’heure de leur fin : reçues, elles quittent le navigateur ; les statistiques lues sont relues', async () => {
    localStorage.setItem('mc-table-games', JSON.stringify(local(250)))
    const { useAccountStore } = await import('../stores/account.js')
    const { useFinishedGamesStore, IMPORT_BATCH } = await import('../stores/finishedGames.js')
    const accountStore = useAccountStore()
    const finishedGames = useFinishedGamesStore()
    expect(IMPORT_BATCH).toBe(100)
    // déconnecté : rien ne part
    await finishedGames.addToAccount()
    expect(calls).toEqual([])
    accountStore.account = peter
    accountStore.stats = { totals: { played: 0, wins: 0 }, decks: [] }
    await finishedGames.addToAccount()
    expect(calls.map(([kind, uids]) => (uids ? [kind, uids.length, uids[0]] : [kind]))).toEqual([
      ['importGames', 100, 'local-0000'], ['importGames', 100, 'local-0100'], ['importGames', 50, 'local-0200'], ['fetchStats']
    ])
    expect(finishedGames.games).toEqual([])
    expect(JSON.parse(localStorage.getItem('mc-table-games'))).toEqual([])
    expect(accountStore.stats.totals).toEqual({ played: 250, wins: 125 })
  })

  it('un envoi qui échoue : les lots reçus sont partis, les autres restent ; un compte plein garde le lot ici', async () => {
    localStorage.setItem('mc-table-games', JSON.stringify(local(250)))
    const { useAccountStore } = await import('../stores/account.js')
    const { useFinishedGamesStore } = await import('../stores/finishedGames.js')
    const { AccountError } = await import('../api/account.js')
    const finishedGames = useFinishedGamesStore()
    useAccountStore().account = peter
    let sent = 0
    answer = games => {
      if (++sent === 2) throw new AccountError('network', 'Impossible de joindre le serveur. Vérifiez votre connexion.')
      return { added: games.length, invalid: 0, full: 0 }
    }
    await expect(finishedGames.addToAccount()).rejects.toThrow('Impossible de joindre le serveur')
    expect(finishedGames.games).toHaveLength(150)
    expect(finishedGames.games[0].uid).toBe('local-0100')
    expect(calls.some(([kind]) => kind === 'fetchStats')).toBe(false) // pas lues : pas relues
    // le compte plein : le lot reste ici
    answer = games => ({ added: 10, invalid: 0, full: games.length - 10 })
    await expect(finishedGames.addToAccount()).rejects.toThrow('nombre de parties')
    expect(finishedGames.games).toHaveLength(150)
  })

  it('« Non, les laisser ici » : retenu pour ce compte seulement, et gardé dans le navigateur', async () => {
    const { useFinishedGamesStore } = await import('../stores/finishedGames.js')
    const finishedGames = useFinishedGamesStore()
    expect(finishedGames.isKeptFor(7)).toBe(false)
    finishedGames.keepFor(7)
    finishedGames.keepFor(7)
    expect(finishedGames.isKeptFor(7)).toBe(true)
    expect(finishedGames.isKeptFor(8)).toBe(false)
    expect(JSON.parse(localStorage.getItem('mc-table-games-kept'))).toEqual([7])
    setActivePinia(createPinia())
    expect(useFinishedGamesStore().isKeptFor(7)).toBe(true)
  })
})
