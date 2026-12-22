// Placement des cartes sur la table : la place fixe de chaque grande carte (méchant, manigance, identité),
// la première place libre d'une carte qui arrive, dans sa rangée, et une carte toujours entière sur la table.
//
// La table est vue de dessus : le méchant et ses cartes en haut, le joueur en bas. Toutes les mesures
// sont en pixels et suivent la largeur d'une carte (`layout.cardWidth`) : une carte debout mesure
// cardWidth × 1,4 cardWidth, une carte couchée (manigance) 1,4 cardWidth × cardWidth.
//
// Le bord gauche de la table est occupé par le décor du méchant : son illustration en haut
// (`layout.villainInset`, en pixels depuis le bord gauche) et ses PV en grand en bas (`layout.heroInset` ;
// `layout.villainHud` : {right, top}, la ligne des PV et la menace mesurées, posées par-dessus la table ; le
// nom du méchant, au-dessus d'elles, peut être recouvert par les cartes).
//
// Les cartes s'alignent sur la colonne de l'identité, au milieu de la partie libre de la table (entre les PV du
// méchant et le bord droit : au-dessus de la main), en rangées, de haut en bas :
//   - le méchant, en haut, en face de l'identité, et la manigance principale à sa droite ; les manigances annexes
//     et les environnements sur la même rangée, à droite de la manigance, puis à gauche du méchant ;
//   - les sbires, sous le méchant, en face des alliés : le premier juste sous lui, les suivants à sa gauche puis
//     à sa droite, tour à tour ;
//   - au milieu, la zone Rencontre (les autres cartes Rencontre que la table pose : traîtrises révélées, boosts…,
//     depuis la colonne de l'identité vers la droite, puis vers la gauche) et les cartes reçues face cachée
//     devant l'identité (depuis sa colonne vers la gauche) ;
//   - les alliés, au-dessus de l'identité : le premier juste au-dessus, les suivants à sa gauche puis à sa
//     droite, tour à tour ;
//   - l'identité, en bas, et vos autres cartes (soutiens, améliorations…) sur sa rangée, à sa gauche puis à sa
//     droite, tour à tour.
// Les rangées suivent les cartes de l'identité et du méchant là où elles sont posées (le premier allié toujours
// juste au-dessus de l'identité, même si la table ou les cartes ont changé de taille depuis le début de la
// partie), et toutes les cartes voisines sont au même écart (GAP), dans une rangée comme d'une rangée à l'autre.
// Une carte qui arrive prend la première place libre de sa rangée : une place qu'une carte occupe déjà (même
// posée là à la main) est sautée ; une rangée pleine déborde sur la suivante (vers le milieu de la table). Avec
// les Démolisseurs et les Cavaliers, les cartes Rencontre arrivent sous leurs colonnes, de gauche à droite.
// Sans ces mesures (tests), au bord de la table.

import { cardsInZone, definitionOf, isEncounterCard, identityCard, activeVillainCard, attachmentsOf, scenarioRulesOf } from './state.js'
import { pawnSize } from '../data.js'

/** Hauteur d'une carte debout, en largeurs de carte. */
const CARD_RATIO = 1.4
/** Marge à gauche de la table. */
const LEFT_MARGIN = 16
/** Marge à droite de la table. */
const RIGHT_MARGIN = 16
/** Marge en haut de la table (sous la barre du haut, dont le titre déborde un peu). */
const TOP_MARGIN = 34
/** Marge en bas de la table (au-dessus de la main en éventail). */
const BOTTOM_MARGIN = 34
/**
 * L'écart entre deux cartes voisines, le même partout : dans une rangée (l'identité et ses voisines, le méchant et
 * sa manigance compris) et d'une rangée à la suivante.
 */
const GAP = 16

/** Disposition prise quand l'appelant n'en donne pas (tests, anciens appels) : une table moyenne, sans décor. */
export const DEFAULT_LAYOUT = { width: 1100, height: 600, cardWidth: 80, villainInset: 0, heroInset: 0 }

/** Hauteur d'une carte debout. */
const cardHeight = layout => layout.cardWidth * CARD_RATIO
/** D'une rangée à la suivante. */
const rowStep = layout => cardHeight(layout) + GAP
/** Bord gauche de la rangée du méchant : après l'illustration du méchant. */
const villainRowLeft = layout => LEFT_MARGIN + (layout.villainInset ?? 0)
/** Bord gauche de la rangée du héros : après les PV du méchant affichés en grand. */
const heroRowLeft = layout => LEFT_MARGIN + (layout.heroInset ?? 0)
/** Bord droit de toutes les rangées. */
const rowRight = layout => layout.width - RIGHT_MARGIN
/** Hauteur de la rangée du héros : celle de l'identité, au bas de la table. */
const heroRowY = layout => layout.height - cardHeight(layout) - BOTTOM_MARGIN
/** Le milieu de la partie libre de la table, entre les PV du méchant et le bord droit (au-dessus de la main). */
const freeCenterX = layout => (heroRowLeft(layout) + rowRight(layout)) / 2
/** La colonne de l'identité : au milieu de la partie libre de la table, jamais sur les PV du méchant. */
const identityX = layout => Math.max(heroRowLeft(layout), Math.round(freeCenterX(layout) - layout.cardWidth / 2))
/**
 * La colonne du méchant : celle de l'identité, en face d'elle ; plus à droite si l'illustration du méchant la
 * recouvre, plus à gauche si la manigance principale, couchée à sa droite, dépassait de la table.
 */
const villainX = layout => Math.max(0, Math.min(Math.max(villainRowLeft(layout), identityX(layout)),
  rowRight(layout) - layout.cardWidth * (1 + CARD_RATIO) - GAP))

/**
 * Les rangées du milieu de la table, entre les sbires (leur rangée en `minionY`) et les alliés (en `allyY`), de haut
 * en bas : autant qu'il en tient, centrées dans la place libre ; sur une table trop basse, une seule, à mi-chemin
 * (elle empiète alors un peu sur ses voisines).
 */
function middleRowsY(layout, minionY, allyY) {
  const top = minionY + cardHeight(layout)
  const space = allyY - top
  const count = Math.max(1, Math.floor((space - GAP) / rowStep(layout)))
  const start = top + (space - (count * rowStep(layout) - GAP)) / 2
  return Array.from({ length: count }, (_, index) => Math.round(start + index * rowStep(layout)))
}

/** Abscisse de la colonne n° `index` des Démolisseurs : une colonne par méchant, large comme une manigance couchée. */
const crewColumnX = (layout, index) => villainRowLeft(layout) + index * (layout.cardWidth * CARD_RATIO + GAP)

/** Places fixes des grandes cartes : chaque fonction rend {x, y}. */
export const SPOTS = {
  /** Le méchant, en haut, en face de l'identité. */
  villain: layout => ({ x: villainX(layout), y: TOP_MARGIN }),
  /** La manigance principale, à droite du méchant. */
  mainScheme: layout => ({ x: villainX(layout) + layout.cardWidth + GAP, y: TOP_MARGIN }),
  /** Kang : Le Maître du Temps attend sous la manigance principale pendant le stade 3. */
  masterOfTime: layout => ({ x: villainX(layout) + layout.cardWidth + GAP, y: TOP_MARGIN + layout.cardWidth + GAP }),
  /** L'identité du joueur, en bas, au milieu de la partie libre de la table (jamais sur les PV du méchant). */
  identity: layout => ({ x: identityX(layout), y: heroRowY(layout) }),
  /** Les Démolisseurs : le méchant n° index en haut de sa colonne… */
  crewVillain: (layout, index) => ({ x: crewColumnX(layout, index), y: TOP_MARGIN }),
  /** … sa manigance annexe (couchée) dessous… */
  crewSideScheme: (layout, index) => ({ x: crewColumnX(layout, index), y: TOP_MARGIN + layout.cardWidth * CARD_RATIO + GAP }),
  /** … et la manigance principale dans une cinquième colonne, à droite. */
  crewMainScheme: layout => ({ x: crewColumnX(layout, 4), y: TOP_MARGIN })
}

/** Taille d'une carte sur la table, avant toute rotation d'inclinaison : {width, height}. */
export function cardSize(card, cardWidth) {
  if (card.isPawn) {
    const [width, height] = pawnSize(card)
    return { width: cardWidth * width, height: cardWidth * height }
  }
  const lyingDown = definitionOf(card).landscape && card.faceUp
  return lyingDown
    ? { width: cardWidth * CARD_RATIO, height: cardWidth }
    : { width: cardWidth, height: cardWidth * CARD_RATIO }
}

/* ---------------------------------------------------------------------------------------------------- */
/* Places des cartes qui arrivent                                                                        */
/* ---------------------------------------------------------------------------------------------------- */

/**
 * La rangée d'une carte qui arrive sur la table :
 *   'villainRow' : manigance annexe (même de joueur : Cable) ou environnement, sur la rangée du méchant ;
 *   'minion'     : sbire, sous le méchant ;
 *   'ally'       : allié, au-dessus de l'identité ;
 *   'hero'       : vos autres cartes et les soutiens Rencontre (sous votre contrôle : J. Jonah Jameson), à côté
 *                  de l'identité ; une carte du joueur posée face cachée aussi ;
 *   'encounter'  : les autres cartes Rencontre (traîtrise, obligation, boost face cachée…), dans la zone Rencontre.
 * Sans carte (tests, cartes créées à la mise en place), `fallback`.
 */
function rowKindOf(card, faceDown, fallback) {
  if (!card) return fallback
  if (faceDown) return isEncounterCard(card) ? 'encounter' : 'hero'
  const type = definitionOf(card).type
  if (type === 'side_scheme' || type === 'environment') return 'villainRow'
  if (type === 'minion') return 'minion'
  if (type === 'ally') return 'ally'
  if (!isEncounterCard(card) || type === 'support') return 'hero'
  return 'encounter'
}

/**
 * Taille de la place que prend une carte qui arrive dans une rangée de cette sorte (rowKindOf) : couchée pour une
 * manigance face visible, debout sinon (face cachée, toute carte est debout). Sans carte connue : debout près de
 * l'identité (vos cartes, les cartes reçues), ailleurs assez pour une carte couchée comme pour une carte debout.
 */
function arrivingSize(card, layout, kind, faceDown) {
  const width = layout.cardWidth
  const upright = { width, height: width * CARD_RATIO }
  if (card) return definitionOf(card).landscape && !faceDown ? { width: width * CARD_RATIO, height: width } : upright
  return faceDown || ['hero', 'ally', 'dealt'].includes(kind) ? upright : { width: width * CARD_RATIO, height: width * CARD_RATIO }
}

/**
 * La place qu'une carte de la table prend dans sa rangée : {x, y, width, height}, celle de la carte redressée. Une
 * carte inclinée déborde un peu sur l'écart avec ses voisines, sans décaler les places d'à côté.
 */
function footprintOf(card, cardWidth) {
  return { x: card.x, y: card.y, ...cardSize(card, cardWidth) }
}

/**
 * Deux places se gênent : elles se recouvrent en largeur, et en hauteur de plus d'un écart (sur une table trop
 * basse, la rangée du milieu empiète un peu sur ses voisines).
 */
const overlaps = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width
  && Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > GAP

/**
 * Les places prises sur la table : les cartes posées, sauf `except` (celle qu'on place), les pions, les cartes
 * attachées (sous leur cible) et celles glissées sous une manigance.
 */
function takenBoxes(game, layout, except) {
  return cardsInZone(game, 'table')
    .filter(card => card !== except && !card.isPawn && !card.attachedToId && !card.underSchemeId)
    .map(card => footprintOf(card, layout.cardWidth))
}

/**
 * Où s'alignent les rangées : l'identité et le méchant là où leurs cartes sont posées (déplacées à la main, ou
 * posées quand la table ou les cartes avaient une autre taille), sinon à leurs places fixes ; et le bord droit de
 * la manigance principale, à droite du méchant. Rend {identity: {x, y}, villain: {x, y}, schemeRight}.
 */
function anchorsOf(game, layout) {
  const table = cardsInZone(game, 'table')
  const identityOnTable = identityCard(game)?.zone === 'table' ? identityCard(game) : null
  const villainOnTable = activeVillainCard(game) ?? table.find(card => definitionOf(card).type === 'villain')
  const identity = identityOnTable ? { x: identityOnTable.x, y: identityOnTable.y } : SPOTS.identity(layout)
  const villain = villainOnTable ? { x: villainOnTable.x, y: villainOnTable.y } : SPOTS.villain(layout)
  const scheme = table.find(card => definitionOf(card).type === 'main_scheme' && card.x > villain.x)
  const schemeRight = scheme
    ? scheme.x + cardSize(scheme, layout.cardWidth).width
    : villain.x + layout.cardWidth * (1 + CARD_RATIO) + GAP
  return { identity, villain, schemeRight }
}

/**
 * Les rangées où une carte de cette sorte se pose, dans l'ordre où elles se remplissent, et l'ordre des places
 * dans chacune : {rows: [{y, right, left, minX}], order, center}. Dans une rangée, les places vont vers la droite à
 * partir du bord gauche `right`, et vers la gauche à partir du bord droit `left` (null : pas de ce côté), sans
 * passer `minX` ; `order` dit lequel des deux côtés sert d'abord : 'right', 'left', ou 'nearest' (la place la plus
 * proche de la colonne dont le milieu est `center`, la gauche à égalité : les cartes s'y posent tour à tour à
 * gauche et à droite). Les rangées suivent l'identité et le méchant (anchorsOf), à un écart l'une de l'autre.
 */
function rowsOf(kind, game, layout) {
  const width = layout.cardWidth
  if (game.crew && ['villainRow', 'minion', 'encounter'].includes(kind)) {
    // les Démolisseurs ont leur manigance annexe (couchée) sous chacun d'eux ; sous les Cavaliers, la place est libre
    const underVillains = TOP_MARGIN + cardHeight(layout) + GAP
    const firstRowY = scenarioRulesOf(game).horsemen ? underVillains : underVillains + width + GAP
    const rows = []
    for (let y = firstRowY; y + cardHeight(layout) <= layout.height; y += rowStep(layout)) rows.push({ y, right: villainRowLeft(layout), left: null })
    return { rows: rows.length ? rows : [{ y: firstRowY, right: villainRowLeft(layout), left: null }], order: 'right' }
  }
  const { identity, villain, schemeRight } = anchorsOf(game, layout)
  const allyY = identity.y - rowStep(layout)
  const minionY = villain.y + rowStep(layout)
  const middle = middleRowsY(layout, minionY, allyY)
  const top = villainRowLeft(layout)
  const bottom = heroRowLeft(layout)
  // de part et d'autre de l'identité, sa colonne gardée libre (pour elle, et pour les alliés au-dessus d'elle)
  const besideIdentity = (y, minX) => ({ y, right: identity.x + width + GAP, left: identity.x - GAP, minX })
  // à partir d'une colonne : sa place d'abord (vers la droite), puis de part et d'autre
  const fromColumn = (x, y, minX) => ({ y, right: x, left: x - GAP, minX })
  if (kind === 'villainRow') {
    // à droite de la manigance principale, puis à gauche du méchant
    const rows = [villain.y, minionY, ...middle].map(y => ({ y, right: schemeRight + GAP, left: villain.x - GAP, minX: top }))
    return { rows, order: 'right' }
  }
  if (kind === 'minion') {
    const rows = [minionY, ...middle].map(y => fromColumn(villain.x, y, top))
    return { rows, order: 'nearest', center: villain.x + width / 2 }
  }
  if (kind === 'ally') {
    const rows = [fromColumn(identity.x, allyY, bottom), ...[...middle].reverse().map(y => fromColumn(identity.x, y, top))]
    return { rows, order: 'nearest', center: identity.x + width / 2 }
  }
  if (kind === 'hero') {
    const rows = [besideIdentity(identity.y, bottom), besideIdentity(allyY, bottom), ...[...middle].reverse().map(y => besideIdentity(y, top))]
    return { rows, order: 'nearest', center: identity.x + width / 2 }
  }
  if (kind === 'dealt') {
    // devant l'identité : sa colonne d'abord, puis vers la gauche
    const rows = [...[...middle].reverse(), allyY, minionY]
      .map(y => ({ y, right: identity.x + width + GAP, left: identity.x + width, minX: y >= allyY ? bottom : top }))
    return { rows, order: 'left' }
  }
  // la zone Rencontre
  const rows = [...middle.map(y => fromColumn(identity.x, y, top)), fromColumn(identity.x, minionY, top), fromColumn(identity.x, allyY, bottom)]
  return { rows, order: 'right' }
}

/**
 * La première place libre de chaque côté d'une rangée, pour une carte de taille `size` (rowsOf) : une place qui
 * touche une carte posée est sautée, on reprend un écart après cette carte. Rend {right, left} : deux places
 * {x, y}, ou null.
 */
function freeSpotsInRow(taken, size, { y, right, left, minX, maxX }) {
  const blockersAt = x => taken.filter(box => overlaps({ x, y, ...size }, box))
  let rightSpot = null
  for (let x = right; x != null && x + size.width <= maxX;) {
    const blockers = blockersAt(x)
    if (!blockers.length) {
      rightSpot = { x, y }
      break
    }
    x = Math.max(...blockers.map(box => box.x + box.width)) + GAP
  }
  let leftSpot = null
  for (let edge = left; edge != null && edge - size.width >= minX;) {
    const blockers = blockersAt(edge - size.width)
    if (!blockers.length) {
      leftSpot = { x: edge - size.width, y }
      break
    }
    edge = Math.min(...blockers.map(box => box.x)) - GAP
  }
  return { right: rightSpot, left: leftSpot }
}

/** Entre les places libres des deux côtés d'une rangée, celle que `order` choisit (rowsOf). */
function pickSpot({ right, left }, order, center, width) {
  if (order === 'right' || !left) return right ?? left
  if (order === 'left' || !right) return left ?? right
  const distance = spot => Math.abs(spot.x + width / 2 - center)
  return distance(right) < distance(left) ? right : left
}

/**
 * La première place libre d'une carte de cette sorte (rowsOf), rangée après rangée, sans sortir de la table ; sur
 * une table pleine, la première place de sa rangée, par-dessus une autre carte.
 */
function spotOf(kind, game, layout, card = null, { faceDown = false } = {}) {
  const size = arrivingSize(card, layout, kind, faceDown)
  const taken = takenBoxes(game, layout, card)
  const { rows, order, center } = rowsOf(kind, game, layout)
  const onTable = rows.filter(row => row.y >= 0 && row.y + size.height <= layout.height)
  for (const row of onTable) {
    const spot = pickSpot(freeSpotsInRow(taken, size, { minX: 0, ...row, maxX: rowRight(layout) }), order, center, size.width)
    if (spot) return spot
  }
  const first = onTable[0] ?? rows[0]
  return {
    x: Math.max(0, Math.min(first.right ?? first.left - size.width, layout.width - size.width)),
    y: Math.max(0, Math.min(first.y, layout.height - size.height))
  }
}

/**
 * Prochaine place d'une carte Rencontre qui arrive sur la table (révélée, mise en jeu, posée en boost avec
 * faceDown) : dans sa rangée (rowKindOf) ; sans carte, dans la zone Rencontre. Ne comptent pas : les pions, les
 * cartes attachées (sous leur cible) et celles glissées sous une manigance.
 */
export function nextEncounterSpot(game, layout, card = null, options = {}) {
  return spotOf(rowKindOf(card, options.faceDown, 'encounter'), game, layout, card, options)
}

/**
 * Prochaine place d'une de vos cartes qui arrive sur la table : un allié au-dessus de l'identité, les autres sur sa
 * rangée, tour à tour à sa gauche et à sa droite (rowKindOf) ; sans carte, sur la rangée de l'identité.
 */
export function nextHeroSpot(game, layout, card = null, options = {}) {
  return spotOf(rowKindOf(card, options.faceDown, 'hero'), game, layout, card, options)
}

/**
 * Place d'une carte qu'on vous attribue, face cachée : devant votre identité (au milieu de la table, au-dessus des
 * alliés), dans sa colonne, où qu'elle ait été déplacée ; les suivantes, reçues avant d'avoir révélé les
 * premières, vers la gauche.
 */
export function nextDealtSpot(game, layout) {
  return spotOf('dealt', game, layout, null, { faceDown: true })
}

/**
 * Une carte reçue face cachée devant l'identité, révélée, qui entre en jeu : sa place dans sa rangée (un sbire sous
 * le méchant, une manigance annexe ou un environnement près de la manigance, un allié ou un soutien près de
 * l'identité), ou null pour une carte qui reste où elle est (traîtrise, obligation… : défaussée une fois résolue).
 */
export function revealedDealtSpot(game, layout, card) {
  const kind = rowKindOf(card, false, 'encounter')
  return kind === 'encounter' ? null : spotOf(kind, game, layout, card)
}

/** Écart minimal entre une carte et le bord de la table (ou les PV du méchant). */
const EDGE_GAP = 4

/**
 * Ce qu'une carte de la table occupe à l'écran : la taille de sa boîte, et (dx, dy), de son coin (x, y) au
 * coin de cette boîte. Une carte inclinée pivote d'un quart de tour sur son centre : sa boîte a sa hauteur
 * pour largeur, et inversement.
 */
function visibleBox(card, cardWidth) {
  const { width, height } = cardSize(card, cardWidth)
  if (!card.exhausted || card.isPawn) return { width, height, dx: 0, dy: 0 }
  return { width: height, height: width, dx: (width - height) / 2, dy: (height - width) / 2 }
}

/**
 * Garde une carte de la table entière à l'écran (glissée, inclinée, retournée, ou la table redimensionnée) :
 * ramenée dans la table si elle en dépasse, et remontée au-dessus de la ligne des PV du méchant et de la
 * menace, posées par-dessus la table en bas à gauche (`layout.villainHud`), si elle passe dessous : elle peut
 * alors recouvrir le nom du méchant, juste au-dessus.
 */
export function keepCardOnTable(card, layout) {
  if (card.zone !== 'table') return
  const box = visibleBox(card, layout.cardWidth)
  const left = Math.max(0, Math.min(card.x + box.dx, layout.width - box.width - EDGE_GAP))
  let top = Math.max(0, Math.min(card.y + box.dy, layout.height - box.height - EDGE_GAP))
  const hud = layout.villainHud
  if (hud && left < hud.right && top + box.height > hud.top) top = Math.max(0, hud.top - box.height - EDGE_GAP)
  card.x = left - box.dx
  card.y = top - box.dy
}

/**
 * Ramène sur la table toute carte qui en dépasse, après un redimensionnement ; une carte attachée reste sous sa
 * cible, à sa place.
 */
export function keepCardsOnTable(game, layout) {
  const cards = cardsInZone(game, 'table')
  for (const card of cards) if (!card.attachedToId) keepCardOnTable(card, layout)
  for (const card of cards) placeAttachments(game, card, layout, { restack: false })
}

/* ---------------------------------------------------------------------------------------------------- */
/* Cartes attachées                                                                                      */
/* ---------------------------------------------------------------------------------------------------- */

/** Décalage d'une carte attachée sous sa cible, en largeurs de carte : vers la gauche, puis vers le bas. */
const ATTACHED_SHIFT_X = 0.14
const ATTACHED_SHIFT_Y = 0.13

/** Ce qui dépasse sous sa cible d'une carte glissée dessous (`tucked`), en hauteurs de sa cible : son champ de boost. */
const TUCKED_SHIFT_Y = 0.2

/**
 * Place de la carte attachée n° `index` sous sa cible (0 : la plus proche) : décalée vers la gauche et vers le
 * bas, pour qu'on voie son nom (écrit à la verticale sur le bord gauche des attachements et des améliorations)
 * et son bas ; les suivantes s'étagent un cran plus loin chacune. Jamais au-delà du bord gauche de la table.
 * Une carte glissée dessous (`card.tucked` : la carte Rencontre sous Gambit) dépasse seulement par le bas, où est
 * son champ de boost.
 */
export function attachmentSpot(host, index, layout, card = null) {
  if (card?.tucked) return { x: host.x, y: host.y + cardSize(host, layout.cardWidth).height * TUCKED_SHIFT_Y }
  const shift = (index + 1) * layout.cardWidth
  return { x: Math.max(0, host.x - shift * ATTACHED_SHIFT_X), y: host.y + shift * ATTACHED_SHIFT_Y }
}

/**
 * Range sous une carte les cartes qui lui sont attachées : chacune à sa place (attachmentSpot) et, avec `restack`,
 * l'empilement refait pour qu'elles passent juste sous elle, la plus éloignée tout au fond, et elle par-dessus.
 */
export function placeAttachments(game, host, layout, { restack = true } = {}) {
  const attachments = attachmentsOf(game, host)
  if (!attachments.length) return
  attachments.forEach((card, index) => Object.assign(card, attachmentSpot(host, index, layout, card)))
  if (!restack) return
  for (const card of [...attachments].reverse()) card.zIndex = ++game.topZIndex
  host.zIndex = ++game.topZIndex
}
