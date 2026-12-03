<script setup>
// Le journal de la partie (onglet « Journal » de la colonne de droite) : les derniers messages, l'heure
// devant ; les messages de règle sont mis en valeur. Il défile tout seul jusqu'au dernier message.
// Au-dessus, « Charger une partie » lit le fichier d'une partie enregistrée (« Enregistrer » des fenêtres de
// fin) pour la revoir sur la table (stores/gameReplay.js) ; pendant la lecture, la barre dit quelle partie et où on en
// est, se glisse pour aller à une étape, règle la vitesse et quitte la lecture (la partie en cours revient). Le
// journal est alors celui de la partie chargée, à l'étape montrée.
import { ref, computed, watch, nextTick } from 'vue'
import { useGameStore } from '../stores/game.js'

/** Nombre de messages affichés (le journal en garde plus, voir logMessage). */
const SHOWN_ENTRIES = 90
/** Un fichier plus gros n'est pas une partie enregistrée (une longue partie fait moins d'un mégaoctet). */
const MAX_FILE_SIZE = 30 * 1024 * 1024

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
const fileInput = ref(null)
/** Pourquoi le dernier fichier choisi n'a pas pu être revu, ou ''. */
const loadError = ref('')
const replay = computed(() => gameStore.replay)
const RESULT_LABELS = { victory: 'victoire', defeat: 'défaite' }
/** « Spider-Man contre Rhino · victoire ». */
const replayTitle = computed(() => [replay.value?.title || 'Partie chargée', RESULT_LABELS[replay.value?.result]].filter(Boolean).join(' · '))
/** « Mise en place », puis « Étape 12 / 340 ». */
const positionLabel = computed(() => {
  const { position, length } = replay.value
  return position ? `Étape ${position} / ${length - 1}` : 'Mise en place'
})

async function loadFile(event) {
  const [file] = event.target.files ?? []
  event.target.value = '' // le même fichier, choisi de nouveau, se relit
  if (!file) return
  loadError.value = ''
  try {
    if (file.size > MAX_FILE_SIZE) throw new Error('Ce fichier est trop gros pour être une partie enregistrée.')
    gameStore.startReplay(await file.text())
  } catch (error) {
    loadError.value = error.message || 'Ce fichier ne peut pas être lu.'
  }
}
</script>

<template>
  <div class="log-pane">
    <div class="tools">
      <template v-if="replay">
        <p class="replay-title" :title="replayTitle"><span class="tag">Lecture</span>{{ replayTitle }}</p>
        <input class="scrub" type="range" min="0" :max="replay.length - 1" :value="replay.position" aria-label="Étape de la partie chargée"
          :aria-valuetext="positionLabel" @input="gameStore.seekReplay(Number($event.target.value))">
        <div class="row">
          <output class="position">{{ positionLabel }}</output>
          <button type="button" class="btn speed" title="Vitesse de lecture" @click="gameStore.cycleReplaySpeed()">×{{ replay.speed }}</button>
          <span class="sp" />
          <button type="button" class="btn" title="Revenir à votre partie en cours" @click="gameStore.stopReplay()">Quitter la lecture</button>
        </div>
      </template>
      <template v-else>
        <button type="button" class="btn" title="Revoir une partie enregistrée (fichier JSON, « Enregistrer » à la fin d'une partie)"
          @click="fileInput.click()">Charger une partie</button>
        <input ref="fileInput" type="file" accept=".json,application/json" hidden @change="loadFile">
        <p v-if="loadError" class="err" role="alert">{{ loadError }}</p>
      </template>
    </div>
    <div ref="logElement" class="log">
      <p v-for="(entry, index) in entries" :key="index" :class="{ sys: entry.important }"><time>{{ entry.time }}</time>{{ entry.text }}</p>
    </div>
  </div>
</template>

<style scoped>
/* dans l'onglet Journal de la colonne de droite, qui dessine le panneau : la barre en haut, le journal défile dessous */
.log-pane { display: grid; grid-template-rows: auto minmax(0, 1fr); min-height: 0; }
.tools { display: grid; gap: 8px; justify-items: start; padding: 10px 12px 8px; border-bottom: 1px solid var(--line); }
.tools .err { margin: 0; }
.replay-title { display: flex; align-items: baseline; gap: 8px; width: 100%; margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--fg); font-size: 14px; }
.tag { flex: none; padding: 1px 6px; border-radius: 3px; background: #990000; color: #fff; font: italic 700 13px/1.3 var(--font-display); letter-spacing: .04em; text-transform: uppercase; }
.scrub { width: 100%; margin: 0; accent-color: var(--yellow); }
.row { display: flex; align-items: center; gap: 8px; width: 100%; }
.position { font-size: 14px; color: var(--muted); font-variant-numeric: tabular-nums; }
.speed { min-width: 44px; font-variant-numeric: tabular-nums; }
.log { padding: 10px 12px; overflow: auto; overscroll-behavior: contain; touch-action: pan-y pinch-zoom; min-height: 0; font-size: 14px; line-height: 1.45; }
p { margin: 0 0 3px; }
p.sys { color: var(--brass); }
time { color: var(--muted); font-size: 14px; margin-right: 6px; }
@media (max-width: 700px) {
  .log { max-height: 220px; }
}
</style>
