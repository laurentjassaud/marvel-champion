<script setup>
// La carte en plein écran, ouverte par la loupe de la carte agrandie (CardPreview, ui.openFullscreenCard) : elle
// s'envole de sa place dans le panneau de droite jusqu'au milieu de l'écran, aussi grande qu'il le permet, pendant que
// le fond s'assombrit ; refermée (un clic n'importe où, Échap, le bouton Fermer), elle y retourne par le même chemin.
// Le vol suit les transitions CSS (et non des animations) : refermée en plein vol, elle repart de là où elle en est.
// Avec « réduire les animations » du système, elle apparaît et disparaît en fondu, sans bouger.
import { computed, nextTick } from 'vue'
import GameCard, { zoomedCard } from './GameCard.vue'
import { cardName } from '../game/engine.js'
import { useGameStore } from '../stores/game.js'
import { useUiStore } from '../stores/ui.js'

const gameStore = useGameStore()
const ui = useUiStore()

/** Durées du vol (ms) : l'aller, un peu plus long (le trajet est grand), le retour, plus vif ; le fondu sans vol. */
const OPEN_TIME = 320
const CLOSE_TIME = 240
const FADE_TIME = 150

const shownCard = computed(() => {
  const card = ui.fullscreenCardId && gameStore.cardById(ui.fullscreenCardId)
  return card ? zoomedCard(card) : null
})

const reducedMotion = () => !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/**
 * Le transform qui pose la carte en plein écran exactement sur la carte agrandie du panneau (son départ et son
 * retour), ou null si le panneau ne la montre plus. Mesuré sur la boîte de la carte en plein écran sans son transform
 * (offset*) : juste, même en plein vol.
 */
function transformToSource(flyer) {
  const source = document.querySelector('[data-fullscreen-source] .card')
  if (!source || !flyer.offsetWidth) return null
  const from = source.getBoundingClientRect()
  return `translate(${from.left - flyer.offsetLeft}px, ${from.top - flyer.offsetTop}px) scale(${from.width / flyer.offsetWidth})`
}

/** Arrête d'attendre la fin du vol en cours (refermée en plein vol, l'aller ne finit jamais). */
let stopWaiting = null
/** Appelle `done` à la fin de la transition de la carte, ou au plus tard un peu après sa durée. */
function waitForFlight(flyer, time, done) {
  stopWaiting?.()
  const finish = event => {
    if (event && event.target !== flyer) return
    stopWaiting()
    done()
  }
  const timer = setTimeout(finish, time + 80)
  flyer.addEventListener('transitionend', finish)
  stopWaiting = () => {
    clearTimeout(timer)
    flyer.removeEventListener('transitionend', finish)
    stopWaiting = null
  }
}

/** L'élément qui avait le focus avant l'ouverture (la loupe), qui le retrouve après le retour. */
let returnFocus = null

function onBeforeEnter() {
  returnFocus = document.activeElement
  ui.fullscreenCardAway = true
}

function onEnter(element, done) {
  const flyer = element.querySelector('.flyer')
  const reduce = reducedMotion()
  const start = reduce ? null : transformToSource(flyer)
  element.style.setProperty('--t', `${start ? OPEN_TIME : FADE_TIME}ms`)
  // le départ : posée sur la carte du panneau (ou transparente), sans transition, avant la première image
  flyer.style.transition = 'none'
  if (start) flyer.style.transform = start
  else flyer.style.opacity = '0'
  void flyer.offsetWidth
  flyer.style.transition = ''
  element.classList.add('shown')
  flyer.style.transform = ''
  flyer.style.opacity = ''
  element.querySelector('.close')?.focus({ preventScroll: true })
  waitForFlight(flyer, start ? OPEN_TIME : FADE_TIME, done)
}

/** Refermée en plein vol : l'aller n'attend plus sa fin, le retour part de là où il en est. */
const onEnterCancelled = () => stopWaiting?.()

function onLeave(element, done) {
  const flyer = element.querySelector('.flyer')
  const end = reducedMotion() ? null : transformToSource(flyer)
  // plus rien ne s'appuie dessus : la table répond dès le début du retour
  element.style.pointerEvents = 'none'
  element.style.setProperty('--t', `${end ? CLOSE_TIME : FADE_TIME}ms`)
  element.classList.remove('shown')
  if (end) flyer.style.transform = end
  else flyer.style.opacity = '0'
  waitForFlight(flyer, end ? CLOSE_TIME : FADE_TIME, done)
}

function onAfterLeave() {
  ui.fullscreenCardAway = false
  // la loupe reprend le focus une fois la carte du panneau revenue (elle était masquée)
  const element = returnFocus
  returnFocus = null
  if (element?.isConnected) nextTick(() => element.focus({ preventScroll: true }))
}
</script>

<template>
  <Transition :css="false" @before-enter="onBeforeEnter" @enter="onEnter" @enter-cancelled="onEnterCancelled"
    @leave="onLeave" @after-leave="onAfterLeave">
    <!-- un clic n'importe où la referme ; Tab reste sur le bouton Fermer, le seul élément à atteindre -->
    <div v-if="shownCard" class="card-fullscreen" role="dialog" aria-modal="true"
      :aria-label="`« ${cardName(shownCard)} » en plein écran`" @click="ui.closeFullscreenCard()" @keydown.tab.prevent>
      <div class="backdrop" aria-hidden="true" />
      <div class="flyer">
        <GameCard :card="shownCard" :show-face="true" inert />
      </div>
      <button type="button" class="close" aria-label="Fermer" title="Fermer (Échap)">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2"
          stroke-linecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
    </div>
  </Transition>
</template>

<style scoped>
/* tout l'écran, au-dessus des fenêtres ; la carte au milieu, à --m au moins des bords */
.card-fullscreen {
  --t: 320ms;
  --m: max(24px, 4vmin);
  position: fixed;
  inset: 0;
  z-index: 1600;
  display: grid;
  place-items: center;
  padding: var(--m);
  cursor: zoom-out;
}

/* le fond s'assombrit avec le vol, et le bouton Fermer arrive avec lui */
.backdrop {
  position: absolute;
  inset: 0;
  background: rgb(8 9 26 / .88);
  opacity: 0;
  transition: opacity var(--t) var(--ease-out);
}

.shown .backdrop,
.shown .close {
  opacity: 1;
}

/* la carte vole depuis son coin haut gauche (le transform du départ est calculé ainsi) */
.flyer {
  position: relative;
  transform-origin: 0 0;
  transition: transform var(--t) var(--ease-out), opacity var(--t) var(--ease-out);
}

/* aussi grande que l'écran le permet, debout (1 × 1,4) ou couchée (1,4 × 1) */
.flyer :deep(.card) {
  --w: min(100vw - 2 * var(--m), (100dvh - 2 * var(--m)) / 1.4);
  cursor: inherit;
}

.flyer :deep(.card.land) {
  --w: min((100vw - 2 * var(--m)) / 1.4, 100dvh - 2 * var(--m));
}

.close {
  position: absolute;
  top: max(12px, env(safe-area-inset-top, 0px));
  right: max(12px, env(safe-area-inset-right, 0px));
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 1px solid var(--line);
  border-radius: 50%;
  background: rgb(255 255 255 / .06);
  color: var(--label);
  cursor: pointer;
  opacity: 0;
  transition: opacity var(--t) var(--ease-out), transform 140ms var(--ease-out), background-color 150ms ease, color 150ms ease;
}

.close:active {
  transform: scale(.92);
}

@media (hover: hover) and (pointer: fine) {
  .close:hover {
    background: rgb(255 255 255 / .14);
    color: #fff;
  }
}
</style>
