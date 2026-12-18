<script setup>
// La fenêtre du méchant : ce qu'a donné la défaite d'un méchant (moteur, defeatVillain) — l'étape suivante, un des
// méchants vaincu (Démolisseurs, Cavaliers) et le méchant actif, un changement de stade de Kang en attente, ou la victoire.
// Le changement est déjà fait quand elle s'ouvre : « Annuler » (à la victoire, « Continuer la partie ») remet la
// partie dans l'état d'avant. À la victoire, « Enregistrer » la télécharge, pour la revoir ensuite (onglet Journal,
// stores/gameReplay.js), et « Nouvelle partie » ramène à la page d'accueil (ui.openIntro). La victoire,
// comme les fenêtres de défaite, se passe de la carte agrandie de la colonne de droite (BaseModal withoutZoom) :
// le fond couvre tout l'écran et la fenêtre s'y centre.
// La victoire d'un scénario de campagne qui note quelque chose au registre (game/campaignLog.js) a deux écrans : la
// victoire, où se choisit l'amélioration de la campagne (Crossbones : Tech, L'Homme Absorbant : Basique ; la fenêtre
// attend ce choix pour continuer), puis « Suite de la campagne », qui rappelle ce que le scénario a noté (les Armes
// Expérimentales entrées en jeu, les jetons Retard, les alliés secourus ; après Zola, les sbires engagés, et les alliés
// restés sous Prison d'Hydra ou l'amélioration Basique passée Avancée) ; en expert, les PV gardés du héros, et
// l'obligation de campagne prise à la mise en place, secrète jusque-là.
import { ref, computed } from 'vue'
import BaseModal from './BaseModal.vue'
import CampaignCards from './CampaignCards.vue'
import GameCard, { printedCard } from '../GameCard.vue'
import { definitionOf, cardName } from '../../game/engine.js'
import { STATUS_CARDS, VICTORY_TEXTS, DEFINITION_BY_ID, heroName } from '../../game/data.js'
import { scenarioRules } from '../../game/rules.js'
import { BASIC_UPGRADES, CAMPAIGN_SCENARIOS, TECH_UPGRADES } from '../../game/campaignLog.js'
import { useCampaignsStore } from '../../stores/campaigns.js'
import { useGameStore } from '../../stores/game.js'
import { useUiStore } from '../../stores/ui.js'

const gameStore = useGameStore()
const campaignsStore = useCampaignsStore()
const ui = useUiStore()
/** Le résultat à présenter (voir defeatVillain dans engine/villains.js). */
const result = computed(() => ui.modal.result)
const cardById = cardId => gameStore.cardById(cardId)
/** "Rhino II" : le nom et l'étape. */
const nameWithStage = card => `${cardName(card)} ${definitionOf(card).stage}`

/** La carte d'où part le résultat : l'étape vaincue (ou le stade de Kang achevé). */
const fromCard = computed(() => cardById(result.value.fromCardId ?? result.value.villainId))
// la carte présentée : l'étape qui entre en jeu, le méchant vaincu (plusieurs méchants : celui qui quitte la partie,
// le texte nomme le méchant actif), le dernier vaincu, ou (Kang, changement de stade en attente de la fin de la phase)
// le méchant vaincu ou le stade achevé
const shownCard = computed(() => {
  const shownId = { stage: result.value.toCardId, crew: result.value.fromCardId, pending: result.value.fromCardId }[result.value.kind]
  return cardById(shownId ?? result.value.villainId)
})
const title = computed(() => ({
  stage: `${cardName(shownCard.value)} passe à l'étape ${definitionOf(shownCard.value).stage}`,
  crew: `${cardName(fromCard.value)} est vaincu`,
  pending: result.value.title ?? `${nameWithStage(fromCard.value)} est vaincu`,
  victory: 'Victoire !'
})[result.value.kind])
// un méchant vaincu est montré grisé, avec le tampon « Vaincu »
const isDefeatedShown = computed(() => ['victory', 'crew'].includes(result.value.kind) || (result.value.kind === 'pending' && definitionOf(shownCard.value).type === 'villain'))
// les cartes d'état reportées de l'étape vaincue (une étape avec Ténacité apporte sa propre carte Tenace)
const keptStatusLabels = computed(() => STATUS_CARDS
  .filter(status => (result.value.keptStatuses ? result.value.keptStatuses.includes(status.id) : shownCard.value[status.id]))
  .map(status => status.label))
const mainScheme = computed(() => result.value.mainSchemeId && cardById(result.value.mainSchemeId))
const victoryText = computed(() => (mainScheme.value && VICTORY_TEXTS[mainScheme.value.definitionId]) || `Vous avez déjoué les plans de ${cardName(fromCard.value)}.`)
const sideScheme = computed(() => result.value.sideSchemeId && cardById(result.value.sideSchemeId))
/** Plusieurs méchants vaincus ensemble : Les Démolisseurs, ou Les Quatre Cavaliers (rules.js crewName). */
const crewName = computed(() => scenarioRules(gameStore.game?.setup?.scenario).crewName ?? 'Les Démolisseurs')

function restart() {
  gameStore.restartGame()
  ui.closeModal()
}

/* ---------- victoire d'un scénario de campagne ---------- */
const uid = gameStore.game?.setup?.uid
/** La partie, notée dans sa campagne (stores/campaigns.js), si c'est une victoire ; sinon null. */
const campaignEntry = computed(() => {
  if (result.value.kind !== 'victory' || !uid) return null
  const entry = campaignsStore.logOfGame(uid)?.campaign.games.find(candidate => candidate.uid === uid)
  return entry?.result === 'victory' ? entry : null
})
/** Ce que le scénario note au registre (CAMPAIGN_SCENARIOS : {choice?, record}), ou null. */
const campaignStep = computed(() => (campaignEntry.value && CAMPAIGN_SCENARIOS[campaignEntry.value.scenario]) || null)
const choice = computed(() => campaignStep.value?.choice ?? null)
const chosen = computed(() => campaignEntry.value?.choice ?? null)
/** 'victory', puis 'campaign' (« Suite de la campagne »). */
const screen = ref('victory')
const modalTitle = computed(() => (screen.value === 'campaign' ? 'Suite de la campagne' : title.value))
const chosenName = computed(() => DEFINITION_BY_ID[chosen.value]?.name ?? '')
const isTechChoice = computed(() => choice.value?.cardIds === TECH_UPGRADES)

/** L'amélioration choisie : notée avec la partie ; la fenêtre peut ensuite se fermer comme les autres. */
function choose(definitionId) {
  campaignsStore.chooseUpgrade(uid, definitionId)
  if (ui.modal) ui.modal.required = false
}
const plural = (count, word) => `${count} ${word}${count > 1 ? 's' : ''}`

/* Zola : les sbires engagés ; Prison d'Hydra encore en jeu (ses prisonniers), sinon la Basique passe Avancée */
const isExpert = computed(() => !!gameStore.game?.setup?.expert)
const minions = computed(() => campaignEntry.value?.minions ?? 0)
const prisoners = computed(() => campaignEntry.value?.prisoners ?? [])
/** L'amélioration Basique du registre (à retourner sur sa face Avancée), ou null. */
const basicUpgrade = computed(() => campaignsStore.logOfGame(uid)?.log.upgrades.find(definitionId => BASIC_UPGRADES.includes(definitionId)) ?? null)
/** Expert : les PV du héros à la fin de la partie, notés au registre (null : pas notés). */
const heroHitPointsLeft = computed(() => (Number.isInteger(campaignEntry.value?.damage) ? gameStore.game?.counters?.[0]?.value ?? null : null))
const heroLabel = computed(() => heroName(gameStore.game?.setup?.hero) || 'Le héros')
</script>

<template>
  <BaseModal :title="modalTitle" :without-zoom="result.kind === 'victory'">
    <!-- campagne, deuxième écran : ce que le scénario a noté au registre -->
    <div v-if="screen === 'campaign'" class="campaign">
      <p v-if="chosenName" class="chosen-line">Amélioration choisie : <strong>« {{ chosenName }} »</strong>, en jeu dès la mise en place de chaque scénario suivant.</p>
      <template v-if="campaignStep.record === 'weapons'">
        <h3 class="campaign-head">Armes Expérimentales entrées en jeu</h3>
        <template v-if="campaignEntry.weapons?.length">
          <p>{{ campaignEntry.weapons.length > 1 ? 'Elles rejoignent' : 'Elle rejoint' }} le paquet Rencontre de chaque scénario suivant de la campagne.</p>
          <CampaignCards :card-ids="campaignEntry.weapons" label="Armes Expérimentales entrées en jeu" />
        </template>
        <p v-else>Aucune Arme Expérimentale n'est entrée en jeu : le paquet Rencontre des scénarios suivants n'en reçoit pas.</p>
      </template>
      <template v-else-if="campaignStep.record === 'delay'">
        <h3 class="campaign-head">Jetons Retard</h3>
        <p class="delay"><span class="delay-count">{{ campaignEntry.delay ?? 0 }}</span>
          {{ plural(campaignEntry.delay ?? 0, 'jeton') }} Retard sur la manigance principale à la fin du scénario, {{ (campaignEntry.delay ?? 0) > 1 ? 'notés' : 'noté' }} au registre de la campagne.</p>
      </template>
      <template v-else-if="campaignStep.record === 'rescued'">
        <h3 class="campaign-head">Alliés secourus</h3>
        <template v-if="campaignEntry.rescued?.length">
          <p>{{ campaignEntry.rescued.length > 1 ? 'Ils rejoignent' : 'Il rejoint' }} votre paquet pour chaque scénario suivant de la campagne.</p>
          <CampaignCards :card-ids="campaignEntry.rescued" label="Alliés secourus" />
        </template>
        <p v-else>Aucun allié Captif n'a été secouru : votre paquet reste tel quel pour la suite de la campagne.</p>
      </template>
      <template v-else-if="campaignStep.record === 'prison'">
        <h3 class="campaign-head">Sbires engagés</h3>
        <p class="delay"><span class="delay-count">{{ minions }}</span>
          {{ plural(minions, 'sbire') }} {{ minions > 1 ? 'engagés' : 'engagé' }} avec vous à la fin du scénario, {{ minions > 1 ? 'notés' : 'noté' }} au registre
          de la campagne{{ isExpert ? ' : à la mise en place de Crâne Rouge, autant de cartes Rencontre pour vous' : '' }}.</p>
        <h3 class="campaign-head">Prison d'Hydra</h3>
        <div v-if="campaignEntry.hydraPrison && prisoners.length" class="campaign-row">
          <CampaignCards :card-ids="prisoners" label="Alliés prisonniers d'Hydra" />
          <p>La manigance est encore en jeu : {{ prisoners.length > 1 ? 'ces alliés restent prisonniers' : 'cet allié reste prisonnier' }} d'Hydra et ne
            {{ prisoners.length > 1 ? 'peuvent' : 'peut' }} plus être inclus dans votre paquet pour la suite de la campagne.</p>
        </div>
        <p v-else-if="campaignEntry.hydraPrison">La manigance est encore en jeu, sans allié dessous : votre paquet reste tel quel.</p>
        <div v-else class="campaign-row">
          <CampaignCards v-if="basicUpgrade" :card-ids="[basicUpgrade]" back label="Amélioration Avancée" />
          <p>La manigance n'est plus en jeu : votre amélioration Basique passe sur sa face Avancée pour la suite de la campagne (mêmes PV).</p>
        </div>
      </template>
      <!-- campagne experte : les PV gardés, l'obligation prise à la mise en place (secrète jusqu'ici) -->
      <template v-if="heroHitPointsLeft !== null || campaignEntry.obligation">
        <h3 class="campaign-head">Campagne experte</h3>
        <div class="campaign-row">
          <CampaignCards v-if="campaignEntry.obligation" :card-ids="[campaignEntry.obligation]" label="Obligation de campagne" />
          <div class="campaign-texts">
            <p v-if="heroHitPointsLeft !== null">{{ heroLabel }} finit le scénario avec <strong>{{ heroHitPointsLeft }} PV</strong>, gardés pour le scénario
              suivant (à sa mise en place, vous pouvez revenir à tous vos PV contre une obligation de campagne tirée au hasard).</p>
            <p v-if="campaignEntry.obligation">L'obligation de campagne prise à la mise en place, secrète jusqu'ici, rejoint le registre et votre
              paquet pour les scénarios suivants.</p>
          </div>
        </div>
      </template>
    </div>
    <div v-else class="show" :class="[result.kind, { compact: choice }]">
      <div class="art" :class="{ defeated: isDefeatedShown }">
        <GameCard :card="printedCard(shownCard)" :show-face="true" inert />
        <span v-if="isDefeatedShown" class="stamp">Vaincu</span>
      </div>
      <div class="txt">
        <template v-if="result.kind === 'pending'">
          <p>{{ result.note }}</p>
          <p class="note">Terminez la phase en cours : le changement de stade se fait au passage à la phase suivante.</p>
        </template>
        <template v-else-if="result.kind === 'stage'">
          <p>{{ nameWithStage(fromCard) }} {{ result.stageLeft ? 'quitte la partie' : 'est vaincu' }}. <strong>{{ nameWithStage(shownCard) }}</strong> entre en jeu avec <strong>{{ result.hitPoints ?? definitionOf(shownCard).hitPoints }} PV</strong>.</p>
          <!-- Kang : ce qu'a amené le changement de stade (stade 3 tiré, pions Accélération, Empire de Kang) -->
          <p v-if="result.note">{{ result.note }}</p>
          <p v-if="keptStatusLabels.length">Ses cartes d'état restent : {{ keptStatusLabels.join(', ') }}.</p>
          <p class="note">Les attachements du méchant restent en jeu ; les dégâts ne sont pas reportés.</p>
        </template>
        <template v-else-if="result.kind === 'crew'">
          <p>{{ cardName(fromCard) }} quitte la partie<template v-if="sideScheme"> avec sa manigance annexe « {{ cardName(sideScheme) }} »</template>.</p>
          <p>Jeton Actif sur <strong>{{ cardName(cardById(result.activeVillainId)) }}</strong> : les piles Rencontre affichées sont désormais les siennes.</p>
        </template>
        <template v-else>
          <p><strong>{{ gameStore.game.crew ? `${crewName} sont vaincus` : `${cardName(shownCard)} est vaincu` }}</strong> en {{ gameStore.turn }} tour{{ gameStore.turn > 1 ? 's' : '' }}.</p>
          <blockquote>
            <span v-if="mainScheme" class="scheme">{{ cardName(mainScheme) }}</span>
            {{ victoryText }}
          </blockquote>
        </template>
      </div>
    </div>
    <!-- campagne, premier écran : l'amélioration à choisir -->
    <section v-if="screen === 'victory' && choice" class="choice">
      <h3 class="campaign-head">Campagne : choisissez une {{ choice.label }}</h3>
      <p class="note">En jeu dès la mise en place des scénarios suivants{{ isTechChoice ? ' ; utilisée (défaussée) pendant une partie, elle quitte le registre' : ', avec ses PV en plus' }}.</p>
      <CampaignCards :card-ids="choice.cardIds" :label="`Améliorations au choix (${choice.label})`" selectable :model-value="chosen" @update:model-value="choose" />
    </section>
    <template #actions>
      <!-- campagne, deuxième écran : retour à la victoire, ou la campagne (fenêtre « Campagnes », son scénario suivant) -->
      <template v-if="screen === 'campaign'">
        <button type="button" class="modal-btn" @click="screen = 'victory'">Retour</button>
        <span class="sp" />
        <button type="button" class="modal-btn" @click="ui.closeModal()">Fermer</button>
        <button type="button" class="modal-btn primary" @click="ui.openModal('campaigns', { campaignId: gameStore.game?.setup?.campaignId })">Continuer la campagne</button>
      </template>
      <!-- campagne, premier écran : « Suivant » attend l'amélioration choisie -->
      <template v-else-if="campaignStep">
        <button type="button" class="modal-btn" title="Annuler la victoire : revenir à l'état d'avant ce changement (dégâts, phase…) et continuer la partie"
          @click="gameStore.cancelPresentedChange()">Continuer la partie</button>
        <button type="button" class="modal-btn" title="Enregistrer la partie : la télécharger (fichier JSON), à revoir avec « Importer une partie » sur l'accueil"
          @click="gameStore.downloadReplay('victory')">Enregistrer</button>
        <span class="sp" />
        <button type="button" class="modal-btn primary" :disabled="!!choice && !chosen" :title="choice && !chosen ? `Choisissez d'abord une ${choice.label}` : undefined"
          @click="screen = 'campaign'">Suivant</button>
      </template>
      <!-- la victoire : « Continuer la partie » (un clic de trop sur les dégâts ou la phase : la partie revient à
           l'état d'avant et reprend), « Nouvelle partie » ramène à la page d'accueil, en campagne aussi -->
      <template v-else-if="result.kind === 'victory'">
        <button type="button" class="modal-btn" title="Annuler la victoire : revenir à l'état d'avant ce changement (dégâts, phase…) et continuer la partie"
          @click="gameStore.cancelPresentedChange()">Continuer la partie</button>
        <button type="button" class="modal-btn" title="Enregistrer la partie : la télécharger (fichier JSON), à revoir avec « Importer une partie » sur l'accueil"
          @click="gameStore.downloadReplay('victory')">Enregistrer</button>
        <span class="sp" />
        <button type="button" class="modal-btn" @click="restart">Recommencer la partie</button>
        <button type="button" class="modal-btn primary" title="Retour à la page d'accueil" @click="ui.openIntro()">Nouvelle partie</button>
      </template>
      <template v-else>
        <!-- un clic de trop sur les dégâts ou la phase : la partie revient à l'état d'avant -->
        <button type="button" class="modal-btn" title="Revenir à l'état d'avant ce changement (dégâts, phase…)" @click="gameStore.cancelPresentedChange()">Annuler</button>
        <button type="button" class="modal-btn primary" @click="ui.closeModal()">Continuer</button>
      </template>
    </template>
  </BaseModal>
</template>

<style scoped>
.show { display: flex; gap: 22px; align-items: center; flex-wrap: wrap; }
.art { position: relative; flex: none; }
.art :deep(.card) { --w: 210px; cursor: default; }
.art :deep(.card.land) { --w: 230px; }
.art.defeated :deep(.card) { filter: grayscale(.75) brightness(.8); }
.stamp { position: absolute; left: 50%; top: 46%; transform: translate(-50%, -50%) rotate(-14deg); padding: 4px 16px; border: 3px solid var(--danger); border-radius: 6px; color: var(--danger); background: rgb(18 22 28 / .7); font-family: var(--font-display); font-weight: 700; font-size: 30px; letter-spacing: .14em; text-transform: uppercase; }
.txt { flex: 1 1 260px; display: grid; gap: 10px; }
.txt p { margin: 0; color: var(--fg); }
.txt .note { color: var(--muted); }
blockquote { margin: 0; padding: 12px 16px; border-left: 3px solid var(--brass); background: var(--bg); border-radius: 0 8px 8px 0; font-style: italic; line-height: 1.5; }
.scheme { display: block; font-style: normal; font-family: var(--font-display); font-size: 20px; letter-spacing: .06em; text-transform: uppercase; color: var(--brass); margin-bottom: 4px; }
/* victoire avec une amélioration à choisir : la carte du méchant plus petite, le choix dessous */
.show.compact .art :deep(.card) { --w: 110px; }
.show.compact blockquote { padding: 8px 14px; }
.show.compact .scheme { display: none; }
.choice, .campaign { display: grid; gap: 10px; }
/* « Suite de la campagne » : des cartes de 112 px ; après Zola et en expert, la carte à gauche de son texte, pour que
   tout tienne (prisonnier, obligation) */
.campaign { --card-w: 112px; }
.campaign-row { display: flex; align-items: center; gap: 16px; }
.campaign-row > ul { flex: none; flex-wrap: nowrap; }
.campaign-texts { display: grid; gap: 10px; }
@media (max-width: 700px) {
  .campaign-row { flex-direction: column; align-items: flex-start; }
}
.choice { --card-w: 120px; margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--line); }
.choice .note, .campaign .note { margin: 0; color: var(--muted); }
.campaign p { margin: 0; color: var(--fg); }
.campaign-head {
  margin: 0; font: italic 700 20px/1.15 var(--font-display); letter-spacing: -.01em; text-transform: uppercase; color: #c2c3fd;
}
.chosen-line { padding-bottom: 12px; border-bottom: 1px solid var(--line); }
.campaign .chosen-line + .campaign-head { margin-top: 4px; }
.delay { display: flex; align-items: center; gap: 14px; }
.delay-count {
  flex: none; display: grid; place-items: center; min-width: 52px; height: 52px; padding: 0 10px; border-radius: 6px;
  background: rgb(52 66 108 / .7); color: #fff; font: italic 700 34px/1 var(--font-display);
}
@media (max-width: 700px) {
  .art :deep(.card) { --w: 150px; }
}
</style>
