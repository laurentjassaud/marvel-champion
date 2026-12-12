<script setup>
// Le détail d'une case de la page « Tableau de chasse » (StatsModal) : un héros contre un méchant, à la difficulté choisie
// sur la page. Une petite fenêtre par-dessus la page (placée dans body, au-dessus de son fond). En haut, sur une
// bande plus sombre : les portraits, le titre « X contre Y » suivi de la difficulté (une étiquette en biais), puis
// le nombre de parties et le score (« 0 Victoire • 2 Défaites », en jaune et en rouge). Dessous, les decks du
// héros qui ont affronté le méchant (game/playerStats.js decksAgainst), du plus joué au moins joué : une pastille
// au laurier, jaune si le deck a gagné au moins une fois, bleue s'il n'a fait que perdre ; son nom (« Préconstruit »
// pour un précon, de la table ou lu sur MarvelCDB) ; ses affinités ; ses victoires et ses défaites. Échap,
// « Fermer » ou un appui sur le fond la ferment ; Échap ne ferme qu'elle, pas la page dessous (écouté avant celui
// de useKeyboard.js).
import { ref, computed, useId, onMounted, onBeforeUnmount } from 'vue'
import { cropStyle } from '../setup/portraits.js'
import { ASPECT_LABELS } from '../../../game/playerStats.js'
import vsLogoUrl from '../../../assets/table/vs-logo.svg'

const props = defineProps({
  heroLabel: { type: String, required: true },
  /** {imageUrl, crop} : setup/portraits.js portraitOf */
  heroPortrait: { type: Object, required: true },
  /** {id, name, scenarioTitle, title, portrait} : un méchant de la page */
  villain: { type: Object, required: true },
  /** [{key, label, aspects, precon, played, wins, losses}] : decksAgainst, pour la difficulté de la page */
  decks: { type: Array, required: true },
  /** la difficulté choisie sur la page : « Standard » ou « Expert » */
  modeLabel: { type: String, default: '' }
})
const emit = defineEmits(['close'])
const titleId = useId()
const closeButton = ref(null)

const plural = (count, word) => `${count} ${word}${count > 1 ? 's' : ''}`
const totals = computed(() => {
  const played = props.decks.reduce((total, deck) => total + deck.played, 0)
  const wins = props.decks.reduce((total, deck) => total + deck.wins, 0)
  return { played, wins, losses: played - wins }
})

/** Échap ferme le détail, et lui seul : écouté à la capture, avant useKeyboard.js qui fermerait la page. */
function onKeyDown(event) {
  if (event.key !== 'Escape') return
  event.stopPropagation()
  event.preventDefault()
  emit('close')
}
onMounted(() => {
  document.addEventListener('keydown', onKeyDown, true)
  closeButton.value?.focus({ preventScroll: true })
})
onBeforeUnmount(() => document.removeEventListener('keydown', onKeyDown, true))

/** Un appui commencé et fini sur le fond ferme le détail (pas un glisser parti de la fenêtre). */
let pressedBackdrop = false
function closeFromBackdrop() {
  if (pressedBackdrop) emit('close')
  pressedBackdrop = false
}
</script>

<template>
  <Teleport to="body">
    <div class="decks-backdrop" @pointerdown="pressedBackdrop = $event.target === $event.currentTarget" @click.self="closeFromBackdrop">
      <section class="decks" role="dialog" aria-modal="true" :aria-labelledby="titleId">
        <header class="decks-head">
          <span class="portrait" aria-hidden="true">
            <img v-if="heroPortrait.imageUrl" :src="heroPortrait.imageUrl" :style="cropStyle(heroPortrait.crop)" alt="" draggable="false">
          </span>
          <img class="vs" :src="vsLogoUrl" width="52.5131" height="44.0129" alt="" aria-hidden="true" draggable="false">
          <span class="portrait" aria-hidden="true">
            <img v-if="villain.portrait.imageUrl" :src="villain.portrait.imageUrl" :style="cropStyle(villain.portrait.crop)" alt="" draggable="false">
          </span>
          <div class="decks-title">
            <div class="title-row">
              <h3 :id="titleId">{{ heroLabel }} <span class="versus">contre</span> {{ villain.name }}</h3>
              <span v-if="modeLabel" class="mode"><span class="mode-dot" aria-hidden="true" />{{ modeLabel }}</span>
            </div>
            <p class="decks-sub">
              <span>{{ villain.scenarioTitle ? `${villain.scenarioTitle} · ` : '' }}{{ plural(totals.played, 'partie') }}</span>
              <span class="sr-only">, {{ plural(totals.wins, 'victoire') }}, {{ plural(totals.losses, 'défaite') }}</span>
              <span class="score" aria-hidden="true"><span class="win">{{ plural(totals.wins, 'Victoire') }}</span> <span class="sep">•</span> <span class="loss">{{ plural(totals.losses, 'Défaite') }}</span></span>
            </p>
          </div>
        </header>

        <table class="decks-table">
          <caption class="sr-only">Les decks de {{ heroLabel }} qui ont affronté {{ villain.name }}</caption>
          <thead>
            <tr>
              <th scope="col">Deck</th>
              <th scope="col" class="aspects-col">Affinité</th>
              <th scope="col" class="num">V</th>
              <th scope="col" class="num">D</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="deck in decks" :key="deck.key">
              <th scope="row" class="deck-name">
                <span class="deck">
                  <span class="laurel" :class="{ won: deck.wins > 0 }" aria-hidden="true" />
                  <span v-if="deck.precon" title="Deck préconstruit du héros">Préconstruit</span>
                  <span v-else>{{ deck.label }}</span>
                </span>
              </th>
              <td>
                <ul v-if="deck.aspects.length" class="aspects">
                  <li v-for="aspect in deck.aspects" :key="aspect" class="aspect" :class="aspect">{{ ASPECT_LABELS[aspect] ?? aspect }}</li>
                </ul>
                <span v-else class="note">Sans affinité</span>
              </td>
              <td class="num win" :aria-label="plural(deck.wins, 'victoire')">{{ deck.wins }}</td>
              <td class="num loss" :aria-label="plural(deck.losses, 'défaite')">{{ deck.losses }}</td>
            </tr>
          </tbody>
        </table>

        <footer class="decks-actions">
          <button ref="closeButton" type="button" class="modal-btn" @click="emit('close')">Fermer</button>
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
/* au-dessus de la page (.modal, z-index 1500), le fond assombrit un peu plus */
.decks-backdrop {
  --su: max(var(--u), .7px);
  position: fixed; inset: 0; z-index: 1600; display: grid; place-items: center; padding: 16px;
  background: rgb(10 11 28 / .55);
}
/* le panneau, comme celui des fenêtres (main.css « fenêtres ») : coiffé d'un filet rouge */
.decks {
  width: min(calc(820 * var(--su)), 100%); min-width: min(560px, 100%); max-height: 100%; overflow: auto;
  display: grid; align-content: start;
  padding: calc(26 * var(--su)) calc(30 * var(--su)) calc(22 * var(--su));
  border: 2px solid rgb(34 60 94 / .25); border-top: 4px solid var(--red-ui); border-radius: 4px;
  background: linear-gradient(rgb(24 34 82), rgb(33 36 66)); box-shadow: 0 18px 50px rgb(0 0 0 / .55);
  animation: decks-in 200ms var(--ease-out);
}
@keyframes decks-in { from { opacity: 0; transform: translateY(8px) scale(.97); } }

/* l'en-tête : une bande plus sombre, d'un bord à l'autre du panneau, fermée par le filet de l'en-tête du tableau */
.decks-head {
  display: flex; align-items: center; gap: calc(12 * var(--su));
  margin: calc(-26 * var(--su)) calc(-30 * var(--su)) 0; padding: calc(26 * var(--su)) calc(30 * var(--su));
  border-bottom: 1px solid rgb(52 66 108 / .55); background: rgb(20 20 60 / .45);
}
.portrait {
  position: relative; flex: none; display: grid; place-items: center; overflow: hidden; width: max(44px, calc(64 * var(--su))); aspect-ratio: 1;
  border: 1px solid #34426c; border-radius: 6px; background: #202651; box-shadow: 0 0 0 2px rgb(0 0 0 / .45);
}
/* plus nets : le filtre de la page (#stats-sharpen, StatsModal.vue) */
.portrait img { position: absolute; max-width: none; filter: url(#stats-sharpen); }
.vs { flex: none; width: max(30px, calc(40 * var(--su))); height: auto; }
.decks-title { min-width: 0; margin-left: calc(8 * var(--su)); }
.title-row { display: flex; align-items: flex-start; gap: calc(13 * var(--su)); }
h3 {
  min-width: 0; margin: 0;
  font: italic 700 max(20px, calc(28 * var(--su)))/1.05 var(--font-display); letter-spacing: -.01em; text-transform: uppercase; color: #fff;
}
.versus { color: var(--label); }

/* la difficulté : une étiquette en biais (30°), à filet fin, posée plus haut que le titre ; un point et le nom en
   bleu, et en bas, de l'angle gauche aux trois quarts, un liseré de la même couleur. Le biais part du bas
   (transform-origin) : en bas, la forme commence au bord de la boîte, en haut elle la dépasse de 15 px à droite,
   d'où le retrait plus grand à gauche qu'à droite pour centrer le texte à mi-hauteur. */
.mode {
  --h: calc(26 * var(--su));
  position: relative; isolation: isolate; flex: none; display: inline-flex; align-items: center; gap: calc(6 * var(--su));
  height: var(--h); margin-top: calc(-11 * var(--su)); padding: 0 calc(3 * var(--su)) calc(4 * var(--su)) calc(19 * var(--su));
  font: italic 500 max(13px, calc(16 * var(--su)))/1 var(--font-display); text-transform: uppercase; color: #6567c6;
  white-space: nowrap;
}
.mode::before, .mode::after { content: ''; position: absolute; z-index: -1; transform: skewX(-30deg); transform-origin: 0 100%; }
.mode::before { inset: 0; border: 1px solid #373d80; border-radius: 3px; background: #1c2144; }
.mode::after {
  left: 0; bottom: 1px; width: 74%; height: calc(5 * var(--su));
  border-left: 1px solid currentColor; border-bottom: 2px solid currentColor; border-bottom-left-radius: 3px;
  transform-origin: 0 calc(100% + 1px);
}
.mode-dot { flex: none; width: calc(6 * var(--su)); aspect-ratio: 1; border-radius: 50%; background: currentColor; }

/* le nombre de parties, puis le score, un peu plus gros et en demi-gras : « 0 Victoire » en jaune, une puce lavande,
   « 2 Défaites » en rouge */
.decks-sub {
  display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 calc(12 * var(--su));
  margin: 4px 0 0; font-size: 14px; color: #9ea4d7;
}
.score { font: 600 14.5px/1.2 var(--font-text); white-space: nowrap; }
.sep { color: var(--label); }

.decks-table {
  width: 100%; margin-top: calc(7 * var(--su)); border-collapse: collapse; font-size: 14px; font-variant-numeric: tabular-nums;
}
.decks-table :is(th, td) { padding: 9px 8px; text-align: left; vertical-align: middle; }
.decks-table thead th {
  border-bottom: 1px solid rgb(52 66 108 / .55);
  font: italic 700 max(14px, calc(16 * var(--su)))/1.1 var(--font-display); letter-spacing: -.01em; text-transform: uppercase; color: var(--label);
}
.decks-table tbody :is(th, td) {
  padding-block: max(8px, calc(12 * var(--su))); line-height: 21px; border-bottom: 1px solid rgb(52 66 108 / .35);
}
.aspects-col { width: max(160px, calc(183 * var(--su))); }
/* V et D : deux colonnes serrées, à droite, le D au bord du panneau */
.decks-table .num { width: 1px; padding-left: calc(13 * var(--su)); padding-right: 0; text-align: right; white-space: nowrap; font-weight: 700; font-size: 16px; }
.decks-table .num:last-child { padding-right: 1px; }
.decks-table thead .num { font-size: max(14px, calc(16 * var(--su))); }
.deck-name { font-weight: 600; color: #fff; overflow-wrap: anywhere; }
.deck { display: flex; align-items: center; gap: calc(10 * var(--su)); }
.win { color: var(--yellow); }
.loss { color: #ff7d7d; }

/* la pastille : un disque où le laurier de la médaille (assets/stats/laurier.svg) est découpé, laissant voir le
   fond ; jaune si le deck a gagné au moins une fois contre ce méchant, bleu acier s'il n'a fait que perdre. Décalée
   d'1 px vers le bas et la droite : centrée sur le nom à côté, comme dans la maquette. */
.laurel {
  --laurel: url('../../../assets/stats/laurier.svg');
  flex: none; width: max(16px, calc(20 * var(--su))); aspect-ratio: 1; border-radius: 50%; background: #445981;
  transform: translate(1px, 1px);
  -webkit-mask-image: var(--laurel), linear-gradient(#000 0 0); mask-image: var(--laurel), linear-gradient(#000 0 0);
  -webkit-mask-position: 50% 66%, 0 0; mask-position: 50% 66%, 0 0;
  -webkit-mask-size: 80% auto, 100% 100%; mask-size: 80% auto, 100% 100%;
  -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat;
  -webkit-mask-composite: xor; mask-composite: exclude;
}
.laurel.won { background: var(--yellow); }

/* les affinités : une pastille de la couleur de l'affinité, et son nom */
.aspects { display: flex; flex-wrap: wrap; gap: 4px 12px; margin: 0; padding: 0; list-style: none; }
.aspect { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; color: #dfe1fb; }
.aspect::before { content: ''; width: 10px; height: 10px; border-radius: 50%; background: var(--aspect, #8a8fc4); box-shadow: 0 0 0 2px rgb(0 0 0 / .35); }
.aspect.aggression { --aspect: #e5484d; }
.aspect.justice { --aspect: #f5c518; }
.aspect.leadership { --aspect: #4c8df6; }
.aspect.protection { --aspect: #46a758; }
.aspect.pool { --aspect: #e86bb0; }

.decks-actions { display: flex; justify-content: flex-end; margin-top: calc(30 * var(--su)); }

@media (prefers-reduced-motion: reduce) {
  .decks { animation: none; }
}
</style>
