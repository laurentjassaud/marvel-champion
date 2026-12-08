// Un deck lu par son lien : « Charger un deck » de la fenêtre « Nouvelle partie » (setup/HeroDecks.vue), et le deck d'une
// campagne entre deux scénarios (campaigns/CampaignDeck.vue). Un lien MC4DB (decklist publiée, ou deck privé partagé,
// par le relais du site : game/mc4db.js), sinon un deck MarvelCDB, par son lien ou son numéro, lu dans l'API publique
// du site (game/marvelcdb.js).

import { fetchMarvelCdbDeck, parseMarvelCdbLink } from './marvelcdb.js'
import { fetchMc4dbDeck, parseMc4dbLink, HAS_MC4DB_RELAY } from './mc4db.js'

/** Le site d'un lien, nommé par le loader : 'MC4DB' ou 'MarvelCDB'. */
export const deckSiteOf = input => (parseMc4dbLink(input) ? 'MC4DB' : 'MarvelCDB')

/**
 * Lit le deck d'un lien. Rend {read, key, fallbackName} :
 *   read          ce que rend la lecture : {deckList, hero (null : héros pas encore jouable), heroName, title,
 *                 unknownCount, missing}
 *   key           ce qui le reconnaît dans Mes decks, avant son héros (« marvelcdb:deck:123 », « mc4db:decklist:9 »)
 *   fallbackName  son nom s'il n'a pas de titre (« Deck MarvelCDB », « Deck MC4DB »)
 * Lance une Error au message en français. onProgress : où en est la lecture (voir fetchMarvelCdbDeck).
 */
export async function fetchDeckByLink(input, onProgress) {
  const mc4dbLink = parseMc4dbLink(input)
  if (mc4dbLink) {
    // le relais de MC4DB est un script du site : la version artefact, sans serveur, ne l'a pas
    if (!HAS_MC4DB_RELAY) throw new Error('Les decks MC4DB ne se chargent pas dans cette version de l\'appli.')
    return { read: await fetchMc4dbDeck(input, undefined, onProgress), key: `mc4db:${mc4dbLink.kind}:${mc4dbLink.id}`, fallbackName: 'Deck MC4DB' }
  }
  const link = parseMarvelCdbLink(input)
  return {
    read: await fetchMarvelCdbDeck(input, undefined, onProgress),
    key: link ? `marvelcdb:${link.kind ?? 'numero'}:${link.id}` : 'marvelcdb',
    fallbackName: 'Deck MarvelCDB'
  }
}
