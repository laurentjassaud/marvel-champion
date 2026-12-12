<script setup>
// Le volet Compte de « Mon compte » (AccountModal) : en tête, si ce navigateur garde des parties jouées sans compte,
// la question de les ajouter au compte (LocalGamesOffer) ; le nom affiché, le mot de passe (l'actuel, puis le
// nouveau ; les autres appareils sont déconnectés), la déconnexion de ce navigateur, et la suppression du compte, avec
// le mot de passe : le compte, ses decks, ses parties et ses campagnes sont effacés du serveur (les decks restent dans
// ce navigateur). Chaque formulaire a ses messages ; les erreurs sont celles du serveur (api/account.js).
import { ref, reactive, useId } from 'vue'
import LocalGamesOffer from './LocalGamesOffer.vue'
import { useAccountStore } from '../../../stores/account.js'

const accountStore = useAccountStore()
const uid = useId()

/** Un formulaire : ses champs, ses erreurs par champ, son message (réussite ou échec), et son envoi en cours. */
function formState(fields) {
  return reactive({ values: { ...fields }, errors: {}, message: '', failed: false, busy: false })
}
const nameForm = formState({ name: accountStore.account?.name ?? '' })
const passwordForm = formState({ current: '', password: '' })
const deleteForm = formState({ password: '' })
const confirmDelete = ref(false)

/** Envoie un formulaire : `action` fait l'appel ; réussi, `success` est son message. */
async function send(form, action, success) {
  if (form.busy) return
  form.busy = true
  form.errors = {}
  form.message = ''
  try {
    await action()
    form.failed = false
    form.message = success
  } catch (error) {
    form.failed = true
    form.errors = error.fields ?? {}
    form.message = error.message
  } finally {
    form.busy = false
  }
}

const saveName = () => send(nameForm, () => accountStore.updateName(nameForm.values.name.trim()), 'Nom enregistré.')
const savePassword = () => send(passwordForm, async () => {
  await accountStore.changePassword(passwordForm.values.current, passwordForm.values.password)
  passwordForm.values.current = ''
  passwordForm.values.password = ''
}, 'Mot de passe changé. Vos autres appareils ont été déconnectés.')
function removeAccount() {
  if (!confirmDelete.value) {
    confirmDelete.value = true
    return
  }
  send(deleteForm, () => accountStore.deleteAccount(deleteForm.values.password), '')
}
</script>

<template>
  <div class="settings">
    <!-- les parties jouées sans compte dans ce navigateur, s'il en garde : les ajouter au compte -->
    <LocalGamesOffer class="form" always>
      <template #heading><h3 class="section">Parties de ce navigateur</h3></template>
    </LocalGamesOffer>

    <form class="form" novalidate @submit.prevent="saveName">
      <h3 class="section">Nom affiché</h3>
      <div class="form-field">
        <label :for="`${uid}-name`" class="form-label sr-only">Nom affiché</label>
        <input :id="`${uid}-name`" v-model="nameForm.values.name" class="form-input" type="text" autocomplete="nickname" maxlength="40"
          :aria-invalid="nameForm.errors.name ? 'true' : undefined">
        <p v-if="nameForm.errors.name" class="form-error">{{ nameForm.errors.name }}</p>
      </div>
      <p v-if="nameForm.message && !nameForm.errors.name" :class="nameForm.failed ? 'form-alert' : 'form-success'" role="status">{{ nameForm.message }}</p>
      <div class="form-actions"><button type="submit" class="modal-btn primary" :disabled="nameForm.busy">Enregistrer le nom</button></div>
    </form>

    <form class="form" novalidate @submit.prevent="savePassword">
      <!-- l'adresse, invisible, pour que le gestionnaire de mots de passe range le nouveau au bon compte -->
      <input class="form-trap" type="text" :value="accountStore.account?.email" autocomplete="username" readonly tabindex="-1" aria-hidden="true">
      <div class="form-field">
        <label :for="`${uid}-current`" class="form-label">Mot de passe actuel</label>
        <input :id="`${uid}-current`" v-model="passwordForm.values.current" class="form-input" type="password" autocomplete="current-password" maxlength="200"
          :aria-invalid="passwordForm.errors.current ? 'true' : undefined">
        <p v-if="passwordForm.errors.current" class="form-error">{{ passwordForm.errors.current }}</p>
      </div>
      <div class="form-field">
        <label :for="`${uid}-password`" class="form-label">Nouveau mot de passe</label>
        <input :id="`${uid}-password`" v-model="passwordForm.values.password" class="form-input" type="password" autocomplete="new-password" maxlength="200"
          :aria-invalid="passwordForm.errors.password ? 'true' : undefined">
        <p v-if="passwordForm.errors.password" class="form-error">{{ passwordForm.errors.password }}</p>
        <p v-else class="note">Au moins 10 caractères.</p>
      </div>
      <p v-if="passwordForm.message" :class="passwordForm.failed ? 'form-alert' : 'form-success'" role="status">{{ passwordForm.message }}</p>
      <div class="form-actions"><button type="submit" class="modal-btn primary" :disabled="passwordForm.busy">Changer le mot de passe</button></div>
    </form>

    <div class="form">
      <h3 class="section">Session</h3>
      <p class="note">Vos decks restent dans ce navigateur après la déconnexion.</p>
      <div class="form-actions"><button type="button" class="modal-btn" @click="accountStore.logout()">Se déconnecter</button></div>
    </div>

    <form class="form danger" novalidate @submit.prevent="removeAccount">
      <h3 class="section">Supprimer le compte</h3>
      <p class="note">Votre compte, vos decks, vos parties et vos campagnes sont effacés du serveur, sans retour possible. Les decks
        restent dans ce navigateur.</p>
      <div v-if="confirmDelete" class="form-field">
        <label :for="`${uid}-delete`" class="form-label">Votre mot de passe, pour confirmer</label>
        <input :id="`${uid}-delete`" v-model="deleteForm.values.password" class="form-input" type="password" autocomplete="current-password" maxlength="200"
          :aria-invalid="deleteForm.errors.password ? 'true' : undefined">
        <p v-if="deleteForm.errors.password" class="form-error">{{ deleteForm.errors.password }}</p>
      </div>
      <p v-if="deleteForm.message && !deleteForm.errors.password" class="form-alert" role="alert">{{ deleteForm.message }}</p>
      <div class="form-actions">
        <button type="submit" class="modal-btn delete" :disabled="deleteForm.busy">{{ confirmDelete ? 'Supprimer définitivement' : 'Supprimer mon compte' }}</button>
        <button v-if="confirmDelete" type="button" class="link-btn" @click="confirmDelete = false">Garder mon compte</button>
      </div>
    </form>
  </div>
</template>

<style scoped>
.settings { display: grid; gap: 26px; }
.section {
  margin: 0; font: italic 700 18px/1.1 var(--font-display); letter-spacing: -.01em; text-transform: uppercase; color: var(--label);
}
.form .note { margin: 0; }
.modal-btn.delete { color: var(--danger); }
</style>
