<script setup>
// Le journal de la partie (onglet « Journal » de la colonne de droite) : les derniers messages, l'heure
// devant ; les messages de règle sont mis en valeur. Il défile tout seul jusqu'au dernier message.
// Pendant la lecture d'une partie enregistrée (« Importer une partie », sur l'accueil ; stores/gameReplay.js), une
// barre au-dessus dit quelle partie et où on en est, se glisse pour aller à une étape, règle la vitesse et quitte
// la lecture (la partie en cours revient). Le journal est alors celui de la partie chargée, à l'étape montrée.
import { ref, computed, watch, nextTick } from 'vue'
import { useGameStore } from '../stores/game.js'

/** Nombre de messages affichés (le journal en garde plus, voir logMessage). */
const SHOWN_ENTRIES = 90

const gameStore = useGameStore()
const logElement = ref(null)
const entries = computed(() => gameStore.game?.log.slice(-SHOWN_ENTRIES) ?? [])

// défile jusqu'au dernier message à chaque nouveau message. On surveille le dernier message lui-même : la
// longueur du journal, elle, ne change plus une fois sa limite atteinte (les plus anciens s'effacent)
watch(() => gameStore.game?.log.at(-1), async () => {
  await nextTick()
  if (logElement.value) logElement.value.scrollTop = logElement.value.scrollHeight
}, { immediate: true })

/* ---------- revoir une partie ---------- */
const replay = computed(() => gameStore.replay)
const RESULT_LABELS = { victory: 'victoire', defeat: 'défaite' }
/** « Spider-Man contre Rhino · victoire ». */
const replayTitle = computed(() => [replay.value?.title || 'Partie chargée', RESULT_LABELS[replay.value?.result]].filter(Boolean).join(' · '))
/** « Mise en place », puis « Étape 12 / 340 ». */
const positionLabel = computed(() => {
  const { position, length } = replay.value
  return position ? `Étape ${position} / ${length - 1}` : 'Mise en place'
})
</script>

<template>
  <div class="log-pane">
    <div v-if="replay" class="tools">
      <p class="replay-title" :title="replayTitle"><span class="tag">Lecture</span>{{ replayTitle }}</p>
      <input class="scrub" type="range" min="0" :max="replay.length - 1" :value="replay.position" aria-label="Étape de la partie chargée"
        :aria-valuetext="positionLabel" @input="gameStore.seekReplay(Number($event.target.value))">
      <div class="row">
        <output class="position">{{ positionLabel }}</output>
        <button type="button" class="btn speed" title="Vitesse de lecture" @click="gameStore.cycleReplaySpeed()">×{{ replay.speed }}</button>
        <span class="sp" />
        <button type="button" class="btn" title="Revenir à votre partie en cours" @click="gameStore.stopReplay()">Quitter la lecture</button>
      </div>
    </div>
    <div ref="logElement" class="log">
      <p v-for="(entry, index) in entries" :key="index" :class="{ sys: entry.important }"><time>{{ entry.time }}</time>{{ entry.text }}</p>
    </div>
  </div>
</template>

<style scoped>
/* dans l'onglet Journal de la colonne de droite, qui dessine le panneau : la barre de lecture en haut (pendant une
   lecture), le journal défile dessous */
.log-pane { display: grid; grid-template-rows: auto minmax(0, 1fr); min-height: 0; }
.tools { display: grid; gap: 8px; justify-items: start; padding: 10px 12px 8px; border-bottom: 1px solid var(--line); }
.replay-title { display: flex; align-items: baseline; gap: 8px; width: 100%; margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--fg); font-size: 14px; }
.tag { flex: none; padding: 1px 6px; border-radius: 3px; background: #990000; color: #fff; font: italic 700 13px/1.3 var(--font-display); letter-spacing: .04em; text-transform: uppercase; }
.scrub { width: 100%; margin: 0; accent-color: var(--yellow); }
.row { display: flex; align-items: center; gap: 8px; width: 100%; }
.position { font-size: 14px; color: var(--muted); font-variant-numeric: tabular-nums; }
.speed { min-width: 44px; font-variant-numeric: tabular-nums; }
.log { grid-row: 2; padding: 10px 12px; overflow: auto; overscroll-behavior: contain; touch-action: pan-y pinch-zoom; min-height: 0; font-size: 14px; line-height: 1.45; }
p { margin: 0 0 3px; }
p.sys { color: var(--brass); }
time { color: var(--muted); font-size: 14px; margin-right: 6px; }
/* tablette en paysage (1024 à 1365 px de large ; au-delà, rien ne change) : les textes à 85 % */
@media (min-width: 1024px) and (max-width: 1365px) {
  .replay-title, .position, .log, time { font-size: 12px; }
  .tag { font-size: 11px; }
}
@media (max-width: 700px) {
  .log { max-height: 220px; }
}
</style>
