// Parties à revoir : « Enregistrer » des fenêtres de fin la télécharge en JSON, « Charger une partie » de
// l'onglet Journal la rejoue sur la table (stores/gameReplay.js). Pure, sans Vue ni stockage.
//
// Une partie enregistrée, c'est l'état de son début (engine/state.js), puis ses étapes : une par changement noté
// par le store (chaque fois qu'il enregistre la partie dans le navigateur, un quart de seconde après la dernière
// action du joueur). Une étape ne garde que ce qui a bougé depuis la précédente :
// {
//   removed?: [id]                         cartes (ou pions) retirées de la partie
//   added?: [card]                         cartes ajoutées (un pion posé), entières
//   order?: [[début, longueur] | id]       nouvel ordre du tableau `cards` (l'ordre des piles), s'il ne suit pas
//                                          l'ancien : des tranches de l'ancien tableau, ou l'identifiant d'une carte
//                                          ajoutée ; sans lui, l'ancien ordre, moins les cartes retirées, puis
//                                          les cartes ajoutées
//   cards?: [{id, set?: {champ: valeur}, unset?: [champ]}]   champs changés ou effacés de chaque carte
//   log?: {from, keep, add}                le journal devient log.slice(from, from + keep) + add (les plus
//                                          anciens messages s'effacent au-delà de sa limite, « Annuler » le raccourcit)
//   state?: {set?, unset?}                 les autres champs de l'état (compteurs, round, phase, setup…), entiers
// }
// Le fichier : {format: REPLAY_FORMAT, version, app, savedAt, title, result, table: {width, height}, start, steps}.

/** Ce qui reconnaît le fichier d'une partie enregistrée par la table. */
export const REPLAY_FORMAT = 'mc-table-replay'
/** Version du format du fichier ; un fichier plus récent n'est pas lu. */
export const REPLAY_VERSION = 1
/** Un état complet gardé toutes les KEYFRAME_INTERVAL étapes : revenir en arrière n'en rejoue que quelques-unes. */
const KEYFRAME_INTERVAL = 25

const clone = value => (value !== null && typeof value === 'object' ? JSON.parse(JSON.stringify(value)) : value)
const sameValue = (first, second) => first === second
  || (first !== null && second !== null && typeof first === 'object' && typeof second === 'object' && JSON.stringify(first) === JSON.stringify(second))
const sameEntry = (first, second) => first.time === second.time && first.text === second.text && !!first.important === !!second.important

/** Les champs changés ({set}) et effacés ({unset}) d'un objet à l'autre, hors de `skipped` ; null s'il n'y en a pas. */
function fieldChanges(before, after, skipped = []) {
  const set = {}
  const unset = []
  for (const [key, value] of Object.entries(after)) {
    if (!skipped.includes(key) && value !== undefined && !sameValue(before[key], value)) set[key] = clone(value)
  }
  for (const key of Object.keys(before)) {
    if (!skipped.includes(key) && before[key] !== undefined && after[key] === undefined) unset.push(key)
  }
  const change = {}
  if (Object.keys(set).length) change.set = set
  if (unset.length) change.unset = unset
  return Object.keys(change).length ? change : null
}

/** Applique {set, unset} (fieldChanges) à un objet. */
function applyFields(target, { set = {}, unset = [] }) {
  for (const [key, value] of Object.entries(set)) target[key] = clone(value)
  for (const key of unset) delete target[key]
}

/**
 * Le nouvel ordre des cartes, en tranches de l'ancien ([début, longueur]) et en identifiants des cartes ajoutées ;
 * null s'il suit l'ancien (moins les cartes retirées, puis les cartes ajoutées).
 */
function orderRuns(previousCards, nextCards, removedIds, addedCards) {
  const removed = new Set(removedIds)
  const expected = [...previousCards.filter(card => !removed.has(card.id)), ...addedCards].map(card => card.id)
  if (expected.length === nextCards.length && expected.every((id, index) => id === nextCards[index].id)) return null
  const previousIndex = new Map(previousCards.map((card, index) => [card.id, index]))
  const runs = []
  for (const card of nextCards) {
    const index = previousIndex.get(card.id)
    const last = runs.at(-1)
    if (index === undefined) runs.push(card.id)
    else if (Array.isArray(last) && last[0] + last[1] === index) last[1]++
    else runs.push([index, 1])
  }
  return runs
}

/**
 * Le changement du journal {from, keep, add} : les messages gardés (une tranche de l'ancien journal, la plus longue qui
 * va jusqu'à son dernier message si possible), puis les nouveaux ; null s'il n'a pas changé.
 */
function logChange(previous, next) {
  let best = { from: 0, keep: 0 }
  for (let from = 0; from < previous.length; from++) {
    let keep = 0
    while (keep < next.length && from + keep < previous.length && sameEntry(previous[from + keep], next[keep])) keep++
    if (keep > best.keep) best = { from, keep }
    if (keep && from + keep === previous.length) break
  }
  if (best.from === 0 && best.keep === previous.length && next.length === previous.length) return null
  return { from: best.from, keep: best.keep, add: clone(next.slice(best.keep)) }
}

/**
 * L'étape qui mène de l'état `previous` à l'état `next` (deux objets ordinaires, que la fonction ne modifie pas) ;
 * null s'ils sont pareils.
 */
export function diffStates(previous, next) {
  const step = {}
  const previousById = new Map(previous.cards.map(card => [card.id, card]))
  const nextIds = new Set(next.cards.map(card => card.id))
  const removed = previous.cards.filter(card => !nextIds.has(card.id)).map(card => card.id)
  const added = next.cards.filter(card => !previousById.has(card.id))
  const changed = []
  for (const card of next.cards) {
    const before = previousById.get(card.id)
    const change = before && fieldChanges(before, card)
    if (change) changed.push({ id: card.id, ...change })
  }
  if (removed.length) step.removed = removed
  if (added.length) step.added = clone(added)
  const order = orderRuns(previous.cards, next.cards, removed, added)
  if (order) step.order = order
  if (changed.length) step.cards = changed
  const log = logChange(previous.log ?? [], next.log ?? [])
  if (log) step.log = log
  const state = fieldChanges(previous, next, ['cards', 'log'])
  if (state) step.state = state
  return Object.keys(step).length ? step : null
}

/** Applique une étape (diffStates) à un état, qu'elle modifie ; rend l'état. */
export function applyStep(state, step) {
  if (step.removed || step.added || step.order) {
    const previous = state.cards
    const added = new Map((step.added ?? []).map(card => [card.id, clone(card)]))
    if (step.order) {
      state.cards = step.order.flatMap(run => (typeof run === 'string' ? [added.get(run)] : previous.slice(run[0], run[0] + run[1])))
    } else {
      const removed = new Set(step.removed ?? [])
      state.cards = [...previous.filter(card => !removed.has(card.id)), ...added.values()]
    }
  }
  if (step.cards) {
    const byId = new Map(state.cards.map(card => [card.id, card]))
    for (const change of step.cards) {
      const card = byId.get(change.id)
      if (card) applyFields(card, change)
    }
  }
  if (step.log) state.log = (state.log ?? []).slice(step.log.from, step.log.from + step.log.keep).concat(clone(step.log.add))
  if (step.state) applyFields(state, step.state)
  return state
}

/** L'état après toutes ces étapes (une copie : `start` ne change pas). */
export function stateAfter(start, steps) {
  const state = clone(start)
  for (const step of steps) applyStep(state, step)
  return state
}

/**
 * La partie à revoir, position par position : 0 est le début, `length - 1` le dernier état. stateAt(position) rend
 * une copie, à afficher ou à modifier sans toucher aux autres positions.
 */
export function createTimeline(start, steps) {
  const keyframes = []
  const state = clone(start)
  for (let index = 0; index <= steps.length; index++) {
    if (index % KEYFRAME_INTERVAL === 0) keyframes.push(JSON.stringify(state))
    if (index < steps.length) applyStep(state, steps[index])
  }
  const length = steps.length + 1
  return {
    length,
    stateAt(position) {
      const index = Math.min(Math.max(0, Math.round(position) || 0), length - 1)
      const keyframe = Math.floor(index / KEYFRAME_INTERVAL)
      const shown = JSON.parse(keyframes[keyframe])
      for (let stepIndex = keyframe * KEYFRAME_INTERVAL; stepIndex < index; stepIndex++) applyStep(shown, steps[stepIndex])
      return shown
    }
  }
}

/**
 * Le fichier d'une partie enregistrée : son début et ses étapes, avec ce qui la présente (title : « Spider-Man
 * contre Rhino », result : 'victory' ou 'defeat') et la taille de la table où elle a été jouée (les places des
 * cartes en dépendent : la lecture les ramène à sa propre table).
 */
export function replayFile({ start, steps, title = '', result = null, table = null, app = '', savedAt = new Date() }) {
  return { format: REPLAY_FORMAT, version: REPLAY_VERSION, app, savedAt: savedAt.toISOString(), title, result, table, start, steps }
}

/**
 * Lit le fichier d'une partie enregistrée (texte JSON ou objet) ; une erreur, au message à montrer au joueur, si ce
 * n'en est pas une, s'il vient d'une version plus récente de la table, ou s'il est abîmé.
 */
export function readReplayFile(content) {
  let data = content
  if (typeof content === 'string') {
    try { data = JSON.parse(content) } catch { throw new Error('Ce fichier n\'est pas une partie enregistrée : son contenu est illisible.') }
  }
  if (data?.format !== REPLAY_FORMAT) throw new Error('Ce fichier n\'est pas une partie enregistrée par la table (« Enregistrer », à la fin d\'une partie).')
  if (!(Number(data.version) <= REPLAY_VERSION)) throw new Error('Cette partie a été enregistrée par une version plus récente de la table : rechargez la page pour la mettre à jour.')
  if (!Array.isArray(data.start?.cards) || !data.start.cards.length || data.start.counters?.length !== 3 || !Array.isArray(data.steps)) {
    throw new Error('Cette partie enregistrée est incomplète.')
  }
  return data
}

/** « partie_mc-table_spider-man-contre-rhino_2026-12-03_14-05.json » : le nom du fichier, sans accent ni espace. */
export function replayFileName(title, date = new Date()) {
  const twoDigits = number => String(number).padStart(2, '0')
  const slug = String(title ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  const day = `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}`
  return ['partie_mc-table', slug, `${day}_${twoDigits(date.getHours())}-${twoDigits(date.getMinutes())}`].filter(Boolean).join('_') + '.json'
}
