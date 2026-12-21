// Les decks sauvegardés : « Mes decks » de la fenêtre « Préparation de la partie ». Un deck chargé par un lien
// MarvelCDB, avec la case « Ajouter ce deck à ma sélection », y est gardé : {key, label, hero, deckList,
// importedDefinitions, savedAt}.
//   key                  ce qui le reconnaît : « marvelcdb:deck:123 », « marvelcdb:decklist:456 » (ou
//                        « fichier:<nom>:<héros> », chargé d'un fichier avant que ce chargement soit retiré) ;
//                        un deck rechargé remplace l'ancien, en tête de la liste
//   deckList             [identifiant de carte, exemplaires][], identité comprise (comme les decks préconstruits)
//   importedDefinitions  les fiches des cartes lues sur MarvelCDB qu'il utilise (ses cartes, et pour un héros
//                        absent de la table son obligation, son set Némésis et les cartes qu'il met de côté hors
//                        du deck), comme setup.importedDefinitions
//                        d'une partie : remises dans les fiches de la table à l'ouverture, pour les portraits et
//                        la partie
// Gardés dans ce navigateur (localStorage, clé mc-table-decks) ; le stockage peut manquer (navigation privée) ou
// être plein : la lecture et l'écriture ne font jamais échouer l'application.
// Connecté à l'espace connecté (stores/account.js), ils sont aussi gardés sur le compte : à la connexion, et à
// l'ouverture de l'appli avec une session, les decks du navigateur et ceux du compte se rejoignent (mergeDecks : le
// plus récent l'emporte, un deck supprimé ailleurs l'est ici aussi) ; ensuite, chaque deck gardé ou retiré l'est
// aussi sur le compte. Un envoi raté (hors ligne) se rattrape à la synchronisation suivante.

import { defineStore, acceptHMRUpdate } from 'pinia'
import { ref, computed } from 'vue'
import { CARD_DEFINITIONS, addImportedDefinitions, deckListCodes } from '../game/data.js'
import { heroPileCodes, unavailableHeroOf, linkedCardCodes } from '../game/rules.js'
import * as AccountApi from '../api/account.js'
import { useAccountStore } from './account.js'
import { mergeRecords } from './syncMerge.js'
import { STORAGE_PREFIX } from './storagePrefix.js'

// préfixée dans la copie de test (storagePrefix.js)
const DECKS_KEY = `${STORAGE_PREFIX}mc-table-decks`
const readDecks = () => {
  try {
    const decks = JSON.parse(localStorage.getItem(DECKS_KEY))
    return Array.isArray(decks) ? decks.filter(deck => deck?.key && deck.hero && Array.isArray(deck.deckList)) : []
  } catch {
    return []
  }
}
const writeDecks = decks => {
  try { localStorage.setItem(DECKS_KEY, JSON.stringify(decks)) } catch { /* stockage indisponible ou plein */ }
}

/**
 * Les fiches lues sur MarvelCDB dont un deck a besoin : ses cartes, et pour un héros absent de la table les
 * cartes de son set et de son set Némésis (l'obligation, les cartes mises de côté), et celles qu'il met de côté
 * hors du deck (rules.js heroPiles : les Pris Dans la Glace d'Iceberg, le deck Climat de Tornade…), et les cartes liées
 * qu'amènent des cartes du deck (rules.js LINKED_CARDS : les alliés Nouveau de New Recruits) ; sans ce que la table leur
 * ajoute (pack, imageFolder), comme newGame les garde avec une partie.
 */
export function importedDefinitionsOf(hero, deckList) {
  const ids = new Set(deckList.map(([definitionId]) => definitionId))
  const setAsideCodes = [...heroPileCodes(hero), ...linkedCardCodes(deckListCodes(deckList))]
  return CARD_DEFINITIONS
    .filter(definition => definition.pack === 'marvelcdb'
      && (ids.has(definition.id) || definition.set === hero || definition.set === `${hero}_nemesis` || setAsideCodes.includes(definition.code)))
    .map(({ pack, imageFolder, ...definition }) => definition)
}

/**
 * Le deck à garder dans Mes decks ({key, label, hero, deckList, importedDefinitions}) d'un deck lu par son lien
 * (game/onlineDeck.js fetchDeckByLink : {read, key, fallbackName}) ; sa clé finit par son héros.
 */
export const deckFromRead = ({ read, key, fallbackName }) => ({
  key: `${key}:${read.hero}`, label: read.title || fallbackName, hero: read.hero, deckList: read.deckList,
  importedDefinitions: importedDefinitionsOf(read.hero, read.deckList)
})

/**
 * Les decks du navigateur et ceux du compte, réunis (syncMerge.js mergeRecords, par leur clé et leur savedAt) : rend
 * {decks : la liste réunie, du plus récent au plus ancien ; upload : les decks d'ici à envoyer au compte}.
 */
export function mergeDecks(local = [], remote = [], deleted = []) {
  const { items, upload } = mergeRecords(local, remote, deleted, 'key', 'savedAt')
  return { decks: items, upload }
}

export const useDecksStore = defineStore('decks', () => {
  /** Les decks sauvegardés, le plus récent en tête. */
  const decks = ref(readDecks())
  /**
   * Ceux que « Mes decks » propose : sans les héros que la table refuserait (rules.js
   * UNAVAILABLE_HEROES, vide pour l'instant), gardés quand même, pour le jour où ils seront jouables.
   */
  const playableDecks = computed(() => decks.value.filter(deck => !unavailableHeroOf({ set: deck.hero })))
  for (const deck of decks.value) addImportedDefinitions(deck.importedDefinitions)

  /** Connecté : un envoi au compte, sans bloquer l'appli ; raté, il se rattrape à la synchronisation suivante. */
  const toAccount = send => {
    if (!useAccountStore().account) return
    send().catch(error => console.warn('[decks] compte non mis à jour :', error.message))
  }

  /** Garde un deck ({key, label, hero, deckList, importedDefinitions}) en tête de la liste ; rend le deck gardé. */
  function saveDeck(deck) {
    const saved = { ...deck, savedAt: new Date().toISOString() }
    decks.value = [saved, ...decks.value.filter(other => other.key !== deck.key)]
    writeDecks(decks.value)
    toAccount(() => AccountApi.saveDeck(saved))
    return saved
  }

  /**
   * Réunit les decks du navigateur et ceux du compte (mergeDecks), et envoie au compte ceux qui lui manquent.
   * Appelé à la connexion, et à l'ouverture de l'appli avec une session (stores/account.js). Lance une
   * AccountError si le compte ne répond pas : la liste du navigateur reste alors telle quelle.
   */
  async function syncWithAccount() {
    const { decks: remote = [], deleted = [] } = await AccountApi.fetchDecks()
    // un deck gardé avant que la table note l'heure : le plus ancien de tous
    const local = decks.value.map(deck => (deck.savedAt ? deck : { ...deck, savedAt: '2000-01-01T00:00:00.000Z' }))
    const { decks: merged, upload } = mergeDecks(local, remote, deleted)
    for (const deck of merged) addImportedDefinitions(deck.importedDefinitions)
    decks.value = merged
    writeDecks(decks.value)
    for (const deck of upload) await AccountApi.saveDeck(deck).catch(error => console.warn('[decks] deck non envoyé :', error.message))
  }
  /**
   * Les decks sauvegardés de ce héros reprennent leurs fiches (importedDefinitionsOf) : après la lecture des
   * cartes qui leur manquaient (stores/game.js, ensureHeroSetAsideCards), elles sont gardées avec eux.
   */
  function refreshImportedDefinitions(hero) {
    if (!decks.value.some(deck => deck.hero === hero)) return
    decks.value = decks.value.map(deck => (deck.hero === hero ? { ...deck, importedDefinitions: importedDefinitionsOf(hero, deck.deckList) } : deck))
    writeDecks(decks.value)
  }
  /** Retire un deck de la liste (et du compte : les autres appareils le retireront à leur tour). */
  function removeDeck(key) {
    decks.value = decks.value.filter(deck => deck.key !== key)
    writeDecks(decks.value)
    toAccount(() => AccountApi.deleteDeck(key, new Date().toISOString()))
  }

  return { decks, playableDecks, saveDeck, removeDeck, refreshImportedDefinitions, syncWithAccount }
})

// En développement, une modification de ce store met à jour celui de la page ouverte (Pinia, acceptHMRUpdate) :
// sans cela, Vite relit le module mais Pinia garde le store déjà créé, et une action ajoutée y manque jusqu'au
// rechargement de la page (« gameStore.nextIdentityVersion is not a function »). Sans effet en production.
if (import.meta.hot) import.meta.hot.accept(acceptHMRUpdate(useDecksStore, import.meta.hot))
