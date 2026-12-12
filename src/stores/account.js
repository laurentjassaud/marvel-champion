// L'espace connecté côté appli : le compte connecté (ou null), ses actions (connexion, création, mot de passe…),
// ses statistiques, et l'envoi des parties finies. Les campagnes se jouent sans compte, gardées dans le navigateur
// (stores/campaigns.js) ; connecté, elles se synchronisent avec le compte, comme les decks. Les appels réseau sont
// dans api/account.js, ce qui est gardé d'une partie dans game/playerStats.js, les décisions du serveur dans
// server/private/player.php.
// Rien du compte n'est gardé dans le navigateur : la session est un cookie que le serveur pose et que l'appli ne voit pas ;
// à l'ouverture, l'appli demande le compte (refresh, App.vue). Connecté, les decks et les campagnes se synchronisent
// (stores/decks.js, stores/campaigns.js) et chaque partie finie (victoire, héros battu, manigance achevée) est envoyée ; « Annuler » sur
// la fenêtre de fin la retire (stores/game.js). Hors connexion, rien n'est envoyé. Les parties jouées sans compte
// rejoignent le compte si le joueur le demande (stores/finishedGames.js addToAccount, account/LocalGamesOffer.vue).

import { defineStore, acceptHMRUpdate } from 'pinia'
import { ref } from 'vue'
import * as Api from '../api/account.js'
import { gameRecordOf, newGameUid } from '../game/playerStats.js'
import { useDecksStore } from './decks.js'
import { useCampaignsStore } from './campaigns.js'

export const useAccountStore = defineStore('account', () => {
  /** L'espace connecté est proposé (pas dans la version artefact, sans serveur). */
  const available = Api.ACCOUNT_AVAILABLE
  /** Le compte connecté : {id, email, name, verified, createdAt}, ou null. */
  const account = ref(null)
  /** La session a été vérifiée depuis l'ouverture (refresh) : avant, on ne sait pas encore si le joueur est connecté. */
  const checked = ref(false)
  /** Les statistiques (account.php stats), lues à la demande ; null : à relire. */
  const stats = ref(null)

  /** Oublie le compte et ce qui en a été lu (déconnexion, session expirée, compte effacé). */
  function forget() {
    account.value = null
    stats.value = null
  }
  /** Un appel qui demande d'être connecté : refusé faute de session (expirée ailleurs), le compte est oublié. */
  async function signedIn(call) {
    try {
      return await call()
    } catch (error) {
      if (error.kind === 'unauthorized') forget()
      throw error
    }
  }
  /** Les decks et les campagnes du navigateur rejoignent ceux du compte (stores/decks.js, stores/campaigns.js). */
  function syncData() {
    useDecksStore().syncWithAccount().catch(error => console.warn('[compte] decks non synchronisés :', error.message))
    useCampaignsStore().syncWithAccount().catch(error => console.warn('[compte] campagnes non synchronisées :', error.message))
  }

  /** À l'ouverture de l'appli : le joueur a-t-il une session ? Si oui, ses decks et ses campagnes se synchronisent. */
  async function refresh() {
    if (!available) {
      checked.value = true
      return
    }
    try {
      account.value = (await Api.fetchMe()).account
    } catch (error) {
      if (error.kind === 'unauthorized') forget()
    } finally {
      checked.value = true
    }
    if (account.value) syncData()
  }

  /* ---------- le compte ---------- */

  async function login(email, password) {
    const { account: signed } = await Api.login(email, password)
    forget()
    account.value = signed
    syncData()
    return signed
  }
  /** Crée le compte ; rend {verification} : vrai si l'adresse doit d'abord être confirmée (un e-mail est parti). */
  const register = payload => Api.register(payload)
  async function logout() {
    try { await Api.logout() } catch { /* déconnecté ici de toute façon */ }
    forget()
  }
  const resendVerification = email => Api.resendVerification(email)
  const forgotPassword = email => Api.forgotPassword(email)
  async function updateName(name) {
    account.value = (await signedIn(() => Api.updateProfile(name))).account
  }
  const changePassword = (current, password) => signedIn(() => Api.changePassword(current, password))
  async function deleteAccount(password) {
    await signedIn(() => Api.deleteAccount(password))
    forget()
  }

  /* ---------- statistiques ---------- */

  async function loadStats() {
    stats.value = await signedIn(() => Api.fetchStats())
    return stats.value
  }

  /**
   * Une partie finie (la fenêtre de fin s'ouvre, stores/game.js) : envoyée au compte si le joueur est connecté. Une
   * partie d'avant l'espace connecté reçoit son identifiant ici.
   */
  function recordGameEnd(game, endKind) {
    if (!account.value || !game?.setup) return
    game.setup.uid ??= newGameUid()
    const record = gameRecordOf(game, endKind)
    if (!record) return
    stats.value = null
    Api.recordGame(record).catch(error => {
      if (error.kind === 'unauthorized') forget()
      console.warn('[compte] partie non enregistrée :', error.message)
    })
  }
  /** « Annuler » sur la fenêtre de fin : la partie est retirée du compte. */
  function cancelGameEnd(uid) {
    if (!account.value || !uid) return
    stats.value = null
    Api.cancelGame(uid).catch(error => console.warn('[compte] partie non retirée :', error.message))
  }
  /**
   * Des parties jouées sans compte dans ce navigateur, ajoutées au compte (stores/finishedGames.js addToAccount) :
   * rend {added, invalid, full}. Les statistiques ne sont pas oubliées ici : addToAccount les relit à la fin.
   */
  const importGames = games => signedIn(() => Api.importGames(games))

  return {
    available, account, checked, stats,
    refresh, login, register, logout, resendVerification, forgotPassword, updateName, changePassword, deleteAccount,
    loadStats, recordGameEnd, cancelGameEnd, importGames
  }
})

// En développement, une modification de ce store met à jour celui de la page ouverte (Pinia, acceptHMRUpdate).
if (import.meta.hot) import.meta.hot.accept(acceptHMRUpdate(useAccountStore, import.meta.hot))
