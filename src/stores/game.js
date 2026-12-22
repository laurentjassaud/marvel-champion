// Store de la partie : l'état de la partie en cours (réactif, enregistré dans le navigateur) et les actions
// des écrans. Chaque action est une mince enveloppe autour d'une fonction du moteur de règles
// (src/game/engine.js), à qui elle passe l'état et la disposition actuelle de la table.
// Il enregistre aussi la partie étape par étape et rejoue une partie chargée (gameReplay.js, réexporté ici) : pendant
// la lecture, `game` est la partie chargée, rien ne s'enregistre et les actions de la partie ne font rien.
// Il garde enfin de quoi annuler les dernières actions, une à une (« Annuler » de la barre du haut, Ctrl+Z).

import { defineStore, acceptHMRUpdate } from 'pinia'
import { ref, computed, watch } from 'vue'
import * as Engine from '../game/engine.js'
import { PRECON_DECKS, SCENARIOS, DEFINITION_BY_ID, addImportedDefinitions, heroName } from '../game/data.js'
import { migrateSavedGame } from '../game/savedGame.js'
import { readMissingSetAsideCards } from '../game/marvelcdb.js'
import { GAME_END_KINDS, newGameUid } from '../game/playerStats.js'
import { useUiStore } from './ui.js'
import { useDecksStore } from './decks.js'
import { useAccountStore } from './account.js'
import { useCampaignsStore } from './campaigns.js'
import { useFinishedGamesStore } from './finishedGames.js'
import { STORAGE_PREFIX } from './storagePrefix.js'
import { useGameReplay } from './gameReplay.js'
import { diffStates, applyStep } from '../game/replay.js'

/**
 * Clé de la partie enregistrée dans le navigateur (gardée telle quelle pour retrouver les anciennes parties ; préfixée
 * dans la copie de test, storagePrefix.js).
 */
const SAVED_GAME_KEY = `${STORAGE_PREFIX}mc-table-vue-v1`

/** Relit la partie enregistrée, mise au format actuel ; null s'il n'y en a pas ou si elle est illisible. */
function loadSavedGame() {
  try {
    const saved = migrateSavedGame(JSON.parse(localStorage.getItem(SAVED_GAME_KEY)))
    if (!(saved?.cards?.length && saved.counters?.length === 3)) return null
    addImportedDefinitions(saved.setup?.importedDefinitions) // cartes lues sur MarvelCDB avec un deck importé
    // une partie d'avant l'identifiant des parties le reçoit : son historique s'y rattache (gameReplay.js)
    if (saved.setup) saved.setup.uid ??= newGameUid()
    return saved
  } catch {
    return null
  }
}

export const useGameStore = defineStore('game', () => {
  const ui = useUiStore()
  /** L'état de la partie en cours (voir engine/state.js), ou null avant la première partie. */
  const game = ref(loadSavedGame())
  /**
   * Le titre d'une partie enregistrée (gameReplay.js) : le héros contre le méchant du scénario, sans son étape
   * (« Spider-Man contre Rhino · expert »).
   */
  function replayTitle() {
    const setup = game.value?.setup
    if (!setup) return ''
    const scenario = SCENARIOS.find(candidate => candidate.id === setup.scenario)
    return `${heroName(setup.hero)} contre ${scenario?.villainName ?? setup.scenario}${setup.expert ? ' · expert' : ''}`
  }
  /** L'enregistrement de la partie, étape par étape, et la lecture d'une partie chargée (gameReplay.js). */
  const replayer = useGameReplay({ game, ui, title: replayTitle, saveGame })
  const { isReplaying } = replayer

  /* ---------- annuler la dernière action ---------- */
  // Chaque enregistrement de la partie note aussi l'étape qui la ramène à l'état enregistré juste avant (game/replay.js
  // diffStates, dans l'autre sens) : « Annuler » (barre du haut, Ctrl+Z) l'applique. Les actions de l'écran
  // (UNDOABLE_ACTIONS, en bas) enregistrent d'abord le changement en attente : une étape par action, même rapides.
  // Le journal n'est pas défait : il garde la trace de l'action, suivie d'« Action annulée ». Une nouvelle partie
  // (autre identifiant : Nouvelle partie, Recommencer) repart d'une pile vide. Rien de tout cela n'est enregistré : la
  // pile se vide au rechargement de la page.

  /** Combien d'actions peuvent être annulées à la suite. */
  const UNDO_LIMIT = 100
  /** Les étapes qui défont les dernières actions ({back, label}), la plus récente à la fin ; hors de l'état réactif. */
  let undoSteps = []
  /** Leur nombre, réactif : le bouton « Annuler » s'en sert. */
  const undoCount = ref(0)
  /** Le dernier état enregistré (un objet ordinaire, à ne pas modifier), d'où part l'étape de la prochaine action. */
  let savedState = game.value ? JSON.parse(JSON.stringify(game.value)) : null
  /** Une fin de partie notée (campagne, compte, tableau de chasse) : {uid, depth}, à retirer si l'annulation redescend à `depth` étapes. */
  let endRecord = null

  /**
   * Le dernier message que `state` a ajouté au journal depuis `previous`, pour nommer l'action annulée : sans son point
   * final, ses guillemets « » changés en “ ” (il est cité entre « »). null si le journal n'a pas changé.
   */
  function actionLabel(previous, state) {
    const last = state.log?.at(-1)
    const previousLast = previous.log?.at(-1)
    if (!last || (previousLast && previousLast.time === last.time && previousLast.text === last.text && state.log.length === previous.log.length)) return null
    return last.text.replace(/[.:]\s*$/, '').replace(/«\s?/g, '“').replace(/\s?»/g, '”')
  }
  /** Note l'état qui vient d'être enregistré : l'étape qui ramène au précédent, ou une pile vide pour une autre partie. */
  function noteUndoStep(state) {
    const previous = savedState
    savedState = state
    if (!state || !previous || previous.setup?.uid !== state.setup?.uid) {
      undoSteps = []
      endRecord = null
    } else {
      const back = diffStates(state, previous)
      if (back) delete back.log
      if (back && Object.keys(back).length) {
        undoSteps.push({ back, label: actionLabel(previous, state) })
        if (undoSteps.length > UNDO_LIMIT) {
          undoSteps.shift()
          if (endRecord) endRecord.depth--
        }
      }
    }
  }

  // enregistrement dans le navigateur, un quart de seconde après le dernier changement ; pas pendant la lecture d'une
  // partie chargée (la partie en cours y reste telle qu'elle était)
  let saveTimer = null
  /**
   * Enregistre tout de suite la partie dans le navigateur, et note l'étape qui y mène (gameReplay.js) et celle qui
   * l'annulerait (noteUndoStep ; pas avec `undoable: false`, après une annulation : l'état d'avant est déjà dans la pile).
   */
  function saveGame({ undoable = true } = {}) {
    clearTimeout(saveTimer)
    saveTimer = null
    if (isReplaying.value) return
    const saved = JSON.stringify(game.value)
    try { localStorage.setItem(SAVED_GAME_KEY, saved) } catch { /* stockage plein ou navigation privée */ }
    const state = JSON.parse(saved)
    if (undoable) noteUndoStep(state)
    else savedState = state
    undoCount.value = undoSteps.length
    replayer.recordState(state)
  }
  watch(game, () => {
    if (isReplaying.value) return
    clearTimeout(saveTimer)
    saveTimer = setTimeout(saveGame, 250)
  }, { deep: true })
  replayer.resumeRecording(game.value ? JSON.parse(JSON.stringify(game.value)) : null)

  // les actions lancées dans le même temps (la fenêtre « Remélanger » qui remélange puis pioche) ne font qu'une étape
  let actionStarted = false
  /** Début d'une action de l'écran : le changement d'avant, pas encore enregistré, l'est maintenant (son étape à lui). */
  function beginAction() {
    if (actionStarted) return
    actionStarted = true
    queueMicrotask(() => { actionStarted = false })
    if (saveTimer !== null) saveGame()
  }

  /**
   * Annule la dernière action : la partie revient à l'état d'avant (le journal le dit). Une fin de partie notée par
   * cette action (victoire, défaite) est retirée de sa campagne et du compte, comme avec « Continuer la partie ». Rien
   * pendant qu'une fenêtre est ouverte ; rend false s'il n'y a rien à annuler.
   */
  function undoLastAction() {
    if (!isPlayable() || ui.modal) return false
    saveGame()
    const entry = undoSteps.pop()
    if (!entry) return false
    const state = applyStep(JSON.parse(JSON.stringify(savedState)), entry.back)
    Engine.logMessage(state, entry.label ? `Action annulée : « ${entry.label} ».` : 'Dernière action annulée.', true)
    game.value = state
    if (endRecord && undoSteps.length <= endRecord.depth) {
      cancelGameEnd(endRecord.uid)
      endRecord = null
    }
    saveGame({ undoable: false })
    ui.randomlyPickedCardId = null
    ui.closeContextMenu()
    return true
  }
  /** Retire une fin de partie notée de sa campagne, du compte et du tableau de chasse. */
  function cancelGameEnd(uid) {
    useCampaignsStore().cancelGameEnd(uid)
    useAccountStore().cancelGameEnd(uid)
    useFinishedGamesStore().cancelGameEnd(uid)
  }

  /* ---------- lecture de l'état ---------- */

  /** Une partie est en cours. */
  const isReady = computed(() => !!game.value?.cards?.length)
  /** La partie est un scénario d'une campagne (setup.campaignId) : pas de « Nouvelle partie » depuis la table. */
  const isCampaign = computed(() => !!game.value?.setup?.campaignId)
  /** Les cartes d'une zone. */
  const cardsIn = zone => (game.value ? Engine.cardsInZone(game.value, zone) : [])
  /** Une pile telle qu'elle est montrée : avec les Démolisseurs, les piles Rencontre sont celles du méchant actif. */
  const pileOf = zone => (game.value && ['encounterDeck', 'encounterDiscard'].includes(zone) ? Engine.encounterPile(game.value, zone) : cardsIn(zone))
  /** La carte qui porte cet identifiant, ou null. */
  const cardById = cardId => (game.value && cardId ? Engine.cardById(game.value, cardId) : null)

  // la carte sélectionnée qui arrive dans une défausse (glissée, menu, Suppr, défaussée à 0 par le moteur…) perd
  // son filet jaune : la sélection est retirée. Une carte qu'on touche sur le dessus d'une défausse, elle, reste
  // sélectionnée (elle n'a pas changé de zone)
  watch([() => ui.selectedCardId, () => cardById(ui.selectedCardId)?.zone], ([cardId, zone], [previousCardId, previousZone]) => {
    if (cardId && cardId === previousCardId && zone !== previousZone && Engine.DISCARD_ZONES.includes(zone)) ui.selectCard(null)
  })
  /** Docteur Strange : le deck Invocation et sa défausse s'affichent à côté des piles du joueur. */
  const hasInvocationDeck = computed(() => !!game.value?.cards.some(Engine.isInvocationCard))
  /**
   * Les piles de l'identité, entre le paquet et la défausse (engine/state.js heroPilesOf) : « De côté » de
   * Valkyrie, Malicia et Iceberg, « Climat » de Tornade, « Travaux » et « Dons » d'Hercule, « Sens » de Daredevil.
   */
  const heroPiles = computed(() => (game.value ? Engine.heroPilesOf(game.value) : []))
  /** Le deck propre au scénario (Armes Expérimentales, Manigance Annexe), à côté des piles Rencontre, ou null. */
  const scenarioDeck = computed(() => (game.value ? Engine.scenarioDeckOf(game.value) : null))
  /** Le deck Alliés captifs est sur la table (Taskmaster), à côté de la défausse Rencontre. */
  const hasCaptiveAllies = computed(() => !!game.value && Engine.hasCaptiveAllies(game.value))
  /**
   * La pile Victoire est dans le bandeau du joueur, à côté de sa défausse : une de ses cartes a le mot-clé Victoire (une
   * manigance annexe de joueur), ou la pile a des cartes (engine/state.js VICTORY_ZONE).
   */
  const hasVictoryPile = computed(() => !!game.value && Engine.hasVictoryPile(game.value))
  /**
   * La pile Victoire des cartes Rencontre est à côté de la défausse Rencontre : une carte Rencontre de la partie a le
   * mot-clé Victoire (les sbires PRÉLAT de L'Ère d'Apocalypse), ou la pile a des cartes (ENCOUNTER_VICTORY_ZONE).
   */
  const hasEncounterVictoryPile = computed(() => !!game.value && Engine.hasVictoryPile(game.value, Engine.ENCOUNTER_VICTORY_ZONE))
  const turn = computed(() => game.value?.turn ?? 1)
  const phase = computed(() => game.value?.phase ?? 'hero')
  /**
   * L'affiche de la partie, pour la barre du haut : {hero, villain, expert} ("Spider-Man", "Rhino II", true).
   * Le méchant est celui en cours, avec son étape (le nom de son compteur) ; Les Démolisseurs, à quatre,
   * gardent le nom du scénario. Une partie en expert a toujours son badge Expert, même quand la difficulté a
   * été tirée au hasard. null sans partie.
   */
  const matchup = computed(() => {
    const setup = game.value?.setup
    if (!setup) return null
    const scenario = SCENARIOS.find(candidate => candidate.id === setup.scenario)
    const currentVillain = game.value.crew ? null : game.value.counters?.[1]?.label
    return { hero: heroName(setup.hero), villain: currentVillain || scenario?.villainName || '', expert: !!setup.expert }
  })
  /** La même affiche en une phrase : "Spider-Man contre Rhino · expert". */
  const subtitle = computed(() => {
    if (!matchup.value) return 'Table solo'
    const { hero, villain, expert } = matchup.value
    return `${hero} contre ${villain}${expert ? ' · expert' : ''}`
  })
  /** La manigance principale qui porte le compteur de menace (son pion de menace en montre la valeur), ou null. */
  const threatSchemeId = computed(() => (game.value ? Engine.threatCounterScheme(game.value)?.id ?? null : null))
  /**
   * Le mulligan reste à faire : une seule fois, pendant la phase du héros du round 1 ; sa fenêtre s'ouvre alors
   * d'elle-même (App.vue).
   */
  const canMulligan = computed(() => !!game.value && !game.value.mulliganTaken && turn.value === 1 && phase.value === 'hero')
  /** Après le mulligan, la mise en place de l'identité attend le choix du joueur (T'Challa) : la même fenêtre le demande. */
  const identitySetupChoice = computed(() => !!game.value?.identitySetupChoice)
  /**
   * Avant le mulligan, tant qu'il reste à faire : les cartes au mot-clé Départ du paquet (Innate Reflexes) attendent la
   * réponse du joueur, les ajouter ou non à la main de départ ; la fenêtre du mulligan le demande d'abord.
   */
  const startingCardChoice = computed(() => !!game.value?.startingCardChoice && canMulligan.value)
  /**
   * Au début de la partie, la main de départ n'arrive dans le bandeau qu'une fois la fenêtre du mulligan finie (le
   * mulligan, et le choix de la mise en place de l'identité : T'Challa) : jusque-là, seule cette fenêtre la montre
   * (HandStrip) ; elle est ensuite distribuée depuis le paquet (useDealAnimation). Pas dans une partie qu'on revoit.
   */
  const handAwaitsMulligan = computed(() => !isReplaying.value && (canMulligan.value || identitySetupChoice.value))

  /* ---------- outils ---------- */

  /** La partie se joue : il y en a une, et ce n'est pas une partie chargée qu'on revoit (gameReplay.js). */
  const isPlayable = () => !!game.value && !isReplaying.value
  /**
   * Appelle une fonction du moteur avec l'état de la partie, puis les autres arguments ; rien sans partie, ni pendant
   * la lecture d'une partie chargée (ses positions ne se jouent pas).
   */
  const run = (engineFunction, ...args) => (isPlayable() ? engineFunction(game.value, ...args) : undefined)
  /** Appelle `action` avec la carte de cet identifiant, si elle existe ; rien pendant la lecture d'une partie chargée. */
  const withCard = (cardId, action) => {
    const card = cardById(cardId)
    if (card && isPlayable()) action(card)
  }
  /** La disposition actuelle de la table (le décor du méchant dépend du scénario en cours). */
  const layout = () => ui.layout(game.value?.setup?.scenario)
  /**
   * Une carte jouée de la main sur la table, face visible, dont l'effet est une réponse forcée (rules.js
   * PLAYER_CARD_ACTIONS, encounterTop.forced : Angela) ouvre d'elle-même la fenêtre des cartes du dessus du paquet
   * Rencontre (EncounterTopModal), si aucune autre fenêtre n'est ouverte ; les autres l'ouvrent par leur menu.
   */
  function offerForcedEncounterTop(card, fromZone) {
    if (fromZone !== 'hand' || card.zone !== 'table' || !card.faceUp || ui.modal) return
    if (Engine.encounterTopRuleOf(card)?.forced) ui.openModal('encounterTop', { sourceCardId: card.id })
  }

  /**
   * Le groupe sélectionné au lasso (ui.selectedCardIds) : ses cartes encore sur la table, de la plus basse à la
   * plus haute dans l'empilement ; [] s'il en reste moins de deux.
   */
  function selectedGroup() {
    const cards = ui.selectedCardIds.map(cardById).filter(card => card?.zone === 'table')
    return cards.length > 1 ? cards.sort((a, b) => a.zIndex - b.zIndex) : []
  }
  /** Une carte du groupe qui le suit hors de la table : ni l'identité, ni le méchant, ni une manigance principale. */
  const leavesTableWithGroup = card => !card.isIdentity && !['villain', 'main_scheme'].includes(Engine.definitionOf(card).type)
  /** Une carte du groupe que « Tout révéler » retourne : face cachée, ni pion ni identité (qui change de forme, elle). */
  const revealedWithGroup = card => !card.faceUp && !card.isPawn && !card.isIdentity

  /**
   * L'état de la partie juste avant le changement présenté par la fenêtre ouverte (étape du méchant,
   * manigance, victoire, défaite, héros battu), en texte JSON : le bouton « Annuler » de la fenêtre
   * (« Continuer la partie » à la victoire et à la défaite) le remet en place.
   * Gardé hors de l'état réactif : ce n'est pas une partie, et il n'est pas enregistré.
   */
  let stateBeforeChange = null
  /** La partie dont la fenêtre ouverte présente la fin (son identifiant), notée dans sa campagne et au compte : « Annuler » l'en retire. */
  let presentedEndUid = null
  /** Le nombre d'étapes d'annulation juste avant le changement présenté : son « Annuler » retire celles d'après. */
  let undoDepthBeforeChange = 0
  /**
   * Lance une action du moteur qui peut changer d'étape (dégâts au méchant, menace sur la manigance, fin de
   * phase) ; si elle a rendu un changement, il est présenté dans sa fenêtre, avec la possibilité de
   * l'annuler. Une fin de partie (victoire, héros battu, manigance achevée) est notée dans sa campagne, s'il y en a
   * une (stores/campaigns.js), et envoyée à l'espace connecté, si le joueur est connecté (stores/account.js). Rend ce
   * qu'a rendu l'action.
   */
  function runAndPresentChange(action) {
    // ce qui a changé avant est enregistré d'abord : l'état d'avant le changement est celui d'une étape d'annulation
    if (isPlayable()) saveGame()
    const depth = undoSteps.length
    const before = game.value ? JSON.stringify(game.value) : null
    const result = action()
    if (result && result !== true) {
      stateBeforeChange = before
      undoDepthBeforeChange = depth
      // la manigance principale achevée et le héros battu ont leur propre fenêtre (Deadpool qui n'est pas battu
      // aussi : elle l'explique ; la défaite d'un scénario, J. Jonah Jameson trop blessé, de même) ; le reste
      // (étapes, Kang, victoire) celle du méchant
      let modalType = 'villain'
      if (String(result.kind).startsWith('scheme')) modalType = 'scheme'
      else if (['heroDefeat', 'heroRegenerates', 'scenarioDefeat'].includes(result.kind)) modalType = 'defeat'
      ui.openModal(modalType, { result })
      presentedEndUid = null
      if (GAME_END_KINDS[result.kind] && game.value) {
        // une partie d'avant l'identifiant des parties le reçoit ici
        game.value.setup.uid ??= newGameUid()
        const campaignsStore = useCampaignsStore()
        campaignsStore.recordGameEnd(game.value, result.kind)
        // connecté, elle part au compte ; sinon, elle est gardée dans le navigateur (page « Tableau de chasse »)
        useAccountStore().recordGameEnd(game.value, result.kind)
        useFinishedGamesStore().recordGameEnd(game.value, result.kind)
        presentedEndUid = game.value.setup.uid
        // « Annuler » (barre du haut) jusqu'avant cette action retire aussi cette fin
        endRecord = { uid: presentedEndUid, depth }
        // une victoire de campagne qui fait choisir une amélioration (game/campaignLog.js) : la fenêtre attend ce choix,
        // ni Échap ni un appui sur le fond ne la ferment (« Annuler » reste possible)
        if (campaignsStore.logOfGame(presentedEndUid)?.log.pending?.uid === presentedEndUid) ui.modal.required = true
      }
    }
    return result
  }
  /** « Annuler » d'une fenêtre de changement : la partie revient à l'état d'avant l'action qui l'a ouverte. */
  function cancelPresentedChange() {
    if (stateBeforeChange) {
      // le changement est défait, ses étapes d'annulation aussi : la suivante ramène à l'état d'avant lui
      saveGame()
      undoSteps.length = Math.min(undoSteps.length, undoDepthBeforeChange)
      game.value = JSON.parse(stateBeforeChange)
      Engine.logMessage(game.value, 'Changement annulé : la partie revient à l\'état d\'avant.', true)
    }
    if (presentedEndUid) {
      cancelGameEnd(presentedEndUid)
      // l'état d'avant la fin n'avait peut-être pas encore son identifiant (une partie d'avant l'espace connecté)
      if (game.value) game.value.setup.uid = presentedEndUid
      endRecord = null
    }
    if (stateBeforeChange) saveGame({ undoable: false })
    stateBeforeChange = null
    presentedEndUid = null
    ui.closeModal()
  }
  /** Ajoute un message en tête du journal, à l'heure du premier message. */
  const prependLog = text => game.value.log.unshift({ time: game.value.log[0].time, text, important: true })

  /* ---------- parties ---------- */

  /**
   * Commence une nouvelle partie (options : voir engine/setup.js newGame) et vide la sélection. Elle reçoit son
   * identifiant (uid), envoyé avec son résultat à l'espace connecté.
   */
  function newGame(options) {
    // une partie chargée qu'on revoyait : la lecture s'arrête, la nouvelle partie remplace celle qui était mise de côté
    replayer.stopReplay({ restore: false })
    // le décor du méchant de la nouvelle partie, pas celui de la partie qu'elle remplace : un méchant tiré au
    // hasard l'est avant de disposer la table
    const drawn = Engine.drawRandomHeroAndScenario({ ...options, uid: newGameUid() })
    game.value = Engine.newGame(drawn, ui.layout(drawn.scenario))
    ui.selectCard(null)
    ui.preview = null
    ui.randomlyPickedCardId = null
    // les cartes sont distribuées depuis leur paquet (useDealAnimation) ; celles que la mise en place de
    // l'identité a mises en jeu, ou dans ses piles, s'allument ensuite
    const placedBySetup = [
      ...Engine.startingCardsInPlay(game.value),
      ...Engine.HERO_PILE_ZONES.flatMap(zone => Engine.cardsInZone(game.value, zone))
    ]
    ui.flashAfterDeal(placedBySetup.map(card => card.id))
    ui.setupCount++
  }

  /**
   * Les fiches des cartes qu'un héros lu sur MarvelCDB met de côté hors de son deck (deck Climat de Tornade,
   * Pris Dans la Glace d'Iceberg), et les cartes liées qu'amènent des cartes du deck (rules.js LINKED_CARDS : les
   * alliés Nouveau de New Recruits), lues sur MarvelCDB si la table ne les connaît pas encore : un deck
   * sauvegardé, ou une partie, d'avant que l'import ne les lise avec lui. Ses decks sauvegardés les gardent
   * ensuite. Sans réseau, la partie se lance sans elles, et le journal le dit (engine/setup.js).
   */
  async function ensureHeroSetAsideCards(hero, deckList = []) {
    const read = await readMissingSetAsideCards(hero, undefined, deckList)
    if (read.length) useDecksStore().refreshImportedDefinitions(hero)
  }

  /**
   * Recommence avec la même mise en place : même héros et même deck, même scénario (un set modulaire ou une
   * difficulté tirés au hasard restent ceux qui ont été tirés), paquets mélangés à nouveau. Les cartes que le
   * héros met de côté hors du deck sont lues d'abord si elles manquent (ensureHeroSetAsideCards). En campagne, une
   * partie finie (notée dans sa campagne) recommence sans les améliorations Tech qu'elle a utilisées : elles ont
   * quitté le registre (game/campaignLog.js) ; une partie pas encore finie recommence avec toutes ses cartes.
   */
  async function restartGame() {
    if (!isPlayable()) return
    await ensureHeroSetAsideCards(game.value.setup.hero, game.value.setup.deckList)
    const setup = game.value.setup
    const log = setup.campaignId && setup.campaignCards?.upgrades ? useCampaignsStore().logOfGame(setup.uid)?.log : null
    const campaignCards = log
      ? { ...setup.campaignCards, upgrades: setup.campaignCards.upgrades.filter(definitionId => log.upgrades.includes(definitionId)) }
      : setup.campaignCards
    newGame({
      hero: setup.hero, deckList: setup.deckList, scenario: setup.scenario, modulars: setup.modulars, expert: setup.expert,
      standardSet: setup.standardSet, expertSet: setup.expertSet, deckLabel: setup.deckLabel, randomChoices: setup.randomChoices, importedDefinitions: setup.importedDefinitions,
      // une nouvelle partie de la même campagne, avec les cartes de son registre
      deckKey: setup.deckKey, campaignId: setup.campaignId, campaignCards
    })
    prependLog('Partie recommencée avec la même mise en place.')
  }

  /**
   * Paquet vide au moment de piocher ou de révéler : il ne se reconstitue pas tout seul, la fenêtre
   * « Remélanger » s'ouvre (avec la pénalité du paquet vide) si la défausse a des cartes et qu'aucune autre
   * fenêtre n'est ouverte. Après le remélange, elle fait ce qui avait été demandé : `thenDraw` cartes à
   * piocher, ou `thenEncounter`, l'action Rencontre à refaire (nom d'une action du store).
   */
  function offerReshuffle(discardZone, { thenDraw = 0, thenEncounter = null } = {}) {
    if (!isPlayable() || !pileOf(discardZone).length || ui.modal) return
    ui.openModal('reshuffle', { zone: discardZone, thenDraw, thenEncounter })
  }

  /** La partie d'exemple du premier lancement : Spider-Man contre Rhino. */
  function startExampleGame() {
    newGame({ hero: 'spider_man', deckList: PRECON_DECKS.spider_man, scenario: 'rhino', modulars: ['bomb_scare'], expert: false, deckLabel: 'précon Justice' })
    prependLog('Bienvenue. Une partie d\'exemple est prête : Spider-Man contre Rhino. « Nouvelle partie » pour changer de héros ou de méchant.')
  }

  const store = {
    game, isReady, isCampaign, cardsIn, pileOf, cardById, hasInvocationDeck, heroPiles, scenarioDeck, hasCaptiveAllies, hasVictoryPile, hasEncounterVictoryPile, turn, phase, matchup, subtitle, canMulligan, identitySetupChoice, startingCardChoice, handAwaitsMulligan, threatSchemeId,
    newGame, startExampleGame, restartGame, ensureHeroSetAsideCards,
    preconDeck: heroId => PRECON_DECKS[heroId],
    /** La carte fait partie des boîtes de la table (ou a déjà été lue sur MarvelCDB). */
    isKnownCard: definitionId => !!DEFINITION_BY_ID[definitionId],
    /** Met en jeu la carte du dessus d'une pile de l'identité qui le fait au clic (Travaux et Dons d'Hercule, Sens de Daredevil). */
    playTopOfHeroPile: zone => run(Engine.playTopOfHeroPile, layout(), zone),
    /** Mélange la carte du dessus d'une pile de l'identité dans le paquet Rencontre (le deck Ninja d'Elektra). */
    shuffleTopOfHeroPileIntoEncounter: zone => run(Engine.shuffleTopOfHeroPileIntoEncounter, zone),
    /**
     * Carte face cachée dont l'aperçu au survol montre la face : les formes d'énergie de Spectrum, et la carte du
     * dessus d'une pioche que le héros montre (Magik, Faucon : showsTopCardOf).
     */
    previewsFaceDownCard: cardId => {
      const card = cardById(cardId)
      if (!card) return false
      const isShownTopCard = Engine.showsTopCardOf(game.value, card.zone) && pileOf(card.zone).at(-1)?.id === card.id
      return isShownTopCard || Engine.previewsFaceDownCard(game.value, card)
    },
    /** La carte du dessus de cette pioche se montre face visible (Magik : son paquet ; Faucon : le paquet Rencontre). */
    showsTopCardOf: zone => !!game.value && Engine.showsTopCardOf(game.value, zone),

    /* ---------- pioches et piles ---------- */
    // paquet vide : la fenêtre « Remélanger » s'ouvre, puis la pioche se fait
    drawCard: () => {
      const drawn = run(Engine.drawCard, layout())
      if (drawn === false) offerReshuffle('playerDiscard', { thenDraw: 1 })
      return drawn
    },
    drawCards: count => {
      const drawnCount = run(Engine.drawCards, layout(), count)
      if (drawnCount < count) offerReshuffle('playerDiscard', { thenDraw: count - drawnCount })
      return drawnCount
    },
    discardTopOfDeck: () => run(Engine.discardTopOfDeck),
    /** Mélange une zone et l'écrit au journal ("Paquet Rencontre mélangé."). */
    shuffle: zone => {
      if (!isPlayable()) return
      const label = run(Engine.zoneLabel, zone)
      run(Engine.shuffleZone, zone)
      run(Engine.logMessage, `${label[0].toUpperCase()}${label.slice(1)} mélangé.`)
    },
    /**
     * « Remélanger dans le paquet », confirmé dans sa fenêtre : la défausse du joueur, Rencontre ou Piège rejoint
     * son paquet, mélangé ; un paquet qui était vide applique sa pénalité (carte Rencontre, pion Accélération ; aucune
     * pour le deck Piège).
     */
    shuffleDiscardIntoDeck: discardZone => run(Engine.shuffleDiscardIntoDeck, discardZone, layout()),
    /** Après avoir cherché dans une pioche : elle est mélangée, comme le demandent les règles. */
    shuffleAfterSearch: zone => {
      run(Engine.shuffleZone, zone)
      run(Engine.logMessage, `Vous cherchez dans le ${run(Engine.zoneLabel, zone)}, puis le mélangez.`)
    },
    /** Une carte de la main au hasard, entourée de rouge jusqu'à ce qu'on la touche (usePointer). */
    pickRandomHandCard: () => { ui.randomlyPickedCardId = run(Engine.pickRandomHandCard)?.id ?? null },
    castInvocation: () => run(Engine.castInvocation),
    castInvocationAndKeep: () => run(Engine.castInvocationAndKeep),
    discardInvocation: () => run(Engine.castInvocation, false),
    // paquet Rencontre vide : la fenêtre « Remélanger » s'ouvre, puis l'action se fait
    revealEncounterCard: () => {
      const card = run(Engine.revealEncounterCard, layout())
      if (card === null) offerReshuffle('encounterDiscard', { thenEncounter: 'revealEncounterCard' })
      return card
    },
    // deck du scénario vide : s'il a sa propre défausse (deck Piège), la fenêtre « Remélanger » s'ouvre, puis l'action se fait
    revealScenarioDeckCard: () => {
      const card = run(Engine.revealScenarioDeckCard, layout())
      if (card === null) offerReshuffle('scenarioDiscard', { thenEncounter: 'revealScenarioDeckCard' })
      return card
    },
    /** « Attribuez-vous une carte PIÈGE du deck PIÈGE » (Kraven) : face cachée devant l'identité, comme une carte Rencontre. */
    dealScenarioDeckCardToPlayer: () => {
      const deckName = scenarioDeck.value?.name ?? ''
      if (run(Engine.dealScenarioDeckCardToPlayer, layout())) run(Engine.logMessage, `Vous recevez une carte du deck ${deckName} face cachée, posée devant votre identité.`)
      else {
        run(Engine.logMessage, `Deck ${deckName} vide.`)
        offerReshuffle('scenarioDiscard', { thenEncounter: 'dealScenarioDeckCardToPlayer' })
      }
    },
    dealBoostCard: () => {
      if (run(Engine.dealBoostCard, layout())) run(Engine.logMessage, 'Carte Rencontre posée face cachée (boost).')
      else offerReshuffle('encounterDiscard', { thenEncounter: 'dealBoostCard' })
    },
    /** Vilenie (Elektra) : une carte de boost face cachée pour l'identité, la carte du dessus du paquet Rencontre. */
    dealVillainousBoost: () => {
      if (!run(Engine.dealVillainousBoost, layout())) offerReshuffle('encounterDiscard', { thenEncounter: 'dealVillainousBoost' })
    },
    /**
     * La fenêtre des cartes du dessus du paquet Rencontre (rules.js PLAYER_CARD_ACTIONS, encounterTop : Chasser les
     * Ombres, Heimdall, Angela…), validée : `choice` ({count, chosenId, top, bottom}, engine/encounterTop.js
     * resolveEncounterTop) est fait pour la carte `sourceCardId`.
     */
    resolveEncounterTop: (sourceCardId, choice) => withCard(sourceCardId, card => run(Engine.resolveEncounterTop, card, choice, layout())),
    /** « Attribuez-vous une carte Rencontre » : face cachée devant l'identité, à révéler pendant la phase du méchant. */
    dealEncounterCardToPlayer: () => {
      if (run(Engine.dealEncounterCardToPlayer, layout())) run(Engine.logMessage, 'Vous recevez une carte Rencontre face cachée, posée devant votre identité.')
      else offerReshuffle('encounterDiscard', { thenEncounter: 'dealEncounterCardToPlayer' })
    },

    /* ---------- phases ---------- */
    // rendent true si la phase a changé ; un changement de stade résolu à la fin de la phase (Kang) est présenté
    // la main complétée en fin de phase bute sur un paquet vide : la fenêtre « Remélanger » s'ouvre, puis les
    // cartes qui manquent se piochent (sauf si un changement de stade de Kang occupe déjà l'écran)
    startVillainPhase: () => {
      const changed = !!runAndPresentChange(() => run(Engine.startVillainPhase, layout()))
      const missing = changed ? Engine.handSize(game.value) - cardsIn('hand').length : 0
      if (missing > 0 && !cardsIn('playerDeck').length) offerReshuffle('playerDiscard', { thenDraw: missing })
      return changed
    },
    startHeroPhase: () => !!runAndPresentChange(() => run(Engine.startHeroPhase, layout())),
    // la carte que la mise en place de l'identité ajoute ensuite à la main, ou met en jeu (Cable), s'allume un
    // instant, une fois la main de départ arrivée dans le bandeau (handAwaitsMulligan, ui.flashAfterDeal)
    mulligan: cardIds => {
      const setupCardBefore = game.value?.setupCardId
      run(Engine.mulligan, layout(), cardIds)
      if (game.value?.setupCardId && game.value.setupCardId !== setupCardBefore) ui.flashAfterDeal([game.value.setupCardId])
    },
    chooseIdentitySetupCard: cardId => {
      const card = run(Engine.chooseIdentitySetupCard, layout(), cardId)
      if (card) ui.flashAfterDeal([card.id])
    },
    /** Les cartes au mot-clé Départ choisies rejoignent la main de départ ([] : aucune) ; elles s'allument un instant. */
    chooseStartingCards: cardIds => {
      const added = run(Engine.chooseStartingCards, layout(), cardIds) ?? []
      if (added.length) ui.flashCards(added.map(card => card.id))
    },

    /* ---------- table ---------- */
    /** Pose un pion de cette sorte (PAWN_KINDS) : à `spot` ({x, y} sur la table), sinon au milieu ; rend le pion. */
    addPawn: (pawnId, spot) => run(Engine.addPawn, layout(), pawnId, spot),
    /** Ramène sur la table les cartes qui en dépassent (table redimensionnée, tirette « Taille »), aussi pendant la lecture d'une partie chargée. */
    keepCardsOnTable: () => { if (game.value) Engine.keepCardsOnTable(game.value, layout()) },
    // une manigance qui sort du jeu peut reprendre au méchant des PV qui le gardaient en vie (Klaw
    // « l'Immortel ») : sa défaite est présentée
    moveCard: (cardId, zone, options) => withCard(cardId, card => {
      const fromZone = card.zone
      runAndPresentChange(() => run(Engine.moveCard, card, zone, { ...options, layout: layout() }))
      offerForcedEncounterTop(card, fromZone)
    }),
    playToTable: (cardId, faceDown) => withCard(cardId, card => {
      const fromZone = card.zone
      run(Engine.playToTable, layout(), card, faceDown)
      offerForcedEncounterTop(card, fromZone)
    }),
    takeFromPile: (cardId, zone) => withCard(cardId, card => run(Engine.takeFromPile, layout(), card, zone)),
    reorderHand: (cardId, beforeCardId) => run(Engine.reorderHand, cardId, beforeCardId),
    // inclinée, une carte pivote ; retournée, une manigance se couche : elle reste entière sur la table
    toggleExhausted: cardId => withCard(cardId, card => {
      run(Engine.toggleExhausted, card)
      Engine.keepCardOnTable(card, layout())
    }),
    flipCard: cardId => withCard(cardId, card => {
      runAndPresentChange(() => run(Engine.flipCard, card, layout()))
      Engine.keepCardOnTable(card, layout())
    }),
    /* ---------- cartes attachées (engine/attachments.js) ---------- */
    /** La carte peut être attachée à cette carte de la table : son contour orange pendant le glisser. */
    canAttach: (cardId, hostId) => !!game.value && Engine.canAttach(game.value, cardById(cardId), cardById(hostId)),
    /** Attache une carte lâchée sur sa cible ; ce qu'a donné le départ de son ancienne cible (PV repris) est présenté. */
    attachCard: (cardId, hostId) => withCard(cardId, card => {
      const host = cardById(hostId)
      if (host) runAndPresentChange(() => run(Engine.attachCard, card, host, layout()))
    }),
    /** « Détacher » : la carte attachée reste en jeu, à côté de sa cible ; ce qu'a donné la perte de ses PV ou de son seuil est présenté. */
    detachCard: cardId => withCard(cardId, card => runAndPresentChange(() => run(Engine.detachCard, card, layout()))),
    /** Les cartes attachées à cette carte, de la plus proche à la plus éloignée. */
    attachmentsOf: cardId => {
      const card = cardById(cardId)
      return card && game.value ? Engine.attachmentsOf(game.value, card) : []
    },
    /** Ce que les cartes attachées ajoutent au compteur `index` (0 PV du héros, 1 PV du méchant, 2 seuil de menace) : montré (+x). */
    counterBonus: index => {
      if (!game.value) return 0
      return index === 2 ? Engine.threatThresholdBonus(game.value) : Engine.counterHitPointsBonus(game.value, index)
    },
    /** L'Ombre du Passé : le sbire et la manigance Némésis entrent en jeu, le reste du set rejoint le paquet Rencontre. */
    putNemesisIntoPlay: cardId => withCard(cardId, card => run(Engine.putNemesisIntoPlay, layout(), card)),
    setIdentityForm: (cardId, side) => withCard(cardId, card => run(Engine.setIdentityForm, card, side)),
    /** La version suivante de l'identité (Ironheart) : {card, version}, ou null. */
    nextIdentityVersion: () => (game.value ? Engine.nextIdentityVersion(game.value) : null),
    /** Level Up! (Ironheart) : la version suivante remplace l'identité ; elle s'allume un instant. */
    levelUpIdentity: () => {
      const card = run(Engine.levelUpIdentity)
      if (card) ui.flashCard(card.id)
    },
    toggleStatus: (cardId, statusId) => withCard(cardId, card => run(Engine.toggleStatus, card, statusId)),
    /** Redresse toutes les cartes du joueur sur la table (raccourci OCTGN Ctrl+Q). */
    readyPlayerCards: () => {
      if (!isPlayable()) return
      for (const card of cardsIn('table')) if (!Engine.isEncounterCard(card)) card.exhausted = false
      run(Engine.logMessage, 'Toutes vos cartes sont redressées.')
    },
    /** Un pion Accélération de plus (amount 1) ou de moins (-1) : raccourcis OCTGN F4 et ⇧F4. */
    addAccelerationTokens: amount => run(Engine.addAccelerationTokens, amount),
    /** The Hood (menu du méchant) : sa Tricherie, selon son étape ; les cartes attribuées se posent devant l'identité. */
    resolveFoulPlay: () => run(Engine.foulPlayFromMenu, layout()),
    /** The Hood (menu du méchant) : un set modulaire de côté, tiré au hasard, mélangé dans le paquet Rencontre. */
    shuffleAsideModular: () => run(Engine.shuffleAsideModularFromMenu),

    /* ---------- groupe sélectionné au lasso ---------- */
    selectedGroup,
    leavesTableWithGroup,
    /**
     * Le groupe part dans une zone (main, défausse, « De côté », une pile) : chaque carte comme moveCard, de la
     * plus basse à la plus haute (celle du dessus finit sur le dessus de la pile), sauf l'identité, le méchant et
     * la manigance principale, qui restent sur la table. Un changement présenté (la défaite du méchant quand Klaw
     * « l'Immortel » est défaussée…) l'est une fois, et son « Annuler » défait tout le groupe. Le groupe est
     * ensuite défait.
     */
    moveGroup: zone => {
      const cards = selectedGroup().filter(leavesTableWithGroup)
      runAndPresentChange(() => {
        let change
        for (const card of cards) {
          const result = run(Engine.moveCard, card, zone, { layout: layout() })
          if (!change) change = result
        }
        return change
      })
      ui.selectCard(null)
    },
    /**
     * Le groupe glissé sur la table : chaque carte décalée de (dx, dy), entière sur la table, dans son ordre
     * d'empilement ; une carte attachée dont la cible est du groupe la suit (elle ne bouge pas seule, ce qui la détacherait).
     */
    moveGroupOnTable: (dx, dy) => {
      const group = selectedGroup()
      const moving = group.filter(card => !group.some(other => other.id === card.attachedToId))
      for (const card of moving) run(Engine.moveCard, card, 'table', { x: card.x + dx, y: card.y + dy, layout: layout() })
    },
    /** Incline tout le groupe si une de ses cartes est redressée, sinon le redresse tout entier. */
    toggleGroupExhausted: () => {
      const cards = selectedGroup()
      const exhaust = cards.some(card => !card.exhausted)
      for (const card of cards) {
        if (card.exhausted === exhaust) continue
        run(Engine.toggleExhausted, card)
        Engine.keepCardOnTable(card, layout())
      }
    },
    revealedWithGroup,
    /**
     * « Tout révéler » (F) : les cartes face cachée du groupe passent face visible, chacune comme flipCard (elle entre
     * en jeu : jetons, menace de départ…), de la plus basse à la plus haute ; les cartes déjà face visible et
     * l'identité ne bougent pas. Un environnement révélé défausse les autres, même du groupe. Un changement présenté
     * l'est une fois, et son « Annuler » défait tout. Le groupe reste sélectionné.
     */
    revealGroup: () => {
      const cards = selectedGroup().filter(revealedWithGroup)
      runAndPresentChange(() => {
        let change
        for (const card of cards) {
          if (card.zone !== 'table' || card.faceUp) continue
          const result = run(Engine.flipCard, card, layout())
          Engine.keepCardOnTable(card, layout())
          if (!change) change = result
        }
        return change
      })
    },

    /* ---------- dégâts, menace, jetons ---------- */
    // un méchant vaincu (étape suivante, victoire), une manigance principale achevée ou le héros tombé à 0 PV
    // est présenté dans sa fenêtre
    addDamage: (cardId, amount) => runAndPresentChange(() => run(Engine.addDamage, cardById(cardId), amount, layout())),
    addThreat: (cardId, amount) => runAndPresentChange(() => run(Engine.addThreat, cardById(cardId), amount, layout())),
    addTokens: (cardId, amount) => runAndPresentChange(() => run(Engine.addTokens, cardById(cardId), amount, layout())),
    /**
     * Les boutons + et − d'une carte de la table (CardCounterSteps) : 1 de plus ou de moins sur ce compteur ; arrivée
     * à 0 (PV d'un allié ou d'un sbire, menace d'une manigance annexe, jetons d'une Utilisations), la carte est
     * défaussée. Un changement présenté (méchant vaincu, manigance achevée) l'est dans sa fenêtre.
     */
    stepCounter: (cardId, kind, amount) => withCard(cardId, card => runAndPresentChange(() => run(Engine.stepCounter, card, kind, amount, layout()))),
    /** Kang : le stade 3 est achevé, le stade 4 arrive à la fin de la phase (une carte Empire de Kang dessous). */
    completeKangStage3: () => runAndPresentChange(() => run(Engine.completeKangStage3)),
    /** « Annuler » des fenêtres du méchant et de la manigance : revient à l'état d'avant le changement. */
    cancelPresentedChange,
    setActiveVillain: set => run(Engine.setActiveVillain, set),
    /** Les Quatre Cavaliers : le jeton Actif passe au Cavalier suivant, à droite (ageOfApocalypse.js). */
    passActiveVillainToken: () => run(Engine.passActiveVillainToken),
    /**
     * En Sabah Nur : Apocalypse passe sous une autre forme (0 Biomorphe, 1 Cyberpathe, 2 Géant) ; la menace de la forme
     * Cyberpathe peut achever la manigance principale, présentée dans sa fenêtre.
     */
    setVillainForm: (cardId, side) => runAndPresentChange(() => run(Engine.setVillainForm, cardById(cardId), side, layout())),

    /* ---------- compteurs du haut de l'écran ---------- */
    /**
     * Change un compteur de `amount`. Les PV du héros (index 0) et du méchant (index 1) passent par les
     * dégâts : « − » blesse, « + » soigne, pour qu'un personnage qui tombe à 0 soit remarqué (héros battu,
     * étape suivante, victoire). Celui de la menace (index 2) passe par la menace, pour qu'une manigance
     * qui atteint son seuil soit achevée.
     */
    changeCounter(index, amount) {
      if (!isPlayable()) return undefined
      const identity = index === 0 ? run(Engine.identityCard) : null
      if (identity && Engine.counterKindOf(identity) === 'damage') return runAndPresentChange(() => run(Engine.addDamage, identity, -amount, layout()))
      if (index === 1) return runAndPresentChange(() => run(Engine.addDamage, null, -amount, layout()))
      if (index === 2) return runAndPresentChange(() => run(Engine.addThreat, null, amount, layout()))
      const counter = game.value.counters[index]
      counter.value += amount
      Engine.logMessage(game.value, `${counter.label} : ${counter.value}.`)
      return undefined
    },
    /** Renomme un compteur (clic sur son libellé). */
    renameCounter(index, label) { if (label && isPlayable()) game.value.counters[index].label = label },

    /* ---------- revoir une partie (gameReplay.js) ---------- */
    /** La lecture d'une partie chargée : {title, result, savedAt, position, length, playing, speed}, ou null. */
    replay: replayer.replay,
    isReplaying,
    /** « Enregistrer » des fenêtres de fin : la partie, de sa mise en place à maintenant, en JSON ('victory' ou 'defeat'). */
    downloadReplay: replayer.downloadReplay,
    /** « Importer une partie » (accueil) : le texte du fichier ; une erreur au message à montrer s'il ne se revoit pas. */
    startReplay: replayer.startReplay,
    /** « Quitter la lecture » : la partie en cours revient. */
    stopReplay: () => replayer.stopReplay(),
    toggleReplayPlay: replayer.toggleReplayPlay,
    stepReplay: replayer.stepReplay,
    seekReplay: replayer.seekReplay,
    cycleReplaySpeed: replayer.cycleReplaySpeed,

    /* ---------- annuler ---------- */
    /** « Annuler » (barre du haut, Ctrl+Z) : la partie revient à l'état d'avant la dernière action ; false s'il n'y en a pas. */
    undoLastAction,
    /** Une action peut être annulée. */
    canUndo: computed(() => undoCount.value > 0)
  }
  // les actions qui changent la partie : chacune est une étape d'annulation (beginAction). Pas les lectures (cardsIn,
  // cardById…), appelées pendant l'affichage. Une action ajoutée au store qui change la partie s'ajoute ici.
  const UNDOABLE_ACTIONS = [
    'playTopOfHeroPile', 'shuffleTopOfHeroPileIntoEncounter', 'drawCard', 'drawCards', 'discardTopOfDeck', 'shuffle', 'shuffleDiscardIntoDeck', 'shuffleAfterSearch',
    'pickRandomHandCard', 'castInvocation', 'castInvocationAndKeep', 'discardInvocation', 'revealEncounterCard',
    'revealScenarioDeckCard', 'dealScenarioDeckCardToPlayer', 'dealBoostCard', 'dealVillainousBoost', 'resolveEncounterTop', 'dealEncounterCardToPlayer',
    'startVillainPhase', 'startHeroPhase', 'mulligan', 'chooseIdentitySetupCard', 'chooseStartingCards',
    'addPawn', 'moveCard', 'playToTable', 'takeFromPile', 'reorderHand', 'toggleExhausted', 'flipCard', 'attachCard', 'detachCard',
    'putNemesisIntoPlay', 'setIdentityForm', 'levelUpIdentity', 'toggleStatus', 'readyPlayerCards', 'addAccelerationTokens',
    'resolveFoulPlay', 'shuffleAsideModular',
    'moveGroup', 'moveGroupOnTable', 'toggleGroupExhausted', 'revealGroup',
    'addDamage', 'addThreat', 'addTokens', 'stepCounter', 'completeKangStage3', 'setActiveVillain', 'passActiveVillainToken', 'setVillainForm',
    'changeCounter', 'renameCounter'
  ]
  for (const name of UNDOABLE_ACTIONS) {
    const action = store[name]
    if (typeof action !== 'function') throw new Error(`UNDOABLE_ACTIONS : le store n'a pas d'action « ${name} »`)
    store[name] = (...args) => {
      if (isPlayable()) beginAction()
      return action(...args)
    }
  }
  return store
})

// En développement, une modification de ce store met à jour celui de la page ouverte (Pinia, acceptHMRUpdate) :
// sans cela, Vite relit le module mais Pinia garde le store déjà créé, et une action ajoutée y manque jusqu'au
// rechargement de la page (« gameStore.nextIdentityVersion is not a function »). Sans effet en production.
if (import.meta.hot) import.meta.hot.accept(acceptHMRUpdate(useGameStore, import.meta.hot))
