<script setup>
// La question posée au joueur connecté quand ce navigateur garde des parties jouées sans compte
// (stores/finishedGames.js) : « Les ajouter à votre compte ? ». Oui : elles y partent (addToAccount) et comptent dans
// son tableau de chasse ; un message le confirme. Non : elles restent ici, et la page « Tableau de chasse » ne le lui
// demande plus. Posée sur cette page (StatsModal, au-dessus des héros), si le compte ne l'a pas déjà refusée, et dans
// « Mon compte » (AccountSettings, `always`) tant qu'il reste des parties ici : c'est là qu'on change d'avis.
// Le bouton appuyé disparaît avec la question : le focus va au message qui la remplace. Le titre vient du parent
// (slot heading) ; l'habillage aussi (la classe posée sur le composant).
import { ref, computed, nextTick } from 'vue'
import { useAccountStore } from '../../../stores/account.js'
import { useFinishedGamesStore } from '../../../stores/finishedGames.js'

const props = defineProps({
  /** Posée même si le compte a choisi de laisser les parties ici (« Mon compte »). */
  always: { type: Boolean, default: false }
})

const accountStore = useAccountStore()
const finishedGames = useFinishedGamesStore()

const busy = ref(false)
const error = ref('')
/** Le message qui remplace la question, une fois répondue ; '' avant. */
const answer = ref('')
const answerElement = ref(null)

const accountId = computed(() => accountStore.account?.id)
const count = computed(() => finishedGames.games.length)
const kept = computed(() => finishedGames.isKeptFor(accountId.value))
const shown = computed(() => !!accountStore.account && (!!answer.value || (count.value > 0 && (props.always || !kept.value))))

const one = computed(() => count.value === 1)
/** Le constat, puis la question (le parent peut la mettre à la ligne : .ask). */
const fact = computed(() => `Ce navigateur garde ${count.value} ${one.value ? 'partie jouée' : 'parties jouées'} sans compte.`)
const ask = computed(() => (one.value ? 'L’ajouter à votre compte ?' : 'Les ajouter à votre compte ?'))

async function answered(message) {
  answer.value = message
  await nextTick()
  answerElement.value?.focus({ preventScroll: true })
}

async function add() {
  if (busy.value) return
  const single = one.value
  busy.value = true
  error.value = ''
  try {
    await finishedGames.addToAccount()
    await answered(single
      ? 'La partie de ce navigateur est maintenant sur votre compte.'
      : 'Les parties de ce navigateur sont maintenant sur votre compte.')
  } catch (failure) {
    error.value = failure.message
  } finally {
    busy.value = false
  }
}
function keep() {
  finishedGames.keepFor(accountId.value)
  answered(`${one.value ? 'Elle reste' : 'Elles restent'} dans ce navigateur : vous pourrez ${one.value ? 'l’ajouter' : 'les ajouter'} plus tard, depuis « Mon compte ».`)
}
</script>

<template>
  <div v-if="shown" class="games-offer">
    <slot name="heading" />
    <p v-if="answer" ref="answerElement" class="form-success" role="status" tabindex="-1">{{ answer }}</p>
    <template v-else>
      <p class="question">{{ fact }} <span class="ask">{{ ask }}</span></p>
      <p v-if="error" class="form-alert" role="alert">{{ error }}</p>
      <div class="form-actions">
        <button type="button" class="modal-btn primary" :disabled="busy" @click="add">
          {{ busy ? 'Ajout…' : one ? 'L’ajouter à mon compte' : 'Les ajouter à mon compte' }}</button>
        <button v-if="!kept" type="button" class="modal-btn" :disabled="busy" @click="keep">
          {{ one ? 'Non, la laisser ici' : 'Non, les laisser ici' }}</button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.games-offer [tabindex='-1']:focus { outline: none; }
</style>
