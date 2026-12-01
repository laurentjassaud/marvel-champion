// Les campagnes du joueur (fenêtre « Campagnes », CampaignsModal) : gardées dans ce navigateur (localStorage, clé
// mc-table-campaigns), elles se jouent sans compte. Une campagne (data.js CAMPAIGNS : L'Avènement de Crâne Rouge) se
// commence par « Préparation de la partie » (SetupModal, ui.openNewGame({ campaign })), avec un héros, un deck et une
// difficulté qu'elle garde : {id, campaign, hero, deckKey, deckLabel, expert, startedAt, abandonedAt, games,
// updatedAt}. Chaque partie finie d'une campagne (victoire, héros battu, manigance achevée ; setup.campaignId) y est
// notée, reconnue par son identifiant (setup.uid) : finie de nouveau, elle garde son dernier résultat ; « Annuler » sur
// la fenêtre de fin la retire (stores/game.js). L'état de la campagne se déduit de ses parties (game/playerStats.js
// campaignResults et campaignProgress) : le scénario suivant, gagnée, ou abandonnée.
// Connecté à l'espace connecté (stores/account.js), elles sont aussi gardées sur le compte, comme les decks : à la
// connexion, et à l'ouverture de l'appli avec une session, celles du navigateur et celles du compte se rejoignent
// (syncMerge.js : la plus récente l'emporte, updatedAt ; une campagne effacée ailleurs l'est ici aussi) ; ensuite,
// chaque changement part au compte. Un envoi raté (hors ligne) se rattrape à la synchronisation suivante.
// Le stockage peut manquer (navigation privée) ou être plein : la lecture et l'écriture ne font jamais échouer l'appli.

import { defineStore, acceptHMRUpdate } from 'pinia'
import { ref, computed } from 'vue'
import { CAMPAIGNS, PRECON_DECKS, SCENARIOS } from '../game/data.js'
import { campaignProgress, campaignResults, GAME_END_KINDS, newGameUid } from '../game/playerStats.js'
import { ONLINE_PRECONS, fetchOnlinePrecon } from '../game/precons.js'
import * as AccountApi from '../api/account.js'
import { useDecksStore, importedDefinitionsOf } from './decks.js'
import { useAccountStore } from './account.js'
import { mergeRecords } from './syncMerge.js'
import { STORAGE_PREFIX } from './storagePrefix.js'

// préfixée dans la copie de test (storagePrefix.js)
const CAMPAIGNS_KEY = `${STORAGE_PREFIX}mc-table-campaigns`
const readCampaigns = () => {
  try {
    const campaigns = JSON.parse(localStorage.getItem(CAMPAIGNS_KEY))
    return Array.isArray(campaigns) ? campaigns.filter(campaign => campaign?.id && campaign.campaign && Array.isArray(campaign.games)) : []
  } catch {
    return []
  }
}
const writeCampaigns = campaigns => {
  try { localStorage.setItem(CAMPAIGNS_KEY, JSON.stringify(campaigns)) } catch { /* stockage indisponible ou plein */ }
}

/**
 * Les campagnes du navigateur et celles du compte, réunies (syncMerge.js mergeRecords, par leur id et leur updatedAt) :
 * rend {campaigns : la liste réunie, de la plus récemment changée à la plus ancienne ; upload : celles d'ici à
 * envoyer au compte}.
 */
export function mergeCampaigns(local = [], remote = [], deleted = []) {
  const { items, upload } = mergeRecords(local, remote, deleted, 'id', 'updatedAt')
  return { campaigns: items, upload }
}

export const useCampaignsStore = defineStore('campaigns', () => {
  /** Les campagnes, la plus récemment changée en tête. */
  const campaigns = ref(readCampaigns())
  const campaignById = id => campaigns.value.find(campaign => campaign.id === id) ?? null

  /** Connecté : un envoi au compte, sans bloquer l'appli ; raté, il se rattrape à la synchronisation suivante. */
  const toAccount = send => {
    if (!useAccountStore().account) return
    send().catch(error => console.warn('[campagnes] compte non mis à jour :', error.message))
  }
  /** Une campagne vient de changer : l'heure du changement, la liste gardée, et le compte prévenu. */
  function changed(campaign) {
    campaign.updatedAt = new Date().toISOString()
    writeCampaigns(campaigns.value)
    toAccount(() => AccountApi.saveCampaign(campaign))
  }

  /**
   * Les campagnes avec leur définition (data.js CAMPAIGNS, ou null : inconnue de cette version) et leur état
   * (campaignProgress), pour la fenêtre « Campagnes ».
   */
  const rows = computed(() => campaigns.value.map(campaign => {
    const definition = CAMPAIGNS.find(candidate => candidate.id === campaign.campaign) ?? null
    const progress = definition ? campaignProgress(definition, campaignResults(campaign.games), campaign.abandonedAt) : null
    return { campaign, definition, progress }
  }))

  /** Commence une campagne ({campaign, hero, deckKey, deckLabel, expert}) ; rend la campagne créée (son id). */
  function start({ campaign, hero, deckKey, deckLabel, expert }) {
    campaigns.value = [{
      id: newGameUid(), campaign, hero, deckKey, deckLabel, expert: !!expert,
      startedAt: new Date().toISOString(), abandonedAt: null, games: []
    }, ...campaigns.value]
    const created = campaigns.value[0]
    changed(created)
    return created
  }

  /**
   * Une partie finie (la fenêtre de fin s'ouvre, stores/game.js) : notée dans sa campagne (setup.campaignId) si elle
   * en a une, encore en cours ; la même partie, finie de nouveau, garde son dernier résultat.
   */
  function recordGameEnd(game, endKind) {
    const result = GAME_END_KINDS[endKind]
    const campaign = campaignById(game?.setup?.campaignId)
    if (!result || !campaign || campaign.abandonedAt || !game.setup.uid) return
    const entry = { uid: game.setup.uid, scenario: game.setup.scenario, result, finishedAt: new Date().toISOString() }
    campaign.games = [...campaign.games.filter(other => other.uid !== entry.uid), entry]
    changed(campaign)
  }

  /** « Annuler » sur la fenêtre de fin : la partie est retirée de sa campagne. */
  function cancelGameEnd(uid) {
    for (const campaign of campaigns.value) {
      if (!campaign.games.some(entry => entry.uid === uid)) continue
      campaign.games = campaign.games.filter(entry => entry.uid !== uid)
      changed(campaign)
    }
  }

  /** Abandonne la campagne : elle reste dans la liste, close. */
  function abandon(id) {
    const campaign = campaignById(id)
    if (!campaign || campaign.abandonedAt) return
    campaign.abandonedAt = new Date().toISOString()
    changed(campaign)
  }

  /** Efface une campagne de la liste (gagnée ou abandonnée), et du compte : les autres appareils l'effaceront aussi. */
  function remove(id) {
    campaigns.value = campaigns.value.filter(campaign => campaign.id !== id)
    writeCampaigns(campaigns.value)
    toAccount(() => AccountApi.deleteCampaign(id, new Date().toISOString()))
  }

  /**
   * Réunit les campagnes du navigateur et celles du compte (mergeCampaigns), et envoie au compte celles qui lui
   * manquent. Appelé à la connexion, et à l'ouverture de l'appli avec une session (stores/account.js). Lance une
   * AccountError si le compte ne répond pas : la liste du navigateur reste alors telle quelle.
   */
  async function syncWithAccount() {
    const { campaigns: remote = [], deleted = [] } = await AccountApi.fetchCampaigns()
    // une campagne d'avant la synchronisation n'a pas d'heure de changement : celle de son début
    const local = campaigns.value.map(campaign => (campaign.updatedAt ? campaign : { ...campaign, updatedAt: campaign.startedAt }))
    const { campaigns: merged, upload } = mergeCampaigns(local, remote, deleted)
    campaigns.value = merged
    writeCampaigns(campaigns.value)
    for (const campaign of upload) await AccountApi.saveCampaign(campaign).catch(error => console.warn('[campagnes] campagne non envoyée :', error.message))
  }

  /**
   * Les options de la partie suivante d'une campagne (gameStore.newGame) : son héros, son deck, sa difficulté, le
   * scénario suivant (campaignProgress) avec ses sets modulaires conseillés. Le deck : le précon de la table, un deck
   * de Mes decks, ou un précon lu sur MarvelCDB. Lance une Error au message en français si la campagne est finie ou
   * close, ou si son deck est introuvable.
   */
  async function nextGameOptions(campaign) {
    const definition = CAMPAIGNS.find(candidate => candidate.id === campaign.campaign)
    const progress = definition ? campaignProgress(definition, campaignResults(campaign.games), campaign.abandonedAt) : null
    const scenario = SCENARIOS.find(candidate => candidate.id === progress?.nextScenario)
    if (!scenario) throw new Error('Cette campagne n’a plus de scénario à jouer.')
    const isPrecon = campaign.deckKey === `precon:${campaign.hero}`
    let deck = null
    if (isPrecon && PRECON_DECKS[campaign.hero]) deck = { deckList: PRECON_DECKS[campaign.hero], importedDefinitions: [] }
    else deck = useDecksStore().decks.find(candidate => candidate.key === campaign.deckKey) ?? null
    const onlinePrecon = isPrecon && !deck ? ONLINE_PRECONS.find(precon => precon.id === campaign.hero) : null
    if (onlinePrecon) {
      const read = await fetchOnlinePrecon(onlinePrecon)
      deck = { deckList: read.deckList, importedDefinitions: importedDefinitionsOf(read.hero, read.deckList) }
    }
    if (!deck) throw new Error(`Le deck de cette campagne (« ${campaign.deckLabel} ») n’est plus dans Mes decks : chargez-le de nouveau pour continuer.`)
    return {
      hero: campaign.hero, deckList: deck.deckList, scenario: scenario.id, modulars: [...scenario.advisedModulars],
      expert: campaign.expert, deckLabel: campaign.deckLabel, deckKey: campaign.deckKey, campaignId: campaign.id,
      ...(deck.importedDefinitions?.length ? { importedDefinitions: deck.importedDefinitions } : {})
    }
  }

  return { campaigns, rows, campaignById, start, recordGameEnd, cancelGameEnd, abandon, remove, syncWithAccount, nextGameOptions }
})

// En développement, une modification de ce store met à jour celui de la page ouverte (Pinia, acceptHMRUpdate).
if (import.meta.hot) import.meta.hot.accept(acceptHMRUpdate(useCampaignsStore, import.meta.hot))
