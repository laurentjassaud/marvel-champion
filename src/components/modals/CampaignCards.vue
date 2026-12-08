<script setup>
// Une rangée de cartes du registre de campagne (game/campaignLog.js), chacune avec son nom dessous : les améliorations
// à choisir dans la fenêtre de victoire (selectable : un appui choisit la carte, cernée de jaune), ou ce que le
// registre garde (armes, alliés secourus, prisonniers, obligation, améliorations ; back : la face Avancée d'une
// Basique) dans cette fenêtre et dans la fenêtre « Campagnes » (small).
import { DEFINITION_BY_ID } from '../../game/data.js'
import { imageUrlOfDefinition } from '../../composables/useAssets.js'

const props = defineProps({
  /** Les cartes, par l'identifiant de leur fiche. */
  cardIds: { type: Array, required: true },
  /** Nom du groupe pour les lecteurs d'écran (« Améliorations Tech »). */
  label: { type: String, default: '' },
  /** Un appui choisit la carte (modelValue : la carte choisie). */
  selectable: Boolean,
  modelValue: { type: String, default: null },
  /** Petites cartes (fenêtre « Campagnes »). */
  small: Boolean,
  /** Les cartes sur leur face B (une amélioration Basique passée Avancée). */
  back: Boolean
})
const emit = defineEmits(['update:modelValue'])
const nameOf = definitionId => (props.back && DEFINITION_BY_ID[definitionId]?.backName) || DEFINITION_BY_ID[definitionId]?.name || definitionId
</script>

<template>
  <ul class="campaign-cards" :class="{ small }" :role="selectable ? 'group' : 'list'" :aria-label="label || undefined">
    <li v-for="definitionId in cardIds" :key="definitionId">
      <button v-if="selectable" type="button" class="item pick" :class="{ chosen: modelValue === definitionId }"
        :aria-pressed="modelValue === definitionId" @click="emit('update:modelValue', definitionId)">
        <img :src="imageUrlOfDefinition(definitionId)" alt="" draggable="false">
        <span class="name">{{ nameOf(definitionId) }}</span>
      </button>
      <div v-else class="item">
        <img :src="imageUrlOfDefinition(definitionId, back ? 'b' : '')" alt="" draggable="false">
        <span class="name">{{ nameOf(definitionId) }}</span>
      </div>
    </li>
  </ul>
</template>

<style scoped>
/* largeur d'une carte : 140 px, ou celle que donne la fenêtre (--card-w) */
.campaign-cards { --w: var(--card-w, 140px); display: flex; flex-wrap: wrap; gap: 14px; margin: 0; padding: 0; list-style: none; }
.campaign-cards.small { --w: 64px; gap: 8px; }
.item {
  display: grid; justify-items: center; gap: 6px; width: var(--w); padding: 0; border: 0; background: none;
  color: var(--fg); font: inherit; text-align: center;
}
.item img {
  display: block; width: 100%; aspect-ratio: 63 / 88; object-fit: cover;
  border: 2px solid transparent; border-radius: 6px; box-shadow: 0 2px 8px rgb(0 0 0 / .35);
}
.small .item img { border-width: 1px; border-radius: 3px; }
.name { font-size: 13px; line-height: 1.25; }
.small .name { font-size: 11px; color: var(--muted); }
.pick { cursor: pointer; transition: transform 160ms var(--ease-out); }
.pick:active { transform: scale(.97); }
.pick.chosen img { border-color: var(--yellow); box-shadow: 0 0 0 2px rgb(255 194 25 / .35), 0 2px 8px rgb(0 0 0 / .35); }
.pick.chosen .name { color: var(--yellow); font-weight: 600; }
.pick:focus-visible { outline: none; }
.pick:focus-visible img { outline: 2px solid var(--yellow); outline-offset: 2px; }
@media (hover: hover) and (pointer: fine) {
  .pick:hover img { border-color: rgb(255 194 25 / .55); }
}
@media (max-width: 700px) {
  .campaign-cards { --w: 104px; }
}
</style>
