<script setup>
// La fenêtre du mulligan, première décision de la partie : elle s'ouvre d'elle-même une fois les cartes
// distribuées (App.vue) et attend une réponse (ui.modal.required : ni le fond ni Échap ne la ferment). Si le paquet
// a une carte au mot-clé Départ (Innate Reflexes), elle demande d'abord si elle rejoint la main de départ (elle y
// compte, et le mulligan peut la défausser), puis passe au mulligan avec la nouvelle main. On clique
// les cartes de la main de départ à défausser, puis on repioche ; ou on garde sa main. La carte que la mise en
// place de l'identité ajoute ensuite à la main (Bouclier de Captain America) ou met en jeu est annoncée. Quand
// cette mise en place laisse le choix (T'Challa : une de ses améliorations Black Panther, en main ; Cable : une
// de ses manigances annexes de joueur, mise en jeu ; Tornade : un soutien de son deck Climat, mis en jeu), la fenêtre passe à ce choix, puis se ferme ; la carte prise
// s'allume un instant, dans la main ou sur la table (ui.flashCard).
import { ref, computed } from 'vue'
import BaseModal from './BaseModal.vue'
import GameCard from '../GameCard.vue'
import { handSize, identitySetupOf, startingCardsOf, cardName, ofName, listInFrench } from '../../game/engine.js'
import { useGameStore } from '../../stores/game.js'
import { useUiStore } from '../../stores/ui.js'

const gameStore = useGameStore()
const ui = useUiStore()
const handCards = computed(() => gameStore.cardsIn('hand'))
const targetHandSize = computed(() => handSize(gameStore.game))
/** « de Spider-Man », « d'Iron Man » : le héros de la partie, après « Votre main de départ ». */
const ofHero = computed(() => (gameStore.matchup?.hero ? ofName(gameStore.matchup.hero) : ''))
/**
 * La mise en place de l'identité qui ajoute une carte à la main, ou la met en jeu : {alterEgoName, label,
 * candidates, fromDiscard, intoPlay}, ou null.
 */
const identitySetup = computed(() => identitySetupOf(gameStore.game))
/** « de Steve Rogers », « d'Anna Marie » : l'alter ego qui fait cette mise en place. */
const ofAlterEgo = computed(() => (identitySetup.value?.alterEgoName ? ` ${ofName(identitySetup.value.alterEgoName)}` : ''))
/** Où elle cherche : « de votre paquet », « de votre paquet ou de votre défausse », « du deck Climat » (Tornade). */
const searchedPiles = computed(() => identitySetup.value?.fromText ?? 'de votre paquet')
/** Ce qui suit le choix : « la carte choisie entre en jeu, puis le paquet est mélangé » (pas de mélange pour Tornade). */
const choiceOutcome = computed(() => {
  const outcome = identitySetup.value?.intoPlay ? 'entre en jeu' : 'rejoint votre main'
  return `la carte choisie ${outcome}${identitySetup.value?.shufflesDeck ? ', puis le paquet est mélangé' : ''}`
})
/** Ce que la mise en place fera après le mulligan : « Ensuite, mise en place de Steve Rogers : … », ou ''. */
const setupCardNote = computed(() => {
  const candidates = identitySetup.value?.candidates ?? []
  if (!candidates.length) return ''
  const intoPlay = identitySetup.value.intoPlay
  const outcome = intoPlay ? 'entrera en jeu' : 'rejoindra votre main'
  const what = candidates.length > 1
    ? `vous choisirez ${identitySetup.value.label} ${searchedPiles.value}, qui ${outcome}`
    : `« ${cardName(candidates[0])} » ${outcome}`
  return `Ensuite, mise en place${ofAlterEgo.value} : ${what}${intoPlay ? '' : ', en plus de ces cartes'}.`
})
/**
 * Étape de la fenêtre : 'starting' d'abord si des cartes au mot-clé Départ attendent la réponse du joueur,
 * 'mulligan', puis 'setupChoice' si la mise en place de l'identité laisse le choix.
 */
const step = computed(() => {
  if (gameStore.startingCardChoice) return 'starting'
  return gameStore.identitySetupChoice ? 'setupChoice' : 'mulligan'
})

/** Les cartes au mot-clé Départ du paquet, proposées pour la main de départ. */
const startingCards = computed(() => (gameStore.startingCardChoice ? startingCardsOf(gameStore.game) : []))
/** Celles que le joueur écarte d'un clic (toutes sont proposées d'abord). */
const leftOutStartingIds = ref([])
const pickedStartingCards = computed(() => startingCards.value.filter(card => !leftOutStartingIds.value.includes(card.id)))
const toggleStartingCard = cardId => {
  leftOutStartingIds.value = leftOutStartingIds.value.includes(cardId)
    ? leftOutStartingIds.value.filter(leftOutId => leftOutId !== cardId)
    : [...leftOutStartingIds.value, cardId]
}
/** « « Innate Reflexes » a », « « Innate Aggression » et « Innate Perception » ont » : en tête de la question. */
const startingNames = computed(() => {
  const cards = startingCards.value
  return `${listInFrench(cards.map(card => `« ${cardName(card)} »`))} ${cards.length > 1 ? 'ont' : 'a'}`
})
/** Ajoute à la main de départ les cartes Départ retenues ([] : aucune), puis la fenêtre passe au mulligan. */
const answerStarting = cards => gameStore.chooseStartingCards(cards.map(card => card.id))

/** Identifiants des cartes choisies pour être défaussées. */
const selectedCardIds = ref([])
/** La carte choisie pour la mise en place de l'identité. */
const chosenCardId = ref(null)

const toggleCard = cardId => {
  selectedCardIds.value = selectedCardIds.value.includes(cardId)
    ? selectedCardIds.value.filter(selectedId => selectedId !== cardId)
    : [...selectedCardIds.value, cardId]
}
const confirmLabel = computed(() => {
  if (step.value === 'starting') {
    const picked = pickedStartingCards.value
    if (!picked.length) return 'Choisissez une carte'
    return picked.length > 1 ? `Mettre ${picked.length} cartes en main` : `Mettre « ${cardName(picked[0])} » en main`
  }
  if (step.value === 'setupChoice') {
    const chosen = gameStore.cardById(chosenCardId.value)
    if (!chosen) return 'Choisissez une carte'
    return `${identitySetup.value?.intoPlay ? 'Mettre en jeu' : 'Prendre'} « ${cardName(chosen)} »`
  }
  const count = selectedCardIds.value.length
  return count ? `Défausser ${count} carte${count > 1 ? 's' : ''} et repiocher` : 'Garder cette main'
})
// après le mulligan, la fenêtre reste ouverte si la mise en place de l'identité attend un choix ; après la question
// du mot-clé Départ, elle passe au mulligan
function confirm() {
  if (step.value === 'starting') {
    if (pickedStartingCards.value.length) answerStarting(pickedStartingCards.value)
    return
  }
  if (step.value === 'setupChoice') {
    if (!chosenCardId.value) return
    gameStore.chooseIdentitySetupCard(chosenCardId.value)
  } else gameStore.mulligan(selectedCardIds.value)
  if (!gameStore.identitySetupChoice) ui.closeModal()
}
</script>

<template>
  <BaseModal :title="{ mulligan: 'Mulligan', starting: 'Main de départ' }[step] ?? `Mise en place${ofAlterEgo}`" class="mulligan-modal">
    <!-- mot-clé Départ : les cartes du paquet qui peuvent rejoindre la main de départ, toutes proposées ; un clic en écarte une -->
    <template v-if="step === 'starting'">
      <p v-if="startingCards.length > 1">{{ startingNames }} le mot-clé Départ : vous pouvez les ajouter à votre main de départ {{ ofHero }}, dont elles seront les premières cartes. Elles comptent dans votre taille de main : autant de cartes piochées retournent dans le paquet, qui est mélangé. Vous pourrez les défausser au mulligan.</p>
      <p v-else>{{ startingNames }} le mot-clé Départ : vous pouvez l'ajouter à votre main de départ {{ ofHero }}, dont elle sera la première carte. Elle compte dans votre taille de main : une carte piochée retourne dans le paquet, qui est mélangé. Vous pourrez la défausser au mulligan.</p>
      <p v-if="startingCards.length > 1" class="note">Cliquez sur une carte pour la retirer, ou la reprendre.</p>
      <div class="grid-cards">
        <GameCard
          v-for="card in startingCards"
          :key="card.id"
          :card="card"
          :show-face="true"
          inert
          :class="{ chosen: !leftOutStartingIds.includes(card.id) }"
          :aria-pressed="!leftOutStartingIds.includes(card.id)"
          @click="startingCards.length > 1 && toggleStartingCard(card.id)"
          @mouseenter="ui.showPreview(card.id, true)"
        />
      </div>
    </template>
    <template v-else-if="step === 'mulligan'">
      <p>Votre main de départ {{ ofHero }} : défaussez autant de cartes que vous voulez, puis repiochez jusqu'à votre taille de main ({{ targetHandSize }}). Les cartes défaussées vont dans votre défausse, elles ne retournent pas dans le paquet. Une seule fois par partie.</p>
      <p v-if="setupCardNote">{{ setupCardNote }}</p>
      <p class="note">Cliquez sur les cartes à défausser.</p>
      <div class="grid-cards">
        <GameCard
          v-for="card in handCards"
          :key="card.id"
          :card="card"
          :show-face="true"
          inert
          :class="{ pick: selectedCardIds.includes(card.id) }"
          :aria-pressed="selectedCardIds.includes(card.id)"
          @click="toggleCard(card.id)"
          @mouseenter="ui.showPreview(card.id)"
        />
        <p v-if="!handCards.length">Main vide.</p>
      </div>
    </template>
    <template v-else>
      <p>Choisissez {{ identitySetup?.label }} {{ searchedPiles }} : {{ choiceOutcome }}.</p>
      <p class="note">Cliquez sur la carte {{ identitySetup?.intoPlay ? 'à mettre en jeu' : 'à prendre' }}.</p>
      <div class="grid-cards">
        <GameCard
          v-for="card in identitySetup?.candidates ?? []"
          :key="card.id"
          :card="card"
          :show-face="true"
          inert
          :class="{ chosen: chosenCardId === card.id }"
          :aria-pressed="chosenCardId === card.id"
          @click="chosenCardId = card.id"
          @mouseenter="ui.showPreview(card.id, true)"
        />
      </div>
    </template>
    <template #actions>
      <template v-if="step === 'starting'">
        <button type="button" class="modal-btn" @click="answerStarting([])">{{ startingCards.length > 1 ? 'Les laisser' : 'La laisser' }} dans le paquet</button>
        <span class="sp" />
      </template>
      <button type="button" class="modal-btn primary"
        :disabled="(step === 'setupChoice' && !chosenCardId) || (step === 'starting' && !pickedStartingCards.length)" @click="confirm">
        {{ confirmLabel }}
      </button>
    </template>
  </BaseModal>
</template>

<style scoped>
/* le texte et les cartes, centrés dans la fenêtre : chaque paragraphe (68 caractères au plus, main.css) au milieu,
   ses lignes centrées ; les cartes aussi, rangée par rangée quand elles passent à la ligne */
.mulligan-modal :deep(.box-body) { justify-items: center; text-align: center; }
.grid-cards { justify-content: center; }
</style>
