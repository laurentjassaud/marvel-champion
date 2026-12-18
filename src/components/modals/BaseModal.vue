<script setup>
// Le cadre commun des fenêtres (maquette Figma « Préparation de la partie », 2e version) : le fond sombre (un
// appui dessus ferme la fenêtre, sauf si elle attend une réponse), puis le panneau, en trois bandes. En haut, l'en-tête, sur les couvertures de
// comics : le titre entre ses petits traits, puis ce que la fenêtre y ajoute (slot header : les hexagones et la
// difficulté de « Nouvelle partie »). Au milieu, le contenu, plus sombre, qui défile (tant qu'il en reste à faire
// défiler, son bas se fond dans son fond, juste au-dessus du pied ; de même pour le bas d'une partie qui défile
// seule, scroll-y : moreBelow). En bas, le pied et ses
// boutons (slot actions : les autres choix à gauche, puis Annuler ou Fermer, puis l'action principale, en jaune,
// à droite). Le milieu de l'en-tête descend un peu dans le contenu, celui du pied y remonte ; une barre rouge
// coiffe le panneau. Le décor et ses mesures sont dans main.css (« fenêtres »).
// La carte agrandie de la colonne de droite reste visible au-dessus du fond, à sa place : le fond assombrit
// et floute toute la page, alors la fenêtre montre la sienne exactement par-dessus le panneau de l'onglet
// Carte (ou Journal), et se centre à sa gauche pour ne jamais la cacher. Sur téléphone, la colonne de droite
// est sous la table, hors de l'écran : rien de tel. Certaines fenêtres (withoutZoom : Recommencer, Signaler un
// bug, l'aide, la première carte du paquet, la manigance principale achevée, la victoire, la défaite) se passent de la carte agrandie : le fond
// couvre tout l'écran et la fenêtre s'y centre.
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import CardPreview from '../CardPreview.vue'
import topDipUrl from '../../assets/modal/top-dip.svg'
import redBarUrl from '../../assets/modal/red-bar.svg'
import edgeNotchUrl from '../../assets/modal/edge-notch.svg'
import { useGameStore } from '../../stores/game.js'
import { useUiStore } from '../../stores/ui.js'
import { swallowNextClick } from '../../composables/usePointer.js'

const props = defineProps({
  /** Titre de la fenêtre, aussi annoncé aux lecteurs d'écran. */
  title: { type: String, required: true },
  /** Grande fenêtre, à la taille de la maquette (Nouvelle partie) : elle ne change pas de taille d'un écran à l'autre. */
  wide: { type: Boolean, default: false },
  /** Sans la carte agrandie de la colonne de droite : la fenêtre se centre sur tout l'écran (Recommencer, Signaler un bug, l'aide, manigance achevée, victoire, défaite). */
  withoutZoom: { type: Boolean, default: false }
})
const gameStore = useGameStore()
const ui = useUiStore()
const dialogElement = ref(null)

/**
 * La place du panneau de la colonne de droite (SideTabs, data-zoom-anchor), en pixels de la fenêtre du
 * navigateur : {left, top, width, height, room}, room étant la largeur qu'il occupe à droite de l'écran ;
 * null sur téléphone, sans partie, ou si le panneau n'est pas à l'écran.
 */
const zoomPlace = ref(null)
function measurePlaces() {
  const pane = document.querySelector('[data-zoom-anchor]')
  const rect = pane?.getBoundingClientRect()
  const isPhone = window.matchMedia('(max-width: 700px)').matches
  // sur l'accueil, la colonne de droite est cachée dessous : pas de carte agrandie ; ni pour une fenêtre qui s'en passe
  zoomPlace.value = !props.withoutZoom && gameStore.isReady && !ui.introOpen && !isPhone && rect?.width && rect.height
    ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height, room: window.innerWidth - rect.left }
    : null
}
const modalStyle = computed(() => ({
  '--zoom-room': zoomPlace.value ? `${zoomPlace.value.room}px` : null
}))

/*
 * Le bas de ce qui défile, tant qu'il en reste à faire défiler : un fondu, pour que ce qui défile ne soit pas coupé
 * net par la découpe. Le contenu de la fenêtre (main.css, .more-below : posé sur le pied, il suit son avancée), et
 * chaque partie de la fenêtre qui défile seule (scroll-y : les grilles de « Préparation de la partie », la page
 * « Tableau de chasse » ; main.css, [data-more-below] : son bas s'efface en opacité). Recalculé à leur défilement,
 * quand l'une d'elles ou son contenu change de taille, et quand le contenu change (un autre onglet, un autre
 * écran, une autre étape). Un contenu qui ne défile pas lui-même (overflow: hidden : « Préparation de la partie »,
 * « Tableau de chasse », dont une partie défile seule) n'a pas le sien.
 */
const bodyElement = ref(null)
const moreBelow = ref(false)
let bodyScrolls = false
/** Les parties de la fenêtre qui défilent seules (scroll-y), observées. */
let scrollZones = []
const hasMoreBelow = element => element.scrollHeight - element.clientHeight - element.scrollTop > 1
const checkZone = zone => zone.toggleAttribute('data-more-below', hasMoreBelow(zone))
function checkMoreBelow() {
  const body = bodyElement.value
  moreBelow.value = !!body && bodyScrolls && hasMoreBelow(body)
  scrollZones.forEach(checkZone)
}
/** Un défilement dans le contenu (écouté à la capture : il ne remonte pas) : seul ce qui a défilé est revu. */
function onContentScroll(event) {
  if (event.target === bodyElement.value) moreBelow.value = bodyScrolls && hasMoreBelow(event.target)
  else if (scrollZones.includes(event.target)) checkZone(event.target)
}
let resizeObserver = null
let mutationObserver = null
function observeContent() {
  const body = bodyElement.value
  if (!body || !resizeObserver) return
  bodyScrolls = /auto|scroll/.test(getComputedStyle(body).overflowY)
  scrollZones = [...body.querySelectorAll('.scroll-y')]
  resizeObserver.disconnect()
  for (const element of [body, ...scrollZones]) {
    resizeObserver.observe(element)
    for (const child of element.children) resizeObserver.observe(child)
  }
  checkMoreBelow()
}

onMounted(() => {
  measurePlaces()
  window.addEventListener('resize', measurePlaces)
  if (bodyElement.value && 'ResizeObserver' in window) {
    resizeObserver = new ResizeObserver(checkMoreBelow)
    mutationObserver = new MutationObserver(observeContent)
    mutationObserver.observe(bodyElement.value, { childList: true, subtree: true })
    observeContent()
  }
  // focus sans défilement : le choix coché ou le premier champ, sinon l'action principale, sinon le premier
  // bouton actif (un bouton désactivé ne prend pas le focus)
  const dialog = dialogElement.value
  const first = dialog?.querySelector('.box-body input:checked, .box-body input') ?? dialog?.querySelector('.box-actions .primary:not(:disabled)')
    ?? dialog?.querySelector('button:not(:disabled)')
  first?.focus({ preventScroll: true })
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', measurePlaces)
  resizeObserver?.disconnect()
  mutationObserver?.disconnect()
})

// Une rafale de clics : la fenêtre qui s'ouvre au milieu (les PV du méchant descendus à 0 à coups rapides sur −,
// la victoire s'ouvre entre deux clics) ne prend pas pour elle les clics qui suivent. Un appui moins de BURST_GAP ms
// après son ouverture, ou après un appui ainsi écarté, est ignoré avec son clic : ni le fond ne la ferme, ni un de
// ses boutons (Annuler…) ne répond. Le premier appui après une pause compte, comme d'habitude. Le clavier n'est
// jamais concerné (pas d'appui du pointeur).
const BURST_GAP = 500
let burstUntil = performance.now() + BURST_GAP
let pressIgnored = false
function ignoreBurstPress(event) {
  pressIgnored = event.timeStamp < burstUntil
  burstUntil = pressIgnored ? event.timeStamp + BURST_GAP : 0
  if (!pressIgnored) return
  event.preventDefault()
  event.stopPropagation()
}
function ignoreBurstClick(event) {
  if (!pressIgnored) return
  pressIgnored = false
  event.preventDefault()
  event.stopPropagation()
}

// l'appui sur le fond ne doit pas ensuite cliquer la pile que la fenêtre découvre en se fermant ; une fenêtre
// qui attend une réponse (ui.modal.required : le mulligan du début de partie) reste ouverte
function closeFromBackdrop() {
  if (ui.modal?.required || pressIgnored) return
  swallowNextClick()
  ui.closeModal()
}
</script>

<template>
  <div class="modal" :class="{ 'beside-zoom': zoomPlace }" :style="modalStyle"
    @pointerdown.capture="ignoreBurstPress" @click.capture="ignoreBurstClick" @pointerdown.self="closeFromBackdrop">
    <div ref="dialogElement" class="box" :class="{ wide, 'more-below': moreBelow }" role="dialog" aria-modal="true" :aria-label="title">
      <!-- le décor du haut : le filet qui plonge sous la barre rouge -->
      <span class="box-topline" aria-hidden="true">
        <img :src="topDipUrl" width="423" height="12" alt="" draggable="false">
      </span>
      <img class="box-redbar" :src="redBarUrl" width="395" height="16" alt="" aria-hidden="true" draggable="false">
      <div class="box-head">
        <!-- slot title : le titre avec une icône (« Campagne(s) ») ; title reste le nom lu par les lecteurs d'écran -->
        <h2><slot name="title">{{ title }}</slot></h2>
        <slot name="header" />
        <span class="box-edge" aria-hidden="true">
          <img :src="edgeNotchUrl" width="449.395" height="16" alt="" draggable="false">
        </span>
      </div>
      <div ref="bodyElement" class="box-body" @scroll.capture.passive="onContentScroll">
        <slot />
      </div>
      <div v-if="$slots.actions" class="box-actions">
        <span class="box-edge" aria-hidden="true">
          <img :src="edgeNotchUrl" width="449.395" height="16" alt="" draggable="false">
        </span>
        <slot name="actions" />
      </div>
    </div>
    <!-- la carte agrandie, nette, par-dessus le panneau de la colonne de droite (lu une fois : aria-hidden) -->
    <div v-if="zoomPlace" class="modal-zoom" aria-hidden="true"
      :style="{ left: `${zoomPlace.left}px`, top: `${zoomPlace.top}px`, width: `${zoomPlace.width}px`, height: `${zoomPlace.height}px` }">
      <CardPreview />
    </div>
  </div>
</template>
