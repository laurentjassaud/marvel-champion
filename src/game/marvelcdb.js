// Import de decks depuis l'API publique de MarvelCDB (https://fr.marvelcdb.com/api/) : les decklists
// publiées, et les decks dont l'auteur partage ses decks, lus par leur lien ou leur numéro. Aucun compte
// n'est nécessaire ; l'API accepte les appels de n'importe quel site (CORS).
// Une carte absente des boîtes de la table est lue dans l'API elle aussi, avec l'image du site (un scan
// anglais : MarvelCDB n'a qu'une image par carte) et son nom français. Une boîte que MarvelCDB n'a qu'en anglais
// (sans les images de ses cartes) se lit en français sur MC4DB, qui a le même format, quand il l'a
// (mc4dbRelay.js MC4DB_FRENCH_PACKS : Elektra, Iron Fist).
// La reconnaissance des cartes d'un deck (readOnlineDeck) sert aussi aux decks de MC4DB (mc4db.js), qui ont le
// même format : seule change la façon de lire une carte (cardOf) et la provenance de sa fiche (origin).

import { parseMarvelCdbDeck } from './engine.js'
import { CARD_DEFINITIONS, DEFINITION_BY_CODE, addImportedDefinitions, deckListCodes } from './data.js'
import { heroPileCodes, unavailableHeroOf, heroRules, linkedCardCodes } from './rules.js'
import { attachRuleOf } from './attachRules.js'
import { HAS_MC4DB_RELAY, MC4DB_SITE_URL, askRelay, mc4dbFrenchPackOf, marvelCdbSetOf } from './mc4dbRelay.js'

const SITE_URL = 'https://fr.marvelcdb.com'
const API_URL = `${SITE_URL}/api/public`
/**
 * Version des fiches que marvelCdbDefinition écrit (champ `revision`) : on l'augmente quand une fiche gagne une
 * information (2 : le verso des cartes recto verso sous un seul code, Intangible / Dense ; 4 : la règle des cartes
 * qui s'attachent, attachTo et attachBonus ; 5 : les personnages qui reçoivent des jetons, carriesTokens ; 6 : les cartes
 * Temporaires, temporary ; 7 : les boîtes que MarvelCDB n'a qu'en anglais, lues en français sur MC4DB, Iron Fist ;
 * 8 : Elektra aussi ; 9 : le mot-clé Départ, starting ; 10 : le mot-clé Victoire, victory). Une fiche plus ancienne,
 * gardée avec un deck ou une partie, est relue sur l'API au prochain import du deck, et remplacée
 * (addImportedDefinitions, data.js). Sans `revision` : la version 1.
 */
export const IMPORT_REVISION = 10

/** La table connaît cette carte, à jour : une carte de ses boîtes, ou lue sur MarvelCDB par cette version de l'import. */
function isKnownCode(code) {
  const definition = DEFINITION_BY_CODE[code]
  return !!definition && (definition.pack !== 'marvelcdb' || (definition.revision ?? 1) >= IMPORT_REVISION)
}
/** Types de cartes posées à l'horizontale. */
const LANDSCAPE_TYPES = ['main_scheme', 'side_scheme']
/** Types de MarvelCDB que la table traite comme un des siens. */
const TYPE_EQUIVALENTS = { player_side_scheme: 'side_scheme' }

/**
 * Ce que le joueur a collé : "https://marvelcdb.com/decklist/view/40213/…" → {kind: 'decklist', id: '40213'},
 * ".../deck/view/123" → {kind: 'deck', id: '123'}, un numéro seul → {kind: null, id} (decklist, sinon
 * deck), autre chose → null.
 */
export function parseMarvelCdbLink(input) {
  const text = String(input ?? '').trim()
  const match = /marvelcdb\.com\/(decklist|deck)\/(?:view|edit)\/(\d+)/i.exec(text)
  if (match) return { kind: match[1].toLowerCase(), id: match[2] }
  return /^\d+$/.test(text) ? { kind: null, id: text } : null
}

// Les jetons avec lesquels une carte entre en jeu, lus dans son texte français (« Utilisations (3 jetons
// Toile) », « entre en jeu avec 4 jetons Flèche »), sinon anglais (« Uses (3 web counters) », « enters play
// with 2 mystic counters »). En solo, « 2[per_hero] » vaut 2, « 1 jeton Fureur, plus 1[per_hero] jeton Fureur
// supplémentaire » aussi.
const FRENCH_ENTRY_TOKENS = [
  /Utilisations? \((\d+)(?:\[per_hero\])? jetons? ([^).,]+?)\s*(?:, plus (\d+)\[per_hero\][^)]*)?\)/i,
  /entre en jeu avec (\d+|une?)(?:\[per_hero\])? jetons? ([^\s.,<]+)/i
]
const ENGLISH_ENTRY_TOKENS = /(?:\bUses \(|enters? play with )(\d+)(?:\[per_hero\])? [^.()]*?counters?/i
// La menace qu'une manigance annexe reçoit en plus par héros quand elle est révélée, lue dans le texte
// anglais : « When Revealed: Place an additional 1[per_hero] threat here » (pas un « When Revealed (Norman
// Osborn) », qui pose une condition), ou le mot-clé « Hinder 2[per_hero] » (Entrave).
const ENGLISH_EXTRA_THREAT = /<b>When Revealed<\/b>: Place an additional (\d+)\s*\[per_hero\] threat here|\bHinder (\d+)\s*\[per_hero\]/i
/** Le mot-clé Départ (« Starting. »), au début du texte ou d'une phrase. */
const STARTING_KEYWORD = /(?:^|[.>]\s*)(?:Starting|Départ)\./
/** Le mot-clé Victoire et sa valeur (« Victory 0. », « Victoire 2. », « Victory -1. »), au début du texte ou d'une phrase. */
const VICTORY_KEYWORD = /(?:^|[.>]\s*)(?:Victory|Victoire) (-?\d+)\./
/** "3" → 3, "un" / "une" → 1. */
const countFromWord = word => (/^une?$/i.test(word) ? 1 : Number(word))

/**
 * Jetons d'entrée en jeu d'une carte de l'API, au format des fiches (data.js) : {entryTokens, entryTokenName},
 * {entryTokens} si seul le texte anglais les donne, {} si la carte entre en jeu sans jetons.
 */
export function entryTokensFromCardText(apiCard) {
  for (const pattern of FRENCH_ENTRY_TOKENS) {
    const match = pattern.exec(apiCard.text ?? '')
    if (match) return { entryTokens: countFromWord(match[1]) + Number(match[3] ?? 0), entryTokenName: match[2] }
  }
  const match = ENGLISH_ENTRY_TOKENS.exec(apiCard.real_text ?? '')
  return match ? { entryTokens: Number(match[1]) } : {}
}

/** Les personnages qui peuvent recevoir des jetons pendant la partie (carriesTokensFromCardText). */
const CHARACTER_TYPES_WITH_COUNTERS = ['ally', 'minion']

/**
 * Un allié ou un sbire qui reçoit des jetons pendant la partie sans entrer en jeu avec, lu dans son texte anglais :
 * des jetons sur lui-même, « here » (Bishop : « place 1 energy counter here »), « on him / her » (Jack Flag,
 * Firebird), « to her » (Big Bang), « from him », ou sous son nom (Jolt : « place 1 parley counter on Jolt »).
 * Pas « on it », qui vise la cible d'un effet (Bang Bang pose ses jetons Bombe sur un ennemi). Rend
 * {carriesTokens: true}, ou {}.
 */
export function carriesTokensFromCardText(type, apiCard) {
  if (!CHARACTER_TYPES_WITH_COUNTERS.includes(type)) return {}
  const name = (apiCard.real_name ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const self = `here|him|her|this card${name ? `|${name}` : ''}`
  const onItself = new RegExp(`\\bcounters? (?:here|(?:on|from|to) (?:${self}))(?![\\w-])`, 'i')
  return onItself.test(apiCard.real_text ?? '') ? { carriesTokens: true } : {}
}

/** Liste de traits "Objet. Tech." → ['objet', 'tech']. */
const traitList = traitsText => traitsText.split('.').map(trait => trait.trim().toLowerCase()).filter(Boolean)

/**
 * D'où vient une carte lue en ligne : le préfixe de son identifiant (« cdb- » pour une carte officielle, quel que
 * soit le site qui l'a donnée), l'adresse de ses images (son chemin `imagesrc` au bout du site), et `source` :
 * absent pour une carte officielle (elle prend les scans français de cgbuilder), 'mc4db' pour une carte créée
 * par des fans sur MC4DB (mc4db.js).
 */
export const MARVELCDB_ORIGIN = { idPrefix: 'cdb-', imageUrl: path => SITE_URL + path }
/**
 * Une carte officielle lue en français sur MC4DB (mc4dbRelay.js MC4DB_FRENCH_PACKS) : son identifiant officiel, et
 * le scan français de MC4DB (useAssets.js l'affiche par le relais).
 */
export const MC4DB_FRENCH_ORIGIN = { idPrefix: 'cdb-', imageUrl: path => MC4DB_SITE_URL + path }

/**
 * Une carte de l'API MarvelCDB (ou de MC4DB, même format : `origin`), en fiche de carte de la table (champs
 * décrits dans data.js). Une carte recto verso a sa face B : la carte liée (`linked_card` : l'alter ego d'un
 * héros, l'autre face d'une amélioration…), ou, pour une carte à deux faces sous un seul code (`double_sided`),
 * le nom et l'image de son verso.
 */
export function marvelCdbDefinition(apiCard, origin = MARVELCDB_ORIGIN) {
  const imageOf = path => (path ? origin.imageUrl(path) : null)
  const type = TYPE_EQUIVALENTS[apiCard.type_code] ?? apiCard.type_code
  const definition = {
    id: `${origin.idPrefix}${apiCard.code}`, code: apiCard.code, name: apiCard.name, englishName: apiCard.real_name, type,
    faction: apiCard.faction_code, set: apiCard.card_set_code ?? '', quantity: apiCard.quantity ?? 1,
    landscape: LANDSCAPE_TYPES.includes(type), imageUrl: imageOf(apiCard.imagesrc), revision: IMPORT_REVISION,
    ...(origin.source ? { source: origin.source } : {})
  }
  if (apiCard.health != null) definition.hitPoints = apiCard.health
  if (apiCard.hand_size != null) definition.handSize = apiCard.hand_size
  // coût des alliés propres au héros : Prison d'Hydra (Zola)
  if (type === 'ally' && apiCard.faction_code === 'hero' && apiCard.cost != null) definition.cost = apiCard.cost
  if (type === 'side_scheme' && apiCard.base_threat != null) definition.startingThreat = apiCard.base_threat
  const extraThreat = type === 'side_scheme' && ENGLISH_EXTRA_THREAT.exec(apiCard.real_text ?? '')
  if (extraThreat) definition.extraThreatPerHero = Number(extraThreat[1] ?? extraThreat[2])
  // traits : méchants et sbires, et améliorations du joueur (rules.js en compte certaines : Tech d'Iron Man)
  const isPlayerUpgrade = type === 'upgrade' && apiCard.faction_code !== 'encounter'
  if (apiCard.traits && (['villain', 'minion'].includes(type) || isPlayerUpgrade)) definition.traits = traitList(apiCard.traits)
  // mot-clé Ténacité (« Ténacité. » ou « Ténacité [star] », parfois écrit Tenacité) : entre en jeu Tenace
  const frenchToughness = /(^|[\s.>])T[ée]nacit[ée](?=[\s.,<[]|$)/.test(apiCard.text ?? '')
  const englishToughness = /(^|[\s.>])Toughness(?=[\s.,<[]|$)/.test(apiCard.real_text ?? '')
  if (frenchToughness || englishToughness) definition.toughness = true
  // mot-clé Temporaire (« Temporary. » : les Technique d'Iron Fist) : défaussée à la fin du round (engine/heroAbilities.js)
  if (/(^|[\s.>])(Temporary|Temporaire)(?=[\s.,<]|$)/.test(`${apiCard.real_text ?? ''} ${apiCard.text ?? ''}`)) definition.temporary = true
  // mot-clé Départ (« Starting. » : Innate Reflexes) : la carte peut rejoindre la main de départ (engine/setup.js) ;
  // en tête d'une phrase, pour ne pas prendre « … votre main de départ. »
  if ([apiCard.real_text, apiCard.text].some(text => STARTING_KEYWORD.test(text ?? ''))) definition.starting = true
  // mot-clé Victoire (« Victory 0. » : les manigances annexes de joueur) : sortie du jeu, la carte du joueur va dans sa
  // pile Victoire (engine/state.js VICTORY_ZONE) ; pas « … dans la pile de victoire »
  const victory = VICTORY_KEYWORD.exec(apiCard.real_text ?? '') ?? VICTORY_KEYWORD.exec(apiCard.text ?? '')
  if (victory) definition.victory = Number(victory[1])
  Object.assign(definition, entryTokensFromCardText(apiCard))
  // un allié ou un sbire qui reçoit des jetons pendant la partie (Bishop et ses jetons Énergie)
  Object.assign(definition, carriesTokensFromCardText(type, apiCard))
  // une carte qui s'attache : à quoi, et ce qu'elle donne à sa cible (attachRules.js, engine/attachments.js)
  Object.assign(definition, attachRuleOf(type, apiCard.real_text) ?? {})
  const backCard = apiCard.linked_card
  if (backCard) {
    Object.assign(definition, {
      backName: backCard.name, backType: backCard.type_code, backHandSize: backCard.hand_size ?? undefined,
      backImageUrl: imageOf(backCard.imagesrc)
    })
  } else if (apiCard.double_sided && apiCard.back_name) {
    // une carte recto verso sous un seul code (Intangible / Dense de Vision, 26002) : sa face B est décrite dans
    // la même fiche de l'API, et non dans une carte liée
    Object.assign(definition, {
      backName: apiCard.back_name, backType: type,
      backImageUrl: imageOf(apiCard.backimagesrc)
    })
  }
  return definition
}

/**
 * L'identité d'un héros lu sur MarvelCDB, assemblée avec d'autres cartes de sa boîte (rules.js identity) : sa
 * troisième face (Archangel d'Angel), son alter ego pris sur une autre carte (Peni Parker de SP//dr) ; et la carte
 * qui l'accompagne, recto verso pris sur deux cartes (la combinaison de SP//dr). `heroDefinition` est complétée sur
 * place ; apiCardOf(code) rend la carte de l'API, ou null. Les faces gardent leur code (thirdCode, backCode) pour
 * leur scan français. Rend les fiches en plus : la carte compagnon, s'il y en a une.
 */
export function assembleIdentity(heroDefinition, identityRule, apiCardOf, origin = MARVELCDB_ORIGIN) {
  if (!identityRule) return []
  const imageOf = path => (path ? origin.imageUrl(path) : null)
  const third = identityRule.thirdFace && apiCardOf(identityRule.thirdFace)
  if (third) {
    Object.assign(heroDefinition, {
      thirdName: third.name, thirdHandSize: third.hand_size ?? undefined, thirdImageUrl: imageOf(third.imagesrc), thirdCode: third.code,
      forms: identityRule.forms
    })
  }
  const alterEgo = identityRule.alterEgo && apiCardOf(identityRule.alterEgo)
  if (alterEgo) {
    Object.assign(heroDefinition, {
      backName: alterEgo.name, backType: 'alter_ego', backHandSize: alterEgo.hand_size ?? undefined,
      backImageUrl: imageOf(alterEgo.imagesrc), backCode: alterEgo.code
    })
  }
  const { code, backCode } = identityRule.companion ?? {}
  const front = code && apiCardOf(code)
  if (!front) return []
  const companion = marvelCdbDefinition(front, origin)
  const back = backCode && apiCardOf(backCode)
  if (back) Object.assign(companion, { backName: back.name, backType: back.type_code, backImageUrl: imageOf(back.imagesrc), backCode: back.code })
  return [companion]
}

/** L'identité a déjà ce que rules.js identity lui ajoute (une fiche gardée avant ne l'a pas). */
const isIdentityAssembled = (heroDefinition, identityRule) => (!identityRule.thirdFace || heroDefinition.thirdCode === identityRule.thirdFace)
  && (!identityRule.alterEgo || heroDefinition.backCode === identityRule.alterEgo)
  && (!identityRule.companion || !!DEFINITION_BY_CODE[identityRule.companion.code])

/**
 * Lit une adresse de l'API ; null quand l'API n'a rien à donner : une decklist inconnue répond un corps
 * vide, un deck non partagé redirige vers la page de connexion (illisible depuis un autre site), le réseau
 * peut être coupé.
 */
async function getJson(path, fetchFunction) {
  try {
    const response = await fetchFunction(`${API_URL}/${path}`)
    if (!response.ok) return null
    const text = await response.text()
    return text ? JSON.parse(text) : null
  } catch {
    return null
  }
}

/**
 * Les cartes d'une boîte que MC4DB a en français, lues par le relais ([] sans relais, ou s'il ne les donne pas), avec
 * les sets de MarvelCDB (mc4dbRelay.js marvelCdbSetOf : « elektra_by_ffg » → 'elektra'). La liste d'une boîte de
 * MC4DB ne donne pas la face B d'une carte (`linked_card`, que donne sa fiche seule) : elle est retrouvée dans la
 * boîte d'après `linked_to_code` (l'alter ego d'une identité).
 */
async function readFrenchPack(mc4dbPack, fetchFunction) {
  if (!HAS_MC4DB_RELAY) return []
  const { data } = await askRelay(`pack=${encodeURIComponent(mc4dbPack)}`, fetchFunction)
  if (!Array.isArray(data)) return []
  const cards = data.map(apiCard => ({ ...apiCard, card_set_code: marvelCdbSetOf(mc4dbPack, apiCard.card_set_code) }))
  const byCode = new Map(cards.map(apiCard => [apiCard.code, apiCard]))
  return cards.map(apiCard => (apiCard.linked_to_code && !apiCard.linked_card && byCode.has(apiCard.linked_to_code)
    ? { ...apiCard, linked_card: byCode.get(apiCard.linked_to_code) }
    : apiCard))
}

/**
 * Les cartes officielles : {cardOf, packCardsOf} pour readOnlineDeck. cardOf(code) rend {apiCard, origin}, ou null si
 * MarvelCDB ne connaît pas ce code (il répond alors une erreur 500 : une carte de fans, par exemple) ;
 * packCardsOf(boîte, origin) les cartes d'une boîte. Lues sur MarvelCDB, sauf celles d'une boîte qu'il n'a qu'en
 * anglais et que MC4DB a en français (mc4dbRelay.js MC4DB_FRENCH_PACKS : Elektra, Iron Fist) : toute la boîte sur
 * MC4DB, par le relais, en une demande gardée pour les cartes suivantes (origine MC4DB_FRENCH_ORIGIN, boîte sous son
 * code de MC4DB) ; sur MarvelCDB si le relais ne la donne pas.
 */
export function marvelCdbCards(fetchFunction = url => fetch(url)) {
  const frenchPacks = new Map() // boîte de MC4DB → promesse de ses cartes
  const frenchPackCards = mc4dbPack => {
    if (!frenchPacks.has(mc4dbPack)) frenchPacks.set(mc4dbPack, readFrenchPack(mc4dbPack, fetchFunction))
    return frenchPacks.get(mc4dbPack)
  }
  return {
    cardOf: async code => {
      const mc4dbPack = mc4dbFrenchPackOf(code)
      const french = mc4dbPack && (await frenchPackCards(mc4dbPack)).find(apiCard => apiCard.code === code)
      if (french) return { apiCard: french, origin: MC4DB_FRENCH_ORIGIN }
      const apiCard = await getJson(`card/${code}.json`, fetchFunction)
      return apiCard?.code ? { apiCard, origin: MARVELCDB_ORIGIN } : null
    },
    packCardsOf: async (packCode, origin) => {
      const french = origin === MC4DB_FRENCH_ORIGIN ? await frenchPackCards(packCode) : []
      return french.length ? french : (await getJson(`cards/${packCode}.json`, fetchFunction)) ?? []
    }
  }
}

/**
 * Une carte Rencontre de la boîte d'un héros qui part avec lui : son obligation (le set du héros) ou une carte de son
 * set Némésis (`<set du héros>_nemesis`, mis de côté par la mise en place). Les autres cartes Rencontre de la boîte
 * (un set modulaire, le deck Ninja d'Elektra) n'en sont pas.
 */
const isHeroEncounterCard = (apiCard, heroSet) => apiCard.faction_code === 'encounter'
  && (apiCard.card_set_code === heroSet || apiCard.card_set_code === `${heroSet}_nemesis`)

/**
 * Reconnaît les cartes d'un deck lu en ligne (le format de MarvelCDB, que MC4DB reprend) : le résultat de
 * parseMarvelCdbDeck, plus `heroName` (le nom que le site donne à l'identité). Les cartes absentes de la table
 * sont demandées une à une (`cards.cardOf(code)` : {apiCard, origin} ou null) ; pour un héros absent, sa boîte
 * donne aussi son obligation et son set Némésis (`cards.packCardsOf(boîte, origin)`). Elles rejoignent les
 * fiches de la table (addImportedDefinitions) ; newGame garde avec la partie celles qu'elle utilise.
 * `onProgress` suit la lecture, pour l'écran qui l'attend : {step: 'hero'} quand l'identité est absente de la table
 * et se lit en ligne, puis {step: 'cards', done, total} au départ de la lecture des autres cartes absentes et à
 * chacune de lue (rien s'il n'y en a pas).
 */
export async function readOnlineDeck(apiDeck, cards, onProgress = () => {}) {
  // un héros que la table refuse pour l'instant (rules.js UNAVAILABLE_HEROES) : rien n'est lu
  const refusedHero = unavailableHeroOf({ code: apiDeck.hero_code })
  if (refusedHero) throw new Error(`${refusedHero.name} : héros non disponible sur cette plateforme.`)
  const definitionsByCode = new Map() // code → fiche lue en ligne
  const apiCardsOfDeck = {} // code du deck → sa carte en ligne (nom, duplicate_of_code), pour parseMarvelCdbDeck

  // une identité d'une boîte absente de la table : sa carte, puis son obligation et son set Némésis, dans sa boîte,
  // et les cartes de ses piles qui ne sont pas dans le deck (rules.js heroPiles : les Pris Dans la Glace
  // d'Iceberg, les decks Climat de Tornade, Travaux et Dons d'Hercule, Sens de Daredevil)
  if (apiDeck.hero_code && !isKnownCode(apiDeck.hero_code)) {
    onProgress({ step: 'hero' })
    const hero = await cards.cardOf(apiDeck.hero_code)
    if (hero?.apiCard.type_code === 'hero') {
      const { apiCard: heroCard, origin } = hero
      const heroSet = heroCard.card_set_code
      const packCards = await cards.packCardsOf(heroCard.pack_code, origin)
      // son identité assemblée avec d'autres cartes de la boîte (rules.js identity : Angel, SP//dr)
      const heroDefinition = marvelCdbDefinition(heroCard, origin)
      const apiCardOf = code => packCards.find(packCard => packCard.code === code) ?? null
      for (const extra of assembleIdentity(heroDefinition, heroRules(heroSet).identity, apiCardOf, origin)) definitionsByCode.set(extra.code, extra)
      definitionsByCode.set(heroCard.code, heroDefinition)
      const setAsideCodes = heroPileCodes(heroSet)
      for (const packCard of packCards) {
        const isSetAsideCard = setAsideCodes.includes(packCard.code) && !isKnownCode(packCard.code)
        if (isHeroEncounterCard(packCard, heroSet) || isSetAsideCard) definitionsByCode.set(packCard.code, marvelCdbDefinition(packCard, origin))
      }
    }
  }

  // les autres cartes absentes de la table, et les cartes liées que des cartes du deck amènent hors de sa liste
  // (rules.js LINKED_CARDS : les 4 alliés Nouveau de New Recruits) ; une réimpression est la carte qu'elle reproduit
  // (la nôtre, sinon la première impression, qui a l'image)
  const deckCodes = Object.keys(apiDeck.slots)
  const unknownCodes = [...new Set([...deckCodes, ...linkedCardCodes(deckCodes)])].filter(code => !isKnownCode(code) && !definitionsByCode.has(code))
  const readUnknownCard = async code => {
    const found = await cards.cardOf(code)
    if (!found) return
    const { apiCard, origin } = found
    apiCardsOfDeck[code] = apiCard
    const originalCode = apiCard.duplicate_of_code
    if (!originalCode) {
      definitionsByCode.set(apiCard.code, marvelCdbDefinition(apiCard, origin))
      return
    }
    if (isKnownCode(originalCode) || definitionsByCode.has(originalCode)) return
    const original = await cards.cardOf(originalCode)
    definitionsByCode.set(originalCode, original
      ? marvelCdbDefinition(original.apiCard, original.origin)
      : marvelCdbDefinition({ ...apiCard, code: originalCode }, origin))
  }
  const total = unknownCodes.length
  let done = 0
  if (total) onProgress({ step: 'cards', done, total })
  await Promise.all(unknownCodes.map(async code => {
    await readUnknownCard(code)
    onProgress({ step: 'cards', done: ++done, total })
  }))

  addImportedDefinitions([...definitionsByCode.values()])
  return { ...parseMarvelCdbDeck(apiDeck, apiCardsOfDeck), heroName: apiDeck.hero_name ?? null }
}

/**
 * Les cartes des piles d'un héros lu sur MarvelCDB qui ne sont pas dans son deck (rules.js heroPiles, entrées avec
 * `copies` : le deck Climat de Tornade, les Pris Dans la Glace d'Iceberg, les decks d'Hercule et de Daredevil), et les
 * cartes liées qu'amènent des cartes de son deck (rules.js LINKED_CARDS : les alliés Nouveau de New Recruits), lues
 * sur MarvelCDB quand la table ne les connaît pas encore : un deck sauvegardé, ou une partie, d'avant que l'import
 * ne les lise avec le deck. De même son set Némésis s'il n'en a aucune carte (avec son obligation, si elle manque
 * aussi), relu dans sa boîte : un deck d'Elektra gardé avant que la table traduise le nom que MC4DB donne à ce set
 * (mc4dbRelay.js MC4DB_FRENCH_PACKS).
 * Elles rejoignent les fiches de la table (addImportedDefinitions). Rend les fiches lues ([] sans réseau).
 *   fetchFunction  la fonction d'appel réseau (les tests en donnent une fausse)
 *   deckList       la liste du deck ([identifiant de carte, exemplaires][]), pour ses cartes liées
 */
export async function readMissingSetAsideCards(hero, fetchFunction = url => fetch(url), deckList = []) {
  const cards = marvelCdbCards(fetchFunction)
  const codes = [...new Set([...heroPileCodes(hero, { outsideDeck: true }), ...linkedCardCodes(deckListCodes(deckList))])].filter(code => !DEFINITION_BY_CODE[code])
  const found = (await Promise.all(codes.map(code => cards.cardOf(code)))).filter(Boolean)
  const definitions = found.map(({ apiCard, origin }) => marvelCdbDefinition(apiCard, origin))
  addImportedDefinitions(definitions)
  const heroDefinition = CARD_DEFINITIONS.find(definition => definition.pack === 'marvelcdb' && definition.type === 'hero' && definition.set === hero)
  // le set Némésis qui manque à un deck gardé avant : relu dans la boîte du héros (toute la boîte en une demande)
  if (heroDefinition && !CARD_DEFINITIONS.some(definition => definition.set === `${hero}_nemesis`)) {
    const heroCard = await cards.cardOf(heroDefinition.code)
    const packCards = heroCard ? await cards.packCardsOf(heroCard.apiCard.pack_code, heroCard.origin) : []
    const encounterCards = packCards.filter(packCard => isHeroEncounterCard(packCard, hero) && !DEFINITION_BY_CODE[packCard.code])
      .map(packCard => marvelCdbDefinition(packCard, heroCard.origin))
    addImportedDefinitions(encounterCards)
    definitions.push(...encounterCards)
  }
  // l'identité assemblée (rules.js identity) qui manque à une fiche gardée avant : complétée sur place
  const identityRule = heroRules(hero).identity
  if (identityRule && heroDefinition && !isIdentityAssembled(heroDefinition, identityRule)) {
    const { companion } = identityRule
    const identityCodes = [identityRule.thirdFace, identityRule.alterEgo, companion?.code, companion?.backCode].filter(Boolean)
    const apiCards = new Map((await Promise.all(identityCodes.map(code => cards.cardOf(code)))).filter(Boolean).map(({ apiCard }) => [apiCard.code, apiCard]))
    const extras = assembleIdentity(heroDefinition, identityRule, code => apiCards.get(code) ?? null)
    addImportedDefinitions(extras)
    definitions.push(heroDefinition, ...extras)
  }
  return definitions
}

/**
 * Lit un deck MarvelCDB et reconnaît ses cartes (readOnlineDeck). En cas d'échec, lance une Error dont le
 * message, en français, est affiché tel quel par l'écran Nouvelle partie.
 *   fetchFunction  la fonction d'appel réseau (les tests en donnent une fausse)
 *   onProgress     suit la lecture des cartes (readOnlineDeck)
 */
export async function fetchMarvelCdbDeck(input, fetchFunction = url => fetch(url), onProgress) {
  const link = parseMarvelCdbLink(input)
  if (!link) throw new Error('Collez le lien d\'un deck MarvelCDB (…/decklist/view/12345 ou …/deck/view/12345) ou le numéro d\'une decklist publiée.')
  let apiDeck = null
  // un numéro seul : d'abord une decklist publiée, sinon un deck partagé
  for (const kind of link.kind ? [link.kind] : ['decklist', 'deck']) {
    apiDeck = await getJson(`${kind}/${link.id}.json`, fetchFunction)
    if (apiDeck?.slots) break
  }
  if (!apiDeck?.slots) {
    if (globalThis.navigator?.onLine === false) throw new Error('Pas de connexion : MarvelCDB est injoignable.')
    throw new Error('Deck introuvable sur MarvelCDB. Un deck non publié ne se lit que si son auteur partage ses decks (option de son profil MarvelCDB).')
  }
  return readOnlineDeck(apiDeck, marvelCdbCards(fetchFunction), onProgress)
}
