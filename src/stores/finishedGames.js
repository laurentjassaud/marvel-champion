// Les parties finies jouées sans compte, gardées dans ce navigateur (localStorage, clé mc-table-games) pour la page
// « Statistiques » (StatsModal) : connecté, chaque partie finie part au compte (stores/account.js) et la page lit
// celles du compte ; sans connexion, elle est notée ici. Une partie par identifiant (setup.uid) : finie de nouveau,
// elle garde son dernier résultat ; « Annuler » sur la fenêtre de fin la retire (stores/game.js). Chaque partie a la
// forme de celle envoyée au compte (game/playerStats.js gameRecordOf), avec l'heure de sa fin (finishedAt) ; les
// statistiques s'en déduisent (statsOfGames). Les parties de campagne y sont aussi, comme sur le compte.
// Rien n'est envoyé au compte à la connexion : la page montre l'un ou l'autre.
// Le stockage peut manquer (navigation privée) ou être plein : la lecture et l'écriture ne font jamais échouer l'appli.

import { defineStore, acceptHMRUpdate } from 'pinia'
import { ref } from 'vue'
import { gameRecordOf } from '../game/playerStats.js'
import { useAccountStore } from './account.js'
import { STORAGE_PREFIX } from './storagePrefix.js'

// préfixée dans la copie de test (storagePrefix.js)
const GAMES_KEY = `${STORAGE_PREFIX}mc-table-games`
/** Le plus de parties gardées : au-delà, les plus anciennes s'effacent (une partie fait environ 250 octets). */
export const LOCAL_GAMES_MAX = 2000

const readGames = () => {
  try {
    const games = JSON.parse(localStorage.getItem(GAMES_KEY))
    return Array.isArray(games) ? games.filter(game => game?.uid && game.hero && game.scenario && game.result) : []
  } catch {
    return []
  }
}
const writeGames = games => {
  try { localStorage.setItem(GAMES_KEY, JSON.stringify(games)) } catch { /* stockage indisponible ou plein */ }
}

export const useFinishedGamesStore = defineStore('finishedGames', () => {
  /** Les parties finies sans compte, de la plus ancienne à la plus récente. */
  const games = ref(readGames())

  /**
   * Une partie finie (la fenêtre de fin s'ouvre, stores/game.js) : notée ici si le joueur n'est pas connecté (sinon
   * elle part au compte). La même partie, finie de nouveau, garde son dernier résultat.
   */
  function recordGameEnd(game, endKind) {
    if (useAccountStore().account) return
    const record = gameRecordOf(game, endKind)
    if (!record) return
    const others = games.value.filter(other => other.uid !== record.uid)
    games.value = [...others, { ...record, finishedAt: new Date().toISOString() }].slice(-LOCAL_GAMES_MAX)
    writeGames(games.value)
  }

  /** « Annuler » sur la fenêtre de fin : la partie est retirée, si elle était notée ici. */
  function cancelGameEnd(uid) {
    if (!uid || !games.value.some(game => game.uid === uid)) return
    games.value = games.value.filter(game => game.uid !== uid)
    writeGames(games.value)
  }

  return { games, recordGameEnd, cancelGameEnd }
})

// En développement, une modification de ce store met à jour celui de la page ouverte (Pinia, acceptHMRUpdate).
if (import.meta.hot) import.meta.hot.accept(acceptHMRUpdate(useFinishedGamesStore, import.meta.hot))
