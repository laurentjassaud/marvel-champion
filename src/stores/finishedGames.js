// Les parties finies jouées sans compte, gardées dans ce navigateur (localStorage, clé mc-table-games) pour la page
// « Tableau de chasse » (StatsModal) : connecté, chaque partie finie part au compte (stores/account.js) et la page lit
// celles du compte ; sans connexion, elle est notée ici. Une partie par identifiant (setup.uid) : finie de nouveau,
// elle garde son dernier résultat ; « Annuler » sur la fenêtre de fin la retire (stores/game.js). Chaque partie a la
// forme de celle envoyée au compte (game/playerStats.js gameRecordOf), avec l'heure de sa fin (finishedAt) ; les
// statistiques s'en déduisent (statsOfGames). Les parties de campagne y sont aussi, comme sur le compte.
// Rien ne part au compte de soi-même : connecté, le joueur se voit demander s'il veut y ajouter les parties d'ici
// (account/LocalGamesOffer.vue, sur la page « Tableau de chasse » et dans « Mon compte »). Oui : elles partent par
// lots (addToAccount), avec l'heure de leur fin, et quittent ce navigateur une fois que le compte les a reçues. Non : elles
// restent ici, et la question n'est plus posée sur la page pour ce compte (clé mc-table-games-kept) ; « Mon compte »
// la propose toujours.
// Le stockage peut manquer (navigation privée) ou être plein : la lecture et l'écriture ne font jamais échouer l'appli.

import { defineStore, acceptHMRUpdate } from 'pinia'
import { ref } from 'vue'
import { gameRecordOf } from '../game/playerStats.js'
import { useAccountStore } from './account.js'
import { STORAGE_PREFIX } from './storagePrefix.js'

// préfixées dans la copie de test (storagePrefix.js)
const GAMES_KEY = `${STORAGE_PREFIX}mc-table-games`
const KEPT_KEY = `${STORAGE_PREFIX}mc-table-games-kept`
/** Le plus de parties gardées : au-delà, les plus anciennes s'effacent (une partie fait environ 250 octets). */
export const LOCAL_GAMES_MAX = 2000
/** Les parties envoyées au compte en un appel (le serveur en prend 200 au plus, player.php GAMES_IMPORT_MAX). */
export const IMPORT_BATCH = 100

const readList = (key, keep) => {
  try {
    const list = JSON.parse(localStorage.getItem(key))
    return Array.isArray(list) ? list.filter(keep) : []
  } catch {
    return []
  }
}
const writeList = (key, list) => {
  try { localStorage.setItem(key, JSON.stringify(list)) } catch { /* stockage indisponible ou plein */ }
}

export const useFinishedGamesStore = defineStore('finishedGames', () => {
  /** Les parties finies sans compte, de la plus ancienne à la plus récente. */
  const games = ref(readList(GAMES_KEY, game => game?.uid && game.hero && game.scenario && game.result))
  /** Les comptes (leur identifiant) qui ont préféré laisser les parties dans ce navigateur. */
  const keptFor = ref(readList(KEPT_KEY, id => Number.isInteger(id) || typeof id === 'string'))

  function setGames(list) {
    games.value = list
    writeList(GAMES_KEY, list)
  }

  /**
   * Une partie finie (la fenêtre de fin s'ouvre, stores/game.js) : notée ici si le joueur n'est pas connecté (sinon
   * elle part au compte). La même partie, finie de nouveau, garde son dernier résultat.
   */
  function recordGameEnd(game, endKind) {
    if (useAccountStore().account) return
    const record = gameRecordOf(game, endKind)
    if (!record) return
    const others = games.value.filter(other => other.uid !== record.uid)
    setGames([...others, { ...record, finishedAt: new Date().toISOString() }].slice(-LOCAL_GAMES_MAX))
  }

  /** « Annuler » sur la fenêtre de fin : la partie est retirée, si elle était notée ici. */
  function cancelGameEnd(uid) {
    if (!uid || !games.value.some(game => game.uid === uid)) return
    setGames(games.value.filter(game => game.uid !== uid))
  }

  /* ---------- les parties d'ici, ajoutées au compte ---------- */

  /** Ce compte a préféré laisser les parties ici : la page « Tableau de chasse » ne le lui demande plus. */
  const isKeptFor = accountId => keptFor.value.includes(accountId)
  function keepFor(accountId) {
    if (accountId == null || isKeptFor(accountId)) return
    keptFor.value = [...keptFor.value, accountId]
    writeList(KEPT_KEY, keptFor.value)
  }

  /**
   * Ajoute les parties d'ici au compte connecté, IMPORT_BATCH par appel : celles d'un lot reçu quittent ce
   * navigateur (les illisibles aussi : le compte n'en voudra jamais). Le compte les reconnaît à leur identifiant :
   * une partie qu'il a déjà garde sa version, et un envoi interrompu se reprend sans doublon. Un compte plein
   * (player.php GAMES_MAX) arrête l'envoi, le lot refusé reste ici. Lance l'erreur de l'appel (api/account.js),
   * les lots déjà reçus restant sur le compte. Les statistiques du compte, si elles ont été lues, sont relues.
   */
  async function addToAccount() {
    const accountStore = useAccountStore()
    if (!accountStore.account) return
    try {
      while (games.value.length) {
        const batch = games.value.slice(0, IMPORT_BATCH)
        const { full = 0 } = await accountStore.importGames(batch)
        if (full) throw new Error('Votre compte a atteint le nombre de parties qu’il peut garder : les autres restent dans ce navigateur.')
        const sent = new Set(batch.map(game => game.uid))
        setGames(games.value.filter(game => !sent.has(game.uid)))
      }
    } finally {
      if (accountStore.account && accountStore.stats) {
        await accountStore.loadStats().catch(error => console.warn('[compte] statistiques non relues :', error.message))
      }
    }
  }

  return { games, recordGameEnd, cancelGameEnd, isKeptFor, keepFor, addToAccount }
})

// En développement, une modification de ce store met à jour celui de la page ouverte (Pinia, acceptHMRUpdate).
if (import.meta.hot) import.meta.hot.accept(acceptHMRUpdate(useFinishedGamesStore, import.meta.hot))
