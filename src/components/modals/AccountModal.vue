<script setup>
// La fenêtre « Mon compte » de l'espace connecté (stores/account.js, server/README.md partie 9). Déconnecté : se
// connecter, créer un compte, mot de passe oublié (AccountAuth). Connecté : le compte (AccountSettings : nom
// affiché, mot de passe, déconnexion, suppression) ; les statistiques ont leur page (StatsModal, « Statistiques » du
// menu de l'accueil). Ouverte par l'onglet du compte dans la barre de l'accueil, et par « Se connecter » de la page
// « Statistiques » (view 'stats') : la connexion le dit (STATS_INTRO), puis, une fois connecté, ramène à cette page,
// qui montre alors les parties du compte. Les campagnes n'en font pas partie : elles se jouent sans compte
// (CampaignsModal). Elle se passe de la carte agrandie et se centre sur tout l'écran.
import { computed, watch } from 'vue'
import BaseModal from './BaseModal.vue'
import AccountAuth from './account/AccountAuth.vue'
import AccountSettings from './account/AccountSettings.vue'
import { useAccountStore } from '../../stores/account.js'
import { useUiStore } from '../../stores/ui.js'

const accountStore = useAccountStore()
const ui = useUiStore()

const title = computed(() => (accountStore.account ? 'Mon compte' : 'Espace joueur'))
/** Ouverte par « Se connecter » de la page « Statistiques » (StatsModal). */
const fromStats = ui.modal?.view === 'stats'
const STATS_INTRO = 'Connectez-vous, ou créez un compte : chaque partie finie y sera comptée, et vos statistiques vous suivront sur tous vos appareils.'
// connecté depuis là : retour à la page « Statistiques »
watch(() => accountStore.account, account => { if (account && fromStats) ui.openModal('stats') })
</script>

<template>
  <BaseModal :title="title" without-zoom>
    <AccountAuth v-if="!accountStore.account" :login-intro="fromStats ? STATS_INTRO : null" />
    <template v-else>
      <p class="who">Connecté : <strong>{{ accountStore.account.name }}</strong> <span class="note">· {{ accountStore.account.email }}</span></p>
      <AccountSettings />
    </template>
    <template #actions>
      <span class="sp" />
      <button type="button" class="modal-btn" @click="ui.closeModal()">Fermer</button>
    </template>
  </BaseModal>
</template>

<style scoped>
.who { margin: 0 0 18px; }
</style>
