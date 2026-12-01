<script setup>
// La fenêtre « Campagnes » (lien « Campagnes » du menu de l'accueil) : les campagnes du joueur, gardées dans ce
// navigateur (stores/campaigns.js), sans compte ; connecté, elles se synchronisent avec le compte (tous ses appareils). En tête, les campagnes à commencer (data.js AVAILABLE_CAMPAIGNS) :
// « Commencer une campagne » ouvre « Préparation de la partie » sur leur premier scénario, le héros, le deck et la
// difficulté à choisir (SetupModal, ui.modal.campaign). Puis les campagnes commencées, de la plus récente à la plus
// ancienne : la campagne, le héros et son deck, la difficulté ; l'état (en cours, avec son scénario suivant ;
// gagnée ; abandonnée) ; les scénarios dans l'ordre, gagnés ou non, avec le nombre de parties ; les victoires.
// « Jouer » lance le scénario suivant avec le même héros, le même deck, la même difficulté et ses sets conseillés
// (campaignsStore.nextGameOptions) ; « Abandonner » la clôt, « Effacer » retire une campagne close, chacun en deux
// appuis. Elle se passe de la carte agrandie et se centre sur tout l'écran.
import { ref } from 'vue'
import BaseModal from './BaseModal.vue'
import { AVAILABLE_CAMPAIGNS, SCENARIOS, heroName } from '../../game/data.js'
import { opponentLabel } from '../../game/playerStats.js'
import { useCampaignsStore } from '../../stores/campaigns.js'
import { useGameStore } from '../../stores/game.js'
import { useUiStore } from '../../stores/ui.js'

const campaignsStore = useCampaignsStore()
const gameStore = useGameStore()
const ui = useUiStore()
const error = ref('')
/** L'action qui attend sa confirmation : {id, action: 'abandon' | 'remove'}, ou null. */
const confirming = ref(null)
/** La campagne dont la partie se prépare (son précon peut se lire en ligne), ou null. */
const preparingId = ref(null)

const villainOf = scenarioId => SCENARIOS.find(scenario => scenario.id === scenarioId)?.villainName ?? scenarioId
const plural = (count, word) => `${count} ${word}${count > 1 ? 's' : ''}`

/** L'état d'une campagne en une phrase : « En cours : scénario 3 sur 5, Taskmaster », « Gagnée », « Abandonnée au scénario 2 ». */
function statusLabel(progress) {
  if (progress.status === 'won') return 'Gagnée'
  if (progress.status === 'abandoned') return `Abandonnée au scénario ${progress.step + 1} sur ${progress.total}`
  return `En cours : scénario ${progress.step + 1} sur ${progress.total}, ${villainOf(progress.nextScenario)}`
}

/** Commencer : « Préparation de la partie » s'ouvre sur le premier scénario de la campagne. */
const start = campaignId => ui.openNewGame({ campaign: campaignId })

/** Jouer le scénario suivant : la partie se met en place directement, comme « Lancer la partie ». */
async function play(campaign) {
  if (preparingId.value) return
  preparingId.value = campaign.id
  error.value = ''
  try {
    const options = await campaignsStore.nextGameOptions(campaign)
    await gameStore.ensureHeroSetAsideCards(options.hero)
    ui.launchGame(() => gameStore.newGame(options))
  } catch (failure) {
    error.value = failure.message
  } finally {
    preparingId.value = null
  }
}

/** Abandonner ou effacer : un premier appui demande confirmation, le second agit. */
function confirmThen(campaign, action) {
  if (confirming.value?.id !== campaign.id || confirming.value.action !== action) {
    confirming.value = { id: campaign.id, action }
    return
  }
  confirming.value = null
  if (action === 'abandon') campaignsStore.abandon(campaign.id)
  else campaignsStore.remove(campaign.id)
}
const isConfirming = (campaign, action) => confirming.value?.id === campaign.id && confirming.value.action === action
</script>

<template>
  <BaseModal title="Campagnes" without-zoom>
    <div class="campaigns">
      <section v-for="definition in AVAILABLE_CAMPAIGNS" :key="definition.id" class="new">
        <div>
          <p class="name">{{ definition.name }}</p>
          <p class="note">{{ definition.scenarios.map(villainOf).join(' → ') }}</p>
        </div>
        <button type="button" class="modal-btn primary" @click="start(definition.id)">Commencer une campagne</button>
      </section>

      <p v-if="error" class="form-alert" role="alert">{{ error }}</p>
      <p v-if="!campaignsStore.campaigns.length" class="note">Aucune campagne pour l’instant. Un scénario perdu se rejoue ; la
        campagne est gagnée avec son dernier scénario. Vos campagnes sont gardées dans ce navigateur ; connecté à votre
        compte, vous les retrouvez sur tous vos appareils.</p>
      <article v-for="{ campaign, definition, progress } in campaignsStore.rows" :key="campaign.id" class="campaign" :class="progress?.status">
        <template v-if="definition">
          <header>
            <p class="name">{{ definition.name }}</p>
            <p class="who">{{ heroName(campaign.hero) || campaign.hero }} · {{ campaign.deckLabel }} · {{ campaign.expert ? 'Expert' : 'Standard' }}</p>
          </header>
          <p class="status">{{ statusLabel(progress) }}</p>
          <ol class="steps">
            <li v-for="scenario in progress.scenarios" :key="scenario.id" :class="scenario.state">
              <span class="mark" aria-hidden="true">{{ scenario.state === 'won' ? '✓' : scenario.state === 'next' ? '▶' : '·' }}</span>
              <span class="sr-only">{{ scenario.state === 'won' ? 'gagné' : scenario.state === 'next' ? 'à jouer' : 'à venir' }} :</span>
              {{ opponentLabel(scenario.id) }}
              <span v-if="scenario.played" class="note">· {{ plural(scenario.played, 'partie') }}</span>
            </li>
          </ol>
          <p class="wins">{{ progress.scenariosWon }} scénario{{ progress.scenariosWon > 1 ? 's' : '' }} gagné{{ progress.scenariosWon > 1 ? 's' : '' }}
            sur {{ progress.total }} · {{ plural(progress.wins, 'victoire') }} en {{ plural(progress.played, 'partie') }}</p>
        </template>
        <p v-else class="note">Campagne inconnue de cette version de l’appli ({{ campaign.campaign }}).</p>
        <div class="form-actions">
          <template v-if="progress?.status === 'active'">
            <button type="button" class="modal-btn primary" :disabled="!!preparingId" @click="play(campaign)">
              {{ preparingId === campaign.id ? 'Préparation…' : `Jouer : ${villainOf(progress.nextScenario)}` }}
            </button>
            <button type="button" class="modal-btn" @click="confirmThen(campaign, 'abandon')">
              {{ isConfirming(campaign, 'abandon') ? 'Confirmer l’abandon' : 'Abandonner' }}
            </button>
          </template>
          <button v-else type="button" class="modal-btn" @click="confirmThen(campaign, 'remove')">
            {{ isConfirming(campaign, 'remove') ? 'Confirmer : effacer' : 'Effacer de la liste' }}
          </button>
        </div>
      </article>
    </div>
    <template #actions>
      <span class="sp" />
      <button type="button" class="modal-btn" @click="ui.closeModal()">Fermer</button>
    </template>
  </BaseModal>
</template>

<style scoped>
.campaigns { display: grid; gap: 14px; }
.name { margin: 0; font: italic 700 20px/1.15 var(--font-display); letter-spacing: -.01em; text-transform: uppercase; }
.new {
  display: flex; flex-wrap: wrap; gap: 12px 18px; align-items: center; justify-content: space-between;
  padding: 12px 14px; border: 1px dashed rgb(120 158 202 / .45); border-radius: 8px;
}
.new .note { margin: 4px 0 0; }
.campaign { display: grid; gap: 8px; padding: 12px 14px; border: 1px solid rgb(52 66 108 / .7); border-radius: 8px; background: rgb(17 23 50 / .35); }
.campaign header { display: grid; gap: 2px; }
.who { margin: 0; color: var(--muted); }
.status { margin: 0; font-weight: 600; }
.campaign.won .status { color: var(--yellow); }
.campaign.abandoned { opacity: .75; }
.steps { margin: 0; padding: 0; list-style: none; display: grid; gap: 3px; font-size: 14px; }
.steps li { display: flex; gap: 8px; align-items: baseline; }
.mark { display: inline-block; width: 1em; text-align: center; color: var(--muted); }
.steps .won .mark { color: var(--yellow); }
.steps .next { font-weight: 600; }
.steps .next .mark { color: #c2c3fd; }
.wins { margin: 0; font-size: 14px; color: var(--muted); }
</style>
