<script setup>
// Le détail d'une case de la page « Statistiques » (StatsModal) : un héros contre un méchant, à la difficulté choisie
// sur la page. Une petite fenêtre par-dessus la page (placée dans body, au-dessus de son fond) : le héros contre le
// méchant, la difficulté et leur score, puis les
// decks du héros qui l'ont affronté (game/playerStats.js decksAgainst), du plus joué au moins joué : leur nom (un
// précon, de la table ou lu sur MarvelCDB, est marqué « Précon »), leurs affinités, leurs victoires et leurs
// défaites, et une barre de leurs pourcentages. Échap, « Fermer » ou un appui sur le fond la ferment ; Échap ne
// ferme qu'elle, pas la page dessous (écouté avant celui de useKeyboard.js).
import { ref, computed, useId, onMounted, onBeforeUnmount } from 'vue'
import { cropStyle } from '../setup/portraits.js'
import { ASPECT_LABELS, winRate } from '../../../game/playerStats.js'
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
const subtitle = computed(() => [
  props.villain.scenarioTitle, props.modeLabel,
  plural(totals.value.played, 'partie'), plural(totals.value.wins, 'victoire'), plural(totals.value.losses, 'défaite')
].filter(Boolean).join(' · '))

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
            <h3 :id="titleId">{{ heroLabel }} <span class="versus">contre</span> {{ villain.name }}</h3>
            <p class="note">{{ subtitle }}</p>
          </div>
        </header>

        <table class="decks-table">
          <caption class="sr-only">Les decks de {{ heroLabel }} qui ont affronté {{ villain.name }}</caption>
          <thead>
            <tr>
              <th scope="col">Deck</th>
              <th scope="col">Affinité</th>
              <th scope="col" class="num">V</th>
              <th scope="col" class="num">D</th>
              <th scope="col" class="rate-head">Victoires / défaites</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="deck in decks" :key="deck.key">
              <th scope="row" class="deck-name">
                <span v-if="deck.precon" class="precon" title="Deck préconstruit du héros">Précon</span>
                <span v-else>{{ deck.label }}</span>
              </th>
              <td>
                <ul v-if="deck.aspects.length" class="aspects">
                  <li v-for="aspect in deck.aspects" :key="aspect" class="aspect" :class="aspect">{{ ASPECT_LABELS[aspect] ?? aspect }}</li>
                </ul>
                <span v-else class="note">Sans affinité</span>
              </td>
              <td class="num win" :aria-label="plural(deck.wins, 'victoire')">{{ deck.wins }}</td>
              <td class="num loss" :aria-label="plural(deck.losses, 'défaite')">{{ deck.losses }}</td>
              <td class="rate">
                <span class="pct win">{{ winRate(deck) }} %</span>
                <span class="bar" role="img" :aria-label="`${winRate(deck)} % de victoires, ${100 - winRate(deck)} % de défaites`">
                  <span class="bar-win" :style="{ width: `${winRate(deck)}%` }" />
                </span>
                <span class="pct loss">{{ 100 - winRate(deck) }} %</span>
              </td>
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
  display: grid; gap: calc(20 * var(--su));
  padding: calc(26 * var(--su)) calc(30 * var(--su)) calc(22 * var(--su));
  border: 2px solid rgb(34 60 94 / .25); border-top: 4px solid var(--red-ui); border-radius: 4px;
  background: linear-gradient(rgb(24 34 82), rgb(33 36 66)); box-shadow: 0 18px 50px rgb(0 0 0 / .55);
  animation: decks-in 200ms var(--ease-out);
}
@keyframes decks-in { from { opacity: 0; transform: translateY(8px) scale(.97); } }

.decks-head { display: flex; align-items: center; gap: calc(12 * var(--su)); }
.portrait {
  position: relative; flex: none; display: grid; place-items: center; overflow: hidden; width: max(44px, calc(64 * var(--su))); aspect-ratio: 1;
  border: 1px solid #34426c; border-radius: 6px; background: #202651; box-shadow: 0 0 0 2px rgb(0 0 0 / .45);
}
.portrait img { position: absolute; max-width: none; }
.vs { flex: none; width: max(30px, calc(40 * var(--su))); height: auto; }
.decks-title { min-width: 0; margin-left: calc(8 * var(--su)); }
h3 {
  margin: 0; font: italic 700 max(20px, calc(28 * var(--su)))/1.05 var(--font-display); letter-spacing: -.01em; text-transform: uppercase; color: #fff;
}
.versus { color: var(--label); }
.decks-title .note { margin: 4px 0 0; }

.decks-table { width: 100%; border-collapse: collapse; font-size: 14px; font-variant-numeric: tabular-nums; }
.decks-table :is(th, td) { padding: 9px 8px; text-align: left; vertical-align: middle; }
.decks-table thead th {
  border-bottom: 1px solid rgb(52 66 108 / .55);
  font: italic 700 max(14px, calc(16 * var(--su)))/1.1 var(--font-display); letter-spacing: -.01em; text-transform: uppercase; color: var(--label);
}
.decks-table tbody tr + tr :is(th, td) { border-top: 1px solid rgb(52 66 108 / .35); }
.decks-table .num { width: 3em; text-align: right; font-weight: 700; font-size: 16px; }
.decks-table thead .num { font-size: max(14px, calc(16 * var(--su))); }
.rate-head { width: 42%; }
.deck-name { font-weight: 600; color: #fff; overflow-wrap: anywhere; }
.win { color: var(--yellow); }
.loss { color: #ff7d7d; }
/* le précon : une étiquette jaune, comme le badge « Fan-made » de « Nouvelle partie » */
.precon {
  display: inline-block; padding: 2px 8px; border: 1px solid var(--yellow); border-radius: 3px;
  font: italic 700 15px/1.1 var(--font-display); letter-spacing: .02em; text-transform: uppercase; color: var(--yellow);
}

/* les affinités : une pastille de la couleur de l'affinité, et son nom */
.aspects { display: flex; flex-wrap: wrap; gap: 4px 12px; margin: 0; padding: 0; list-style: none; }
.aspect { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; color: #dfe1fb; }
.aspect::before { content: ''; width: 10px; height: 10px; border-radius: 50%; background: var(--aspect, #8a8fc4); box-shadow: 0 0 0 2px rgb(0 0 0 / .35); }
.aspect.aggression { --aspect: #e5484d; }
.aspect.justice { --aspect: #f5c518; }
.aspect.leadership { --aspect: #4c8df6; }
.aspect.protection { --aspect: #46a758; }
.aspect.pool { --aspect: #e86bb0; }

/* la barre : la part des victoires en jaune, celle des défaites en rouge, les deux pourcentages de part et d'autre */
.rate { display: grid; grid-template-columns: 3.4em minmax(60px, 1fr) 3.4em; align-items: center; gap: 8px; }
.pct { font-weight: 700; white-space: nowrap; }
.pct.win { text-align: right; }
.bar { display: block; height: 8px; overflow: hidden; border-radius: 4px; background: rgb(255 125 125 / .75); }
.bar-win { display: block; height: 100%; background: var(--yellow); }

.decks-actions { display: flex; justify-content: flex-end; }

@media (prefers-reduced-motion: reduce) {
  .decks { animation: none; }
}
</style>
