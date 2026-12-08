<script setup>
// Une colonne du registre de la fenêtre « Campagnes » (maquette « Campagne(s) ») : son icône et son nom (« Cartes
// de campagne »), puis quatre places, chacune un cadre pointillé (66 × 91 px) et sa légende dessous. Une place
// remplie montre sa carte (60 × 85) ; plusieurs cartes (les alliés secourus) : la première, et « +1 » ; une carte
// qui a quitté le registre (une amélioration Tech utilisée, un allié resté en prison) est grisée ; une amélioration
// Basique passée Avancée montre sa face B. Le nom des cartes est dans leur texte alternatif. Survolée à la souris,
// une place remplie demande à la fenêtre de montrer ses cartes en grand (zoom : {cards, anchor}, puis null en la
// quittant).
import { DEFINITION_BY_ID } from '../../../game/data.js'
import { imageUrlOfDefinition } from '../../../composables/useAssets.js'

const emit = defineEmits(['zoom'])
/** La souris entre sur une place remplie : ses cartes, et le cadre où les montrer. */
function onEnter(event, place) {
  if (event.pointerType === 'mouse' && place.cards.length) emit('zoom', { cards: place.cards, anchor: event.currentTarget })
}

defineProps({
  /** Le nom de la colonne. */
  title: { type: String, required: true },
  /** Les quatre places : {cards: [{id, used?, back?, prisoner?}], label}. */
  places: { type: Array, required: true },
  /** Légendes en lavande (Armes expérimentales), sinon en blanc. */
  lavender: Boolean
})
const nameOf = card => (card.back && DEFINITION_BY_ID[card.id]?.backName) || DEFINITION_BY_ID[card.id]?.name || card.id
/** Ce que dit une place remplie : « Canon Laser », « Canon Laser (utilisée) », « Elektra, Nick Fury », « Black Cat (en prison) ». */
const placeText = cards => cards.map(card => `${nameOf(card)}${card.used ? ' (utilisée)' : ''}${card.prisoner ? ' (en prison)' : ''}`).join(', ')
</script>

<template>
  <section class="column">
    <h3 class="head"><slot name="icon" />{{ title }}</h3>
    <ol class="places" :class="{ lavender }">
      <li v-for="(place, index) in places" :key="index" class="place">
        <span class="frame" @pointerenter="onEnter($event, place)" @pointerleave="emit('zoom', null)">
          <img v-if="place.cards.length" :src="imageUrlOfDefinition(place.cards[0].id, place.cards[0].back ? 'b' : '')"
            :class="{ gone: place.cards[0].used || place.cards[0].prisoner }"
            :alt="placeText(place.cards)" draggable="false" loading="lazy" decoding="async">
          <span v-if="place.cards.length > 1" class="more" aria-hidden="true">+{{ place.cards.length - 1 }}</span>
        </span>
        <span class="label">{{ place.label }}</span>
      </li>
    </ol>
  </section>
</template>

<style scoped>
/* la colonne : l'en-tête (40 px de haut : l'icône, puis le nom à 8 px), puis les places, 16 px dessous */
.column { display: grid; gap: calc(16 * var(--su)); align-content: start; min-width: 0; }
.head {
  display: flex; align-items: center; gap: calc(8 * var(--su)); min-height: calc(40 * var(--su)); margin: 0;
  font: 700 max(12px, calc(16 * var(--su)))/1.2 var(--font-text); letter-spacing: -.02em; text-transform: uppercase; color: #c2c3fd;
}
/* les places : 7 px entre elles ; le cadre pointillé (lavande à 20 %, coins de 4 px, 2 px autour de la carte) */
.places { display: flex; gap: calc(7 * var(--su)); margin: 0; padding: 0; list-style: none; }
.place { display: grid; justify-items: center; gap: calc(4 * var(--su)); }
.frame {
  position: relative; display: grid; place-items: center; box-sizing: border-box;
  width: calc(66 * var(--su)); height: calc(91 * var(--su)); padding: calc(2 * var(--su));
  border: 1px dashed rgb(194 195 253 / .2); border-radius: 4px;
}
.frame img { display: block; width: 100%; height: 100%; object-fit: cover; border-radius: 3px; }
.frame img.gone { filter: grayscale(1); opacity: .45; }
/* d'autres cartes à la même place : leur nombre, en pastille sur le coin */
.more {
  position: absolute; right: calc(-6 * var(--su)); top: calc(-6 * var(--su)); display: grid; place-items: center;
  min-width: calc(20 * var(--su)); height: calc(20 * var(--su)); padding: 0 4px; border-radius: 999px;
  background: #3f4079; box-shadow: 0 0 0 2px rgb(0 0 0 / .45);
  font: 700 max(11px, calc(12 * var(--su)))/1 var(--font-text); color: #fff;
}
/* la légende : en capitales, italique ; la maquette la fait de 6 px, illisible : 10 px au moins */
.label {
  max-width: calc(66 * var(--su)); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  font: italic 700 max(10px, calc(10 * var(--su)))/1.2 var(--font-display); letter-spacing: -.02em; text-transform: uppercase; color: #fff;
}
.lavender .label { color: #c2c3fd; }
</style>
