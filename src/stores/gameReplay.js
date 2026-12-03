// Enregistrer et revoir une partie : une partie du store de la partie (stores/game.js appelle useGameReplay dans sa
// définition et en réexporte tout). Le format des étapes et du fichier est dans game/replay.js.
//
// Enregistrer : chaque fois que le store garde la partie dans le navigateur (un quart de seconde après la dernière
// action), recordState note l'étape qui y mène. L'historique de la partie en cours (son début, ses étapes) est gardé
// dans le navigateur à côté d'elle (clé mc-table-history) : une page rechargée le retrouve. Une autre partie (un autre
// setup.uid : nouvelle partie, « Recommencer ») en commence un autre ; une partie commencée avant l'enregistrement
// commence le sien là où elle en est. « Enregistrer », dans les fenêtres de fin, le télécharge en JSON
// (downloadReplay).
//
// Revoir : « Charger une partie » (onglet Journal) lit un fichier (startReplay). La partie en cours est mise de côté
// et la table montre la partie chargée, position par position (0 : la mise en place), avec les boutons de lecture
// du bandeau du joueur (à la place de « Au hasard » et « Piocher »), la barre de l'onglet Journal et les flèches du
// clavier. Pendant la lecture, rien ne s'enregistre et rien ne se joue : le store refuse les actions de la partie
// (isReplaying), la table ne se glisse pas, les menus ne s'ouvrent pas. « Quitter la lecture » (stopReplay) remet la
// partie en cours telle qu'elle était ; une nouvelle partie quitte aussi la lecture, sans la remettre.

import { ref, computed } from 'vue'
import { keepCardsOnTable } from '../game/engine.js'
import { addImportedDefinitions } from '../game/data.js'
import { migrateSavedGame } from '../game/savedGame.js'
import { diffStates, stateAfter, createTimeline, replayFile, readReplayFile, replayFileName } from '../game/replay.js'
import { APP_VERSION } from '../api/bugReport.js'
import { STORAGE_PREFIX } from './storagePrefix.js'

/** L'historique de la partie en cours, gardé dans le navigateur (préfixé dans la copie de test, storagePrefix.js). */
const HISTORY_KEY = `${STORAGE_PREFIX}mc-table-history`
/** Durée d'une étape pendant la lecture, à la vitesse ×1 (ms). */
const STEP_DURATION = 1000
/** Les vitesses de lecture, dans l'ordre où leur bouton les propose. */
export const REPLAY_SPEEDS = [1, 2, 4, 8]

/**
 * L'enregistrement et la lecture des parties, pour le store de la partie : `game`, la partie (ref) ; `ui`, le store de
 * l'interface ; `title()`, l'affiche de la partie en cours (« Spider-Man contre Rhino ») ; `saveGame()`, qui
 * l'enregistre tout de suite dans le navigateur et note son étape (recordState).
 */
export function useGameReplay({ game, ui, title, saveGame }) {
  /* ---------- enregistrer ---------- */

  /** L'historique de la partie en cours : {uid, start, steps} (game/replay.js) ; hors de l'état réactif, il est gros. */
  let history = null
  /** Le dernier état noté (la fin de l'historique), pour en tirer l'étape suivante. */
  let lastState = null

  function writeHistory() {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history))
    } catch {
      // stockage plein ou indisponible : l'historique reste en mémoire, jusqu'au rechargement de la page
      try { localStorage.removeItem(HISTORY_KEY) } catch { /* stockage indisponible */ }
    }
  }

  /**
   * Note l'état de la partie (un objet ordinaire, à ne plus modifier ensuite : une copie) : l'étape qui y mène depuis le
   * dernier état noté, ou le début d'un nouvel historique si c'est une autre partie.
   */
  function recordState(state) {
    if (!state?.cards?.length) return
    const uid = state.setup?.uid ?? null
    if (history && lastState && history.uid === uid) {
      const step = diffStates(lastState, state)
      if (!step) return
      history.steps.push(step)
    } else {
      history = { uid, start: state, steps: [] }
    }
    lastState = state
    writeHistory()
  }

  /** À l'ouverture de la page : reprend l'historique gardé s'il est celui de la partie retrouvée (une copie), puis la note. */
  function resumeRecording(state) {
    try {
      const saved = JSON.parse(localStorage.getItem(HISTORY_KEY))
      if (state && saved?.uid && saved.uid === state.setup?.uid && Array.isArray(saved.steps) && saved.start?.cards) {
        lastState = stateAfter(saved.start, saved.steps)
        history = saved
      }
    } catch {
      history = null
      lastState = null
    }
    recordState(state)
  }

  /**
   * « Enregistrer » (fenêtres de fin) : télécharge la partie en cours, de sa mise en place à maintenant, en
   * JSON. `result` : 'victory' ou 'defeat'.
   */
  function downloadReplay(result = null) {
    if (!game.value || isReplaying.value) return
    saveGame() // la fin de la partie vient d'arriver : notée tout de suite, pas un quart de seconde plus tard
    if (!history) return
    const shownTitle = title()
    const table = ui.tableWidth && ui.tableHeight ? { width: Math.round(ui.tableWidth), height: Math.round(ui.tableHeight) } : null
    const file = replayFile({ start: history.start, steps: history.steps, title: shownTitle, result, table, app: APP_VERSION })
    const url = URL.createObjectURL(new Blob([JSON.stringify(file)], { type: 'application/json' }))
    const link = Object.assign(document.createElement('a'), { href: url, download: replayFileName(shownTitle) })
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 10000)
  }

  /* ---------- revoir ---------- */

  /**
   * La lecture en cours, ou null : {title, result, savedAt, position (0 : la mise en place), length (nombre de
   * positions), playing, speed}.
   */
  const replay = ref(null)
  const isReplaying = computed(() => !!replay.value)
  /** Les positions de la partie chargée (createTimeline), et la taille de la table où elle a été jouée. */
  let timeline = null
  let recordedTable = null
  /** La partie en cours, mise de côté pendant la lecture (texte JSON), ou null. */
  let gameBeforeReplay = null
  let playTimer = null

  /**
   * Les places des cartes sur la table, ramenées à celle de cet écran : proportionnelles à sa taille si la partie a été
   * jouée sur une table d'une autre taille, puis entières sur la table (keepCardsOnTable).
   */
  function fitToTable(state, layout) {
    const scaleX = recordedTable?.width ? layout.width / recordedTable.width : 1
    const scaleY = recordedTable?.height ? layout.height / recordedTable.height : 1
    if (Math.abs(scaleX - 1) > 0.02 || Math.abs(scaleY - 1) > 0.02) {
      for (const card of state.cards) {
        if (card.zone !== 'table') continue
        card.x = Math.round(card.x * scaleX)
        card.y = Math.round(card.y * scaleY)
      }
    }
    keepCardsOnTable(state, layout)
  }

  /** Montre la partie chargée à cette position (bornée), sur la table. */
  function showPosition(position) {
    const index = Math.min(Math.max(0, Math.round(position) || 0), timeline.length - 1)
    const state = migrateSavedGame(timeline.stateAt(index))
    fitToTable(state, ui.layout(state.setup?.scenario))
    game.value = state
    replay.value.position = index
    if (ui.selectedCardId && !state.cards.some(card => card.id === ui.selectedCardId)) ui.selectCard(null)
  }

  /**
   * « Charger une partie » : lit le fichier (texte JSON) et la montre depuis sa mise en place ; la partie en cours est
   * enregistrée, puis mise de côté. Une erreur, au message à montrer au joueur, si le fichier ne peut pas être revu.
   */
  function startReplay(content) {
    const file = readReplayFile(content)
    let loaded
    try {
      addImportedDefinitions(file.start.setup?.importedDefinitions) // cartes lues sur MarvelCDB avec un deck importé
      loaded = createTimeline(file.start, file.steps)
    } catch {
      throw new Error('Cette partie enregistrée est abîmée : elle ne peut pas être revue.')
    }
    if (!replay.value) {
      saveGame()
      gameBeforeReplay = game.value ? JSON.stringify(game.value) : null
    }
    pause()
    timeline = loaded
    recordedTable = file.table ?? null
    replay.value = { title: file.title || '', result: file.result ?? null, savedAt: file.savedAt ?? null, position: 0, length: loaded.length, playing: false, speed: REPLAY_SPEEDS[0] }
    ui.selectCard(null)
    ui.preview = null
    ui.randomlyPickedCardId = null
    ui.closeContextMenu()
    ui.closePawnTray()
    showPosition(0)
  }

  function pause() {
    clearTimeout(playTimer)
    playTimer = null
    if (replay.value) replay.value.playing = false
  }

  /** La lecture avance d'une étape après la durée d'une étape à sa vitesse, et s'arrête à la fin. */
  function scheduleNextStep() {
    clearTimeout(playTimer)
    playTimer = setTimeout(() => {
      if (!replay.value?.playing) return
      showPosition(replay.value.position + 1)
      if (replay.value.position >= replay.value.length - 1) pause()
      else scheduleNextStep()
    }, STEP_DURATION / replay.value.speed)
  }

  /** Lecture ou pause ; à la fin de la partie, la lecture reprend du début. */
  function toggleReplayPlay() {
    if (!replay.value) return
    if (replay.value.playing) {
      pause()
      return
    }
    if (replay.value.position >= replay.value.length - 1) showPosition(0)
    replay.value.playing = true
    scheduleNextStep()
  }

  /** Une étape en avant (1) ou en arrière (-1) ; la lecture s'arrête. */
  function stepReplay(delta) {
    if (!replay.value) return
    pause()
    showPosition(replay.value.position + delta)
  }

  /** Va à cette position (début, fin, barre de l'onglet Journal) ; une lecture en cours continue de là, sauf à la fin. */
  function seekReplay(position) {
    if (!replay.value) return
    showPosition(position)
    if (!replay.value.playing) return
    if (replay.value.position >= replay.value.length - 1) pause()
    else scheduleNextStep()
  }

  /** La vitesse suivante (×1, ×2, ×4, ×8, puis ×1). */
  function cycleReplaySpeed() {
    if (!replay.value) return
    const index = REPLAY_SPEEDS.indexOf(replay.value.speed)
    replay.value.speed = REPLAY_SPEEDS[(index + 1) % REPLAY_SPEEDS.length]
    if (replay.value.playing) scheduleNextStep()
  }

  /** « Quitter la lecture » : la partie en cours revient, telle qu'elle était (restore: false : une nouvelle partie la remplace). */
  function stopReplay({ restore = true } = {}) {
    if (!replay.value) return
    pause()
    replay.value = null
    timeline = null
    recordedTable = null
    if (restore) game.value = gameBeforeReplay ? JSON.parse(gameBeforeReplay) : null
    gameBeforeReplay = null
    ui.selectCard(null)
    ui.preview = null
    ui.closeContextMenu()
  }

  return {
    replay, isReplaying, recordState, resumeRecording, downloadReplay,
    startReplay, stopReplay, toggleReplayPlay, stepReplay, seekReplay, cycleReplaySpeed
  }
}
