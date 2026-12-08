<script setup>
// La fenêtre « Mon compte » de l'espace connecté (stores/account.js, server/README.md partie 9). Déconnecté : se
// connecter, créer un compte, mot de passe oublié (AccountAuth). Connecté : deux onglets, Statistiques
// (AccountStats) et Compte (AccountSettings) ; ui.modal.view choisit l'onglet. Ouverte par « Mon compte » dans la
// barre de l'accueil, et par « Se connecter » de la page « Statistiques » (StatsModal, view 'stats') : la connexion
// le dit (STATS_INTRO), puis les statistiques du compte s'affichent une fois connecté. Les campagnes n'en font pas partie : elles se jouent sans compte (CampaignsModal). Elle se
// passe de la carte agrandie et se centre sur tout l'écran.
import { ref, computed } from 'vue'
import BaseModal from './BaseModal.vue'
import AccountAuth from './account/AccountAuth.vue'
import AccountStats from './account/AccountStats.vue'
import AccountSettings from './account/AccountSettings.vue'
import { useAccountStore } from '../../stores/account.js'
import { useUiStore } from '../../stores/ui.js'

const accountStore = useAccountStore()
const ui = useUiStore()

const TABS = [
  { id: 'stats', label: 'Statistiques' },
  { id: 'settings', label: 'Compte' }
]
const tab = ref(TABS.some(candidate => candidate.id === ui.modal?.view) ? ui.modal.view : 'stats')
const title = computed(() => (accountStore.account ? 'Mon compte' : 'Espace joueur'))
/** La connexion demandée par la page « Statistiques » (StatsModal). */
const STATS_INTRO = 'Connectez-vous, ou créez un compte : chaque partie finie y sera comptée, et vos statistiques vous suivront sur tous vos appareils.'

/** Les onglets au clavier (rôle tablist) : les flèches passent à l'onglet voisin. */
function onTabKey(event) {
  const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
  if (!step) return
  event.preventDefault()
  const index = (TABS.findIndex(candidate => candidate.id === tab.value) + step + TABS.length) % TABS.length
  tab.value = TABS[index].id
  document.getElementById(`account-tab-${tab.value}`)?.focus()
}
</script>

<template>
  <BaseModal :title="title" without-zoom>
    <AccountAuth v-if="!accountStore.account" :login-intro="ui.modal?.view === 'stats' ? STATS_INTRO : null" />
    <template v-else>
      <p class="who">Connecté : <strong>{{ accountStore.account.name }}</strong> <span class="note">· {{ accountStore.account.email }}</span></p>
      <div class="account-tabs" role="tablist" aria-label="Mon compte" @keydown="onTabKey">
        <button v-for="item in TABS" :id="`account-tab-${item.id}`" :key="item.id" type="button" role="tab" class="account-tab"
          :class="{ active: tab === item.id }" :aria-selected="tab === item.id" aria-controls="account-panel"
          :tabindex="tab === item.id ? 0 : -1" @click="tab = item.id">{{ item.label }}</button>
      </div>
      <section id="account-panel" class="account-panel" role="tabpanel" :aria-labelledby="`account-tab-${tab}`">
        <AccountStats v-if="tab === 'stats'" />
        <AccountSettings v-else />
      </section>
    </template>
    <template #actions>
      <span class="sp" />
      <button type="button" class="modal-btn" @click="ui.closeModal()">Fermer</button>
    </template>
  </BaseModal>
</template>

<style scoped>
.who { margin: 0 0 14px; }
/* les onglets : des mots en Barlow, l'onglet ouvert souligné de jaune */
.account-tabs { display: flex; gap: 22px; margin-bottom: 18px; border-bottom: 1px solid rgb(52 66 108 / .7); }
.account-tab {
  position: relative; padding: 6px 0 8px; border: 0; background: none; color: var(--label); cursor: pointer;
  font: italic 700 20px/1.1 var(--font-display); letter-spacing: -.01em; text-transform: uppercase;
  transition: color 150ms ease;
}
.account-tab::after {
  content: ''; position: absolute; left: 0; right: 0; bottom: -1px; height: 2px; background: var(--yellow);
  transform: scaleX(0); transition: transform 180ms var(--ease-out);
}
.account-tab.active { color: var(--fg); }
.account-tab.active::after { transform: none; }
.account-tab:focus-visible { outline: 2px solid var(--yellow); outline-offset: 2px; }
@media (hover: hover) and (pointer: fine) {
  .account-tab:not(.active):hover { color: #a9c4e6; }
}
@media (prefers-reduced-motion: reduce) {
  .account-tab::after { transition: none; }
}
</style>
