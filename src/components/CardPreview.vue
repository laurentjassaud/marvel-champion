<script setup>
// La carte agrandie (onglet « Carte » de la colonne de droite) : la carte survolée ou touchée, telle
// qu'imprimée, aussi grande que le panneau le permet, toujours entière. Dans le panneau (expandable), une loupe dans
// son coin la montre en plein écran (CardFullscreen) : elle s'envole de sa place, qui reste vide jusqu'à son retour.
import { computed } from 'vue'
import GameCard, { zoomedCard } from './GameCard.vue'
import { cardName } from '../game/engine.js'
import { useGameStore } from '../stores/game.js'
import { useUiStore } from '../stores/ui.js'

const props = defineProps({
  /** La loupe du plein écran : pas sur la copie que montrent les fenêtres par-dessus le panneau (BaseModal). */
  expandable: Boolean
})

const gameStore = useGameStore()
const ui = useUiStore()

/** La carte à montrer : pas un pion, ni une étape de méchant vaincue (hors jeu). */
const previewedCard = computed(() => {
  const card = ui.preview && gameStore.cardById(ui.preview.cardId)
  return card && !card.isPawn && card.zone !== 'outOfGame' ? card : null
})
/** On peut voir sa face : demandée, ou une carte de la main, ou une carte face visible. */
const isFaceVisible = computed(() => previewedCard.value && (ui.preview.showFace || previewedCard.value.zone === 'hand' || previewedCard.value.faceUp))
const shownCard = computed(() => previewedCard.value && zoomedCard(previewedCard.value))
</script>

<template>
  <div class="preview" aria-live="polite">
    <!-- data-fullscreen-source : la place d'où la carte s'envole en plein écran, et où elle revient -->
    <div v-if="isFaceVisible" class="big-card" :class="{ away: props.expandable && ui.fullscreenCardAway }"
      :data-fullscreen-source="props.expandable ? '' : undefined">
      <GameCard :card="shownCard" :show-face="true" inert />
      <button v-if="props.expandable" type="button" class="expand" :aria-label="`Voir « ${cardName(shownCard)} » en plein écran`"
        title="Plein écran" @click="ui.openFullscreenCard(previewedCard.id)">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2"
          stroke-linecap="round" aria-hidden="true">
          <circle cx="10.5" cy="10.5" r="6.5" />
          <path d="m20 20-4.9-4.9M10.5 7.5v6M7.5 10.5h6" />
        </svg>
      </button>
    </div>
    <div v-else-if="previewedCard" class="empty">Carte face cachée</div>
    <div v-else class="empty"><span class="on-mouse">Survole</span><span class="on-touch">Touche</span> une carte pour
      l'agrandir</div>
  </div>
</template>

<style scoped>
/* La carte tient toujours entière dans le panneau, en gardant son format : toute sa hauteur (100cqh), ou toute
   sa largeur (100cqw) quand la colonne est trop étroite pour elle. Le panneau a la hauteur que lui laissent
   les piles Rencontre (SideTabs), et la carte n'y entre pas en compte (container-type: size). */
.preview {
  display: grid;
  padding: 10px;
  min-height: 0;
  overflow: hidden;
  container-type: size;
  align-content: start;
}

.big-card {
  position: relative;
  place-self: center;
}

/* en plein écran (CardFullscreen) : la carte a quitté sa place, qui reste vide jusqu'à son retour */
.big-card.away {
  visibility: hidden;
}

.preview :deep(.card) {
  --w: min(100cqw, 100cqh / 1.4);
  cursor: default;
}

/* la loupe, dans le coin haut droit de la carte ; toujours visible (rien ne se survole au doigt) */
.expand {
  position: absolute;
  top: 6px;
  right: 6px;
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  padding: 0;
  border: 1px solid rgb(194 195 253 / .35);
  border-radius: 50%;
  background: rgb(12 14 36 / .72);
  color: var(--label);
  cursor: zoom-in;
  box-shadow: 0 2px 6px rgb(0 0 0 / .35);
  transition: transform 140ms var(--ease-out), background-color 150ms ease, color 150ms ease, border-color 150ms ease;
}

.expand:active {
  transform: scale(.92);
}

@media (hover: hover) and (pointer: fine) {
  .expand:hover {
    border-color: rgb(194 195 253 / .7);
    background: rgb(34 38 92 / .92);
    color: #fff;
  }
}

/* au doigt : une cible de 44 px, l'icône à la même taille */
@media (pointer: coarse) {
  .expand {
    width: 44px;
    height: 44px;
  }
}

/* une carte couchée (manigance) : 1,4 largeur de carte de large, une de haut */
.preview :deep(.card.land) {
  --w: min(100cqw / 1.4, 100cqh);
}

.empty {
  place-self: center;
  color: var(--muted);
  font-size: 14px;
  text-align: center;
}

/* tablette en paysage (1024 à 1365 px de large ; au-delà, rien ne change) : la carte plus près du bord du
   panneau, donc plus grande ; le texte à 85 % */
@media (min-width: 1024px) and (max-width: 1365px) {
  .preview {
    padding: 6px;
  }

  .empty {
    font-size: 12px;
  }
}

/* téléphones : une seule colonne sous la table, sans hauteur imposée ; la carte garde une taille raisonnable */
@media (max-width: 700px) {
  .preview {
    min-height: 200px;
    container-type: inline-size;
  }

  .preview :deep(.card) {
    --w: min(100cqw, 260px);
  }

  .preview :deep(.card.land) {
    --w: min(calc(100cqw / 1.4), 220px);
  }
}
</style>
