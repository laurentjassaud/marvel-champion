<script setup>
// La bulle « YEAH! » du méchant actif des scénarios à plusieurs méchants (Les Démolisseurs, les Cavaliers), le
// pion « Bulle « YEAH! » (méchant actif) » de PAWN_KINDS, à sa taille de pion, sur le coin haut droit de sa carte.
// Posée sur la page, par-dessus la barre et son bandeau, elle suit la carte (useFollowCard) : elle va d'elle-même sur
// le nouveau méchant actif (Cavaliers après une activation, méchant vaincu, menu « Rendre actif »). Elle se glisse
// aussi, à la souris, au doigt ou au stylet : lâchée sur un autre méchant, elle lui donne le jeton Actif ; ailleurs,
// elle revient. Un simple appui, sans la glisser, sélectionne le méchant actif, comme un appui sur sa carte.
import { computed, ref } from 'vue'
import { activeVillainCard, definitionOf } from '../game/engine.js'
import { PAWN_KIND_BY_ID } from '../game/data.js'
import { pawnImageUrl } from '../composables/useAssets.js'
import { useFollowCard } from '../composables/useFollowCard.js'
import { useZoneActions } from '../composables/useZoneActions.js'
import { useGameStore } from '../stores/game.js'

/** Distance, en pixels, au-delà de laquelle un appui devient un glisser (comme pour les cartes, usePointer). */
const MOVE_TOLERANCE = { mouse: 5, pen: 8, touch: 10 }
/** Durée du retour de la bulle sur sa carte, une fois lâchée (main.css, .active-mark.settling). */
const SETTLE_TIME = 220

const gameStore = useGameStore()
const { activateCard } = useZoneActions()
const markElement = ref(null)
const villainId = computed(() => (gameStore.game?.activeVillainSet ? activeVillainCard(gameStore.game)?.id ?? null : null))
/** Vrai pendant un glisser : la bulle suit le pointeur, plus sa carte. */
const held = ref(false)
const settling = ref(false)
// débords, en largeurs de carte : à droite, moins que l'écart entre deux cartes ; au-dessus, assez pour laisser voir
// le nom du méchant
useFollowCard(markElement, villainId, { width: PAWN_KIND_BY_ID.actif.size[0], right: 0.12, top: 0.28, held })

/** L'appui en cours : {pointerId, pointerType, startX, startY, x, y, targetElement} ; null sinon. */
let press = null

/** Le méchant sans le jeton Actif sous le point (x, y), et sa carte à l'écran ; null sinon. */
function otherVillainAt(x, y) {
  for (const element of document.elementsFromPoint(x, y)) {
    const cardElement = element.closest?.('.table > .card[data-id]')
    if (!cardElement) continue
    const card = gameStore.cardById(cardElement.dataset.id)
    const definition = card && definitionOf(card)
    if (definition?.type === 'villain' && gameStore.game.crew?.includes(definition.set) && definition.set !== gameStore.game.activeVillainSet) {
      return { card, element: cardElement }
    }
    return null
  }
  return null
}

/** Le méchant visé est entouré : la bulle lui donnera le jeton Actif (main.css, .card.active-target). */
function showTarget(element) {
  if (press.targetElement === element) return
  press.targetElement?.classList.remove('active-target')
  element?.classList.add('active-target')
  press.targetElement = element
}

function onPointerDown(event) {
  if (!event.isPrimary || event.button !== 0 || gameStore.isReplaying) return
  // ni le lasso, ni le glisser d'une carte (usePointer, sur le document)
  event.preventDefault()
  event.stopPropagation()
  const mark = markElement.value
  mark.setPointerCapture(event.pointerId)
  const box = mark.getBoundingClientRect()
  const origin = mark.offsetParent.getBoundingClientRect()
  press = { pointerId: event.pointerId, pointerType: event.pointerType, startX: event.clientX, startY: event.clientY, x: box.left - origin.left, y: box.top - origin.top, targetElement: null }
}

function onPointerMove(event) {
  if (event.pointerId !== press?.pointerId) return
  const dx = event.clientX - press.startX
  const dy = event.clientY - press.startY
  if (!held.value && Math.hypot(dx, dy) < (MOVE_TOLERANCE[press.pointerType] ?? 5)) return
  held.value = true
  settling.value = false
  markElement.value.style.transform = `translate(${press.x + dx}px, ${press.y + dy}px)`
  showTarget(otherVillainAt(event.clientX, event.clientY)?.element ?? null)
}

function onPointerUp(event) {
  if (event.pointerId !== press?.pointerId) return
  const finished = press
  press = null
  finished.targetElement?.classList.remove('active-target')
  if (!held.value) {
    const villain = gameStore.cardById(villainId.value)
    if (villain) activateCard(villain)
    return
  }
  const target = otherVillainAt(event.clientX, event.clientY)
  if (target) gameStore.setActiveVillain(definitionOf(target.card).set)
  // elle glisse jusqu'à sa place : sur le nouveau méchant actif, ou de retour sur l'ancien
  settling.value = true
  held.value = false
  setTimeout(() => { settling.value = false }, SETTLE_TIME)
}

function onPointerCancel(event) {
  if (event.pointerId !== press?.pointerId) return
  press.targetElement?.classList.remove('active-target')
  press = null
  held.value = false
}
</script>

<template>
  <img v-if="villainId" ref="markElement" class="active-mark" :class="{ held, settling }" :src="pawnImageUrl('actif')" alt=""
    title="Jeton Actif : glissez-le sur un autre méchant pour le lui donner" draggable="false"
    @pointerdown="onPointerDown" @pointermove="onPointerMove" @pointerup="onPointerUp" @pointercancel="onPointerCancel"
    @contextmenu.prevent>
</template>
