<script setup>
// La fenêtre « Regarder la première carte » du menu du paquet joueur (useCardMenu) : la carte du dessus du paquet,
// face visible, sans la déplacer. On peut la laisser sur le paquet (fermer), la prendre en main, la défausser ou la
// glisser sous le paquet. Elle montre toujours la carte du dessus du moment : si le paquet change pendant qu'elle
// est ouverte, elle suit. Elle montre sa carte : elle se passe de la carte agrandie de la colonne de droite et se
// centre sur tout l'écran (withoutZoom).
import { computed } from 'vue'
import BaseModal from './BaseModal.vue'
import GameCard, { printedCard } from '../GameCard.vue'
import { cardName, plural } from '../../game/engine.js'
import { useGameStore } from '../../stores/game.js'
import { useUiStore } from '../../stores/ui.js'

const gameStore = useGameStore()
const ui = useUiStore()
/** Le paquet regardé : celui du joueur. */
const zone = computed(() => ui.modal.zone ?? 'playerDeck')
const deck = computed(() => gameStore.pileOf(zone.value))
/** La carte du dessus (la dernière de la pile), ou null si le paquet est vide. */
const topCard = computed(() => deck.value.at(-1) ?? null)

/** Ferme la fenêtre, puis déplace la carte (une fenêtre que le déplacement ouvrirait reste ouverte). */
function moveTopCard(targetZone, options) {
  const cardId = topCard.value.id
  ui.closeModal()
  gameStore.moveCard(cardId, targetZone, options)
}
</script>

<template>
  <BaseModal title="Première carte du paquet" without-zoom>
    <div v-if="topCard" class="show">
      <div class="art">
        <GameCard :card="printedCard(topCard)" :show-face="true" inert />
      </div>
      <div class="txt">
        <p><strong>{{ cardName(topCard) }}</strong> est la carte du dessus de votre paquet ({{ plural(deck.length, 'carte') }}).</p>
        <p class="note">Fermée, la fenêtre la laisse sur le paquet, face cachée.</p>
      </div>
    </div>
    <p v-else>Votre paquet est vide.</p>
    <template #actions>
      <template v-if="topCard">
        <button type="button" class="modal-btn" @click="moveTopCard('hand')">Prendre en main</button>
        <button type="button" class="modal-btn" @click="moveTopCard('discard')">Défausser</button>
        <button type="button" class="modal-btn" @click="moveTopCard('deck', { bottom: true })">Sous le paquet</button>
      </template>
      <span class="sp" />
      <button type="button" class="modal-btn primary" @click="ui.closeModal()">{{ topCard ? 'Laisser sur le paquet' : 'Fermer' }}</button>
    </template>
  </BaseModal>
</template>

<style scoped>
.show { display: flex; gap: 22px; align-items: center; flex-wrap: wrap; }
.art { flex: none; }
.art :deep(.card) { --w: 300px; cursor: default; }
.txt { flex: 1 1 220px; display: grid; gap: 10px; }
.txt p { margin: 0; color: var(--fg); }
.txt .note { color: var(--muted); }
@media (max-width: 700px) {
  .art :deep(.card) { --w: 200px; }
}
</style>
