<script setup>
// La fenêtre « Campagnes » (maquette Figma « Campagne(s) ») : les campagnes du joueur, gardées dans ce navigateur
// (stores/campaigns.js), sans compte ; connecté, elles se synchronisent avec le compte (tous ses appareils).
// Grande fenêtre (wide), centrée sur tout l'écran ; sans campagne, à la hauteur de son contenu : dans la bande, un
// panneau avec « Aucune campagne pour l'instant » et où elles sont gardées. Dans l'en-tête, le titre et son icône (les
// épées), remplacée par « 1/2 », la campagne montrée sur leur nombre, quand il y en a plusieurs ; au pied, à droite de
// « Fermer », « Créer une nouvelle campagne », qui ouvre « Préparation de la campagne » (SetupModal, ui.modal.campaign).
// Une campagne à la fois, de la plus récente à la plus ancienne : des points et deux flèches passent de l'une à
// l'autre (une seule campagne : ni points ni flèches, et le titre dit « Campagne »). D'une campagne à l'autre, la
// bande et le filigrane restent en place : le contenu glisse dans le sens des flèches, élément par élément, une vague
// qui part du bord d'arrivée ; le filigrane tourne un peu, le point jaune glisse jusqu'à son point.
// Sur une bande sombre de bord à bord : l'avancée (CampaignRing : un arc par scénario, jaune s'il est
// gagné, et le numéro du scénario à jouer), le nom de la campagne et son badge Expert ; le héros contre les méchants
// de ses scénarios, dans l'ordre (gagné : grisé ; à jouer : cerné de jaune, un appui dessus lance la partie ; les
// suivants reliés d'un pointillé), et
// ce que le registre a noté (stats : les jetons Retard, les sbires engagés à la fin de Zola, et en expert les PV du
// héros pour la partie suivante) ; puis le registre (game/campaignLog.js campaignBoard), en trois colonnes de quatre
// places : les cartes de campagne (une place par scénario : l'amélioration Tech, la Basique, les alliés secourus, et
// après Zola la Basique sur sa face Avancée ou les alliés restés en prison, grisés), les Armes Expérimentales, les
// obligations de la campagne experte (une place par scénario du 2e au 5e : celle d'une partie en cours reste secrète
// jusqu'à sa victoire) ; à la souris, une place survolée montre ses cartes en grand, au-dessus d'elle (showZoom). Le
// symbole de la campagne (Hydra) en filigrane. Une victoire dont l'amélioration n'a pas été choisie (fenêtre de
// victoire fermée sans choisir) la propose à la place du registre : la campagne attend ce choix. En expert, s'il
// manque des PV au héros, « Continuer la campagne » montre d'abord, à la place du registre, le choix de les garder ou
// de revenir à tous ses PV contre une obligation de campagne tirée au hasard (healChoice).
// Entre deux scénarios, « Changer de deck » montre, à la place du registre, les decks du héros de la campagne
// (campaigns/CampaignDeck.vue : son précon, ceux de Mes decks, ou un deck chargé par son lien) : le héros reste, le
// deck change. Un deck qui n'a plus ses 40 cartes sans les alliés prisonniers d'Hydra (Zola) n'est plus valide :
// « Continuer la campagne » ouvre alors ce choix d'abord (deckInvalid).
// Au pied : « Abandonner » (en cours) ou « Effacer de la liste » (gagnée), chacun en deux appuis, qui retirent la
// campagne de la liste (et du compte) ; l'abandon ramène aussi à l'accueil ; « Changer de deck » (en cours) ;
// « Fermer » ; « Créer une nouvelle campagne » (en jaune sans campagne en cours) ; et « Continuer la campagne », qui lance le scénario suivant avec le même héros, son deck, la même
// difficulté et ses sets conseillés (campaignsStore.nextGameOptions). Ouverte depuis la victoire
// (ui.modal.campaignId), elle montre cette campagne.
// L'effet de verre de la bande sur la maquette (un shader Figma) demande React et une interface que les navigateurs
// n'ont pas encore (HTML-in-Canvas) : la bande garde sa couleur seule.
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import BaseModal from './BaseModal.vue'
import CampaignCards from './CampaignCards.vue'
import CampaignRing from './campaigns/CampaignRing.vue'
import CampaignColumn from './campaigns/CampaignColumn.vue'
import CampaignDeck from './campaigns/CampaignDeck.vue'
import { portraitOf, cropStyle } from './setup/portraits.js'
import { SCENARIOS, DEFINITION_BY_ID, heroName } from '../../game/data.js'
import { imageUrlOfDefinition } from '../../composables/useAssets.js'
import { campaignBoard, BOARD_SLOTS, campaignDeckCheck } from '../../game/campaignLog.js'
import { useCampaignsStore } from '../../stores/campaigns.js'
import { useGameStore } from '../../stores/game.js'
import { useUiStore } from '../../stores/ui.js'
import combatIconUrl from '../../assets/campaigns/icon-combat-1.svg'
import combatRingUrl from '../../assets/campaigns/icon-combat-2.svg'
import cardsIconUrl from '../../assets/campaigns/icon-campaign-cards.svg'
import weaponsIconUrl from '../../assets/campaigns/icon-weapons.svg'
import weaponsCoreUrl from '../../assets/campaigns/icon-weapons-core.svg'
import obligationsIconUrl from '../../assets/campaigns/icon-obligations.svg'
import dotOnUrl from '../../assets/campaigns/pager-dot-on.svg'
import dotUrl from '../../assets/campaigns/pager-dot.svg'
import arrowUrl from '../../assets/campaigns/pager-arrow.svg'
import stepLinkUrl from '../../assets/campaigns/step-link.svg'
import hydraUrl from '../../assets/campaigns/hydra.svg'
import vsLogoUrl from '../../assets/table/vs-logo.svg'
import expertFrameUrl from '../../assets/table/expert-frame.svg'
import expertDotUrl from '../../assets/table/expert-dot.svg'
import expertBarUrl from '../../assets/table/expert-bar.svg'
import expertHookUrl from '../../assets/table/expert-hook.svg'

const campaignsStore = useCampaignsStore()
const gameStore = useGameStore()
const ui = useUiStore()
const error = ref('')
/** L'action qui attend sa confirmation : {id, action: 'abandon' | 'remove'}, ou null. */
const confirming = ref(null)
/** La campagne dont la partie se prépare (son précon peut se lire en ligne), ou null. */
const preparingId = ref(null)

/** Le symbole de chaque campagne, en filigrane. */
const EMBLEMS = { rise_of_red_skull: hydraUrl }
const villainOf = scenarioId => SCENARIOS.find(scenario => scenario.id === scenarioId)?.villainName ?? scenarioId
const nameOf = definitionId => DEFINITION_BY_ID[definitionId]?.name ?? definitionId
const plural = (count, word) => `${count} ${word}${count > 1 ? 's' : ''}`

/* ---------- les pages : une campagne à la fois ---------- */

const rows = computed(() => campaignsStore.rows)
/** La page montrée : celle de la campagne demandée (ui.modal.campaignId, depuis la victoire), sinon la plus récente. */
const page = ref(Math.max(0, rows.value.findIndex(row => row.campaign.id === ui.modal?.campaignId)))
/** Sens du dernier changement de page : 1 vers la suivante, -1 vers la précédente ; le contenu glisse dans ce sens. */
const direction = ref(1)
/**
 * Durées du changement de page (les transitions sont sur les éléments de la page, pas sur elle : Transition ne peut
 * pas les mesurer). L'arrivée : 60 ms, plus 22 ms par place et 30 ms par rangée (274 ms au plus), puis 480 ms de
 * glissé ; le départ : 240 ms.
 */
const PAGE_ENTER_MS = 760
const PAGE_LEAVE_MS = 240
// une campagne effacée : la page reste dans la liste
watch(() => rows.value.length, length => { page.value = Math.min(page.value, Math.max(0, length - 1)) })
const row = computed(() => rows.value[page.value] ?? null)
function goToPage(index) {
  if (index < 0 || index >= rows.value.length || index === page.value) return
  direction.value = index > page.value ? 1 : -1
  page.value = index
  confirming.value = null
  choosingHeal.value = false
  choosingDeck.value = false
  error.value = ''
  showZoom(null)
}

/* ---------- les cartes du registre en grand, au survol ---------- */

/** Écart entre les cartes agrandies, et entre elles et leur place ou les bords de la fenêtre (px). */
const ZOOM_GAP = 12
/** Les cartes de la place survolée, en grand : {cards, below, style}, ou null. */
const zoom = ref(null)
let zoomHideTimer = null
/**
 * Montre en grand les cartes d'une place du registre (CampaignColumn, zoom), au-dessus d'elle (en dessous s'il
 * n'y a pas la place), centrées sur elle et gardées dans la fenêtre ; null : les cache, un instant plus tard,
 * pour qu'aller d'une place à la voisine ne les fasse pas clignoter.
 */
function showZoom(target) {
  clearTimeout(zoomHideTimer)
  if (!target) {
    zoomHideTimer = setTimeout(() => { zoom.value = null }, 90)
    return
  }
  const { cards, anchor } = target
  const rect = anchor.getBoundingClientRect()
  const box = anchor.closest('.box')?.getBoundingClientRect() ?? { left: 0, right: window.innerWidth }
  const width = Math.round(Math.min(250, window.innerHeight * 0.4 * 63 / 88))
  const height = Math.round(width * 88 / 63) + (cards.some(card => card.used || card.prisoner) ? 26 : 0)
  const total = cards.length * width + (cards.length - 1) * ZOOM_GAP
  const minLeft = Math.max(8, box.left + ZOOM_GAP)
  const maxLeft = Math.min(window.innerWidth - 8, box.right - ZOOM_GAP) - total
  const left = Math.round(Math.max(minLeft, Math.min(rect.left + rect.width / 2 - total / 2, maxLeft)))
  const below = rect.top - ZOOM_GAP - height < 8
  const top = Math.round(below ? Math.min(rect.bottom + ZOOM_GAP, window.innerHeight - 8 - height) : rect.top - ZOOM_GAP - height)
  zoom.value = {
    cards, below,
    style: { left: `${left}px`, top: `${top}px`, '--zoom-w': `${width}px`, transformOrigin: `${Math.round(rect.left + rect.width / 2 - left)}px ${below ? '0' : '100%'}` }
  }
}
onBeforeUnmount(() => clearTimeout(zoomHideTimer))

/* ---------- la campagne montrée ---------- */

const isActive = computed(() => row.value?.progress?.status === 'active')
/** Le filigrane de la campagne montrée (le même d'une campagne à l'autre du même type : il ne s'en va pas). */
const emblemUrl = computed(() => (row.value?.definition ? EMBLEMS[row.value.campaign.campaign] ?? null : null))
/** Le portrait du héros ; un héros lu en ligne, sans carte à la table, n'en a pas : son nom à la place. */
const heroPortrait = computed(() => (row.value ? portraitOf('hero', row.value.campaign.hero) : null))
const heroTitle = computed(() => (row.value ? `${heroName(row.value.campaign.hero) || row.value.campaign.hero} · ${row.value.campaign.deckLabel}` : ''))
/** Ce que dit chaque méchant : « Crossbones : gagné (2 parties) », « Absorbing Man : à jouer ». */
function scenarioTitle(scenario) {
  const state = scenario.state === 'won' ? 'gagné' : scenario.state === 'next' && isActive.value ? 'à jouer, un clic lance la partie' : 'à venir'
  return `${villainOf(scenario.id)} : ${state}${scenario.played ? ` (${plural(scenario.played, 'partie')})` : ''}`
}
/** L'état d'une campagne close, à côté de son nom. */
const closedLabel = computed(() => ({ won: 'Gagnée', abandoned: 'Abandonnée' })[row.value?.progress?.status] ?? '')

/** Les trois colonnes du registre, quatre places chacune : {cards: [{id, used?, back?, prisoner?}], label}. */
const columns = computed(() => {
  if (!row.value) return null
  const board = campaignBoard(row.value.campaign.games)
  const byScenario = list => list.map((cards, index) => ({ cards, label: `Scénario ${index + 1}` }))
  const weapons = Array.from({ length: BOARD_SLOTS }, (_, index) => {
    const id = board.weapons[index]
    return id ? { cards: [{ id }], label: nameOf(id) } : { cards: [], label: '' }
  })
  // les obligations : une place par scénario, du 2e au 5e (le premier commence avec tous ses PV)
  const obligations = Array.from({ length: BOARD_SLOTS }, (_, index) => ({ cards: board.obligations[index] ?? [], label: `Scénario ${index + 2}` }))
  return { cards: byScenario(board.cards), weapons, obligations }
})

/**
 * Ce que le registre a noté, à côté des méchants : les jetons Retard (L'Homme Absorbant), les sbires engagés (Zola) et,
 * en expert, les PV du héros pour la partie suivante.
 */
const stats = computed(() => {
  const log = row.value?.log
  if (!log) return []
  const expert = !!row.value.campaign.expert
  return [
    log.delay !== null && { label: 'Retard', value: log.delay, title: 'Jetons Retard notés après L’Homme Absorbant : autant de menace sur la manigance principale de Crâne Rouge' },
    log.minions !== null && {
      label: 'Sbires', value: log.minions,
      title: `Sbires engagés à la fin de Zola${expert ? ' : autant de cartes Rencontre pour vous à la mise en place de Crâne Rouge' : ''}`
    },
    expert && log.hitPoints && {
      label: 'PV', value: `${log.hitPoints.current}/${log.hitPoints.max}`,
      // perdue après être revenu à tous ses PV : l'obligation prise reste, et les PV avec elle (campaignLog healed)
      title: log.healed
        ? 'Tous les PV du héros pour rejouer le scénario : l’obligation de campagne prise pour les retrouver reste, secrète'
        : 'Les PV du héros pour le scénario suivant (campagne experte)'
    }
  ].filter(Boolean)
})

/* ---------- campagne experte : les PV du héros avant la partie suivante ---------- */

/** Les PV du héros de la campagne montrée, s'il lui en manque ({current, max, damage}) ; sinon null. */
const healChoice = computed(() => (row.value?.campaign.expert && row.value.log.hitPoints?.damage ? row.value.log.hitPoints : null))
/** Le choix est montré à la place du registre (« Continuer la campagne » l'ouvre). */
const choosingHeal = ref(false)

/* ---------- le deck de la campagne, entre deux scénarios ---------- */

/** Les decks du héros sont montrés à la place du registre (« Changer de deck », ou un deck devenu invalide). */
const choosingDeck = ref(false)
/**
 * Le deck de la campagne ne peut plus jouer le scénario suivant : il n'est plus dans Mes decks, ou il n'a plus ses
 * 40 cartes sans les alliés prisonniers (campaignDeckCheck). Le précon lu sur MarvelCDB ne se compte qu'au lancement.
 */
const deckInvalid = computed(() => {
  if (!isActive.value) return false
  const deck = campaignsStore.deckOf(row.value.campaign)
  if (!deck) return true
  return !!deck.deckList && !campaignDeckCheck(deck.deckList, row.value.log.prisoners).valid
})
function toggleDeck() {
  choosingDeck.value = !choosingDeck.value
  if (choosingDeck.value) choosingHeal.value = false
  error.value = ''
}

/* ---------- les actions ---------- */

/** « Créer une nouvelle campagne » : « Préparation de la campagne », le héros et la campagne à choisir. */
const startNew = () => ui.openNewGame({ campaign: 'new' })

/**
 * « Continuer la campagne » : la partie se met en place directement, comme « Lancer la partie ». Un deck devenu
 * invalide (deckInvalid) se change d'abord. En expert, s'il manque des PV au héros, il faut ensuite choisir (heal) : les
 * garder, ou revenir à tous ses PV contre une obligation de campagne tirée au hasard.
 */
async function play(campaign, { heal = null } = {}) {
  if (preparingId.value) return
  if (deckInvalid.value) {
    choosingDeck.value = true
    choosingHeal.value = false
    return
  }
  choosingDeck.value = false
  if (heal === null && healChoice.value) {
    choosingHeal.value = true
    return
  }
  preparingId.value = campaign.id
  error.value = ''
  try {
    const options = await campaignsStore.nextGameOptions(campaign, { heal: !!heal })
    await gameStore.ensureHeroSetAsideCards(options.hero, options.deckList)
    ui.launchGame(() => gameStore.newGame(options))
  } catch (failure) {
    error.value = failure.message
  } finally {
    preparingId.value = null
  }
}

/**
 * Abandonner ou effacer : un premier appui demande confirmation, le second retire la campagne de la liste
 * (abandonnée, elle ne reste pas affichée) ; l'abandon ferme la fenêtre sur l'accueil.
 */
function confirmThen(campaign, action) {
  if (confirming.value?.id !== campaign.id || confirming.value.action !== action) {
    confirming.value = { id: campaign.id, action }
    return
  }
  confirming.value = null
  campaignsStore.remove(campaign.id)
  if (action === 'abandon') ui.openIntro()
}
const isConfirming = (campaign, action) => confirming.value?.id === campaign.id && confirming.value.action === action
</script>

<template>
  <BaseModal :title="rows.length === 1 ? 'Campagne' : 'Campagnes'" wide without-zoom :class="{ 'no-campaign': !rows.length }">
    <template #title>
      <!-- plusieurs campagnes : à la place des épées, celle montrée sur leur nombre (« 1/2 ») -->
      <span v-if="rows.length > 1" class="title-count" aria-hidden="true">{{ page + 1 }}/{{ rows.length }}</span>
      <span v-else class="title-icon" aria-hidden="true">
        <img class="combat" :src="combatIconUrl" width="43.645" height="39.11" alt="" draggable="false">
        <img class="combat-ring" :src="combatRingUrl" width="44.45" height="44.45" alt="" draggable="false">
      </span>
      <span class="title-text">{{ rows.length === 1 ? 'Campagne' : 'Campagnes' }}<span v-if="rows.length > 1" class="sr-only">, {{ page + 1 }} sur {{ rows.length }}</span></span>
    </template>

    <div class="campaigns">
      <!-- les pages : un point par campagne (le jaune : celle montrée), et les flèches ; une seule campagne : rien,
           mais la place reste, la bande ne bouge pas -->
      <div v-if="rows.length === 1" class="pager" aria-hidden="true" />
      <nav v-else-if="rows.length" class="pager" aria-label="Vos campagnes">
        <div class="dots">
          <button v-for="(item, index) in rows" :key="item.campaign.id" type="button" class="dot" :aria-current="index === page ? 'true' : undefined"
            :aria-label="`Campagne ${index + 1} sur ${rows.length} : ${item.definition?.name ?? item.campaign.campaign}`" @click="goToPage(index)">
            <img :src="dotUrl" width="11" height="11" alt="" draggable="false">
          </button>
          <!-- le point jaune, par-dessus celui de la campagne montrée : il glisse d'un point à l'autre -->
          <img class="dot-on" :src="dotOnUrl" :style="{ '--at': page }" width="11" height="11" alt="" aria-hidden="true" draggable="false">
        </div>
        <div class="arrows">
          <button type="button" class="arrow previous" :disabled="page === 0" aria-label="Campagne précédente" @click="goToPage(page - 1)">
            <img :src="arrowUrl" width="35" height="38" alt="" draggable="false">
          </button>
          <button type="button" class="arrow" :disabled="page >= rows.length - 1" aria-label="Campagne suivante" @click="goToPage(page + 1)">
            <img :src="arrowUrl" width="35" height="38" alt="" draggable="false">
          </button>
        </div>
      </nav>

      <!-- la campagne montrée, sur sa bande ; la bande et le filigrane ne changent pas avec la campagne : ils sont à
           la scène. Chaque élément qui glisse (.slide) a sa place de gauche à droite (--x, de 0 à 7) ; sa rangée
           (--y) est celle de son bloc -->
      <div class="stage">
        <Transition name="emblem">
          <img v-if="emblemUrl" :key="emblemUrl" class="emblem" :src="emblemUrl" :style="{ '--turn': page }" width="331.367" height="331.367"
            alt="" aria-hidden="true" draggable="false">
        </Transition>
        <Transition :name="direction > 0 ? 'page-forward' : 'page-back'" :duration="{ enter: PAGE_ENTER_MS, leave: PAGE_LEAVE_MS }">
          <section v-if="row?.definition" :key="row.campaign.id" class="page">
            <header class="title-row">
              <CampaignRing class="slide" style="--x: 0" :won="row.progress.scenariosWon" :current="Math.min(row.progress.step + 1, row.progress.total)" :total="row.progress.total" />
              <h3 class="name slide" style="--x: 1">{{ row.definition.name }}</h3>
              <span v-if="row.campaign.expert" class="expert slide" style="--x: 2">
                <img class="expert-frame" :src="expertFrameUrl" alt="" width="88.1245" height="26" draggable="false">
                <img class="expert-dot" :src="expertDotUrl" alt="" width="6" height="6" draggable="false">
                <span class="expert-label">Expert</span>
                <img class="expert-bar" :src="expertBarUrl" alt="" width="56" height="3" draggable="false">
                <img class="expert-hook" :src="expertHookUrl" alt="" width="7.72742" height="7" draggable="false">
              </span>
              <span v-else class="sr-only">Standard</span>
              <span v-if="closedLabel" class="closed slide" style="--x: 3" :class="row.progress.status">{{ closedLabel }}</span>
            </header>

            <!-- le héros contre les méchants de la campagne, puis les jetons Retard -->
            <div class="versus">
              <span class="portrait hero slide" style="--x: 0" :title="heroTitle" role="img" :aria-label="heroTitle">
                <img v-if="heroPortrait.imageUrl" :src="heroPortrait.imageUrl" :style="cropStyle(heroPortrait.crop)" alt="" draggable="false">
                <span v-else class="hero-name">{{ heroName(row.campaign.hero) || row.campaign.hero }}</span>
              </span>
              <img class="vs slide" style="--x: 1" :src="vsLogoUrl" width="52.5131" height="44.0129" alt="contre" draggable="false">
              <ol class="villains" aria-label="Scénarios">
                <li v-for="(scenario, index) in row.progress.scenarios" :key="scenario.id" class="villain slide" :style="{ '--x': Math.min(index + 2, 6) }"
                  :class="[scenario.state, { current: isActive && scenario.state === 'next' }]" :title="scenarioTitle(scenario)">
                  <!-- le scénario à jouer : un appui lance la partie, comme « Continuer la campagne » -->
                  <button v-if="isActive && scenario.state === 'next'" type="button" class="portrait play" :disabled="!!preparingId || !!row.log.pending"
                    :aria-label="`Jouer le scénario ${index + 1} : ${villainOf(scenario.id)}`" @click="play(row.campaign)">
                    <img :src="portraitOf('villain', scenario.id).imageUrl" :style="cropStyle(portraitOf('villain', scenario.id).crop)" alt="" draggable="false">
                  </button>
                  <span v-else class="portrait" role="img" :aria-label="scenarioTitle(scenario)">
                    <img :src="portraitOf('villain', scenario.id).imageUrl" :style="cropStyle(portraitOf('villain', scenario.id).crop)" alt="" draggable="false">
                  </span>
                  <img v-if="index < row.progress.scenarios.length - 1 && scenario.state !== 'won'" class="link" :src="stepLinkUrl"
                    width="17" height="1" alt="" aria-hidden="true" draggable="false">
                </li>
              </ol>
              <ul v-if="stats.length" class="stats slide" style="--x: 7" aria-label="Noté au registre">
                <li v-for="stat in stats" :key="stat.label" class="stat" :title="stat.title">{{ stat.label }} <strong>{{ stat.value }}</strong></li>
              </ul>
            </div>

            <Transition name="swap" mode="out-in">
              <!-- une victoire dont l'amélioration reste à choisir -->
              <div v-if="row.log.pending && isActive" class="pending slide" style="--x: 3">
                <p class="pending-title">Victoire contre {{ villainOf(row.log.pending.scenario) }} : choisissez une {{ row.log.pending.choice.label }} pour continuer</p>
                <CampaignCards :card-ids="row.log.pending.choice.cardIds" :label="`Améliorations au choix (${row.log.pending.choice.label})`" selectable
                  @update:model-value="definitionId => campaignsStore.chooseUpgrade(row.log.pending.uid, definitionId)" />
              </div>
              <!-- le deck de la campagne : un autre deck du même héros -->
              <CampaignDeck v-else-if="choosingDeck && isActive" class="slide" style="--x: 3" :campaign="row.campaign" :prisoners="row.log.prisoners"
                :next-villain="villainOf(row.progress.nextScenario)" :disabled="!!preparingId" @close="choosingDeck = false" />
              <!-- campagne experte : il manque des PV au héros, à garder ou à rendre contre une obligation -->
              <div v-else-if="choosingHeal && healChoice && isActive" class="heal slide" style="--x: 3">
                <p class="heal-title">{{ heroName(row.campaign.hero) || row.campaign.hero }} commence {{ villainOf(row.progress.nextScenario) }} avec
                  {{ healChoice.current }} PV sur {{ healChoice.max }}</p>
                <p class="heal-note">En campagne experte, les PV du héros passent d’un scénario à l’autre. Revenir à tous ses PV coûte une
                  obligation de campagne tirée au hasard : mélangée dans votre paquet, elle reste secrète jusqu’à la fin du
                  scénario, puis rejoint le registre et votre paquet pour les scénarios suivants.</p>
                <div class="heal-actions">
                  <button type="button" class="modal-btn" :disabled="!!preparingId" @click="choosingHeal = false">Retour</button>
                  <span class="sp" />
                  <button type="button" class="modal-btn" :disabled="!!preparingId" @click="play(row.campaign, { heal: false })">Garder {{ healChoice.current }} PV</button>
                  <button type="button" class="modal-btn" :disabled="!!preparingId" @click="play(row.campaign, { heal: true })">Revenir à {{ healChoice.max }} PV, avec une obligation</button>
                </div>
              </div>
              <!-- le registre -->
              <div v-else class="board">
                <CampaignColumn class="slide" style="--x: 0" title="Cartes de campagne" :places="columns.cards" @zoom="showZoom">
                  <template #icon><img class="icon cards" :src="cardsIconUrl" width="35.9997" height="36.9968" alt="" draggable="false"></template>
                </CampaignColumn>
                <CampaignColumn class="slide" style="--x: 4" title="Armes expérimentales" :places="columns.weapons" lavender @zoom="showZoom">
                  <template #icon>
                    <span class="icon weapons" aria-hidden="true">
                      <img :src="weaponsIconUrl" width="36.0002" height="40" alt="" draggable="false">
                      <img class="core" :src="weaponsCoreUrl" width="5.34887" height="5.28743" alt="" draggable="false">
                    </span>
                  </template>
                </CampaignColumn>
                <CampaignColumn class="slide" style="--x: 7" title="Obligations de campagne" :places="columns.obligations" @zoom="showZoom">
                  <template #icon><img class="icon obligations" :src="obligationsIconUrl" width="36" height="30" alt="" draggable="false"></template>
                </CampaignColumn>
              </div>
            </Transition>
          </section>

          <!-- clé préfixée : deux branches d'un même v-if ne peuvent pas avoir la même clé -->
          <section v-else-if="row" :key="`inconnue-${row.campaign.id}`" class="page empty">
            <p class="note slide">Campagne inconnue de cette version de l’appli ({{ row.campaign.campaign }}).</p>
          </section>

          <!-- aucune campagne : un panneau dans la bande, le titre et une phrase, centrés -->
          <section v-else key="none" class="page none">
            <div class="none-panel slide">
              <h2>Aucune campagne pour l’instant</h2>
              <p>Vos campagnes sont gardées dans ce navigateur, connecté à votre compte,<br>vous les retrouvez sur tous vos
                appareils.</p>
            </div>
          </section>
        </Transition>
      </div>
    </div>

    <!-- les cartes de la place survolée, en grand, par-dessus la fenêtre (lues une fois : leur texte alternatif est
         sur la place) ; ici pour que la fenêtre reste la seule racine du composant (ses styles scopés l'atteignent) -->
    <Teleport to="body">
      <Transition name="card-zoom">
        <div v-if="zoom" class="card-zoom" :style="zoom.style" aria-hidden="true">
          <figure v-for="card in zoom.cards" :key="card.id" :class="{ gone: card.used || card.prisoner }">
            <img :src="imageUrlOfDefinition(card.id, card.back ? 'b' : '')" alt="" draggable="false">
            <figcaption v-if="card.used || card.prisoner">{{ card.used ? 'Utilisée' : 'En prison' }}</figcaption>
          </figure>
        </div>
      </Transition>
    </Teleport>

    <template #actions>
      <template v-if="row">
        <button v-if="isActive" type="button" class="modal-btn" title="La campagne abandonnée est retirée de la liste"
          @click="confirmThen(row.campaign, 'abandon')">
          {{ isConfirming(row.campaign, 'abandon') ? 'Confirmer l’abandon' : 'Abandonner' }}
        </button>
        <button v-else type="button" class="modal-btn" @click="confirmThen(row.campaign, 'remove')">
          {{ isConfirming(row.campaign, 'remove') ? 'Confirmer : effacer' : 'Effacer de la liste' }}
        </button>
      </template>
      <p v-if="error" class="form-alert" role="alert">{{ error }}</p>
      <span class="sp" />
      <button v-if="isActive" type="button" class="modal-btn" :aria-expanded="choosingDeck ? 'true' : 'false'" :disabled="!!preparingId || !!row.log.pending"
        title="Un autre deck du même héros pour le scénario suivant" @click="toggleDeck">Changer de deck</button>
      <button type="button" class="modal-btn" @click="ui.closeModal()">Fermer</button>
      <!-- l'action principale tant qu'aucune campagne en cours n'a son « Continuer la campagne » à côté -->
      <button type="button" class="modal-btn" :class="{ primary: !isActive }" @click="startNew">Créer une nouvelle campagne</button>
      <button v-if="isActive" type="button" class="modal-btn primary" :disabled="!!preparingId || !!row.log.pending || choosingHeal || (choosingDeck && deckInvalid)"
        :title="choosingHeal ? 'Choisissez d’abord les PV du héros' : choosingDeck && deckInvalid ? 'Choisissez d’abord un deck valide' : `Scénario suivant : ${villainOf(row.progress.nextScenario)}`"
        @click="play(row.campaign)">
        {{ preparingId === row.campaign.id ? 'Préparation…' : 'Continuer la campagne' }}
      </button>
    </template>
  </BaseModal>
</template>

<style scoped>
/* ---------- l'en-tête ---------- */
/* le titre : l'icône (44,45 px, deux calques) puis le mot, entre les petits traits de BaseModal (25 px d'eux) */
.title-icon { position: relative; flex: none; width: calc(44.45 * var(--su)); height: calc(44.45 * var(--su)); margin-left: calc(9 * var(--su)); }
.title-icon img { position: absolute; max-width: none; }
.combat { left: 0.92%; top: 6.01%; width: 98.19%; height: 87.98%; }
.combat-ring { inset: 0; width: 100%; height: 100%; }
.title-text { margin-right: calc(9 * var(--su)); }
/* plusieurs campagnes : « 1/2 » à la place de l'icône, à la même distance des traits (25 px), à un espace du mot
   (les 16 px d'écart du titre ramenés à 10) ; chiffres de même largeur : le titre ne bouge pas d'une campagne à l'autre */
.title-count { flex: none; margin: 0 calc(-6 * var(--su)) 0 calc(9 * var(--su)); font-variant-numeric: tabular-nums; white-space: nowrap; }

/* ---------- le contenu : de bord à bord de la fenêtre (100cqw), 27 px plus près de l'en-tête ---------- */
.campaigns {
  justify-self: start; width: 100cqw; margin: calc(-27 * var(--su)) calc((100% - 100cqw) / 2) 0;
  display: grid; align-content: start;
}
/* les pages : les points à 21 px du bord gauche, les flèches à 20 px du bord droit */
.pager {
  display: flex; align-items: center; justify-content: space-between; min-height: calc(38 * var(--su));
  padding: 0 calc(20 * var(--su)) 0 calc(21 * var(--su));
}
.dots { position: relative; display: flex; gap: calc(3.7 * var(--su)); }
/* le point jaune : un point (11 px) et un écart (3,7 px) par campagne ; il glisse sur la ligne des points */
.dot-on {
  position: absolute; left: 0; top: 0; width: calc(11 * var(--su)); height: calc(11 * var(--su)); pointer-events: none;
  transform: translateX(calc(var(--at) * 14.7 * var(--su))); transition: transform 280ms var(--ease-in-out);
}
.dot { position: relative; display: block; padding: 0; border: 0; background: none; }
/* la zone d'appui déborde du point (11 px) */
.dot::before { content: ''; position: absolute; inset: -6px -2px; }
.dot img { display: block; width: calc(11 * var(--su)); height: calc(11 * var(--su)); }
.dot:focus-visible { outline: 2px solid var(--yellow); outline-offset: 2px; border-radius: 50%; }
.arrows { display: flex; gap: calc(5 * var(--su)); }
.arrow { display: block; padding: 0; border: 0; background: none; transition: opacity 150ms ease, filter 150ms ease, transform 140ms var(--ease-out); }
.arrow img { display: block; width: calc(35 * var(--su)); height: calc(38 * var(--su)); }
.arrow.previous img { rotate: 180deg; }
.arrow:disabled { opacity: .4; cursor: default; }
.arrow:active:not(:disabled) { transform: scale(.95); }
.arrow:focus-visible { outline: 2px solid var(--yellow); outline-offset: 2px; border-radius: 4px; }
@media (hover: hover) and (pointer: fine) {
  .arrow:hover:not(:disabled) { filter: brightness(1.6); }
}

/* ---------- la bande de la campagne : 7 px sous les flèches, plus sombre, un filet en haut et en bas ---------- */
/* la scène : la bande et le filigrane ; les pages y glissent, coupées aux bords de la fenêtre (en largeur
   seulement : le filigrane déborde dessous) */
.stage { position: relative; isolation: isolate; display: grid; margin-top: calc(7 * var(--su)); overflow-x: clip; }
/* la bande passe par-dessus le filigrane (dessous, le contenu) */
.stage::before {
  content: ''; position: absolute; z-index: -1; inset: 0; pointer-events: none;
  background: rgb(21 24 53 / .4); border-block: 1px solid rgb(53 57 112 / .25);
}
.page {
  grid-area: 1 / 1; position: relative; min-width: 0;
  padding: calc(25 * var(--su)) calc(20 * var(--su)) calc(22 * var(--su)) calc(71 * var(--su));
}
/* le symbole de la campagne (Hydra), 331 px tourné de 22,6°, son centre à 290 px du bord droit ; d'une campagne à
   l'autre, il tourne de 8° (en arrière vers la suivante, comme une roue sous le contenu qui passe), plus lent que lui */
.emblem {
  position: absolute; z-index: -2; right: calc(124.6 * var(--su)); top: calc(104 * var(--su)); max-width: none; pointer-events: none;
  width: calc(331.367 * var(--su)); height: calc(331.367 * var(--su)); rotate: calc(22.61deg - var(--turn, 0) * 8deg);
  transition: rotate 700ms var(--ease-in-out);
}
/* une autre sorte de campagne : un filigrane fait place à l'autre, en fondu */
.emblem-enter-active, .emblem-leave-active { transition: rotate 700ms var(--ease-in-out), opacity 400ms ease; }
.emblem-enter-from, .emblem-leave-to { opacity: 0; }
.page.empty { padding-block: calc(40 * var(--su)); }
/* aucune campagne : la fenêtre à la hauteur de son contenu ; dans la bande, un panneau de la couleur du contenu
   (24 px sous son haut, 12 px au-dessus de son bas, 20 px des côtés), le titre et la phrase centrés, en blanc */
.modal.no-campaign :deep(.box.wide) { height: auto; }
.modal.no-campaign :deep(.box.wide .box-body) { padding-bottom: calc(var(--notch-h) + 22 * var(--su)); }
.page.none { padding: calc(24 * var(--su)) calc(20 * var(--su)) calc(12 * var(--su)); }
.none-panel {
  padding: calc(27 * var(--su)) calc(20 * var(--su)) calc(61 * var(--su));
  background: var(--body-bg); text-align: center; color: #fff;
}
.none-panel h2 { margin: 0; font: 600 max(18px, calc(23 * var(--su)))/1.45 var(--font-text); }
.none-panel p { max-width: none; margin: calc(26 * var(--su)) 0 0; font: max(15px, calc(18 * var(--su)))/1.22 var(--font-text); color: inherit; }

/* l'avancée, le nom (42 px, lavande) et le badge Expert, posé en exposant, 10 px après ; un filet dessous */
.title-row {
  display: flex; align-items: center; gap: calc(12 * var(--su)); padding-bottom: calc(11 * var(--su));
  border-bottom: 1px solid rgb(170 176 248 / .15);
}
.name {
  min-width: 0; margin: 0;
  font: italic 700 max(24px, calc(42 * var(--su)))/1.1 var(--font-display); letter-spacing: -.02em; text-transform: uppercase; color: #c2c3fd;
}
/* le badge Expert de la barre du haut (TopBar), à la même taille */
.expert { position: relative; align-self: flex-start; flex: none; width: 95.5px; height: 26px; margin: calc(-3 * var(--su)) 0 0 -2px; }
.expert > img { position: absolute; max-width: none; }
.expert-frame { left: 3.686px; top: 0; width: 88.1245px; height: 26px; }
.expert-dot { left: 20px; top: 8px; width: 6px; height: 6px; }
.expert-bar { left: 4.5px; top: 23px; width: 56px; height: 3px; transform: scaleX(-1); }
.expert-hook { left: 3.773px; top: 17px; width: 7.72742px; height: 7px; transform: scaleX(-1); }
.expert-label {
  position: absolute; left: 13px; top: -9px; width: 79px; height: 40px; display: grid; place-items: center;
  font: italic 500 16px/1 var(--font-display); letter-spacing: -.02em; text-transform: uppercase; color: #6567c6;
}
.closed { font: italic 700 max(16px, calc(20 * var(--su)))/1 var(--font-display); letter-spacing: -.02em; text-transform: uppercase; color: #8f91ea; }
.closed.won { color: var(--yellow); }

/* le héros (78 px), le VS (52,5 × 44) à 22 px de part et d'autre, puis les méchants : des cases de 86 px, 23 px
   entre elles, le portrait de 78 px au milieu ; Retard 37 px après. Un filet dessous */
.versus {
  display: flex; align-items: center; padding: calc(26 * var(--su)) 0 calc(31 * var(--su));
  border-bottom: 1px solid rgb(170 176 248 / .15);
}
.portrait {
  position: relative; flex: none; display: grid; place-items: center; overflow: hidden;
  width: calc(78 * var(--su)); height: calc(78 * var(--su));
  border: 1px solid #34426c; border-radius: 8px; background: #202651; box-shadow: 0 0 0 2px rgb(0 0 0 / .45);
}
.portrait img { position: absolute; max-width: none; }
.hero-name { padding: 4px; font: italic 700 max(12px, calc(15 * var(--su)))/1 var(--font-display); text-transform: uppercase; text-align: center; color: #fff; }
.vs { flex: none; width: calc(52.5131 * var(--su)); height: calc(44.0129 * var(--su)); margin: 0 calc(22.5 * var(--su)) 0 calc(22 * var(--su)); }
.villains { display: flex; gap: calc(23 * var(--su)); margin: 0; padding: 0; list-style: none; }
.villain { position: relative; display: grid; place-items: center; width: calc(86 * var(--su)); height: calc(86 * var(--su)); }
/* gagné : grisé ; à jouer : cerné de jaune (2 px, coins de 4 px), un bouton qui lance la partie : il s'éclaire
   et luit au survol, s'enfonce à l'appui */
.villain.won .portrait { filter: grayscale(1); opacity: .8; }
.portrait.play {
  padding: 0; border: 2px solid #ffc118; border-radius: 4px; cursor: pointer;
  transition: transform 140ms var(--ease-out), filter 150ms ease, box-shadow 150ms ease;
}
.portrait.play:active:not(:disabled) { transform: scale(.96); }
.portrait.play:disabled { cursor: default; }
.portrait.play:focus-visible { outline: 2px solid var(--yellow); outline-offset: 3px; }
@media (hover: hover) and (pointer: fine) {
  .portrait.play:hover:not(:disabled) { filter: brightness(1.12); box-shadow: 0 0 0 2px rgb(0 0 0 / .45), 0 0 14px rgb(255 193 24 / .5); }
}
/* le pointillé qui relie un méchant pas encore battu au suivant, au milieu de l'écart */
.link { position: absolute; left: calc(100% + 3 * var(--su)); top: 50%; width: calc(17 * var(--su)); height: 1px; max-width: none; }
/* ce que le registre a noté (Retard, Sbires, PV en expert), 37 px après les méchants, 20 px entre eux */
.stats { display: flex; flex-wrap: wrap; gap: calc(8 * var(--su)) calc(20 * var(--su)); margin: 0 0 0 calc(37 * var(--su)); padding: 0; list-style: none; }
.stat {
  display: flex; align-items: center; gap: calc(8 * var(--su));
  font: 700 max(13px, calc(16 * var(--su)))/1.2 var(--font-text); letter-spacing: -.02em; text-transform: uppercase; color: #c2c3fd;
}
.stat strong {
  display: grid; place-items: center; min-width: calc(40 * var(--su)); padding: calc(8 * var(--su)); border-radius: 4px;
  background: rgb(63 64 121 / .25); font-size: max(18px, calc(24 * var(--su))); font-weight: 700; line-height: 1.2; white-space: nowrap;
}

/* le registre : trois colonnes égales, 24 px entre elles, 35 px sous le filet */
.board { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: calc(24 * var(--su)); padding-top: calc(35 * var(--su)); min-height: calc(180 * var(--su)); }
.icon { flex: none; display: block; max-width: none; }
.icon.cards { width: calc(36 * var(--su)); height: calc(37 * var(--su)); }
.icon.weapons { position: relative; width: calc(36 * var(--su)); height: calc(40 * var(--su)); }
.icon.weapons img { position: absolute; inset: 0; width: 100%; height: 100%; max-width: none; }
.icon.weapons img.core { inset: auto; left: 42.57%; top: 43.39%; width: 14.86%; height: 13.22%; }
.icon.obligations { width: calc(36 * var(--su)); height: calc(30 * var(--su)); }
.pending { display: grid; gap: 10px; margin-top: calc(24 * var(--su)); padding: 12px; border: 1px dashed rgb(255 194 25 / .5); border-radius: 8px; }
.pending-title { margin: 0; font-weight: 600; color: var(--yellow); }
/* expert : les PV du héros à garder ou à rendre, à la place du registre */
.heal {
  display: grid; gap: 10px; margin-top: calc(24 * var(--su)); padding: 14px 16px; min-height: calc(150 * var(--su)); align-content: start;
  border: 1px dashed rgb(194 195 253 / .35); border-radius: 8px; background: rgb(21 24 53 / .35);
}
.heal-title { margin: 0; font: italic 700 max(18px, calc(22 * var(--su)))/1.15 var(--font-display); letter-spacing: -.02em; text-transform: uppercase; color: #c2c3fd; }
.heal-note { max-width: 68ch; margin: 0; color: var(--muted); line-height: 1.45; }
.heal-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-top: 6px; }
.heal-actions .sp { flex: 1; }

/* ---------- une autre campagne ----------
   Celle qui part glisse de 40 px dans le sens des flèches et s'efface (240 ms) ; ses filets disparaissent tout de
   suite : ceux de la nouvelle, au même endroit, restent immobiles. La nouvelle arrive de 72 px, élément par élément :
   une vague qui part du bord d'arrivée (vers la suivante, le contenu vient de la droite et la vague part de la gauche,
   le bord qui mène ; vers la précédente, l'inverse), 22 ms par place, 30 ms par rangée ; chaque élément glisse
   480 ms et paraît en 300 ms, après 60 ms, le temps que l'autre se soit presque effacée. Hors changement, chaque
   élément garde une transition courte : une page interrompue (des appuis rapides) repart d'où elle en est. */
.title-row { --y: 0; }
.versus { --y: 1; }
.board, .pending, .heal, .deck { --y: 2; }
.slide { transition: opacity 200ms var(--ease-out), transform 240ms var(--ease-out); }
.page-forward-enter-active .slide, .page-back-enter-active .slide { transition: opacity 300ms var(--ease-out), transform 480ms var(--ease-out); }
.page-forward-enter-active .slide { transition-delay: calc(60ms + var(--x, 0) * 22ms + var(--y, 0) * 30ms); }
.page-back-enter-active .slide { transition-delay: calc(60ms + (7 - var(--x, 0)) * 22ms + var(--y, 0) * 30ms); }
.page-forward-enter-from .slide { opacity: 0; transform: translateX(calc(72 * var(--su))); }
.page-back-enter-from .slide { opacity: 0; transform: translateX(calc(-72 * var(--su))); }
.page-forward-leave-active, .page-back-leave-active { transition: opacity 200ms var(--ease-out), transform 240ms var(--ease-out); pointer-events: none; }
.page-forward-leave-active :is(.title-row, .versus), .page-back-leave-active :is(.title-row, .versus) { border-bottom-color: transparent; }
.page-forward-leave-to { opacity: 0; transform: translateX(calc(-40 * var(--su))); }
.page-back-leave-to { opacity: 0; transform: translateX(calc(40 * var(--su))); }
/* sur une même campagne, le registre, le choix du deck et celui des PV (expert) se remplacent : l'un s'efface (120 ms), l'autre
   paraît en montant de 6 px (200 ms) */
.swap-enter-active { transition: opacity 200ms var(--ease-out), transform 200ms var(--ease-out); }
.swap-leave-active { transition: opacity 120ms var(--ease-out); }
.swap-enter-from { opacity: 0; transform: translateY(calc(6 * var(--su))); }
.swap-leave-to { opacity: 0; }

/* le pied : « Abandonner » (ou « Effacer de la liste ») à 20 px du bord gauche de la fenêtre, comme « Continuer la
   campagne » du bord droit, et non à sa marge (--pad, 10 %) */
.modal :deep(.box-actions) { padding-left: calc(20 * var(--su)); }

/* ---------- les cartes de la place survolée, en grand (250 px de large au plus, 40 % de la hauteur de l'écran) ----------
   Elles paraissent en 150 ms, depuis la place (transform-origin) ; d'une place à l'autre, elles changent sur
   place, sans rejouer leur entrée ; elles s'effacent en 100 ms. */
.card-zoom {
  position: fixed; z-index: 1600; display: flex; gap: 12px; pointer-events: none;
}
.card-zoom figure { display: grid; justify-items: center; gap: 6px; width: var(--zoom-w); margin: 0; }
.card-zoom img {
  display: block; width: 100%; aspect-ratio: 63 / 88; object-fit: cover; border-radius: 10px;
  box-shadow: 0 18px 40px -8px rgb(6 7 20 / .8), 0 2px 6px rgb(0 0 0 / .4);
}
.card-zoom .gone img { filter: grayscale(1); }
.card-zoom figcaption {
  padding: 2px 8px; border-radius: 4px; background: rgb(21 24 53 / .9);
  font: italic 700 14px/20px var(--font-display); letter-spacing: -.02em; text-transform: uppercase; color: #c2c3fd;
}
.card-zoom-enter-active { transition: opacity 150ms var(--ease-out), transform 150ms var(--ease-out); }
.card-zoom-leave-active { transition: opacity 100ms var(--ease-out); }
.card-zoom-enter-from { opacity: 0; transform: scale(.96); }
.card-zoom-leave-to { opacity: 0; }

/* écran moyen : les méchants et le registre passent à la ligne plutôt que de déborder */
@media (max-width: 1100px) {
  .versus { flex-wrap: wrap; row-gap: 12px; }
  .board { grid-template-columns: repeat(auto-fit, minmax(calc(300 * var(--su)), 1fr)); row-gap: 20px; }
}
/* téléphones : la bande à 16 px des bords ; pas de filigrane */
@media (max-width: 700px) {
  .page { padding-inline: 16px; }
  .title-row { flex-wrap: wrap; }
  .villains { flex-wrap: wrap; }
  .emblem { display: none; }
}
/* mouvements réduits : un fondu sur place, sans vague ; le filigrane ne tourne pas, le point jaune saute */
@media (prefers-reduced-motion: reduce) {
  .page-forward-enter-from .slide, .page-back-enter-from .slide, .page-forward-leave-to, .page-back-leave-to { transform: none; }
  .page-forward-enter-active .slide, .page-back-enter-active .slide { transition-delay: 60ms; }
  .emblem { rotate: 22.61deg; }
  .dot-on { transition: none; }
  .card-zoom-enter-from, .swap-enter-from { transform: none; }
}
</style>
