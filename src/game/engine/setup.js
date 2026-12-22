// Mise en place d'une partie : le héros et son deck (et les cartes qui commencent en jeu, rules.js
// startsInPlay, ou dans les piles de l'identité du bandeau du joueur, heroPiles : cartes de côté, decks à part), le scénario (méchant, manigances, paquet Rencontre, mise en place de la manigance 1A), la main
// de départ (et, avant le mulligan, les cartes au mot-clé Départ que le joueur y ajoute : chooseStartingCards), puis
// le mulligan, première décision de la partie, et seulement ensuite la mise en place de
// l'identité qui ajoute une carte à la main (Bouclier de Captain America ; au choix du joueur pour T'Challa) ou
// la met en jeu (la manigance annexe de joueur de Cable, au choix).

import {
  CARD_DEFINITIONS, DEFINITION_BY_ID, DEFINITION_BY_CODE, addImportedDefinitions, SCENARIOS, MODULAR_SETS, PRECON_DECKS,
  AVAILABLE_HEROES, AVAILABLE_SCENARIOS, AVAILABLE_MODULAR_SETS, STANDARD_SETS, EXPERT_SETS, modularCountOf, standardSetOf, expertSetOf
} from '../data.js'
import { heroRules, scenarioRules, modularSetRules } from '../rules.js'
import { SAVED_GAME_VERSION } from '../savedGame.js'
import {
  definitionOf, cardName, cardsInZone, isInScenarioDeck, plural, listInFrench, logMessage, random, randomIndex,
  uniqueId, shuffleZone, moveToBottom, activeVillainCard, startingThreatOf, identityCard, heroPilesOf, ofName, inHeroRow, CAPTIVES_ZONE
} from './state.js'
import { SPOTS, nextEncounterSpot, nextHeroSpot } from './layout.js'
import { moveCard, entryTokensText } from './moves.js'
import { attachCard, canAttach } from './attachments.js'
import { dealEncounterCardsToPlayer, drawCard, putOwnAllyUnder } from './piles.js'
import { handSize } from './turns.js'
import { byStage, revealVillainStage } from './villains.js'
import { setModularsAside } from './theHood.js'
import { setSetsAside, syncThresholdWithVillain, runAgeOfApocalypseEffect } from './ageOfApocalypse.js'
import { BASIC_UPGRADES, drawCampaignObligation, upgradeHitPoints } from '../campaignLog.js'

/* ---------------------------------------------------------------------------------------------------- */
/* Résumé et tirages                                                                                     */
/* ---------------------------------------------------------------------------------------------------- */

/**
 * ", module Alerte à la Bombe, standard" : la fin du résumé d'une mise en place (journal, barre du haut,
 * fenêtre « Recommencer »). Un set modulaire ou une difficulté tirés au hasard ne sont pas nommés ici (la
 * barre du haut montre quand même le badge Expert d'une partie en expert : stores/game.js, matchup).
 */
export function setupSummary(setup) {
  const randomChoices = setup.randomChoices ?? []
  const modularNames = (setup.modulars ?? []).map(id => MODULAR_SETS.find(modular => modular.id === id)?.name).filter(Boolean)
  const several = modularNames.length > 1
  let modularText = ''
  if (modularNames.length && randomChoices.includes('modular')) modularText = `, module${several ? 's tirés' : ' tiré'} au hasard`
  else if (modularNames.length) modularText = `, module${several ? 's' : ''} ${listInFrench(modularNames)}`
  let difficulty = setup.expert ? 'expert' : 'standard'
  if (randomChoices.includes('expert')) difficulty = 'difficulté tirée au hasard'
  return `${modularText}, ${difficulty}${difficultySetsNote(setup)}`
}

/**
 * Les sets de difficulté qui ne sont pas ceux par défaut (data.js STANDARD_SETS, EXPERT_SETS) : « (Standard II) »,
 * « (Standard II et Expert II) » ; Expert II n'est nommé qu'en expert, ou si la difficulté a été tirée au hasard. '' sinon.
 */
function difficultySetsNote(setup) {
  const mayBeExpert = setup.expert || (setup.randomChoices ?? []).includes('expert')
  const names = [
    standardSetOf(setup) !== 'standard' ? STANDARD_SETS.find(set => set.id === standardSetOf(setup))?.name : '',
    mayBeExpert && expertSetOf(setup) !== 'expert' ? EXPERT_SETS.find(set => set.id === expertSetOf(setup))?.name : ''
  ].filter(Boolean)
  return names.length ? ` (${listInFrench(names)})` : ''
}

/**
 * Sets modulaires tirés au hasard, parmi ceux des boîtes proposées (AVAILABLE_PACKS) : autant que le scénario
 * en prend (un, ou plusieurs pour Crossbones et Crâne Rouge, 7 pour The Hood : modularCountOf), tous différents,
 * jamais un set que le scénario utilise déjà (Patrouille d'Hydra de Taskmaster), ni un set qui ne se tire pas au hasard
 * (data.js noRandomDraw : Gadgets du Bouffon, à choisir soi-même).
 */
function drawRandomModulars(scenario) {
  const wanted = modularCountOf(scenario)
  const alreadyUsed = scenarioRules(scenario.id).extraSets ?? []
  const pool = AVAILABLE_MODULAR_SETS.filter(modular => !modular.noRandomDraw && !alreadyUsed.includes(modular.id))
  const picked = []
  while (picked.length < wanted && pool.length) picked.push(pool.splice(randomIndex(pool.length), 1)[0].id)
  return picked
}

/**
 * Les options d'une nouvelle partie (newGame), le héros et le scénario « random » tirés parmi ceux des boîtes
 * proposées (AVAILABLE_PACKS) : le héros avec son deck préconstruit. Ils ne sont pas secrets : la table les
 * montre aussitôt, et « Recommencer » rejoue ceux qui ont été tirés. À appeler avant de calculer la disposition
 * de la table, qui dépend du méchant (store game.js) ; newGame l'appelle aussi.
 */
export function drawRandomHeroAndScenario(options) {
  let drawn = options
  if (drawn.hero === 'random') {
    const hero = AVAILABLE_HEROES[randomIndex(AVAILABLE_HEROES.length)]
    drawn = { ...drawn, hero: hero.id, deckList: PRECON_DECKS[hero.id], deckLabel: `précon ${hero.aspect}` }
  }
  if (drawn.scenario === 'random') drawn = { ...drawn, scenario: AVAILABLE_SCENARIOS[randomIndex(AVAILABLE_SCENARIOS.length)].id }
  return drawn
}

/* ---------------------------------------------------------------------------------------------------- */
/* Nouvelle partie                                                                                       */
/* ---------------------------------------------------------------------------------------------------- */

/**
 * Crée une nouvelle partie.
 * @param {object} options
 *   hero                 identifiant du héros (son set : 'spider_man'), ou 'random' (tiré ici, avec son deck
 *                        préconstruit : deckList et deckLabel sont alors ignorés)
 *   deckList             le deck : [identifiant de carte, exemplaires][] (identité comprise)
 *   scenario             identifiant du scénario ('rhino'), ou 'random' (tiré ici ; les sets modulaires choisis
 *                        sont gardés tels quels)
 *   modulars             identifiants des sets modulaires, ou 'random' (tirés ici)
 *   expert               difficulté expert, ou 'random' (tirée ici)
 *   standardSet?         'standard' (par défaut) ou 'standard_ii' : le set Standard du paquet Rencontre
 *   expertSet?           'expert' (par défaut) ou 'expert_ii' : le set ajouté en expert (data.js EXPERT_SETS)
 *   deckLabel            nom du deck pour le journal ("précon Justice")
 *   randomChoices?       ce qui a déjà été tiré au hasard (« Recommencer » rejoue le même tirage)
 *   importedDefinitions? fiches lues sur MarvelCDB avec un deck importé
 *   deckKey?             la clé du deck (un deck perso, « precon:<héros> ») ; campaignId? sa campagne
 *                        (stores/campaigns.js) ; uid? l'identifiant de la partie, noté avec son résultat dans sa
 *                        campagne et envoyé au compte (game/playerStats.js)
 *   campaignCards?       les cartes du registre de la campagne (game/campaignLog.js campaignSetupCards) : {upgrades :
 *                        en jeu dès la mise en place (avec les PV des améliorations Basiques ; advanced : les Basiques
 *                        sur leur face Avancée), encounter : mélangées dans le paquet Rencontre (Armes
 *                        Expérimentales), allies : dans le paquet du joueur (alliés secourus), excluded : retirés de
 *                        son paquet (prisonniers de Prison d'Hydra), obligations : les obligations de campagne déjà
 *                        prises, dans le paquet du joueur (dos bleu), damage : les dégâts gardés du héros (expert), threat : la
 *                        menace en plus sur la manigance principale, dealt : les cartes Rencontre pour le joueur ;
 *                        heal : le héros revient à tous ses PV contre une obligation de campagne tirée au hasard
 *                        (healObligation, tirée ici et gardée avec la partie : « Recommencer » reprend la même)}
 * @param {{width, height, cardWidth}} layout  disposition de la table
 * Ce qui a été tiré au hasard est gardé secret (setupSummary). Rend l'état de la nouvelle partie.
 */
export function newGame(options, layout) {
  options = drawRandomHeroAndScenario(options)
  addImportedDefinitions(options.importedDefinitions)
  // l'identité du deck (Ironheart a trois identités du même set : la version 1 est celle du deck), sinon celle du set
  const deckIdentity = (options.deckList ?? []).map(([definitionId]) => DEFINITION_BY_ID[definitionId])
    .find(definition => definition?.type === 'hero' && definition.set === options.hero)
  const heroDefinition = deckIdentity ?? CARD_DEFINITIONS.find(definition => definition.type === 'hero' && definition.set === options.hero)
  const scenario = SCENARIOS.find(candidate => candidate.id === options.scenario)
  if (!heroDefinition) throw new Error(`Héros inconnu : ${options.hero}`)
  if (!scenario) throw new Error(`Scénario inconnu : ${options.scenario}`)
  const rules = scenarioRules(scenario.id)

  // tirages au hasard : les sets modulaires (sauf Les Démolisseurs, qui n'en ont pas) et la difficulté
  const newRandomChoices = []
  let modulars = options.modulars ?? []
  if (rules.crew) modulars = []
  else if (modulars === 'random') { modulars = drawRandomModulars(scenario); newRandomChoices.push('modular') }
  let expert = options.expert
  if (expert === 'random') { expert = random() < 0.5; newRandomChoices.push('expert') }
  // campagne experte, retour à tous ses PV : l'obligation de campagne est tirée une fois, et gardée avec la partie
  let campaignSetup = options.campaignCards
  if (campaignSetup?.heal && !campaignSetup.healObligation) {
    const healObligation = drawCampaignObligation(campaignSetup.obligations, randomIndex)
    if (healObligation) campaignSetup = { ...campaignSetup, healObligation }
  }

  const game = {
    version: SAVED_GAME_VERSION, // format de la partie enregistrée (savedGame.js)
    cards: [], log: [], counters: [], turn: 1, phase: 'hero', accelerationTokens: 0, mulliganTaken: false, topZIndex: 10,
    setup: {
      hero: options.hero, deckList: options.deckList, scenario: scenario.id, modulars, expert: !!expert,
      // les sets de difficulté, gardés seulement quand ce ne sont pas ceux par défaut (Standard II, Expert II)
      ...(options.standardSet && options.standardSet !== 'standard' ? { standardSet: options.standardSet } : {}),
      ...(options.expertSet && options.expertSet !== 'expert' ? { expertSet: options.expertSet } : {}),
      deckLabel: options.deckLabel, randomChoices: [...(options.randomChoices ?? []), ...newRandomChoices],
      // pour les campagnes et l'espace connecté (game/playerStats.js) : le deck joué, la campagne, l'identifiant de la partie
      ...(options.deckKey ? { deckKey: options.deckKey } : {}),
      ...(options.campaignId ? { campaignId: options.campaignId } : {}),
      ...(campaignSetup ? { campaignCards: campaignSetup } : {}),
      ...(options.uid ? { uid: options.uid } : {})
    }
  }
  const campaignCards = campaignSetup ?? {}
  /** Les cartes que le registre retire du paquet du joueur (les alliés prisonniers de Prison d'Hydra). */
  const excluded = new Set(campaignCards.excluded ?? [])
  /** Crée une carte de la partie : face cachée dans une pioche (et le deck Alliés captifs), face visible ailleurs, sans rien dessus. */
  const addCard = (definitionId, owner, zone, extra = {}) => game.cards.push({
    id: uniqueId(), definitionId, owner, zone, side: 0, faceUp: !['playerDeck', 'encounterDeck', 'scenarioDeck', CAPTIVES_ZONE].includes(zone),
    exhausted: false, x: 0, y: 0, zIndex: 0, damage: 0, threat: 0, tokens: 0, ...extra
  })

  // l'identité commence sous forme d'alter ego (face B)
  addCard(heroDefinition.id, 'player', 'table', { side: 1, isIdentity: true, zIndex: 1, ...SPOTS.identity(layout) })
  // la carte qui l'accompagne (rules.js identity.companion : la combinaison de SP//dr), sur sa face d'alter ego
  const companionDefinition = DEFINITION_BY_CODE[heroRules(options.hero).identity?.companion?.code]
  if (companionDefinition) addCard(companionDefinition.id, 'player', 'table', { side: 1, zIndex: 1, ...nextHeroSpot(game, layout) })

  // le paquet du joueur (l'identité, l'obligation et les cartes Invocation sont mises en place à part)
  for (const [definitionId, copies] of options.deckList) {
    const definition = DEFINITION_BY_ID[definitionId]
    if (!definition || ['hero', 'obligation'].includes(definition.type) || definition.set?.endsWith('_invocation')) continue
    if (excluded.has(definitionId)) continue // campagne : un allié prisonnier d'Hydra
    for (let copy = 0; copy < copies; copy++) addCard(definitionId, 'player', 'playerDeck')
  }
  // campagne : les alliés secourus rejoignent le paquet (registre de campagne), et les obligations de la campagne
  // experte (celle prise pour revenir à tous ses PV aussi) : des cartes du joueur, à son dos bleu
  for (const definitionId of campaignCards.allies ?? []) if (DEFINITION_BY_ID[definitionId] && !excluded.has(definitionId)) addCard(definitionId, 'player', 'playerDeck')
  for (const definitionId of campaignObligationsOf(campaignCards)) addCard(definitionId, 'player', 'playerDeck')

  const mainSchemeStages = CARD_DEFINITIONS.filter(definition => definition.type === 'main_scheme' && definition.set === scenario.id)
    .sort((first, second) => first.stage.localeCompare(second.stage))
  // ce que la mise en place a mis en jeu ou de côté, pour le message de début de partie
  const setupReport = []
  let firstVillain
  if (rules.crew) {
    firstVillain = setUpCrew(game, layout, rules, expert, addCard)
    addCard(mainSchemeStages[0].id, 'encounter', 'table', { zIndex: 3, ...SPOTS.crewMainScheme(layout) })
  } else {
    firstVillain = rules.horsemen ? setUpHorsemen(game, layout, rules, expert, addCard) : setUpVillainStages(game, layout, rules, expert, addCard)
    // la manigance principale : son premier stade sur la table (face A, à droite des Cavaliers), les autres de côté
    addCard(mainSchemeStages[0].id, 'encounter', 'table', { zIndex: 3, ...(rules.horsemen ? SPOTS.crewMainScheme(layout) : SPOTS.mainScheme(layout)) })
    for (const stage of mainSchemeStages.slice(1)) addCard(stage.id, 'encounter', 'setAside')
    buildEncounterDeck(game, rules, addCard, setupReport)
    // campagne : les Armes Expérimentales entrées en jeu dans Crossbones rejoignent le paquet Rencontre
    for (const definitionId of campaignCards.encounter ?? []) if (DEFINITION_BY_ID[definitionId]) addCard(definitionId, 'encounter', 'encounterDeck')
    applyScenarioSetup(game, layout, rules, addCard, setupReport)
    // le set Némésis du héros, mis de côté
    for (const definition of CARD_DEFINITIONS) {
      if (definition.set !== `${options.hero}_nemesis`) continue
      for (let copy = 0; copy < definition.quantity; copy++) addCard(definition.id, 'encounter', 'setAside')
    }
    if (rules.horsemen) {
      const order = listInFrench(game.crew.map(set => `« ${cardName(cardsInZone(game, 'table').find(card => definitionOf(card).set === set))} »`))
      setupReport.unshift(`les quatre Cavaliers révélés dans un ordre tiré au hasard, de gauche à droite (${order}), jeton Actif sur « ${firstVillain.name} »`)
    }
  }

  game.counters = [
    { label: heroDefinition.name.toUpperCase(), value: heroDefinition.hitPoints, color: 'var(--hero)' },
    { label: `${firstVillain.name} ${firstVillain.stage}`, value: firstVillain.hitPoints, color: 'var(--enc)' },
    { label: `Menace /${mainSchemeStages[0].threshold ?? '?'}`, value: mainSchemeStages[0].startingThreat ?? 0, color: 'var(--threat)' }
  ]
  // Apocalypse : le seuil X, la valeur imprimée de ses PV
  syncThresholdWithVillain(game)

  // Docteur Strange : le deck Invocation à part, face visible (sa carte du dessus est toujours visible)
  for (const definition of CARD_DEFINITIONS) {
    if (definition.set !== `${options.hero}_invocation`) continue
    for (let copy = 0; copy < definition.quantity; copy++) addCard(definition.id, 'player', 'invocationDeck', { faceUp: true })
  }

  // tous les paquets mélangés avant de jouer, les decks annexes du scénario compris (Armes Expérimentales, Manigance
  // Annexe, Piège, Alliés captifs) : le journal le dit (applyScenarioSetup)
  for (const zone of ['playerDeck', 'encounterDeck', 'invocationDeck', 'scenarioDeck', CAPTIVES_ZONE]) shuffleZone(game, zone)
  // les cartes du deck qui commencent en jeu (rules.js startsInPlay : Intangible de Vision, Griffes de
  // Wolverine…), avant la main de départ
  const cardsInPlayAtStart = putStartingCardsInPlay(game, layout, heroRules(options.hero).startsInPlay)
  if (companionDefinition) cardsInPlayAtStart.unshift(`« ${companionDefinition.backName ?? companionDefinition.name} »`)
  const campaignNote = putCampaignCardsInPlay(game, layout, campaignCards, addCard)
  // les piles de l'identité (rules.js heroPiles : Aura de la Mort de Valkyrie, deck Climat de Tornade, decks
  // Travaux et Dons d'Hercule, deck Sens de Daredevil…), dans le bandeau du joueur, et les cartes liées d'une carte
  // du deck, de côté (rules.js LINKED_CARDS : les 4 alliés Nouveau de New Recruits)
  const { texts: cardsAsideAtStart, missing: cardsAsideMissing } = putStartingCardsAside(game, addCard)
  // l'« Une fois révélé » de la première étape du méchant, une fois le paquet Rencontre prêt : en expert,
  // Rhino (II) commence la partie et révèle Casser et Emporter (rules.js villainStages)
  const firstVillainCard = !game.crew && cardsInZone(game, 'table').find(card => definitionOf(card).type === 'villain')
  const villainRevealNote = firstVillainCard ? revealVillainStage(game, firstVillainCard, layout, { quiet: true }) : ''
  // « Attribuez à chaque joueur une carte Rencontre face cachée » (rules.js dealAtSetup : En Sabah Nur ; Unus en expert)
  const dealCount = rules.dealAtSetup?.[expert ? 'expert' : 'standard'] ?? 0
  const dealNote = dealCount ? `Mise en place de la manigance : ${dealEncounterCardsToPlayer(game, layout, dealCount)}.` : ''
  // les cartes lues sur MarvelCDB restent avec la partie : un rechargement ou « Recommencer » les rajoute
  const importedDefinitions = [...new Set(game.cards.map(card => card.definitionId))]
    .map(definitionId => DEFINITION_BY_ID[definitionId]).filter(definition => definition?.pack === 'marvelcdb')
  if (importedDefinitions.length) game.setup.importedDefinitions = importedDefinitions.map(({ pack, imageFolder, ...definition }) => definition)

  // main de départ : la taille de main de l'alter ego. La mise en place de l'identité (Bouclier) attend le
  // mulligan, qui est à faire
  const startingHandSize = heroDefinition.backHandSize ?? 6
  for (let i = 0; i < startingHandSize; i++) drawCard(game, layout, true)
  // la mise en place a pu poser sur la table des cartes du paquet du joueur (moveCard ferme alors le
  // mulligan) : il reste à faire
  game.mulliganTaken = false
  // une carte au mot-clé Départ restée dans le paquet (Innate Reflexes) : la fenêtre du mulligan demande d'abord si
  // elle rejoint la main de départ (chooseStartingCards)
  if (startingCardsOf(game).length) game.startingCardChoice = true

  logStartOfGame(game, {
    heroDefinition, scenario, firstVillain, startingHandSize, cardsInPlayAtStart, cardsAsideAtStart, cardsAsideMissing, setupReport,
    villainRevealNote, dealNote, deckLabel: options.deckLabel
  })
  if (campaignNote) logMessage(game, campaignNote, true)
  return game
}

/**
 * Les obligations de la campagne experte qui rejoignent le paquet du joueur : celles du registre, et celle prise pour
 * revenir à tous ses PV (heal) ; seulement les cartes connues de la table.
 */
const campaignObligationsOf = campaignCards => [
  ...(campaignCards.obligations ?? []), ...(campaignCards.heal && campaignCards.healObligation ? [campaignCards.healObligation] : [])
].filter(definitionId => DEFINITION_BY_ID[definitionId])

/**
 * Campagne (paquets mélangés) : les améliorations du registre (mot-clé Mise en place) en jeu, dans la rangée du héros,
 * les Basiques sur leur face Avancée après Zola (advanced) ; les améliorations Basiques ajoutent leurs PV au compteur
 * du héros (game/campaignLog.js UPGRADE_HIT_POINTS). En expert, le héros garde ses dégâts (damage), sauf s'il revient
 * à tous ses PV (heal : son obligation de campagne est dans son paquet, gardée secrète). Crâne Rouge : la
 * menace des jetons Retard sur la manigance principale (threat), et en expert une carte Rencontre pour le joueur par
 * sbire noté (dealt). Rend le message du journal qui résume les cartes de la campagne, ou ''.
 */
function putCampaignCardsInPlay(game, layout, campaignCards, addCard) {
  const known = ids => (ids ?? []).filter(definitionId => DEFINITION_BY_ID[definitionId])
  const nameOf = (definitionId, back) => (back && DEFINITION_BY_ID[definitionId].backName) || DEFINITION_BY_ID[definitionId].name
  const quoted = (ids, back = () => false) => listInFrench(ids.map(definitionId => `« ${nameOf(definitionId, back(definitionId))} »`))
  const upgrades = known(campaignCards.upgrades)
  const isAdvanced = definitionId => !!campaignCards.advanced && BASIC_UPGRADES.includes(definitionId)
  for (const definitionId of upgrades) addCard(definitionId, 'player', 'table', { zIndex: 1, side: isAdvanced(definitionId) ? 1 : 0, ...nextHeroSpot(game, layout) })
  const hitPoints = upgradeHitPoints(upgrades)
  game.counters[0].value += hitPoints
  const maxHitPoints = game.counters[0].value
  if (campaignCards.damage && !campaignCards.heal) game.counters[0].value = Math.max(1, maxHitPoints - campaignCards.damage)
  const threat = Math.max(0, campaignCards.threat ?? 0)
  game.counters[2].value += threat
  const dealt = Math.max(0, campaignCards.dealt ?? 0)
  const dealtNote = dealt ? dealEncounterCardsToPlayer(game, layout, dealt) : ''

  const encounter = known(campaignCards.encounter)
  const obligations = known(campaignCards.obligations)
  const allies = known(campaignCards.allies).filter(definitionId => !(campaignCards.excluded ?? []).includes(definitionId))
  const excluded = known(campaignCards.excluded)
  let heroNote = ''
  if (campaignCards.heal) {
    const secret = campaignCards.healObligation ? ', contre une obligation de campagne tirée au hasard, gardée secrète, mélangée dans votre paquet' : ''
    heroNote = `retour à ${maxHitPoints} PV${secret}`
  } else if (campaignCards.damage) heroNote = `${game.counters[0].value} PV sur ${maxHitPoints}, ceux de la fin du scénario précédent`
  const parts = [
    upgrades.length ? `${quoted(upgrades, isAdvanced)} en jeu${hitPoints ? ` (+${hitPoints} PV)` : ''}` : '',
    encounter.length ? `${quoted(encounter)} dans le paquet Rencontre` : '',
    allies.length || obligations.length ? `${quoted([...allies, ...obligations])} dans votre paquet` : '',
    excluded.length ? `${quoted(excluded)} prisonnier${excluded.length > 1 ? 's' : ''} d'Hydra, hors de votre paquet` : '',
    heroNote,
    threat ? `${plural(threat, 'menace')} sur la manigance principale (jetons Retard)` : '',
    dealtNote ? `${dealtNote} (${plural(dealt, 'sbire')} engagé${dealt > 1 ? 's' : ''} à la fin de Zola)` : ''
  ].filter(Boolean)
  return parts.length ? `Registre de campagne : ${parts.join(', ')}.` : ''
}

/**
 * Les entrées de rules.js startsInPlay, sous une seule forme : {codes, faceDown, previewFace, tokens,
 * tokenName}. Une entrée y est un code MarvelCDB ('26002'), ou {code | codes, faceDown?, previewFace?,
 * tokens?, tokenName?}.
 */
const startingEntries = (entries = []) => entries.map(entry => (typeof entry === 'string'
  ? { codes: [entry], faceDown: false, previewFace: false, tokens: 0 }
  : {
      codes: entry.codes ?? [entry.code], faceDown: !!entry.faceDown, previewFace: !!entry.previewFace,
      tokens: entry.tokens ?? 0, tokenName: entry.tokenName
    }))

/**
 * La carte, face cachée sur la table, est de celles que la mise en place pose face cachée en laissant le
 * joueur voir leur face (rules.js startsInPlay, previewFace : les formes d'énergie de Spectrum, dont il choisit
 * laquelle retourner) : l'aperçu la montre, au survol de la souris comme au toucher qui la sélectionne.
 */
export function previewsFaceDownCard(game, card) {
  if (card.zone !== 'table' || card.faceUp) return false
  return startingEntries(heroRules(game.setup.hero).startsInPlay).filter(entry => entry.previewFace)
    .some(entry => entry.codes.some(code => DEFINITION_BY_CODE[code]?.id === card.definitionId))
}

/**
 * Pose sur la table les cartes du paquet qui commencent en jeu (rules.js startsInPlay) : chaque exemplaire du
 * deck, sur sa face A, face cachée si l'entrée le demande (les formes d'énergie de Spectrum), avec ses jetons
 * de départ (les 4 jetons Pouvoir de la Force Phénix) ; une carte absente du deck est ignorée. Rend, pour le
 * message de début de partie, ce qui a été posé : « « Force Phénix » avec 4 jetons Pouvoir », « 2 « Psi-Couteau » »…
 */
function putStartingCardsInPlay(game, layout, entries) {
  const placedTexts = []
  for (const { codes, faceDown, tokens, tokenName } of startingEntries(entries)) {
    const names = []
    for (const code of codes) {
      const definition = DEFINITION_BY_CODE[code]
      const copies = definition ? cardsInZone(game, 'playerDeck').filter(candidate => candidate.definitionId === definition.id) : []
      for (const card of copies) {
        moveCard(game, card, 'table', { ...nextHeroSpot(game, layout, card, { faceDown }), layout, faceDown }, true)
        card.side = 0
        if (tokens) card.tokens = tokens
      }
      if (copies.length) names.push(`${copies.length > 1 ? `${copies.length} ` : ''}« ${definition.name} »`)
    }
    if (!names.length) continue
    const tokensText = tokens ? ` avec ${plural(tokens, 'jeton')}${tokenName ? ` ${tokenName}` : ''}` : ''
    placedTexts.push(`${listInFrench(names)}${faceDown ? ' (face cachée)' : ''}${tokensText}`)
  }
  return placedTexts
}

/**
 * Remplit les piles de l'identité (rules.js heroPiles, heroPilesOf) : chaque exemplaire du deck, plus ceux qui
 * manquent pour en avoir `copies` (les 6 Pris Dans la Glace d'Iceberg, les decks Climat, Travaux, Dons et Sens,
 * hors du deck sur MarvelCDB ; les alliés Nouveau de New Recruits, rules.js LINKED_CARDS) ; face cachée ou visible
 * selon la pile, mélangée si elle l'est (tous les decks à part :
 * state.js heroPilesOf). Une carte hors du deck que la table ne connaît pas (sa fiche n'a pas pu être lue sur
 * MarvelCDB : stores/game.js, ensureHeroSetAsideCards) est comptée dans `missing`. Rend {texts, missing} ; texts,
 * pour le message de début de partie : « « Aura de la Mort » de côté », « 6 « Pris Dans la Glace » de côté », « le
 * deck Travaux mélangé (3 cartes) », « la pile Versions (2 cartes) ».
 */
function putStartingCardsAside(game, addCard) {
  const texts = []
  let missing = 0
  for (const pile of heroPilesOf(game)) {
    const names = []
    for (const { code, copies, encounter } of pile.entries) {
      const definition = DEFINITION_BY_CODE[code]
      if (!definition) {
        missing += copies
        continue
      }
      // les cartes d'un deck Rencontre de l'identité (le deck Ninja d'Elektra), et les cartes liées qui vont dans le
      // paquet Rencontre (les traîtrises de Double-Cross), sont des cartes Rencontre
      const owner = pile.encounter || encounter ? 'encounter' : 'player'
      const inDeck = cardsInZone(game, 'playerDeck').filter(card => card.definitionId === definition.id)
      for (const card of inDeck) {
        moveCard(game, card, pile.zone, {}, true)
        card.owner = owner
      }
      for (let copy = inDeck.length; copy < copies; copy++) addCard(definition.id, owner, pile.zone)
      const count = Math.max(inDeck.length, copies)
      if (count) names.push(`${count > 1 ? `${count} ` : ''}« ${definition.name} »`)
    }
    const cards = cardsInZone(game, pile.zone)
    for (const card of cards) card.faceUp = !pile.faceDown
    if (pile.shuffled) shuffleZone(game, pile.zone)
    if (!cards.length) continue
    const pileName = `${pile.isDeck ? 'le deck' : 'la pile'} ${pile.label}${pile.shuffled && cards.length > 1 ? ' mélangé' : ''}`
    texts.push(pile.label === 'De côté' ? `${listInFrench(names)} de côté` : `${pileName} (${plural(cards.length, 'carte')})`)
  }
  return { texts, missing }
}

/**
 * Les cartes que la mise en place a posées sur la table (rules.js startsInPlay, et les améliorations du registre de
 * campagne) : la table les allume un instant.
 */
export function startingCardsInPlay(game) {
  const definitionIds = startingEntries(heroRules(game.setup.hero).startsInPlay)
    .flatMap(entry => entry.codes).map(code => DEFINITION_BY_CODE[code]?.id).filter(Boolean)
  definitionIds.push(...(game.setup.campaignCards?.upgrades ?? []))
  return cardsInZone(game, 'table').filter(card => definitionIds.includes(card.definitionId))
}

/**
 * Les Démolisseurs : les quatre méchants en même temps (version A, B en expert), chacun avec sa manigance
 * annexe en jeu et son propre paquet Rencontre ; le premier a le jeton Actif. Ni obligation, ni Némésis.
 * Rend la fiche du méchant actif (celui dont le compteur montre les PV).
 */
function setUpCrew(game, layout, rules, expert, addCard) {
  game.crew = rules.crew
  game.activeVillainSet = rules.crew[0]
  rules.crew.forEach((set, column) => {
    const [versionA, versionB] = CARD_DEFINITIONS.filter(definition => definition.type === 'villain' && definition.set === set).sort(byStage)
    addCard((expert ? versionB : versionA).id, 'encounter', 'table', { zIndex: 2, ...SPOTS.crewVillain(layout, column) })
    const sideScheme = CARD_DEFINITIONS.find(definition => definition.type === 'side_scheme' && definition.set === set)
    addCard(sideScheme.id, 'encounter', 'table', { zIndex: 2, threat: sideScheme.startingThreat ?? 0, ...SPOTS.crewSideScheme(layout, column) })
    for (const definition of CARD_DEFINITIONS) {
      if (definition.set !== set || ['villain', 'side_scheme'].includes(definition.type)) continue
      for (let copy = 0; copy < definition.quantity; copy++) addCard(definition.id, 'encounter', 'encounterDeck')
    }
  })
  return definitionOf(activeVillainCard(game))
}

/**
 * Les Quatre Cavaliers (rules.js horsemen) : les quatre méchants révélés dans un ordre tiré au hasard, de gauche à
 * droite (version A, B en expert), le jeton Actif sur celui de gauche ; contrairement aux Démolisseurs, un seul
 * paquet Rencontre, avec sets modulaires, Standard (et Expert), obligation et Némésis. Rend la fiche du méchant actif.
 */
function setUpHorsemen(game, layout, rules, expert, addCard) {
  const sets = [...rules.horsemen]
  for (let index = sets.length - 1; index > 0; index--) {
    const other = randomIndex(index + 1)
    ;[sets[index], sets[other]] = [sets[other], sets[index]]
  }
  game.crew = sets
  game.activeVillainSet = sets[0]
  sets.forEach((set, column) => {
    const [versionA, versionB] = CARD_DEFINITIONS.filter(definition => definition.type === 'villain' && definition.set === set).sort(byStage)
    addCard((expert ? versionB : versionA).id, 'encounter', 'table', { zIndex: 2, ...SPOTS.crewVillain(layout, column) })
  })
  return definitionOf(activeVillainCard(game))
}

/**
 * Un seul méchant : ses étapes I et II en standard, II et III en expert (un scénario dont les cartes
 * expert forment un set à part, Kang Expert, joue toutes les étapes de ce set ; un autre peut les nommer,
 * rules.js stagesUsed : Apocalypse II, III et IV) — la première sur la table, les autres de côté. Rend la
 * fiche de la première étape du méchant.
 */
function setUpVillainStages(game, layout, rules, expert, addCard) {
  const villainSet = expert && rules.expertSet ? rules.expertSet : game.setup.scenario
  const allStages = CARD_DEFINITIONS.filter(definition => definition.type === 'villain' && definition.set === villainSet).sort(byStage)
  let usedStages = allStages.slice(0, 2)
  if (rules.expertSet) usedStages = allStages
  else if (rules.stagesUsed) usedStages = allStages.filter(definition => rules.stagesUsed[expert ? 'expert' : 'standard'].includes(definition.stage))
  else if (expert) usedStages = allStages.slice(1, 3)
  const firstVillain = usedStages[0]
  // mot-clé Ténacité (Kang) : le méchant commence avec une carte d'état Tenace
  addCard(firstVillain.id, 'encounter', 'table', { zIndex: 2, ...SPOTS.villain(layout), ...(firstVillain.toughness ? { tough: true } : {}) })
  for (const stage of usedStages.slice(1)) addCard(stage.id, 'encounter', 'setAside')
  return firstVillain
}

/**
 * Les sets Rencontre d'une partie à un seul méchant : le scénario, ses autres sets, les modulaires, Standard (ou
 * Standard II), et en expert Expert (ou Expert II).
 */
const encounterSetsOf = (setup, rules) =>
  [setup.scenario, ...(rules.extraSets ?? []), ...setup.modulars, standardSetOf(setup), ...(setup.expert ? [expertSetOf(setup)] : [])]

/**
 * Le paquet Rencontre d'un seul méchant : set du méchant, autres sets du scénario, set(s) modulaire(s),
 * Standard (et Expert), puis l'obligation du héros ; les alliés Captifs (Taskmaster) forment leur propre deck, à
 * côté de la défausse Rencontre.
 */
function buildEncounterDeck(game, rules, addCard, setupReport) {
  const encounterSets = encounterSetsOf(game.setup, rules)
  const hero = game.setup.hero
  for (const definition of CARD_DEFINITIONS) {
    if (definition.faction !== 'encounter' || !encounterSets.includes(definition.set) || ['villain', 'main_scheme'].includes(definition.type)) continue
    for (let copy = 0; copy < definition.quantity; copy++) {
      if (definition.captive) addCard(definition.id, 'player', CAPTIVES_ZONE) // allié Captif : une carte du joueur une fois libéré
      else addCard(definition.id, 'encounter', 'encounterDeck')
    }
  }
  // l'obligation du héros, sauf si le scénario la retire de la partie (Kang)
  const obligation = CARD_DEFINITIONS.find(definition => definition.type === 'obligation' && definition.set === hero)
  if (obligation && rules.removesObligation) setupReport.push(`« ${obligation.name} » retirée de la partie`)
  else if (obligation) addCard(obligation.id, 'encounter', 'encounterDeck')
}

/**
 * La mise en place imprimée sur la face 1A de la manigance principale (rules.js) : les cartes qu'elle met
 * en jeu (une carte nommée, ou la première d'un type depuis le dessus du paquet mélangé, les cartes
 * au-dessus retournant dans le paquet : l'environnement de L'Homme Absorbant ; un soutien dans la rangée du
 * héros, sous son contrôle, et une carte attachée au méchant : J. Jonah Jameson et la Queue du Scorpion), les cartes mises de côté
 * (Le Dormeur, les Empire de Kang), et le deck propre au scénario (Armes Expérimentales, Manigance Annexe), mélangé
 * avec les autres paquets avant la main de départ (newGame).
 * Chaque étape est ajoutée à `setupReport` pour le message de début de partie.
 */
function applyScenarioSetup(game, layout, rules, addCard, setupReport) {
  // Le Fauve Noir : des sets entiers de côté, avant que leurs environnements « Mise en place » n'entrent en jeu
  if (rules.asideSets) setupReport.push(setSetsAside(game, rules.asideSets))
  // les cartes « Mise en place » des sets de la partie (Ennemi Redoutable, de Standard II ; Réserve de Gènes…), avant
  // tout le reste : une carte cherchée par son type (un environnement) ne peut pas être elles
  putSetupCardsInPlay(game, layout, setupReport)
  // The Hood : les sets modulaires de côté, un seul mélangé dans le paquet Rencontre
  if (rules.asideModulars) setupReport.push(setModularsAside(game))
  if (rules.setupSteps?.some(step => step.type)) shuffleZone(game, 'encounterDeck')
  for (const step of rules.setupSteps ?? []) {
    if (step.expertOnly && !game.setup.expert) continue
    const encounterDeck = cardsInZone(game, 'encounterDeck')
    // une carte de ce type, du set `set` s'il est donné : la dernière du paquet, qui vient d'être mélangé (au hasard)
    const card = step.cardId
      ? encounterDeck.find(candidate => candidate.definitionId === step.cardId)
      : encounterDeck.findLast(candidate => definitionOf(candidate).type === step.type && (!step.set || definitionOf(candidate).set === step.set))
    if (!card) continue
    // le méchant est déjà sur la table : la carte qui s'y attache se pose sur lui, puis glisse dessous
    const villain = step.attachToVillain ? cardsInZone(game, 'table').find(candidate => definitionOf(candidate).type === 'villain') : null
    // un soutien Rencontre passe sous votre contrôle, dans votre rangée (inHeroRow)
    const isControlled = inHeroRow({ ...card, faceUp: true })
    const spot = (villain && { x: villain.x, y: villain.y }) || (isControlled ? nextHeroSpot(game, layout, card) : nextEncounterSpot(game, layout, card))
    moveCard(game, card, 'table', spot, true) // avec ses jetons (enterPlay)
    if (villain && canAttach(game, card, villain)) attachCard(game, card, villain, layout, { quiet: true })
    if (definitionOf(card).type === 'side_scheme') card.threat = startingThreatOf(card)
    const ally = step.allyUnder ? putOwnAllyUnder(game, card, layout) : null
    const counts = [card.tokens ? entryTokensText(card) || plural(card.tokens, 'jeton') : '', card.threat ? plural(card.threat, 'menace') : ''].filter(Boolean)
    const withCounts = counts.length ? ` avec ${counts.join(' et ')}` : ''
    const allyNote = ally ? ` (« ${cardName(ally)} » dessous, face cachée)` : ''
    let where = definitionOf(card).type === 'minion' ? ', engagé avec vous' : ''
    if (isControlled) where = ', sous votre contrôle'
    if (card.attachedToId) where = `, attachée à « ${cardName(villain)} »`
    setupReport.push(`« ${cardName(card)} »${withCounts}${allyNote} en jeu${where}`)
  }
  // chaque exemplaire mis de côté (Le Dormeur, les 4 Empire de Kang)
  for (const definitionId of rules.setAside ?? []) {
    const copies = cardsInZone(game, 'encounterDeck').filter(card => card.definitionId === definitionId)
    for (const card of copies) moveCard(game, card, 'setAside', {}, true)
    if (copies.length) setupReport.push(`${copies.length > 1 ? `${copies.length} ` : ''}« ${DEFINITION_BY_ID[definitionId].name} » de côté`)
  }
  // les cartes que les sets modulaires de la partie mettent de côté (rules.js MODULAR_SET_RULES : Dreadpool, sauf Des
  // Deadpools à Gogo)
  for (const setId of game.setup.modulars ?? []) {
    const definitionIds = modularSetRules(setId).setAside ?? []
    const cards = cardsInZone(game, 'encounterDeck').filter(card => definitionIds.includes(card.definitionId))
    for (const card of cards) moveCard(game, card, 'setAside', {}, true)
    const left = cardsInZone(game, 'encounterDeck').filter(card => definitionOf(card).set === setId).map(card => `« ${cardName(card)} »`)
    if (cards.length) setupReport.push(`set « ${MODULAR_SETS.find(modular => modular.id === setId)?.name ?? setId} » : ${plural(cards.length, 'carte')} de côté${left.length ? `, seule${left.length > 1 ? 's' : ''} ${listInFrench(left)} dans le paquet Rencontre` : ''}`)
  }
  // ce que la table fait ensuite (rules.js setupEffects : Apocalypse, un sbire PRÉLAT mis de côté révélé au hasard)
  for (const effect of rules.setupEffects ?? []) setupReport.push(runAgeOfApocalypseEffect(game, effect, null, layout))
  // Kang : les étapes II et III attendent de côté
  if (rules.kang) {
    const kangStagesAside = cardsInZone(game, 'setAside').filter(card => definitionOf(card).type === 'villain').length
    setupReport.push(`${plural(kangStagesAside, 'Kang')} (II et III) de côté`)
  }
  const captiveCount = cardsInZone(game, CAPTIVES_ZONE).length
  if (captiveCount) setupReport.push(`deck Alliés captifs de ${plural(captiveCount, 'carte')}, mélangé, à côté de la défausse Rencontre`)

  // le deck du scénario : son set (Armes Expérimentales) ou certaines cartes du set du méchant (les
  // manigances annexes de Crâne Rouge, une fois La Maison Rouge en jeu)
  const scenarioDeck = rules.scenarioDeck
  if (!scenarioDeck) return
  for (const card of cardsInZone(game, 'encounterDeck')) {
    if (isInScenarioDeck(scenarioDeck, definitionOf(card))) card.zone = 'scenarioDeck' // changement de zone direct : cartes neuves
  }
  if (!encounterSetsOf(game.setup, rules).includes(scenarioDeck.set)) {
    for (const definition of CARD_DEFINITIONS) {
      if (!isInScenarioDeck(scenarioDeck, definition)) continue
      for (let copy = 0; copy < definition.quantity; copy++) addCard(definition.id, 'encounter', 'scenarioDeck')
    }
  }
  setupReport.push(`deck ${scenarioDeck.name} de ${plural(cardsInZone(game, 'scenarioDeck').length, 'carte')}, mélangé, à côté du paquet Rencontre`)
}

/**
 * Les cartes Rencontre « Mise en place. Permanent. » (data : setupInPlay) entrent en jeu au lieu d'être mélangées
 * dans le paquet : Ennemi Redoutable (set Standard II), sur sa face A en standard, sur sa face B en expert
 * (expertSide). Chacune est ajoutée au rapport de mise en place.
 */
function putSetupCardsInPlay(game, layout, setupReport) {
  for (const card of cardsInZone(game, 'encounterDeck').filter(candidate => definitionOf(candidate).setupInPlay)) {
    const definition = definitionOf(card)
    card.side = game.setup.expert && definition.expertSide ? definition.expertSide : 0
    moveCard(game, card, 'table', nextEncounterSpot(game, layout, card), true)
    const side = definition.expertSide ? `, face ${card.side ? 'Expert' : 'Standard'}` : ''
    setupReport.push(`« ${cardName(card)} » en jeu${side}`)
  }
}

/**
 * Les messages du début de partie : le résumé, les paquets, l'« Une fois révélé » du méchant, la main de
 * départ, ce qui reste à faire. La mise en place de l'identité vient après le mulligan (applyIdentitySetup).
 */
function logStartOfGame(game, {
  heroDefinition, scenario, firstVillain, startingHandSize, cardsInPlayAtStart = [], cardsAsideAtStart = [], cardsAsideMissing = 0, setupReport,
  villainRevealNote, dealNote, deckLabel
}) {
  const title = scenario.title ? ` (${scenario.title})` : ''
  logMessage(game, `Partie : ${heroDefinition.name} (${deckLabel}) contre ${scenario.villainName}${title}${setupSummary(game.setup)}.`, true)
  const invocationCount = cardsInZone(game, 'invocationDeck').length
  if (invocationCount) logMessage(game, `Deck Invocation : ${invocationCount} cartes mélangées, celle du dessus est visible. Clic sur le deck (ou I) : la lancer.`)

  const deckSize = cardsInZone(game, 'playerDeck').length + cardsInZone(game, 'hand').length
  // la mise en place de l'identité : « et « Intangible » en jeu », « et « Aura de la Mort » de côté »
  const placed = [cardsInPlayAtStart.length ? `${listInFrench(cardsInPlayAtStart)} en jeu` : '', ...cardsAsideAtStart].filter(Boolean)
  const placedNote = placed.length ? `, et ${placed.join(', ')} (mise en place ${ofName(heroDefinition.name)})` : ''
  const start = `Vous commencez en alter ego (${heroDefinition.backName}) avec ${startingHandSize} cartes${placedNote}.`
  if (game.crew && !scenarioRules(scenario.id).horsemen) {
    logMessage(game, `Paquet : ${deckSize} cartes · un paquet Rencontre de 15 cartes par méchant, ni obligation ni Némésis.`)
    logMessage(game, `${start} Les quatre méchants et leurs manigances annexes sont en jeu, jeton Actif sur « ${firstVillain.name} » : les piles Rencontre affichées sont les siennes. Retournez la manigance (F) pour passer au stade 1B.`, true)
  } else {
    logMessage(game, `Paquet : ${deckSize} cartes · Rencontre : ${cardsInZone(game, 'encounterDeck').length} cartes · Némésis mis de côté.`)
    if (villainRevealNote) logMessage(game, villainRevealNote, true)
    if (dealNote) logMessage(game, dealNote, true)
    if (setupReport.length) logMessage(game, `${start} Mise en place de la manigance faite (${setupReport.join(', ')}) : retournez-la (F) pour passer au stade 1B.`, true)
    else logMessage(game, `${start} Lisez la face A de la manigance, appliquez sa mise en place puis retournez-la (F).`, true)
  }
  // les cartes que l'identité met de côté hors du deck, que la table n'a pas pu lire sur MarvelCDB (sans réseau)
  if (cardsAsideMissing) {
    const verb = cardsAsideMissing > 1 ? 'manquent' : 'manque'
    logMessage(game, `Mise en place ${ofName(heroDefinition.name)} : ${plural(cardsAsideMissing, 'carte')} à mettre de côté ${verb} (MarvelCDB injoignable) ; relancez la partie une fois en ligne, ou rechargez le deck depuis son lien.`, true)
  }
}

/* ---------------------------------------------------------------------------------------------------- */
/* Mise en place de l'identité, mulligan                                                                 */
/* ---------------------------------------------------------------------------------------------------- */

/** La fiche est une carte que cherche la mise en place de l'identité (rules.js setupCard). */
function matchesSetupCard(setupCard, definition) {
  if (setupCard.id) return definition.id === setupCard.id
  if (setupCard.code) return DEFINITION_BY_CODE[setupCard.code] === definition
  return definition.type === setupCard.type && (!setupCard.trait || !!definition.traits?.includes(setupCard.trait))
}

/**
 * La mise en place de l'identité qui ajoute une carte à la main, ou la met en jeu, après le mulligan
 * (rules.js setupCard : Bouclier de Captain America, amélioration Black Panther de T'Challa, Pistolet
 * Élémentaire de Star-Lord, Acier Organique de Colossus ; manigance annexe de joueur de Cable, mise en jeu) :
 * {alterEgoName, label, candidates, fromDiscard, intoPlay}. candidates : les cartes qu'elle peut prendre, une
 * par fiche, dans le paquet (et la défausse si elle y cherche aussi : fromDiscard) ; label : ce qu'elle cherche
 * quand le joueur choisit (« une amélioration Black Panther ») ; intoPlay : la carte entre en jeu au lieu de
 * rejoindre la main. null pour un héros sans cette mise en place.
 */
export function identitySetupOf(game) {
  const setupCard = heroRules(game.setup.hero).setupCard
  if (!setupCard) return null
  const zones = setupCard.zones ?? (setupCard.fromDiscard ? ['playerDeck', 'playerDiscard'] : ['playerDeck'])
  const candidates = []
  for (const card of zones.flatMap(zone => cardsInZone(game, zone))) {
    const isNewDefinition = !candidates.some(candidate => candidate.definitionId === card.definitionId)
    if (isNewDefinition && matchesSetupCard(setupCard, definitionOf(card))) candidates.push(card)
  }
  return {
    alterEgoName: definitionOf(identityCard(game))?.backName ?? '', label: setupCard.label ?? '', candidates,
    fromDiscard: !!setupCard.fromDiscard, intoPlay: !!setupCard.intoPlay,
    fromText: setupCard.fromText ?? (setupCard.fromDiscard ? 'de votre paquet ou de votre défausse' : 'de votre paquet'),
    shufflesDeck: zones.includes('playerDeck')
  }
}

/**
 * La carte de la mise en place de l'identité rejoint la main, ou entre en jeu (setup.intoPlay) : une manigance
 * annexe de joueur (Cable) sur la rangée du méchant, à droite de la manigance, avec sa menace de départ, une autre carte (le soutien Climat
 * de Tornade) à côté de l'identité ; le paquet est mélangé s'il a été fouillé (setup.shufflesDeck). Rend la carte.
 */
function takeIdentitySetupCard(game, layout, card, setup) {
  let outcome = 'rejoint votre main'
  if (setup.intoPlay) {
    const isSideScheme = definitionOf(card).type === 'side_scheme'
    moveCard(game, card, 'table', isSideScheme ? nextEncounterSpot(game, layout, card) : { ...nextHeroSpot(game, layout, card), layout }, true)
    card.side = 0
    if (isSideScheme) card.threat = startingThreatOf(card)
    outcome = `entre en jeu${card.threat ? ` avec ${plural(card.threat, 'menace')}` : ''}`
  } else moveCard(game, card, 'hand', {}, true)
  if (setup.shufflesDeck) shuffleZone(game, 'playerDeck')
  game.setupCardId = card.id
  delete game.identitySetupChoice
  const of = setup.alterEgoName ? ` ${ofName(setup.alterEgoName)}` : ''
  logMessage(game, `Mise en place${of} : « ${cardName(card)} » ${outcome}${setup.shufflesDeck ? ' ; le paquet est mélangé' : ''}.`, true)
  return card
}

/**
 * « Mise en place » de l'identité, après le mulligan (identitySetupOf) : la seule carte possible rejoint la
 * main ou entre en jeu ; s'il y en a plusieurs (T'Challa, Cable), le joueur choisit (identitySetupChoice, puis
 * chooseIdentitySetupCard) ; aucune (le Bouclier pioché et gardé) : rien. Rend la carte prise, ou null.
 */
function applyIdentitySetup(game, layout) {
  const setup = identitySetupOf(game)
  if (!setup?.candidates.length) return null
  if (setup.candidates.length === 1) return takeIdentitySetupCard(game, layout, setup.candidates[0], setup)
  game.identitySetupChoice = true
  return null
}

/**
 * Le choix du joueur pour la mise en place de l'identité (identitySetupChoice : l'amélioration Black Panther
 * que T'Challa prend en main, la manigance annexe de joueur que Cable met en jeu) : `cardId`, une des cartes
 * proposées (identitySetupOf). Rend la carte prise, ou null (pas de choix en attente, ou carte qui n'est pas
 * proposée).
 */
export function chooseIdentitySetupCard(game, layout, cardId) {
  if (!game.identitySetupChoice) return null
  const setup = identitySetupOf(game)
  const card = setup?.candidates.find(candidate => candidate.id === cardId)
  if (!setup?.candidates.length) delete game.identitySetupChoice // plus rien à prendre : le choix tombe
  return card ? takeIdentitySetupCard(game, layout, card, setup) : null
}

/**
 * Les cartes au mot-clé Départ par leur code MarvelCDB, pour les fiches lues avant que l'import ne lise ce mot-clé
 * (révision 9 de marvelcdb.js, champ `starting`) : Innate Reflexes (Fear No Evil), Innate Aggression, Innate
 * Perception et Innate Inspiration (Jessica Jones).
 */
const STARTING_CODES = new Set(['60038', '61034', '61036', '61037'])
/** La carte a le mot-clé Départ (« Starting. »). */
export const isStartingCard = card => !!definitionOf(card).starting || STARTING_CODES.has(definitionOf(card).code)

/**
 * Les cartes au mot-clé Départ restées dans le paquet une fois la main de départ piochée, une par fiche : « vous
 * pouvez ajouter cette carte à votre main avant de piocher votre main de départ » (Innate Reflexes). La fenêtre du
 * mulligan les propose d'abord (startingCardChoice, chooseStartingCards). Une carte piochée est déjà dans la main.
 */
export function startingCardsOf(game) {
  const candidates = []
  for (const card of cardsInZone(game, 'playerDeck')) {
    const isNewDefinition = !candidates.some(candidate => candidate.definitionId === card.definitionId)
    if (isNewDefinition && isStartingCard(card)) candidates.push(card)
  }
  return candidates
}

/**
 * La réponse à la question du mot-clé Départ, avant le mulligan (startingCardChoice) : les cartes choisies parmi
 * startingCardsOf deviennent les premières cartes de la main de départ. Elles comptent dans la taille de main
 * (livret de Fear No Evil : « That card does count against their hand size and can be discarded for the
 * mulligan ») : autant de cartes piochées, les dernières, retournent dans le paquet, qui est mélangé (il a été
 * fouillé). [] : aucune, elles restent dans le paquet. Le mulligan peut ensuite les défausser. Rend les cartes
 * ajoutées.
 */
export function chooseStartingCards(game, layout, cardIds) {
  if (!game.startingCardChoice) return []
  delete game.startingCardChoice
  const candidates = startingCardsOf(game)
  const chosen = candidates.filter(card => cardIds.includes(card.id))
  if (!chosen.length) {
    const names = listInFrench(candidates.map(card => `« ${cardName(card)} »`))
    if (candidates.length) logMessage(game, `Départ : ${names} ${candidates.length > 1 ? 'restent' : 'reste'} dans le paquet.`)
    return []
  }
  // les cartes piochées en trop une fois les cartes Départ comptées (aucune si le paquet n'a pas pu remplir la main)
  const hand = cardsInZone(game, 'hand')
  const excess = Math.min(hand.length, Math.max(0, hand.length + chosen.length - handSize(game)))
  const returned = hand.slice(hand.length - excess)
  for (const card of returned) moveCard(game, card, 'playerDeck', {}, true)
  // les premières cartes de la main, dans l'ordre proposé
  for (const card of [...chosen].reverse()) {
    moveCard(game, card, 'hand', {}, true)
    moveToBottom(game, card)
  }
  shuffleZone(game, 'playerDeck')
  const several = chosen.length > 1
  const names = listInFrench(chosen.map(card => `« ${cardName(card)} »`))
  const place = returned.length
    ? `, à la place ${returned.length > 1 ? `de ${returned.length} cartes piochées, remises` : "d'une carte piochée, remise"} dans le paquet`
    : ''
  logMessage(game, `Départ : ${names} ${several ? 'rejoignent' : 'rejoint'} votre main de départ${place} ; le paquet est mélangé.`, true)
  return chosen
}

/**
 * Mulligan officiel, la première décision de la partie : défausse les cartes choisies, puis complète la main
 * jusqu'à la taille de main ; garder sa main est aussi un choix de mulligan, il ne se fait qu'une fois. La
 * mise en place de l'identité vient ensuite (applyIdentitySetup) : la carte qu'elle met en main ne compte
 * pas dans la main de départ. Une question du mot-clé Départ restée sans réponse tombe. Rend le nombre de cartes
 * défaussées.
 */
export function mulligan(game, layout, cardIds) {
  delete game.startingCardChoice
  const discarded = cardsInZone(game, 'hand').filter(card => cardIds.includes(card.id))
  if (discarded.length) {
    for (const card of discarded) moveCard(game, card, 'discard', {}, true)
    // une partie enregistrée avant que la mise en place ne passe après le mulligan a déjà sa carte en main
    const setupCardStillInHand = cardsInZone(game, 'hand').some(card => card.id === game.setupCardId)
    const targetHandSize = handSize(game) + (setupCardStillInHand ? 1 : 0)
    let drawnCount = 0
    while (cardsInZone(game, 'hand').length < targetHandSize && drawCard(game, layout, true)) drawnCount++
    const plural1 = discarded.length > 1 ? 's' : ''
    const plural2 = drawnCount > 1 ? 's' : ''
    logMessage(game, `Mulligan : ${plural(discarded.length, 'carte')} défaussée${plural1}, ${drawnCount} piochée${plural2}.`, true)
  } else logMessage(game, 'Main de départ conservée.')
  game.mulliganTaken = true
  applyIdentitySetup(game, layout)
  return discarded.length
}
