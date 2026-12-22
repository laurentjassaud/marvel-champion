<script setup>
// La fenêtre des cartes du dessus du paquet Rencontre (rules.js PLAYER_CARD_ACTIONS, encounterTop ;
// engine/encounterTop.js) : Chasser les Ombres, Heimdall, Blindfold, Gambit, Angela… Elle s'ouvre par « Regarder les
// N cartes du paquet Rencontre » au menu de la carte (useCardMenu), ou d'elle-même pour une réponse forcée, quand la
// carte est jouée de la main (Angela, stores/game.js). Les cartes, face visible, vont du dessus (à gauche) vers le
// dessous. Un clic choisit celle que prend l'effet (cerclée, comme au mulligan ; un second clic la rend quand l'effet
// dit « vous pouvez ») ; une recherche de sbire ne laisse choisir que les sbires, Going Undercover que les cartes qui ne
// sont pas du set du méchant. Quand les autres se remettent dans l'ordre de son choix, ◀ et ▶ sous chacune la
// déplacent d'un cran vers le dessus ou le dessous ; « Dessus » / « Dessous » l'envoie sur le paquet ou sous lui
// (Going Undercover). Un X que la table ne connaît pas se donne avec − et + (Madame Web). « Valider » fait le tout
// (gameStore.resolveEncounterTop) ; « Annuler », le fond ou Échap la ferment sans rien changer. Le paquet ne bouge pas
// tant qu'elle est ouverte.
import { ref, computed, watch } from 'vue'
import BaseModal from './BaseModal.vue'
import GameCard from '../GameCard.vue'
import {
  cardName, definitionOf, hasVictory, encounterTopRuleOf, encounterTopCount, encounterTopCards, canPickFromEncounterTop,
  encounterTopNeedsPick
} from '../../game/engine.js'
import { useGameStore } from '../../stores/game.js'
import { useUiStore } from '../../stores/ui.js'

const gameStore = useGameStore()
const ui = useUiStore()
/** La carte jouée, qui donne son nom à la fenêtre, et sa règle. */
const source = gameStore.cardById(ui.modal.sourceCardId) ?? null
const rule = encounterTopRuleOf(source) ?? { count: 0, pick: 'none', rest: 'sameOrder' }
const title = source ? cardName(source) : 'Cartes du dessus du paquet Rencontre'
const sourceName = source ? `« ${cardName(source)} »` : 'La carte'

/** X donné dans la fenêtre (count 'chosen' : Madame Web), au moins minCount. */
const chosenCount = ref(rule.minCount ?? 1)
const count = computed(() => encounterTopCount(gameStore.game, source, chosenCount.value))
/** Les cartes du dessus du paquet Rencontre, du dessus vers le dessous (toutes s'il en a moins). */
const cards = computed(() => encounterTopCards(gameStore.game, count.value))

/** L'ordre montré, du dessus vers le dessous : celui du paquet, puis celui qu'on donne aux cartes remises. */
const order = ref([])
/** Les cartes envoyées sous le paquet (Going Undercover), à la fin de `order`, la dernière tout au fond. */
const bottomIds = ref([])
/** La carte choisie. */
const chosenId = ref(null)
// X change : les cartes montrées aussi, leur ordre repart de celui du paquet
watch(() => cards.value.map(card => card.id).join(), () => {
  order.value = cards.value.map(card => card.id)
  bottomIds.value = []
  if (!order.value.includes(chosenId.value)) chosenId.value = null
}, { immediate: true })

const shownCards = computed(() => order.value.map(id => cards.value.find(card => card.id === id)).filter(Boolean))
/** Les cartes remises (toutes sauf la carte choisie), dans l'ordre montré. */
const restIds = computed(() => order.value.filter(id => id !== chosenId.value))
const reorders = ['anyOrder', 'topOrBottom'].includes(rule.rest)
const picks = rule.pick !== 'none'
const canPick = card => canPickFromEncounterTop(gameStore.game, rule, card)
const needsPick = computed(() => encounterTopNeedsPick(gameStore.game, rule, cards.value))
const canConfirm = computed(() => !!source && (!needsPick.value || !!chosenId.value))
const isTreachery = card => definitionOf(card).type === 'treachery'

/** Ce que devient la carte choisie, écrit sous elle. */
const fate = { onTop: 'Sur le paquet', discard: 'Défaussée', minion: 'En jeu', tuck: `Sous ${sourceName}`, victory: 'Pile Victoire' }[rule.pick]

/** « Les 8 cartes du dessus du paquet Rencontre », « Les 3 cartes du paquet Rencontre » s'il en a moins, « La seule carte ». */
const shownText = computed(() => {
  const shown = cards.value.length
  if (shown === 1) return count.value > 1 ? 'La seule carte du paquet Rencontre.' : 'La carte du dessus du paquet Rencontre.'
  const which = shown < count.value ? `Les ${shown} cartes du paquet Rencontre (il n'en a pas plus)` : `Les ${shown} cartes du dessus du paquet Rencontre`
  return `${which}, du dessus (à gauche) vers le dessous.`
})

/** Ce que fait l'effet, selon la carte jouée. */
const instructions = computed(() => {
  const restAnyOrder = "les autres sont remises sur le paquet dans l'ordre de votre choix (◀ vers le dessus, ▶ vers le dessous)"
  const restSameOrder = 'les autres restent sur le paquet dans le même ordre'
  const rest = rule.rest === 'anyOrder' ? restAnyOrder : restSameOrder
  const treacheries = cards.value.filter(isTreachery).length
  const hasMinion = cards.value.some(canPick)
  let text = ''
  if (rule.pick === 'onTop') text = 'Choisissez-en une : le paquet Rencontre est mélangé, puis la carte choisie est posée dessus, face cachée.'
  else if (rule.pick === 'discard') text = `${rule.optional ? 'Vous pouvez en choisir une à défausser' : 'Choisissez celle à défausser'} ; ${rest}.`
  else if (rule.pick === 'tuck') text = `Choisissez celle à glisser sous ${sourceName} : seul son champ de boost reste visible, et X est son nombre d'icônes de boost ; ${restSameOrder}.`
  else if (rule.pick === 'victory') {
    text = "Vous pouvez en ajouter une à la pile Victoire, si elle n'est pas propre au scénario (celles du set du méchant ne se choisissent pas) ; " +
      'remettez les autres sur le paquet ou dessous (« Dessus » / « Dessous »), dans l\'ordre de votre choix (◀ ▶). Les cartes mises dessous y vont dans cet ordre, la dernière tout au fond.'
  } else if (rule.pick === 'minion') {
    text = hasMinion ? 'Choisissez un sbire : il entre en jeu engagé avec vous, puis le paquet Rencontre est mélangé.' : 'Aucun sbire parmi ces cartes : le paquet Rencontre est mélangé.'
    if (hasMinion && rule.readiesPerBoostIcon) text += ' Redressez ensuite 1 personnage que vous contrôlez par icône (étoile et boost) de son champ de boost.'
    if (!hasMinion && rule.withoutPick === 'discardSource') text += ` ${sourceName} est défaussée.`
  } else if (rule.countsTreacheries) {
    const counted = treacheries > 1 ? `${treacheries} traîtrises parmi ces cartes : retirez 1 menace d'une manigance pour chacune` : treacheries ? "1 traîtrise parmi ces cartes : retirez 1 menace d'une manigance" : 'Aucune traîtrise parmi ces cartes'
    text = `${counted}. Elles restent sur le paquet dans le même ordre.`
  }
  if (rule.afterwards === 'discard' && source) text += ` ${sourceName} ${hasVictory(source) ? 'va ensuite dans votre pile Victoire' : 'est ensuite défaussée'}.`
  return text
})

/** Le paquet n'a aucune carte à montrer : X = 0 (Précognition), ou paquet vide. */
const emptyText = computed(() => (rule.count === 'sideSchemesInVictory' && !count.value
  ? 'Aucune manigance annexe dans la pile Victoire : X = 0, il n\'y a aucune carte à regarder.'
  : 'Le paquet Rencontre est vide : remélangez sa défausse pour le reconstituer.'))

/** Clic sur une carte : agrandie dans la colonne de droite ; choisie si elle peut l'être (rendue d'un second clic si l'effet le permet). */
function choose(card) {
  ui.showPreview(card.id, true)
  if (!canPick(card)) return
  if (chosenId.value === card.id) {
    if (!needsPick.value) chosenId.value = null
    return
  }
  chosenId.value = card.id
  bottomIds.value = bottomIds.value.filter(id => id !== card.id)
}

const isBottom = id => bottomIds.value.includes(id)
/** La carte remise voisine dans le même groupe (sur le paquet, ou dessous), un cran vers le dessus (-1) ou le dessous (+1). */
function neighbor(id, step) {
  const group = restIds.value.filter(other => isBottom(other) === isBottom(id))
  return group[group.indexOf(id) + step]
}
/** Échange une carte remise avec sa voisine, vers le dessus (-1) ou le dessous (+1). */
function move(id, step) {
  const other = neighbor(id, step)
  if (other === undefined) return
  const list = [...order.value]
  const [first, second] = [list.indexOf(id), list.indexOf(other)]
  ;[list[first], list[second]] = [list[second], list[first]]
  order.value = list
}
/** « Dessus » / « Dessous » : envoyée sous le paquet, elle va tout au fond ; remise dessus, juste au-dessus des cartes du dessous. */
function toggleBottom(id) {
  const list = order.value.filter(other => other !== id)
  if (isBottom(id)) {
    bottomIds.value = bottomIds.value.filter(other => other !== id)
    const firstBottom = list.findIndex(isBottom)
    list.splice(firstBottom < 0 ? list.length : firstBottom, 0, id)
  } else {
    bottomIds.value = [...bottomIds.value, id]
    list.push(id)
  }
  order.value = list
}
/** La place d'une carte remise dans l'ordre choisi : « Dessus », « 2e »… */
function positionLabel(id) {
  const index = restIds.value.indexOf(id)
  return index ? `${index + 1}e` : 'Dessus'
}

/** « Valider » : la fenêtre se ferme, puis l'effet est fait. */
function confirm() {
  if (!canConfirm.value) return
  const choice = {
    count: chosenCount.value,
    chosenId: chosenId.value,
    top: reorders ? restIds.value.filter(id => !isBottom(id)) : null,
    bottom: rule.rest === 'topOrBottom' ? restIds.value.filter(isBottom) : []
  }
  ui.closeModal()
  gameStore.resolveEncounterTop(source.id, choice)
}
</script>

<template>
  <BaseModal :title="title">
    <div v-if="rule.count === 'chosen'" class="row x-count">
      <span>X ({{ rule.countLabel }}) :</span>
      <button type="button" class="btn" :disabled="chosenCount <= (rule.minCount ?? 1)" aria-label="X moins 1" @click="chosenCount--">−</button>
      <strong aria-live="polite">{{ chosenCount }}</strong>
      <button type="button" class="btn" :disabled="cards.length < chosenCount" aria-label="X plus 1" @click="chosenCount++">+</button>
    </div>
    <p v-else-if="rule.count === 'sideSchemesInVictory' && count">X = {{ count }} ({{ count > 1 ? 'manigances annexes' : 'manigance annexe' }} dans la pile Victoire).</p>
    <template v-if="cards.length">
      <p>{{ shownText }} {{ instructions }}</p>
      <p v-if="picks" class="note">Cliquez sur une carte pour la choisir.</p>
      <!-- toutes debout (main.css), la carte choisie cerclée ; sous chacune, ce qu'elle devient ou les boutons qui la placent -->
      <div class="grid-cards upright">
        <div v-for="card in shownCards" :key="card.id" class="slot" :class="{ unpickable: picks && !canPick(card) }">
          <GameCard
            :card="card"
            :show-face="true"
            inert
            :class="{ chosen: card.id === chosenId }"
            :aria-pressed="picks && canPick(card) ? card.id === chosenId : undefined"
            @click="choose(card)"
            @mouseenter="ui.showPreview(card.id, true)"
          />
          <span v-if="card.id === chosenId" class="fate">{{ fate }}</span>
          <span v-else-if="rule.countsTreacheries && isTreachery(card)" class="fate">Traîtrise</span>
          <div v-else-if="reorders" class="tools">
            <button type="button" class="btn" :disabled="neighbor(card.id, -1) === undefined" :aria-label="`« ${cardName(card)} » : un cran vers le dessus`" @click="move(card.id, -1)">◀</button>
            <button v-if="rule.rest === 'topOrBottom'" type="button" class="btn" :aria-pressed="isBottom(card.id)" @click="toggleBottom(card.id)">{{ isBottom(card.id) ? 'Dessous' : 'Dessus' }}</button>
            <span v-else class="pos">{{ positionLabel(card.id) }}</span>
            <button type="button" class="btn" :disabled="neighbor(card.id, 1) === undefined" :aria-label="`« ${cardName(card)} » : un cran vers le dessous`" @click="move(card.id, 1)">▶</button>
          </div>
        </div>
      </div>
    </template>
    <p v-else>{{ emptyText }} {{ rule.afterwards === 'discard' || rule.withoutPick === 'discardSource' ? `Valider : ${sourceName} ${source && hasVictory(source) ? 'va dans votre pile Victoire' : 'est défaussée'}.` : '' }}</p>
    <template #actions>
      <button type="button" class="modal-btn" @click="ui.closeModal()">Annuler</button>
      <button type="button" class="modal-btn primary" :disabled="!canConfirm" @click="confirm">Valider</button>
    </template>
  </BaseModal>
</template>

<style scoped>
.slot { display: grid; justify-items: center; align-content: start; gap: 6px; }
.slot.unpickable :deep(.card) { opacity: .45; cursor: default; }
.tools { display: flex; gap: 4px; align-items: center; }
.tools .btn { padding: 4px 7px; font-size: 12px; min-width: 28px; }
.pos, .fate { font: 500 12px/1.2 var(--font-text); text-transform: uppercase; padding: 5px 0; }
.pos { color: var(--muted); min-width: 4.5em; text-align: center; }
.fate { color: rgb(var(--electric)); }
.x-count { margin-bottom: 4px; color: var(--muted); }
.x-count .btn { padding: 4px 10px; }
.x-count strong { min-width: 2ch; text-align: center; color: var(--fg); }
@media (pointer: coarse) {
  .tools .btn, .x-count .btn { min-width: 40px; min-height: 40px; }
}
</style>
