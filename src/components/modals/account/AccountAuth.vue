<script setup>
// Les formulaires de « Mon compte » hors connexion (AccountModal) : se connecter, créer un compte, mot de passe
// oublié, puis le message « un e-mail vient de partir ». Les erreurs sont celles du serveur (api/account.js), par
// champ et en tête ; une adresse pas encore confirmée propose de renvoyer le lien. La création de compte a le champ
// piège invisible et le délai minimal de « Rester informé » (anti-robots), et demande l'accord du joueur. Le texte
// d'en-tête de la connexion peut être remplacé (loginIntro : celui de « Se connecter » de la page « Tableau de chasse »).
import { ref, reactive, computed, nextTick, onMounted, useId } from 'vue'
import { useAccountStore } from '../../../stores/account.js'

const props = defineProps({
  /** Le texte d'en-tête de la connexion, à la place du texte habituel (« Tableau de chasse » sans connexion). */
  loginIntro: { type: String, default: null }
})
const accountStore = useAccountStore()
const uid = useId()
const ids = { name: `${uid}-name`, email: `${uid}-email`, password: `${uid}-password`, consent: `${uid}-consent`, website: `${uid}-website` }
const FIELDS = ['name', 'email', 'password', 'consent']

/** 'login', 'register', 'forgot', ou 'sent' (le message après un envoi). */
const view = ref('login')
const form = reactive({ name: '', email: '', password: '', consent: false, website: '' })
const errors = reactive({ name: '', email: '', password: '', consent: '' })
const alert = ref('')
const sentMessage = ref('')
const busy = ref(false)
/** La connexion a été refusée : l'adresse n'est pas encore confirmée (le lien peut repartir). */
const unverified = ref(false)
let shownAt = 0

const INTROS = {
  login: 'Connectez-vous pour garder vos decks sur votre compte, et suivre votre tableau de chasse.',
  register: 'Votre compte garde vos decks (sur tous vos appareils) et le résultat de vos parties, pour votre tableau de chasse.',
  forgot: 'Indiquez l’adresse de votre compte : un lien pour choisir un nouveau mot de passe vous sera envoyé.'
}
const SUBMITS = { login: 'Se connecter', register: 'Créer mon compte', forgot: 'Envoyer le lien' }
const submitLabel = computed(() => (busy.value ? 'Envoi en cours…' : SUBMITS[view.value]))

function setErrors(fields = {}) {
  for (const key of FIELDS) errors[key] = fields[key] || ''
}
function focusFirst() {
  nextTick(() => {
    const first = FIELDS.find(key => errors[key]) ?? (view.value === 'register' ? 'name' : 'email')
    document.getElementById(ids[first])?.focus()
  })
}
/** Passe à un autre formulaire : messages effacés, l'adresse gardée. */
function show(next) {
  view.value = next
  alert.value = ''
  unverified.value = false
  setErrors()
  shownAt = performance.now()
  if (next !== 'sent') focusFirst()
}
onMounted(() => {
  shownAt = performance.now()
  focusFirst()
})

async function submit() {
  if (busy.value) return
  busy.value = true
  alert.value = ''
  unverified.value = false
  setErrors()
  const email = form.email.trim()
  try {
    if (view.value === 'login') {
      await accountStore.login(email, form.password)
      form.password = ''
    } else if (view.value === 'register') {
      const { verification } = await accountStore.register({
        name: form.name.trim(), email, password: form.password, consent: form.consent, website: form.website,
        elapsedMs: Math.round(performance.now() - shownAt)
      })
      form.password = ''
      sentMessage.value = verification
        ? `Un e-mail vient de partir à ${email} : ouvrez son lien pour confirmer votre adresse, puis connectez-vous ici.`
        : 'Votre compte est créé : connectez-vous.'
      show('sent')
    } else {
      await accountStore.forgotPassword(email)
      sentMessage.value = `Si un compte existe à l’adresse ${email}, un e-mail vient de partir avec un lien pour choisir un nouveau mot de passe (valable une heure).`
      show('sent')
    }
  } catch (error) {
    setErrors(error.fields)
    alert.value = error.message
    unverified.value = error.kind === 'unverified'
    focusFirst()
  } finally {
    busy.value = false
  }
}

async function resend() {
  if (busy.value) return
  busy.value = true
  const email = form.email.trim()
  try {
    await accountStore.resendVerification(email)
    sentMessage.value = `Un nouveau lien de confirmation vient de partir à ${email}. Le précédent ne vaut plus rien.`
    show('sent')
  } catch (error) {
    alert.value = error.message
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="auth">
    <form v-if="view !== 'sent'" class="form" novalidate :aria-busy="busy" @submit.prevent="submit">
      <p class="intro">{{ view === 'login' && props.loginIntro ? props.loginIntro : INTROS[view] }}</p>
      <div v-if="view === 'register'" class="form-field">
        <label :for="ids.name" class="form-label">Nom affiché</label>
        <input :id="ids.name" v-model="form.name" class="form-input" type="text" autocomplete="nickname" maxlength="40" required
          :aria-invalid="errors.name ? 'true' : undefined" :aria-describedby="errors.name ? `${ids.name}-error` : undefined">
        <p v-if="errors.name" :id="`${ids.name}-error`" class="form-error">{{ errors.name }}</p>
      </div>
      <div class="form-field">
        <label :for="ids.email" class="form-label">Adresse e-mail</label>
        <input :id="ids.email" v-model="form.email" class="form-input" type="email" autocomplete="email" maxlength="254" required
          :aria-invalid="errors.email ? 'true' : undefined" :aria-describedby="errors.email ? `${ids.email}-error` : undefined">
        <p v-if="errors.email" :id="`${ids.email}-error`" class="form-error">{{ errors.email }}</p>
      </div>
      <div v-if="view !== 'forgot'" class="form-field">
        <label :for="ids.password" class="form-label">Mot de passe</label>
        <input :id="ids.password" v-model="form.password" class="form-input" type="password" maxlength="200" required
          :autocomplete="view === 'register' ? 'new-password' : 'current-password'"
          :aria-invalid="errors.password ? 'true' : undefined" :aria-describedby="`${ids.password}-hint`">
        <p v-if="errors.password" class="form-error">{{ errors.password }}</p>
        <p v-else-if="view === 'register'" :id="`${ids.password}-hint`" class="note">Au moins 10 caractères ; une phrase se retient mieux.</p>
      </div>
      <div v-if="view === 'register'" class="form-check">
        <input :id="ids.consent" v-model="form.consent" class="checkbox" type="checkbox" required
          :aria-invalid="errors.consent ? 'true' : undefined">
        <label :for="ids.consent" class="check-label">J’accepte que mon adresse, mon nom, mes decks et le résultat de mes parties
          soient enregistrés pour mon compte. Je peux le supprimer à tout moment (Mon compte).</label>
        <p v-if="errors.consent" class="form-error check-error">{{ errors.consent }}</p>
      </div>
      <!-- le champ piège : invisible, un humain le laisse vide -->
      <div v-if="view === 'register'" class="form-trap" aria-hidden="true">
        <label :for="ids.website">Site web</label>
        <input :id="ids.website" v-model="form.website" type="text" tabindex="-1" autocomplete="off">
      </div>
      <p v-if="alert" class="form-alert" role="alert">{{ alert }}</p>
      <p v-if="unverified"><button type="button" class="link-btn" @click="resend">Renvoyer le lien de confirmation</button></p>
      <div class="form-actions">
        <button type="submit" class="modal-btn primary" :disabled="busy">{{ submitLabel }}</button>
        <template v-if="view === 'login'">
          <button type="button" class="link-btn" @click="show('register')">Créer un compte</button>
          <button type="button" class="link-btn" @click="show('forgot')">Mot de passe oublié ?</button>
        </template>
        <button v-else type="button" class="link-btn" @click="show('login')">{{ view === 'register' ? 'J’ai déjà un compte' : 'Retour à la connexion' }}</button>
      </div>
      <p class="sr-only" role="status">{{ busy ? 'Envoi en cours' : '' }}</p>
    </form>
    <div v-else class="form">
      <p class="form-success" role="status">{{ sentMessage }}</p>
      <div class="form-actions">
        <button type="button" class="modal-btn primary" @click="show('login')">Se connecter</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.intro { margin: 0; line-height: 1.5; }
.check-error { grid-column: 2; }
</style>
