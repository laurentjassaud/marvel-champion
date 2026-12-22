<script setup>
// L'application (maquette Figma « Table de jeu ») : la barre du haut ; la table, avec à gauche le décor et
// les PV du méchant, et à droite les piles Rencontre au-dessus des onglets Carte / Journal ; en bas, de bord
// à bord, le bandeau du joueur (piles, main en éventail, tour et PV). Puis les fenêtres (une seule ouverte à
// la fois ; celle du mulligan s'ouvre d'elle-même au début de la partie) et le menu contextuel. Au lancement, la page d'accueil couvre le tout : la table est déjà montée et
// mesurée dessous, mais inerte (ni clavier, ni lecteur d'écran) tant que l'accueil est là.
import { computed, onMounted, watch } from 'vue'
import IntroScreen from './components/IntroScreen.vue'
import TopBar from './components/TopBar.vue'
import VillainBackdrop from './components/VillainBackdrop.vue'
import VillainHud from './components/VillainHud.vue'
import GameTable from './components/GameTable.vue'
import ActiveVillainMark from './components/ActiveVillainMark.vue'
import CardPile from './components/CardPile.vue'
import PlayerDock from './components/PlayerDock.vue'
import SideTabs from './components/SideTabs.vue'
import SideResizer from './components/SideResizer.vue'
import ContextMenu from './components/ContextMenu.vue'
import CardFullscreen from './components/CardFullscreen.vue'
import PawnTray from './components/PawnTray.vue'
import SetupModal from './components/modals/SetupModal.vue'
import PileModal from './components/modals/PileModal.vue'
import MulliganModal from './components/modals/MulliganModal.vue'
import HelpModal from './components/modals/HelpModal.vue'
import SignupModal from './components/modals/SignupModal.vue'
import LegalModal from './components/modals/LegalModal.vue'
import AboutModal from './components/modals/AboutModal.vue'
import BugReportModal from './components/modals/BugReportModal.vue'
import ThanksModal from './components/modals/ThanksModal.vue'
import RestartModal from './components/modals/RestartModal.vue'
import VillainModal from './components/modals/VillainModal.vue'
import SchemeModal from './components/modals/SchemeModal.vue'
import DefeatModal from './components/modals/DefeatModal.vue'
import ReshuffleModal from './components/modals/ReshuffleModal.vue'
import TopCardModal from './components/modals/TopCardModal.vue'
import EncounterTopModal from './components/modals/EncounterTopModal.vue'
import AccountModal from './components/modals/AccountModal.vue'
import CampaignsModal from './components/modals/CampaignsModal.vue'
import StatsModal from './components/modals/StatsModal.vue'
import ChallengeModal from './components/modals/ChallengeModal.vue'
import { useGameStore } from './stores/game.js'
import { useUiStore } from './stores/ui.js'
import { useAccountStore } from './stores/account.js'
import { usePointer } from './composables/usePointer.js'
import { useKeyboard } from './composables/useKeyboard.js'
import { usePreload } from './composables/usePreload.js'
import { useDealAnimation } from './composables/useDealAnimation.js'

const gameStore = useGameStore()
const ui = useUiStore()
const accountStore = useAccountStore()
usePointer()
useKeyboard()
// les images des cartes de la partie, chargées en tâche de fond et gardées (aussi hors ligne)
usePreload()
// à chaque mise en place, les cartes partent de leur paquet et se posent à leur place
useDealAnimation()

// les composants enfants sont montés d'abord : la table est déjà mesurée ici
onMounted(() => { if (!gameStore.isReady) gameStore.startExampleGame() })
// l'espace connecté : le joueur a-t-il une session ? Si oui, ses decks se synchronisent (stores/account.js)
onMounted(() => accountStore.refresh())

// La partie commence par le choix de la main de départ : tant que le mulligan reste à faire (ou, après lui, le
// choix de la mise en place de l'identité : T'Challa), sa fenêtre s'ouvre d'elle-même dès que la table est à
// l'écran, sans autre fenêtre, et que les cartes ont fini d'être distribuées (une nouvelle partie,
// « Recommencer », ou une partie reprise depuis l'accueil). Elle attend une réponse : « Garder cette main »
// compte aussi. Elle attend aussi que s'éteigne le filet bleu des cartes que la mise en place a mises en jeu
// (Griffes de Wolverine…, ui.flashedCardIds). Le léger délai laisse la distribution commencer (elle part au même
// rendu que la fin de l'entrée de la table) et la dernière carte se poser. Pas pendant la lecture d'une partie
// chargée : sa mise en place se revoit, elle ne se joue pas.
const MULLIGAN_DELAY = 300
const mulliganDue = computed(() => (gameStore.canMulligan || gameStore.identitySetupChoice) && !gameStore.isReplaying
  && !ui.introOpen && !ui.scene && !ui.isDealing && !ui.flashedCardIds.length && !ui.modal)
watch(mulliganDue, due => {
  if (due) setTimeout(() => { if (mulliganDue.value) ui.openModal('mulligan', { required: true }) }, MULLIGAN_DELAY)
}, { immediate: true })

/** Le nombre de piles de la rangée Rencontre (x4, x5 : les cartes rétrécissent pour que toutes tiennent). */
const encounterPileCount = computed(() => 3 + (gameStore.scenarioDeck ? 1 : 0) + (gameStore.scenarioDeck?.discard ? 1 : 0) + (gameStore.hasCaptiveAllies ? 1 : 0)
  + (gameStore.hasEncounterVictoryPile ? 1 : 0))
</script>

<template>
  <!-- « Lancer la partie » (ui.launchGame) : scene-out pendant la sortie, scene-in pendant l'entrée de la
       table (main.css, « changement de scène ») -->
  <div class="app" :class="{ 'scene-out': ui.scene === 'out', 'scene-in': ui.scene === 'in', 'under-intro': ui.introOpen }">
    <!-- derrière tout le reste, sans rien capter ; il refait son entrée avec la table (sceneCount) -->
    <VillainBackdrop :key="ui.sceneCount" />
    <TopBar :inert="ui.introOpen" />
    <!-- --side : la largeur de la colonne de droite, une fois son bord gauche glissé -->
    <main class="mid" :inert="ui.introOpen" :style="ui.sideColumnWidth ? { '--side': `${ui.sideColumnWidth}px` } : null">
      <!-- la table, et par-dessus, en bas à gauche, le méchant en grand -->
      <div class="play">
        <GameTable />
        <VillainHud />
      </div>
      <!-- colonne de droite, jusqu'au bandeau du joueur -->
      <aside class="side">
        <SideResizer />
        <div class="encrow" :class="{ x4: encounterPileCount === 4, x5: encounterPileCount === 5, x6: encounterPileCount >= 6 }">
          <CardPile zone="encounterDeck" label="Rencontre" variant="e" title="Clic : révéler" />
          <CardPile zone="encounterDiscard" label="Défausse R." variant="e" title="Clic : voir" />
          <!-- les cartes Rencontre au mot-clé Victoire vaincues ou déjouées (les sbires PRÉLAT de L'Ère d'Apocalypse) -->
          <CardPile v-if="gameStore.hasEncounterVictoryPile" zone="encounterVictory" label="Victoire R." variant="e"
            title="Cartes Rencontre au mot-clé Victoire vaincues ou déjouées (elles ne vont pas dans la défausse) · clic : voir" />
          <!-- Taskmaster : les alliés Captifs, face cachée ; Capturé par Hydra en prend un au hasard -->
          <CardPile v-if="gameStore.hasCaptiveAllies" zone="captiveAllies" label="Captifs" variant="e"
            title="Deck Alliés captifs · Capturé par Hydra en glisse un, tiré au hasard, sous elle · clic : voir" />
          <!-- le deck propre au scénario : Armes Expérimentales (Crossbones), Manigance Annexe (Crâne Rouge), Piège
               (Kraven, avec sa propre défausse) -->
          <CardPile v-if="gameStore.scenarioDeck" zone="scenarioDeck" :label="gameStore.scenarioDeck.shortName" variant="e"
            :title="`Deck ${gameStore.scenarioDeck.name} · clic : révéler la carte du dessus · appui long ou clic droit : autres choix`" />
          <CardPile v-if="gameStore.scenarioDeck?.discard" zone="scenarioDiscard" :label="`Défausse ${gameStore.scenarioDeck.shortName[0]}.`"
            variant="e" :title="`Défausse ${gameStore.scenarioDeck.name} · clic : voir`" />
          <CardPile zone="setAside" label="De côté" title="Clic : voir" />
        </div>
        <!-- la carte agrandie et le journal, chacun dans son onglet -->
        <SideTabs />
      </aside>
    </main>
    <!-- la bulle du méchant actif (plusieurs méchants) : elle suit sa carte, par-dessus la barre et son bandeau -->
    <ActiveVillainMark />
    <PlayerDock :inert="ui.introOpen" />

    <!-- la page d'accueil, par-dessus la table et sous les fenêtres (« Scénarios » ouvre « Nouvelle partie » ; en
         partie, « Nouvelle partie » de la barre la rouvre sous sa fenêtre, ui.openNewGame) ; après « Lancer la
         partie », elle a déjà disparu (sa sortie) : retirée aussitôt, sans fondu -->
    <Transition name="fade-intro" :css="ui.scene !== 'in'">
      <IntroScreen v-if="ui.introOpen" />
    </Transition>
    <ContextMenu />
    <PawnTray />
    <!-- la carte agrandie en plein écran (loupe de la carte agrandie), par-dessus tout -->
    <CardFullscreen />
    <SetupModal v-if="ui.modal?.type === 'setup'" />
    <PileModal v-else-if="ui.modal?.type === 'pile'" :key="ui.modal.zone" :zone="ui.modal.zone" />
    <MulliganModal v-else-if="ui.modal?.type === 'mulligan' && gameStore.isReady" />
    <HelpModal v-else-if="ui.modal?.type === 'help'" />
    <SignupModal v-else-if="ui.modal?.type === 'signup'" />
    <LegalModal v-else-if="ui.modal?.type === 'legal'" />
    <AboutModal v-else-if="ui.modal?.type === 'about'" />
    <BugReportModal v-else-if="ui.modal?.type === 'bug'" />
    <ThanksModal v-else-if="ui.modal?.type === 'thanks'" />
    <RestartModal v-else-if="ui.modal?.type === 'restart' && gameStore.isReady" />
    <!-- une clé par changement présenté (la fenêtre repart de zéro pour le suivant), préfixée : deux branches
         d'un même v-if ne peuvent pas avoir la même clé -->
    <VillainModal v-else-if="ui.modal?.type === 'villain' && gameStore.isReady" :key="`villain-${ui.modal.result.kind}-${ui.modal.result.fromCardId}`" />
    <SchemeModal v-else-if="ui.modal?.type === 'scheme' && gameStore.isReady" :key="`scheme-${ui.modal.result.kind}-${ui.modal.result.fromCardId}`" />
    <DefeatModal v-else-if="ui.modal?.type === 'defeat' && gameStore.isReady" />
    <ReshuffleModal v-else-if="ui.modal?.type === 'reshuffle' && gameStore.isReady" />
    <TopCardModal v-else-if="ui.modal?.type === 'topCard' && gameStore.isReady" />
    <EncounterTopModal v-else-if="ui.modal?.type === 'encounterTop' && gameStore.isReady" />
    <AccountModal v-else-if="ui.modal?.type === 'account' && accountStore.available" />
    <CampaignsModal v-else-if="ui.modal?.type === 'campaigns'" />
    <StatsModal v-else-if="ui.modal?.type === 'stats'" />
    <ChallengeModal v-else-if="ui.modal?.type === 'challenge'" />
  </div>
</template>
