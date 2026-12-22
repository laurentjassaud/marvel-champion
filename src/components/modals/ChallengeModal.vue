<script setup>
// La fenêtre du challenge (maquette Figma « Frame 74 »), qu'ouvrira « Challenge » du menu de l'accueil
// (IntroScreen ; pour l'instant « Bientôt disponible », la fenêtre n'ouvre plus) : un challenge enchaîne plusieurs scénarios, et la fenêtre présente celui à jouer. Dans un cadre
// jaune, l'illustration du méchant à gauche, qui s'assombrit jusqu'au noir sur sa moitié droite ; par-dessus, le
// nom du challenge en grand (jaune), le méchant (rouge) et, en haut à droite, la place du scénario (« Scénario
// 1/5 ») ; à droite, le récit du scénario en Komika Text Italic (fonts.css), en capitales, comme le texte d'une
// case de comics ; en bas à droite, les boutons du pied des fenêtres (.modal-btn). Pour l'instant, seul le
// challenge de la maquette existe, « Une saison de chasse », sur son premier scénario (Vermine) : « Jouer en mode
// campagne » et « Challenge » ne mènent encore nulle part (SoonHint) ; « Fermer la fenêtre », Échap (useKeyboard)
// ou un appui à côté la ferment.
// Elle ne prend pas le cadre commun des fenêtres (BaseModal : en-tête de comics, barre rouge, découpes), seulement
// son fond flouté (.modal, main.css).
import { ref, onMounted, useId } from 'vue'
import SoonHint from '../SoonHint.vue'
import { SCENARIOS } from '../../game/data.js'
import { useUiStore } from '../../stores/ui.js'
import { swallowNextClick } from '../../composables/usePointer.js'
import vermineArtUrl from '../../assets/challenge/vermine.webp'

const ui = useUiStore()

/**
 * Le challenge présenté (le texte de la maquette) : son nom, son nombre de scénarios, et celui à jouer (scenarioId :
 * un scénario de « Nouvelle partie », data.js SCENARIOS ; art : son illustration, 1071 × 1311 ; story : son récit).
 * À rejoindre data.js quand les challenges se joueront.
 */
const CHALLENGE = {
  name: 'Une saison de chasse',
  scenarioCount: 5,
  step: 1,
  scenario: {
    scenarioId: 'vermine',
    art: vermineArtUrl,
    story: "Vermin, l'hybride mi-homme mi-rat, est sorti des égouts de New York, entraînant avec lui une gigantesque nuée de rats. "
      + "On ignore ce qui a déclenché ses actes, mais ce n'est pas l'important pour l'instant. Les agents du NYPD et les soldats du "
      + "S.H.I.E.L.D. stationnés sur place sont impuissants face à ces innombrables rats qui menacent d'envahir la ville. Dans sa "
      + 'rage, Vermin est sourd à toute raison\u00a0: nous avons besoin de vous pour le vaincre, ce qui, espérons-le, renverra les '
      + 'rats qui le suivent dans les égouts.'
  }
}
const villainName = SCENARIOS.find(scenario => scenario.id === CHALLENGE.scenario.scenarioId)?.villainName ?? ''

const titleId = useId()
const storyId = useId()
const closeButton = ref(null)
// le focus sur « Fermer la fenêtre », sans défilement : les deux autres boutons ne font encore rien
onMounted(() => closeButton.value?.focus({ preventScroll: true }))

// l'appui sur le fond ne doit pas ensuite cliquer le lien de l'accueil que la fenêtre découvre en se fermant
function closeFromBackdrop() {
  swallowNextClick()
  ui.closeModal()
}
</script>

<template>
  <div class="modal" @pointerdown.self="closeFromBackdrop">
    <div class="challenge" role="dialog" aria-modal="true" :aria-labelledby="titleId" :aria-describedby="storyId">
      <div class="art" aria-hidden="true">
        <img :src="CHALLENGE.scenario.art" width="1071" height="1311" alt="" draggable="false">
      </div>
      <h2 :id="titleId" class="title">{{ CHALLENGE.name }}</h2>
      <p class="step">Scénario {{ CHALLENGE.step }}/{{ CHALLENGE.scenarioCount }}</p>
      <h3 class="villain">{{ villainName }}</h3>
      <p :id="storyId" class="story">{{ CHALLENGE.scenario.story }}</p>
      <div class="actions">
        <button ref="closeButton" type="button" class="modal-btn" @click="ui.closeModal()">Fermer la fenêtre</button>
        <SoonHint v-slot="{ attrs }" placement="above">
          <button type="button" class="modal-btn" v-bind="attrs">Jouer en mode campagne</button>
        </SoonHint>
        <SoonHint v-slot="{ attrs }" placement="above">
          <button type="button" class="modal-btn primary" v-bind="attrs">Challenge</button>
        </SoonHint>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Le cadre de la maquette : 1257 × 654 px dans un filet jaune de 12 px (1281 × 678 en tout), coins arrondis de 16 px
   à l'intérieur (28 dehors), un filet blanc de 1 px juste dedans, et un fond du presque noir à l'indigo, de gauche à
   droite. --k : un pixel de la maquette, celui des fenêtres (--su), réduit si le cadre ne tient pas dans l'écran (le
   fond, .modal, garde 16 px sur les côtés et 10 % de la hauteur en haut et en bas). Le récit et les boutons suivent
   le flux, aux marges de la maquette (le récit à 490 px du bord gauche et 262 px du haut, les boutons à 20 px du
   bas et de la droite) : un récit plus long allonge la fenêtre. Le reste est posé aux places de la maquette, chaque
   texte centré sur la hauteur de son cadre Figma. */
.challenge {
  --k: min(max(var(--u), .7px), (100vw - 32px) / 1281, (100svh - 2 * max(16px, 10svh)) / 678);
  position: relative; display: flex; flex-direction: column;
  width: calc(1281 * var(--k)); min-height: calc(678 * var(--k));
  padding: calc(262 * var(--k)) calc(78 * var(--k)) calc(20 * var(--k)) calc(490 * var(--k));
  border: calc(12 * var(--k)) solid var(--yellow); border-radius: calc(28 * var(--k));
  background: linear-gradient(90.62deg, #0a0d0e 44.155%, #1a1d46 98.904%);
  transition: opacity 240ms var(--ease-out), transform 240ms var(--ease-out);
}
@starting-style {
  .challenge { opacity: 0; transform: translateY(8px) scale(.96); }
}

/* l'illustration : 534 px de large, toute la hauteur, arrondie à gauche, une ombre de 4 px dessous ; sa moitié droite
   s'assombrit jusqu'au noir */
.art {
  position: absolute; left: 0; top: 0; bottom: 0; width: calc(534 * var(--k)); overflow: hidden;
  border-radius: calc(16 * var(--k)) 0 0 calc(16 * var(--k));
  box-shadow: 0 4px 4px rgb(0 0 0 / .25);
}
.art img { display: block; width: 100%; height: 100%; max-width: none; object-fit: cover; user-select: none; -webkit-user-select: none; }
.art::after { content: ''; position: absolute; top: 0; bottom: 0; left: 50%; width: 50%; background: linear-gradient(90deg, rgb(0 0 0 / 0), #000); }

/* les titres, par-dessus l'illustration : Barlow Condensed Black Italic, en capitales */
.title, .villain {
  position: absolute; z-index: 1; margin: 0; translate: 0 -50%; white-space: nowrap;
  font-style: italic; font-weight: 900; font-family: var(--font-display); line-height: 1.2; letter-spacing: -.02em; text-transform: uppercase;
}
.title { left: calc(97 * var(--k)); top: calc(79 * var(--k)); font-size: calc(96 * var(--k)); color: var(--yellow); }
.villain { left: calc(411 * var(--k)); top: calc(192 * var(--k)); font-size: calc(72 * var(--k)); color: #ed4646; }
/* la place du scénario dans le challenge, en haut à droite, à la hauteur du titre */
.step {
  position: absolute; left: calc(974 * var(--k)); top: calc(79 * var(--k)); translate: 0 -50%; white-space: nowrap;
  font: 500 calc(20 * var(--k))/1.2 var(--font-text); letter-spacing: -.02em; text-transform: uppercase; color: #fff;
}
/* le récit et les boutons passent par-dessus l'illustration (le récit commence sur sa fin, noire) */
.story, .actions { position: relative; z-index: 1; }
/* le récit : Komika Text Italic (seule graisse de la police : rien n'est épaissi ni penché par le navigateur), 16 px
   en capitales, pas moins de 12 px sur un petit écran (.modal p, main.css, lui donnerait le lavande et 68 caractères
   au plus par ligne) */
.story {
  max-width: none; color: #fff;
  font: italic 400 max(12px, calc(16 * var(--k)))/1.5 'Komika Text', var(--font-text); text-transform: uppercase;
}
/* les boutons, en bas à droite, 8 px entre eux ; ils vont à la ligne si la colonne du récit (747 px avec la marge
   de droite) est trop étroite pour eux */
.actions {
  display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px;
  margin: auto calc(-58 * var(--k)) 0 0; padding-top: calc(24 * var(--k));
}

@media (prefers-reduced-motion: reduce) {
  .challenge { transition: opacity 240ms ease; }
  @starting-style {
    .challenge { transform: none; }
  }
}
</style>
