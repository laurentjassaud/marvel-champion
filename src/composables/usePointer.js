// Souris, doigt et stylet, gérés de la même façon et en un seul endroit (écouteurs posés sur le document) :
// glisser-déposer entre les zones, toucher, double-clic / double toucher, aperçu au survol, menu au clic
// droit ou à l'appui long, lasso. Les cartes portent l'attribut data-id, les zones où l'on dépose data-zone,
// les pions de la liste « Pions » (PawnTray), qu'on glisse sur la table pour les y poser, data-pawn.
// Le lasso : un glisser sur la table hors des cartes trace un rectangle ; les cartes qu'il touche (pas les
// pions) forment un groupe (ui.selectedCardIds), qui se glisse d'un bloc depuis n'importe laquelle de ses
// cartes : ailleurs sur la table, ou dans une zone (défausse, main, pile…) où il part tout entier.
// Attacher : une carte qui s'attache, glissée au-dessus d'une carte de la table qui peut la recevoir, lui donne un
// contour orange (.attach-target) ; lâchée là, elle s'y attache et glisse dessous (engine/attachments.js). Une
// carte qui porte des cartes attachées les emmène : leurs fantômes la suivent pendant le glisser.
// Cartes d'état : une carte d'état (sonné, désorienté, tenace) d'un personnage de la table se saisit (data-status) ;
// glissée hors de sa carte, elle est retirée. Un simple appui, le double-clic et le menu restent ceux de la carte.
// Pendant la lecture d'une partie chargée (stores/gameReplay.js), on regarde sans jouer : une carte se sélectionne et
// s'affiche en grand (survol, toucher), mais rien ne se glisse, le lasso ne se trace pas et les menus ne s'ouvrent pas.

import { onMounted, onBeforeUnmount } from 'vue'
import { PAWN_KIND_BY_ID } from '../game/data.js'
import { useGameStore } from '../stores/game.js'
import { useUiStore } from '../stores/ui.js'
import { useZoneActions } from './useZoneActions.js'
import { useCardMenu, DECK_PILES, PILES_WITH_MENU } from './useCardMenu.js'

/** Durée d'un appui long (ms) : il ouvre le menu, comme un clic droit. */
const LONG_PRESS_DELAY = 500
/** Délai maximal entre deux touchers pour un double toucher (ms). */
const DOUBLE_TAP_DELAY = 350
/** Distance (px) en deçà de laquelle un appui reste un toucher et non un glisser : un doigt tremble plus qu'une souris. */
const MOVE_TOLERANCE = { mouse: 5, pen: 8, touch: 10 }
/** Sélecteur des piles qui ont leur propre menu. */
const PILE_SELECTOR = PILES_WITH_MENU.map(zone => `[data-zone="${zone}"]`).join(', ')

// Un appui traité ici ne doit pas aussi atteindre les gestionnaires de clic en dessous : la pile sous une
// carte qu'on vient de piocher, la ligne de menu qui se retrouve sous le doigt après un appui long, la zone
// découverte par un menu ou une fenêtre qu'un toucher vient de fermer.
let ignoreNextClick = false
/** Ignore le clic qui termine l'appui en cours. */
export const swallowNextClick = () => { ignoreNextClick = true }

export function usePointer() {
  const gameStore = useGameStore()
  const ui = useUiStore()
  const { activateCard } = useZoneActions()
  const { openCardMenu, openPileMenu } = useCardMenu()

  /** Appui du pointeur principal, pas encore devenu un glisser. */
  let press = null
  /**
   * Glisser en cours : {cardElement, card, ghost, offsetX, offsetY, pointerId, followers…}, pour un nouveau pion
   * {pawnId, ghost…}, ou pour une carte d'état {statusId, statusElement, holder, holderElement, ghost…} (holder :
   * le personnage qui la porte). followers : les autres cartes du groupe glissé, [{element, ghost, dx, dy}] ([] pour
   * une carte seule).
   */
  let drag = null
  /** Lasso en cours : {table, element (le rectangle), tableRect, startX, startY, pointerId}. */
  let lasso = null
  /** Dernier toucher {cardId, time, x, y} : pour reconnaître un double toucher (doigt et stylet). */
  let lastTap = null
  let pointerType = 'mouse'
  /** L'appui en cours a déjà ouvert un menu (appui long). */
  let longPressDone = false

  /** Élément à l'intérieur d'une fenêtre, de l'aperçu ou d'un menu : ces cartes-là ne se glissent pas. */
  const isInsideOverlay = element => element.closest('.modal, .preview, .menu')
  /** La carte (élément et objet) sous la cible d'un événement, ou null. */
  const cardUnder = target => {
    const element = target.closest?.('.card[data-id]')
    if (!element || isInsideOverlay(element)) return null
    const card = gameStore.cardById(element.dataset.id)
    return card ? { element, card } : null
  }
  // l'appui long agit comme un clic droit sur toute carte (aussi dans une fenêtre de pile), sur les pioches
  // et les défausses ; la main elle-même s'appuie, pour qu'un doigt la fasse défiler depuis les espaces vides ;
  // un pion de la liste « Pions » s'appuie pour être glissé
  const pressableUnder = target => target.closest?.(`.card, .hand-row, [data-pawn], ${PILE_SELECTOR}`)
  // Doigt et stylet : une main qui déborde défile de côté sous le doigt. On la fait défiler nous-mêmes : un
  // défilement natif qui atteint le bout de la rangée peut devenir le geste « page précédente » du navigateur.
  const scrollableHandUnder = target => {
    if (pointerType === 'mouse') return null
    const row = target.closest?.('.hand-row')
    return row && row.scrollWidth > row.clientWidth + 1 ? row : null
  }
  /** La zone de dépôt sous le point (x, y). */
  // la première zone de la pile d'éléments à cet endroit : un élément posé par-dessus une zone sans en être une
  // (les boutons et le nom des PV du méchant, la poignée de la colonne de droite) ne l'empêche pas de recevoir
  // la carte ; la table la remonte ensuite au-dessus des PV du méchant (keepCardOnTable)
  const zoneElementAt = (x, y) => {
    for (const element of document.elementsFromPoint(x, y)) {
      const zone = element.closest('[data-zone]')
      if (zone) return zone
    }
    return null
  }
  /** Efface la surbrillance des zones survolées pendant un glisser, et le contour orange de la carte où l'attacher. */
  const clearDropHighlight = () => document.querySelectorAll('.over, .attach-target').forEach(element => element.classList.remove('over', 'attach-target'))
  /**
   * La carte de la table sous le point (x, y), la plus haute, autre que celle qu'on glisse (estompée à sa place) :
   * celle où l'attacher, si elle peut la recevoir. Les fantômes ne captent pas le pointeur : ils n'y sont pas.
   */
  const tableCardElementAt = (x, y, draggedId) => {
    for (const element of document.elementsFromPoint(x, y)) {
      const cardElement = element.closest?.('[data-zone="table"] > .card[data-id]')
      if (cardElement && cardElement.dataset.id !== draggedId) return cardElement
    }
    return null
  }

  // s'exécute avant tous les autres écouteurs pointerdown, y compris ceux qui arrêtent la propagation
  function onPointerDownFirst(event) {
    ignoreNextClick = false
    longPressDone = false
    pointerType = event.pointerType
  }

  function onPointerDown(event) {
    if (!event.isPrimary || event.button !== 0) return
    const target = pressableUnder(event.target)
    // lecture d'une partie chargée : seul l'appui sur une carte compte, pour la montrer en grand (finishPress), et
    // celui qui fait défiler une main qui déborde, au doigt
    if (gameStore.isReplaying) {
      const hit = target && !target.closest('.menu') ? cardUnder(event.target) : null
      const scrollRow = target ? scrollableHandUnder(event.target) : null
      if (hit) ui.selectCard(hit.card.id)
      if (hit || scrollRow) press = { hit, scrollRow, isScrolling: false, scrollStart: 0, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, longPressTimer: null }
      return
    }
    if (!target) {
      // sur la table, hors des cartes : un glisser y tracera le lasso (un simple appui retire la sélection, GameTable) ;
      // pas depuis les boutons + et − de la carte sélectionnée (CardCounterSteps)
      const table = !event.target.closest?.('.card-steps') && event.target.closest?.('[data-zone="table"]')
      if (table) press = { lassoTable: table, hit: null, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, longPressTimer: null }
      return
    }
    if (target.closest('.menu')) return
    // un pion de la liste « Pions » : un glisser le pose sur la table ; un simple toucher, son bouton s'en charge
    // (au milieu de la table). Pas d'appui long : on peut le tenir avant de le tirer
    const pawnSource = target.closest('[data-pawn]')
    if (pawnSource) {
      press = { pawnSource, hit: null, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, longPressTimer: null }
      return
    }
    const hit = cardUnder(event.target)
    // la carte appuyée est sélectionnée tout de suite (filet jaune), sans attendre que le bouton remonte ; une
    // carte du groupe sélectionné au lasso le garde, pour le glisser (un simple clic le défait : activateCard)
    if (hit) ui.selectCard(hit.card.id, { keepGroup: true })
    const rect = hit?.element.getBoundingClientRect()
    press = {
      hit,
      // une carte d'état d'un personnage de la table : un glisser l'emporte (startStatusDrag), pas la carte
      statusElement: hit?.card.zone === 'table' ? event.target.closest('[data-status]') : null,
      scrollRow: scrollableHandUnder(event.target), isScrolling: false, scrollStart: 0,
      pointerId: event.pointerId, startX: event.clientX, startY: event.clientY,
      // où l'on a saisi la carte, pour qu'elle suive le pointeur sans sauter
      offsetX: hit ? event.clientX - rect.left : 0, offsetY: hit ? event.clientY - rect.top : 0,
      longPressTimer: setTimeout(onLongPress, LONG_PRESS_DELAY)
    }
  }

  // iOS n'envoie jamais contextmenu sur un appui long (Android et Windows oui) : on en envoie un nous-mêmes
  function onLongPress() {
    const pressed = press
    if (!pressed) return
    press = null
    longPressDone = true
    ignoreNextClick = true
    const element = document.elementFromPoint(pressed.startX, pressed.startY)
    element?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, view: window, clientX: pressed.startX, clientY: pressed.startY }))
  }

  /** La carte tirée au hasard perd son contour rouge dès qu'on la touche ou la déplace. */
  const clearRandomMark = card => { if (ui.randomlyPickedCardId === card.id) ui.randomlyPickedCardId = null }

  /** Une copie de la carte (le « fantôme »), debout, à sa taille, posée sur la page pour suivre le pointeur ; la carte s'estompe. */
  function ghostOf(element) {
    const ghost = element.cloneNode(true)
    ghost.classList.add('ghost')
    ghost.classList.remove('sel', 'tapped')
    ghost.removeAttribute('data-id')
    Object.assign(ghost.style, { width: `${element.offsetWidth}px`, height: `${element.offsetHeight}px`, zIndex: '', left: '0', top: '0' })
    document.body.appendChild(ghost)
    element.style.opacity = '.25'
    return ghost
  }

  /**
   * L'appui devient un glisser : le fantôme de la carte suit le pointeur. Une carte du groupe sélectionné au
   * lasso emmène les autres : leurs fantômes suivent, chacun à sa place par rapport à elle.
   */
  function startDrag() {
    clearTimeout(press.longPressTimer)
    const { element, card } = press.hit
    clearRandomMark(card)
    // une carte inclinée est tournée : on la saisit par son centre
    if (card.zone === 'table' && card.exhausted) { press.offsetX = element.offsetWidth / 2; press.offsetY = element.offsetHeight / 2 }
    const ghost = ghostOf(element)
    const group = card.zone === 'table' && ui.selectedCardIds.includes(card.id) ? gameStore.selectedGroup() : []
    // une carte seule qui porte des cartes attachées les emmène, la plus éloignée d'abord (tout au fond)
    const carried = group.length || card.zone !== 'table' ? group.filter(other => other !== card) : gameStore.attachmentsOf(card.id).reverse()
    const followers = carried.flatMap(other => {
      const otherElement = element.parentElement.querySelector(`:scope > .card[data-id="${other.id}"]`)
      return otherElement ? [{ element: otherElement, ghost: ghostOf(otherElement), dx: other.x - card.x, dy: other.y - card.y }] : []
    })
    // les fantômes des cartes attachées restent sous celui de leur cible
    if (!group.length && followers.length) document.body.appendChild(ghost)
    drag = { ...press, cardElement: element, card, ghost, followers, isGroup: group.length > 1 }
    press = null
  }

  /** Le glisser sur la table hors des cartes devient un lasso : un rectangle pointillé, posé sur la page. */
  function startLasso() {
    const element = document.createElement('div')
    element.className = 'lasso'
    document.body.appendChild(element)
    lasso = { table: press.lassoTable, element, tableRect: press.lassoTable.getBoundingClientRect(), startX: press.startX, startY: press.startY, pointerId: press.pointerId }
    press = null
  }

  /**
   * Le lasso suit le pointeur, sans sortir de la table ; les cartes de la table qu'il touche (pas les pions),
   * inclinées comprises (leur rectangle à l'écran), sont sélectionnées au fur et à mesure.
   */
  function updateLasso(event) {
    const { tableRect } = lasso
    const insideX = x => Math.min(Math.max(x, tableRect.left), tableRect.right)
    const insideY = y => Math.min(Math.max(y, tableRect.top), tableRect.bottom)
    const left = Math.min(insideX(lasso.startX), insideX(event.clientX))
    const right = Math.max(insideX(lasso.startX), insideX(event.clientX))
    const top = Math.min(insideY(lasso.startY), insideY(event.clientY))
    const bottom = Math.max(insideY(lasso.startY), insideY(event.clientY))
    Object.assign(lasso.element.style, { left: `${left}px`, top: `${top}px`, width: `${right - left}px`, height: `${bottom - top}px` })
    const cardIds = [...lasso.table.querySelectorAll(':scope > .card[data-id]:not(.token)')]
      .filter(element => {
        const rect = element.getBoundingClientRect()
        return rect.left < right && rect.right > left && rect.top < bottom && rect.bottom > top
      })
      .map(element => element.dataset.id)
    ui.selectCards(cardIds)
  }

  /** Fin du lasso : sa dernière sélection reste, le rectangle s'efface. */
  function finishLasso(event) {
    updateLasso(event)
    lasso.element.remove()
    lasso = null
    ignoreNextClick = true
  }

  /**
   * Une carte d'état saisie sur un personnage de la table : son image, debout et à sa taille, suit le pointeur, là
   * où on l'a prise (par son milieu sur une carte inclinée, donc tournée) ; celle posée sur la carte s'estompe.
   */
  function startStatusDrag() {
    clearTimeout(press.longPressTimer)
    const { statusElement, hit } = press
    clearRandomMark(hit.card)
    const width = statusElement.offsetWidth
    const height = statusElement.offsetHeight
    const rect = statusElement.getBoundingClientRect()
    const ghost = document.createElement('div')
    ghost.className = 'ghost status-ghost'
    Object.assign(ghost.style, { width: `${width}px`, height: `${height}px` })
    ghost.append(statusElement.cloneNode())
    document.body.appendChild(ghost)
    statusElement.style.opacity = '.25'
    drag = {
      pointerId: press.pointerId, statusId: statusElement.dataset.status, statusElement, holder: hit.card, holderElement: hit.element, ghost,
      offsetX: hit.card.exhausted ? width / 2 : press.startX - rect.left,
      offsetY: hit.card.exhausted ? height / 2 : press.startY - rect.top
    }
    press = null
  }

  /** Le point du pointeur est sur cet élément (son rectangle à l'écran : celui d'une carte inclinée est couché). */
  const isOverElement = (element, event) => {
    const rect = element.getBoundingClientRect()
    return event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom
  }

  /** Un pion de la liste « Pions » quitte la liste : son image, à sa taille sur la table, suit le pointeur par son milieu. */
  function startPawnDrag() {
    const pawnId = press.pawnSource.dataset.pawn
    const [width, height] = (PAWN_KIND_BY_ID[pawnId]?.size ?? [0.4, 0.4]).map(size => size * ui.cardWidth)
    const ghost = document.createElement('div')
    ghost.className = 'ghost pawn-ghost'
    Object.assign(ghost.style, { width: `${width}px`, height: `${height}px` })
    ghost.append(press.pawnSource.querySelector('img').cloneNode())
    document.body.appendChild(ghost)
    drag = { ...press, pawnId, ghost, offsetX: width / 2, offsetY: height / 2 }
    press = null
  }

  function onPointerMove(event) {
    if (press && event.pointerId === press.pointerId) {
      const deltaX = event.clientX - press.startX
      const deltaY = event.clientY - press.startY
      if (press.isScrolling) { press.scrollRow.scrollLeft = press.scrollStart - deltaX; return }
      if (Math.hypot(deltaX, deltaY) < (MOVE_TOLERANCE[pointerType] ?? 5)) return
      // de côté sur une main qui déborde : on la fait défiler ; vers le haut : on glisse la carte comme d'habitude
      if (press.scrollRow && Math.abs(deltaX) > Math.abs(deltaY)) {
        clearTimeout(press.longPressTimer)
        Object.assign(press, { isScrolling: true, scrollStart: press.scrollRow.scrollLeft + deltaX })
        press.scrollRow.scrollLeft = press.scrollStart - deltaX
        return
      }
      if (press.lassoTable) startLasso()
      else if (press.pawnSource) startPawnDrag()
      // une pile, une carte dans une fenêtre de pile ou la main ne se glissent pas, ni rien pendant la lecture d'une
      // partie chargée : bouger annule seulement l'appui long
      else if (!press.hit || gameStore.isReplaying) { clearTimeout(press.longPressTimer); press = null; return }
      else if (press.statusElement) startStatusDrag()
      else startDrag()
    }
    if (lasso && event.pointerId === lasso.pointerId) {
      updateLasso(event)
      return
    }
    if (!drag || event.pointerId !== drag.pointerId) return
    const x = event.clientX - drag.offsetX
    const y = event.clientY - drag.offsetY
    drag.ghost.style.transform = `translate(${x}px, ${y}px)`
    for (const follower of drag.followers ?? []) follower.ghost.style.transform = `translate(${x + follower.dx}px, ${y + follower.dy}px)`
    // une carte d'état hors de sa carte pâlit : lâchée là, elle sera retirée
    if (drag.statusId) {
      drag.ghost.classList.toggle('leaving', !isOverElement(drag.holderElement, event))
      return
    }
    clearDropHighlight()
    // une carte seule au-dessus d'une carte de la table qui peut la recevoir : contour orange, elle s'y attachera
    drag.attachHostId = null
    if (drag.card && !drag.isGroup) {
      const hostElement = tableCardElementAt(event.clientX, event.clientY, drag.card.id)
      if (hostElement && gameStore.canAttach(drag.card.id, hostElement.dataset.id)) {
        hostElement.classList.add('attach-target')
        drag.attachHostId = hostElement.dataset.id
        return
      }
    }
    // un pion ne se pose que sur la table : seule elle s'éclaire sous lui
    const zoneElement = zoneElementAt(event.clientX, event.clientY)
    if (zoneElement && (!drag.pawnId || zoneElement.dataset.zone === 'table')) zoneElement.classList.add('over')
  }

  function onPointerUp(event) {
    if (press && event.pointerId === press.pointerId) {
      finishPress(event)
      return
    }
    if (lasso && event.pointerId === lasso.pointerId) {
      finishLasso(event)
      return
    }
    if (drag && event.pointerId === drag.pointerId) finishDrag(event)
  }

  /** Efface les fantômes d'un glisser et rend leur opacité aux cartes (ou à la carte d'état) glissées. */
  function clearGhosts(finished) {
    for (const moved of [finished, ...(finished.followers ?? [])]) {
      moved.ghost.remove()
      const element = moved.cardElement ?? moved.statusElement ?? moved.element
      if (element) element.style.opacity = ''
    }
    clearDropHighlight()
  }

  /** Fin d'un appui sans glisser : un toucher (ou double toucher) sur une carte. */
  function finishPress(event) {
    clearTimeout(press.longPressTimer)
    const { hit, isScrolling } = press
    press = null
    if (isScrolling) { ignoreNextClick = true; return }
    if (!hit) return // une pile ou une fenêtre de pile : leur propre gestionnaire de clic s'en charge
    ignoreNextClick = true
    clearRandomMark(hit.card)
    if (pointerType !== 'mouse' && isDoubleTap(hit.card, event)) doubleActivate(hit.card)
    else activateCard(hit.card)
  }

  /**
   * Fin d'un glisser : la carte est déposée dans la zone sous le pointeur. Sur une carte de la table entourée
   * d'orange, elle s'y attache ; sur la table, à l'endroit lâché (face cachée si elle vient d'une pioche) ; dans
   * la main, rangée parmi les autres cartes ; ailleurs, dans cette zone.
   */
  function finishDrag(event) {
    ignoreNextClick = true
    const finished = drag
    drag = null
    // une carte d'état retirée : son image s'efface là où on l'a lâchée (dropStatus), pas d'un coup
    if (!finished.statusId) clearGhosts(finished)
    if (finished.pawnId) {
      dropPawn(finished, event)
      return
    }
    if (finished.statusId) {
      dropStatus(finished, event)
      return
    }
    if (finished.attachHostId) {
      gameStore.attachCard(finished.card.id, finished.attachHostId)
      ui.selectCard(finished.card.id)
      return
    }
    const zoneElement = zoneElementAt(event.clientX, event.clientY)
    if (!zoneElement) return
    const zone = zoneElement.dataset.zone
    const { card } = finished
    if (finished.isGroup) {
      dropGroup(finished, zone, zoneElement, event)
      return
    }
    if (zone === 'table') {
      // à l'endroit lâché ; le moteur la garde entière sur la table, à sa taille sur la table (une carte de
      // la main n'a pas la même) : décalée vers le haut si elle dépasse du bas ou passe sous les PV du méchant
      const tableRect = zoneElement.getBoundingClientRect()
      const x = event.clientX - tableRect.left - finished.offsetX
      const y = event.clientY - tableRect.top - finished.offsetY
      // une carte tirée d'une pioche arrive face cachée (une carte Invocation est alors glissée sous une manigance),
      // sauf la carte du dessus qu'un héros montre (Magik la joue depuis son paquet)
      const faceDown = DECK_PILES.includes(card.zone) && !gameStore.showsTopCardOf(card.zone)
      gameStore.moveCard(card.id, 'table', { x, y, faceDown })
    } else if (zone === 'hand' && card.zone === 'hand') {
      const otherCards = [...zoneElement.querySelectorAll('.card[data-id]')].filter(element => element.dataset.id !== card.id)
      const nextCard = otherCards.find(element => {
        const rect = element.getBoundingClientRect()
        return event.clientX < rect.left + rect.width / 2
      })
      gameStore.reorderHand(card.id, nextCard?.dataset.id)
    } else if (zone !== card.zone) {
      gameStore.moveCard(card.id, zone)
    }
    ui.selectCard(card.id)
  }

  /**
   * Fin du glisser d'un groupe sélectionné au lasso : sur la table, chaque carte suit celle qu'on tenait, et le
   * groupe reste sélectionné ; ailleurs (défausse, main, pile…), il y part tout entier, sauf l'identité, le
   * méchant et la manigance principale (gameStore.moveGroup).
   */
  function dropGroup(finished, zone, zoneElement, event) {
    const { card } = finished
    if (zone !== 'table') {
      gameStore.moveGroup(zone)
      return
    }
    const tableRect = zoneElement.getBoundingClientRect()
    const x = event.clientX - tableRect.left - finished.offsetX
    const y = event.clientY - tableRect.top - finished.offsetY
    gameStore.moveGroupOnTable(x - card.x, y - card.y)
    ui.selectCard(card.id, { keepGroup: true })
  }

  /**
   * Un pion lâché sur la table s'y pose, à l'endroit lâché (le moteur le garde entier sur la table), et est
   * sélectionné ; lâché ailleurs, ou rendu à la liste, il n'est pas posé.
   */
  function dropPawn(finished, event) {
    if (document.elementFromPoint(event.clientX, event.clientY)?.closest('.pawn-tray')) return
    const tableElement = zoneElementAt(event.clientX, event.clientY)
    if (tableElement?.dataset.zone !== 'table') return
    const tableRect = tableElement.getBoundingClientRect()
    const pawn = gameStore.addPawn(finished.pawnId, {
      x: event.clientX - tableRect.left - finished.offsetX,
      y: event.clientY - tableRect.top - finished.offsetY
    })
    if (pawn) ui.selectCard(pawn.id)
  }

  /**
   * Fin du glisser d'une carte d'état : lâchée hors de sa carte, elle est retirée (le journal le dit) et son image
   * s'efface sur place ; lâchée sur sa carte, elle y reste.
   */
  function dropStatus(finished, event) {
    const { holder, statusId, ghost } = finished
    const removed = !isOverElement(finished.holderElement, event) && holder[statusId]
    if (!removed) {
      clearGhosts(finished)
      return
    }
    finished.statusElement.style.opacity = ''
    gameStore.toggleStatus(holder.id, statusId)
    ghost.classList.add('vanishing')
    setTimeout(() => ghost.remove(), 180)
  }

  function onPointerCancel() {
    if (press) clearTimeout(press.longPressTimer)
    press = null
    if (lasso) {
      lasso.element.remove()
      lasso = null
    }
    if (!drag) return
    clearGhosts(drag)
    drag = null
  }

  // doigt et stylet ont notre propre double toucher ; la souris garde le double-clic natif (vitesse réglée dans le système)
  function isDoubleTap(card, event) {
    const previous = lastTap
    lastTap = { cardId: card.id, time: event.timeStamp, x: event.clientX, y: event.clientY }
    const tooLate = previous && event.timeStamp - previous.time > DOUBLE_TAP_DELAY
    const tooFar = previous && Math.hypot(event.clientX - previous.x, event.clientY - previous.y) > 30
    if (!previous || previous.cardId !== card.id || tooLate || tooFar) return false
    lastTap = null
    return true
  }
  /** Double-clic / double toucher : incline ou redresse une carte de la table, joue une carte de la main. */
  function doubleActivate(card) {
    if (card.zone === 'table') gameStore.toggleExhausted(card.id)
    else if (card.zone === 'hand') gameStore.playToTable(card.id)
  }
  function onDoubleClick(event) {
    if (pointerType !== 'mouse') return
    const hit = cardUnder(event.target)
    if (hit) doubleActivate(hit.card)
  }

  function onClickFirst(event) {
    if (!ignoreNextClick || event.detail === 0) return // detail 0 : activation au clavier, jamais ignorée
    ignoreNextClick = false
    event.preventDefault()
    event.stopPropagation()
  }

  // contextmenu natif : clic droit, ou appui long sur les écrans tactiles Android et Windows
  function onContextMenuFirst(event) {
    if (!event.isTrusted) return
    if (longPressDone || drag) {
      event.preventDefault()
      event.stopPropagation()
      return
    }
    if (press) {
      clearTimeout(press.longPressTimer)
      press = null
      longPressDone = true
      ignoreNextClick = true
    }
  }

  /**
   * Survol : la carte sous la souris devient la cible des raccourcis et s'affiche en grand, sa face comprise
   * si c'est une carte face cachée dont le joueur connaît la face (les formes d'énergie de Spectrum :
   * gameStore.previewsFaceDownCard ; au doigt, le toucher qui la sélectionne fait de même, activateCard).
   */
  function onMouseOver(event) {
    const hit = cardUnder(event.target)
    ui.hoveredCardId = hit ? hit.card.id : null
    if (hit && !hit.card.isPawn) ui.showPreview(hit.card.id, gameStore.previewsFaceDownCard(hit.card.id))
  }

  // une pile du plateau (sa carte du dessus comprise) ouvre le menu de la pile ; une carte dans une
  // fenêtre de pile garde son propre menu (PileModal)
  function onContextMenu(event) {
    // lecture d'une partie chargée : ni menu de la table, ni celui du navigateur sur les cartes
    if (gameStore.isReplaying) {
      if (event.target.closest?.('.card, [data-zone]')) event.preventDefault()
      return
    }
    const pileElement = event.target.closest?.(PILE_SELECTOR)
    if (pileElement && !isInsideOverlay(pileElement) && openPileMenu(pileElement.dataset.zone, event.clientX, event.clientY)) {
      event.preventDefault()
      return
    }
    const hit = cardUnder(event.target)
    if (hit) {
      event.preventDefault()
      openCardMenu(hit.card, event.clientX, event.clientY)
    }
  }

  // la capture sur window passe avant tout le reste de la page ; iOS n'applique :active qu'avec un écouteur touchstart
  const firstListeners = [['pointerdown', onPointerDownFirst], ['click', onClickFirst], ['contextmenu', onContextMenuFirst]]
  const listeners = [
    ['pointerdown', onPointerDown], ['pointermove', onPointerMove], ['pointerup', onPointerUp], ['pointercancel', onPointerCancel],
    ['dblclick', onDoubleClick], ['mouseover', onMouseOver], ['contextmenu', onContextMenu]
  ]
  const doNothing = () => {}
  onMounted(() => {
    for (const [type, listener] of firstListeners) window.addEventListener(type, listener, true)
    for (const [type, listener] of listeners) document.addEventListener(type, listener)
    document.addEventListener('touchstart', doNothing, { passive: true })
  })
  onBeforeUnmount(() => {
    for (const [type, listener] of firstListeners) window.removeEventListener(type, listener, true)
    for (const [type, listener] of listeners) document.removeEventListener(type, listener)
    document.removeEventListener('touchstart', doNothing)
  })
}
