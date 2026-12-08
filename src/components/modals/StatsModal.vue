<script setup>
// La page « Statistiques » (« Statistiques » du menu de l'accueil) : les parties finies du joueur, héros par héros.
// Connecté, celles de son compte (stores/account.js loadStats, calculées par le serveur, private/player.php stats) ;
// sinon, celles gardées dans ce navigateur (stores/finishedGames.js, game/playerStats.js statsOfGames). Grande
// fenêtre (wide), centrée sur tout l'écran ; d'où viennent les parties est rappelé à droite de l'en-tête.
// En tête, les totaux : parties, victoires, défaites, pourcentage de victoires et méchants battus. Puis la grille
// (game/playerStats.js heroBoard), un tableau : une ligne par héros joué, du plus joué au moins joué (son portrait,
// son nom, ses parties) ; sur le reste de la ligne, tous les méchants (statsScenarios : ceux de « Nouvelle partie »,
// puis ceux d'une partie finie qui n'y sont plus), chacun avec une petite tête de mort s'il a été battu au moins
// une fois, et dessous le score, victoires – défaites ; jamais affronté par ce héros, il est éteint. Seule la grille
// défile (les totaux et la légende restent en place), les noms des méchants en tête des colonnes. Un appui sur un méchant affronté ouvre
// le détail (stats/StatsDecks.vue) : les decks du héros qui l'ont affronté, avec leurs affinités, les précons
// signalés, et leurs pourcentages de victoires et de défaites ; refermé, le focus revient à la case.
import { ref, computed, watch, nextTick } from 'vue'
import BaseModal from './BaseModal.vue'
import StatsDecks from './stats/StatsDecks.vue'
import { portraitOf, cropStyle } from './setup/portraits.js'
import { SCENARIOS, heroName } from '../../game/data.js'
import { ONLINE_PRECONS } from '../../game/precons.js'
import { statsOfGames, statsScenarios, heroBoard, decksAgainst, winRate } from '../../game/playerStats.js'
import { useAccountStore } from '../../stores/account.js'
import { useFinishedGamesStore } from '../../stores/finishedGames.js'
import { useUiStore } from '../../stores/ui.js'
import skullUrl from '../../assets/stats/skull.svg'

const accountStore = useAccountStore()
const finishedGames = useFinishedGamesStore()
const ui = useUiStore()

/* ---------- les parties : celles du compte, ou celles du navigateur ---------- */

const signedIn = computed(() => !!accountStore.account)
/** La session n'est pas encore vérifiée (ouverture de l'appli) : on ne sait pas encore quelles parties montrer. */
const checking = computed(() => accountStore.available && !accountStore.checked)
const loading = ref(false)
const error = ref('')
async function loadAccountStats() {
  loading.value = true
  error.value = ''
  try {
    await accountStore.loadStats()
  } catch (failure) {
    error.value = failure.message
  } finally {
    loading.value = false
  }
}
// connecté (dès l'ouverture, ou une fois la session vérifiée) : les statistiques du compte, si elles sont à relire
watch(signedIn, isSignedIn => { if (isSignedIn && !accountStore.stats) loadAccountStats() }, { immediate: true })

/** Les statistiques montrées : {totals, decks}, ou null tant que celles du compte ne sont pas lues. */
const stats = computed(() => (signedIn.value ? accountStore.stats : statsOfGames(finishedGames.games)))
const source = computed(() => (signedIn.value ? `Compte de ${accountStore.account.name}` : 'Parties de ce navigateur'))

/* ---------- la grille ---------- */

const plural = (count, word) => `${count} ${word}${count > 1 ? 's' : ''}`
const onlinePrecon = heroId => ONLINE_PRECONS.find(precon => precon.id === heroId)
/** Le nom d'un héros : celui de la table, sinon celui de son précon lu sur MarvelCDB, sinon son identifiant. */
const heroLabel = heroId => heroName(heroId) || onlinePrecon(heroId)?.name || heroId

/**
 * Les méchants, en colonnes : {id, name, scenarioTitle (le titre du scénario, s'il diffère du nom du méchant, ou
 * null), title (pour l'infobulle : « Crossbones · Attaque sur le Mont Athéna »), portrait}.
 */
const villains = computed(() => statsScenarios(stats.value).map(id => {
  const scenario = SCENARIOS.find(candidate => candidate.id === id)
  const name = scenario?.villainName ?? id
  const scenarioTitle = scenario?.title && scenario.title !== name ? scenario.title : null
  return { id, name, scenarioTitle, title: scenarioTitle ? `${name} · ${scenarioTitle}` : name, portrait: portraitOf('villain', id) }
}))
/** Les lignes : heroBoard, avec le nom et le portrait de chaque héros. */
const rows = computed(() => heroBoard(stats.value, villains.value.map(villain => villain.id)).map(row => ({
  ...row, label: heroLabel(row.hero), portrait: portraitOf('hero', row.hero, onlinePrecon(row.hero)?.heroCode)
})))
const totals = computed(() => {
  const { played = 0, wins = 0 } = stats.value?.totals ?? {}
  const beaten = villains.value.filter((_, index) => rows.value.some(row => row.cells[index].beaten)).length
  return { played, wins, losses: played - wins, rate: winRate({ played, wins }), beaten }
})

const scoreLabel = cell => `${plural(cell.wins, 'victoire')}, ${plural(cell.losses, 'défaite')}`
function cellLabel(row, cell, villain) {
  if (!cell.played) return `${row.label} n’a pas encore affronté ${villain.name}`
  return `${row.label} contre ${villain.name} : ${scoreLabel(cell)}${cell.beaten ? ', méchant battu' : ''}. Voir les decks`
}

/* ---------- le détail d'une case ---------- */

/** La case ouverte : {row, villain, decks}, ou null. */
const detail = ref(null)
let opener = null
function openDetail(row, villain, event) {
  opener = event.currentTarget
  detail.value = { row, villain, decks: decksAgainst(stats.value, row.hero, villain.id) }
}
function closeDetail() {
  detail.value = null
  nextTick(() => opener?.focus({ preventScroll: true }))
}
</script>

<template>
  <BaseModal title="Statistiques" wide without-zoom>
    <template #header>
      <p class="source">{{ source }}</p>
    </template>

    <div class="stats-page">
      <p v-if="checking || loading" class="note" role="status">Chargement des statistiques…</p>
      <p v-else-if="error" class="form-alert" role="alert">{{ error }}
        <button type="button" class="link-btn" @click="loadAccountStats">Réessayer</button></p>
      <template v-else-if="stats">
        <ul class="totals" aria-label="Totaux">
          <li class="total">Parties <strong>{{ totals.played }}</strong></li>
          <li class="total">Victoires <strong class="win">{{ totals.wins }}</strong></li>
          <li class="total">Défaites <strong class="loss">{{ totals.losses }}</strong></li>
          <li class="total">Réussite <strong>{{ totals.played ? `${totals.rate} %` : '–' }}</strong></li>
          <li class="total">Méchants battus <strong>{{ totals.beaten }} / {{ villains.length }}</strong></li>
        </ul>

        <p v-if="!totals.played" class="empty note">Aucune partie finie pour l’instant. Une partie compte à sa fin (victoire,
          héros battu ou manigance achevée) ; « Annuler » sur la fenêtre de fin la retire.</p>

        <div v-else class="board-scroll scroll-y">
          <table class="board">
            <caption class="sr-only">Chaque héros contre chaque méchant : victoires et défaites. Un méchant affronté s’ouvre sur
              les decks qui l’ont combattu.</caption>
            <colgroup>
              <col class="hero-col">
              <col v-for="villain in villains" :key="villain.id">
            </colgroup>
            <thead>
              <tr>
                <th scope="col" class="corner">Héros</th>
                <th v-for="villain in villains" :key="villain.id" scope="col" class="villain-head" :title="villain.title">
                  <span>{{ villain.name }}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in rows" :key="row.hero">
                <th scope="row" class="hero">
                  <span class="hero-inner">
                    <span class="portrait hero-portrait" aria-hidden="true">
                      <img v-if="row.portrait.imageUrl" :src="row.portrait.imageUrl" :style="cropStyle(row.portrait.crop)" alt="" draggable="false">
                      <span v-else class="initials">{{ row.label.slice(0, 2) }}</span>
                    </span>
                    <span class="hero-text">
                      <span class="hero-name">{{ row.label }}</span>
                      <span class="hero-score">{{ plural(row.played, 'partie') }} · {{ winRate(row) }} %</span>
                    </span>
                  </span>
                </th>
                <td v-for="(cell, index) in row.cells" :key="cell.scenario" class="cell">
                  <button v-if="cell.played" type="button" class="villain played" :class="{ beaten: cell.beaten }"
                    :title="cellLabel(row, cell, villains[index])" :aria-label="cellLabel(row, cell, villains[index])"
                    @click="openDetail(row, villains[index], $event)">
                    <span class="frame">
                      <span class="portrait">
                        <img v-if="villains[index].portrait.imageUrl" :src="villains[index].portrait.imageUrl"
                          :style="cropStyle(villains[index].portrait.crop)" alt="" draggable="false">
                      </span>
                      <span v-if="cell.beaten" class="skull"><img :src="skullUrl" width="24" height="24" alt="" draggable="false"></span>
                    </span>
                    <span class="score" aria-hidden="true"><span class="win">{{ cell.wins }}</span><span class="dash">–</span><span class="loss">{{ cell.losses }}</span></span>
                  </button>
                  <span v-else class="villain unplayed" role="img" :title="cellLabel(row, cell, villains[index])" :aria-label="cellLabel(row, cell, villains[index])">
                    <span class="frame">
                      <span class="portrait">
                        <img v-if="villains[index].portrait.imageUrl" :src="villains[index].portrait.imageUrl"
                          :style="cropStyle(villains[index].portrait.crop)" alt="" draggable="false">
                      </span>
                    </span>
                    <span class="score" aria-hidden="true">–</span>
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <p v-if="totals.played" class="legend note">
          <span class="skull small" aria-hidden="true"><img :src="skullUrl" width="24" height="24" alt="" draggable="false"></span>
          méchant battu au moins une fois · <span class="win">victoires</span> – <span class="loss">défaites</span> · un appui sur un
          méchant affronté montre les decks qui l’ont combattu</p>
        <p v-if="!signedIn && accountStore.available" class="note">Les parties finies sans être connecté sont gardées dans ce navigateur.
          Connecté, la page montre celles de votre compte, sur tous vos appareils.
          <button type="button" class="link-btn" @click="ui.openModal('account', { view: 'stats' })">Se connecter</button></p>
      </template>
    </div>

    <template #actions>
      <span class="sp" />
      <button type="button" class="modal-btn" @click="ui.closeModal()">Fermer</button>
    </template>

    <StatsDecks v-if="detail" :hero-label="detail.row.label" :hero-portrait="detail.row.portrait" :villain="detail.villain"
      :decks="detail.decks" @close="closeDetail" />
  </BaseModal>
</template>

<style scoped>
/* ---------- l'en-tête : d'où viennent les parties, à droite, à 20 px du bord, à la hauteur du titre ---------- */
.source {
  position: absolute; top: calc(48 * var(--su)); right: calc(24 * var(--su)); margin: 0;
  font: 600 max(12px, calc(14 * var(--su)))/1.2 var(--font-text); color: var(--muted);
}

/* ---------- le contenu : presque de bord à bord de la fenêtre (24 px des bords, et non à sa marge de 10 %) ----------
   Il prend toute la hauteur du milieu de la fenêtre, qui ne défile plus : la grille défile seule, entre les totaux et
   la légende ; elle prend la place qu'il lui faut, au plus celle qui reste */
.modal :deep(.box-body) { overflow: hidden; grid-template-rows: minmax(0, 1fr); }
.stats-page {
  width: calc(100cqw - 48 * var(--su)); min-height: 0; margin-inline: calc((100% - 100cqw) / 2 + 24 * var(--su));
  display: grid; grid-template-rows: auto minmax(0, max-content); grid-auto-rows: auto; gap: calc(16 * var(--su)); align-content: start;
}
.board-scroll { min-height: 0; overflow: auto; overscroll-behavior: contain; padding-right: 4px; }
.stats-page > p { margin: 0; }
.win { color: var(--yellow); }
.loss { color: #ff7d7d; }

/* les totaux, comme ce que note le registre d'une campagne (CampaignsModal) */
.totals { display: flex; flex-wrap: wrap; gap: calc(10 * var(--su)) calc(28 * var(--su)); margin: 0; padding: 0; list-style: none; }
.total {
  display: flex; align-items: center; gap: calc(8 * var(--su));
  font: 700 max(13px, calc(16 * var(--su)))/1.2 var(--font-text); letter-spacing: -.02em; text-transform: uppercase; color: #c2c3fd;
}
.total strong {
  display: grid; place-items: center; min-width: calc(44 * var(--su)); padding: calc(6 * var(--su)) calc(10 * var(--su)); border-radius: 4px;
  background: rgb(63 64 121 / .25); font-size: max(18px, calc(24 * var(--su))); line-height: 1.2; white-space: nowrap; color: #fff;
}
.total strong.win { color: var(--yellow); }
.total strong.loss { color: #ff7d7d; }
.empty { padding: calc(30 * var(--su)) 0; text-align: center; }

/* ---------- la grille : la colonne des héros, puis une colonne égale par méchant ---------- */
.board { width: 100%; table-layout: fixed; border-collapse: separate; border-spacing: 0; }
.hero-col { width: max(150px, calc(214 * var(--su))); }
/* les noms des méchants restent en haut quand la grille défile, sur le fond du contenu */
thead th {
  position: sticky; top: 0; z-index: 2;
  padding: 0 calc(3 * var(--su)) calc(10 * var(--su)); vertical-align: bottom;
  background: #1c2144; border-bottom: 1px solid rgb(170 176 248 / .15);
  font: italic 700 max(12px, calc(15 * var(--su)))/1.05 var(--font-display); letter-spacing: -.01em; text-transform: uppercase; color: var(--label);
}
.corner { text-align: left; padding-left: calc(4 * var(--su)); }
/* deux lignes au plus : « Kraven le Chasseur », « L'Homme Absorbant » */
.villain-head span { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; text-align: center; overflow-wrap: anywhere; }
tbody tr + tr :is(th, td) { border-top: 1px solid rgb(52 66 108 / .55); }
tbody :is(th, td) { padding: calc(10 * var(--su)) calc(3 * var(--su)); vertical-align: middle; }

/* le héros : son portrait, son nom, ses parties */
.hero { text-align: left; font-weight: 400; }
.hero-inner { display: flex; align-items: center; gap: calc(12 * var(--su)); min-width: 0; }
.portrait {
  position: relative; display: grid; place-items: center; overflow: hidden; aspect-ratio: 1;
  border: 1px solid #34426c; border-radius: 6px; background: #202651; box-shadow: 0 0 0 2px rgb(0 0 0 / .45);
}
.portrait img { position: absolute; max-width: none; }
.hero-portrait { flex: none; width: max(40px, calc(58 * var(--su))); }
.initials { font: italic 700 18px/1 var(--font-display); text-transform: uppercase; color: #fff; }
.hero-text { display: grid; gap: 2px; min-width: 0; }
.hero-name {
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  font: italic 700 max(15px, calc(21 * var(--su)))/1.05 var(--font-display); letter-spacing: -.01em; text-transform: uppercase; color: #fff;
}
.hero-score { font-size: max(11px, calc(13 * var(--su))); color: var(--muted); white-space: nowrap; }

/* un méchant : son portrait (la tête de mort en haut à droite s'il a été battu), et dessous le score */
.cell { text-align: center; }
.villain {
  display: inline-grid; justify-items: center; gap: calc(5 * var(--su)); width: 100%; max-width: calc(76 * var(--su));
  padding: calc(4 * var(--su)) 0; border: 0; border-radius: 6px; background: none; color: inherit; font: inherit;
}
.frame { position: relative; display: block; width: min(100%, calc(58 * var(--su))); min-width: 30px; }
.villain .portrait { width: 100%; }
.score {
  display: flex; gap: 3px; justify-content: center;
  font: 700 max(13px, calc(17 * var(--su)))/1 var(--font-display); font-variant-numeric: tabular-nums;
}
.dash { color: var(--muted); }
/* jamais affronté : éteint */
.unplayed .portrait { border-color: rgb(52 66 108 / .5); box-shadow: none; }
.unplayed .portrait img { filter: grayscale(1) brightness(.55); opacity: .3; }
.unplayed .score { color: #4b4f94; }
/* affronté : un bouton qui ouvre le détail ; il s'éclaire et luit au survol, s'enfonce à l'appui */
.played { cursor: pointer; transition: transform 140ms var(--ease-out); }
.played .portrait { transition: border-color 150ms ease, box-shadow 150ms ease, filter 150ms ease; }
.played:active { transform: scale(.96); }
.played:focus-visible { outline: 2px solid var(--yellow); outline-offset: 2px; }
@media (hover: hover) and (pointer: fine) {
  .played:hover .portrait { filter: brightness(1.12); border-color: var(--yellow); box-shadow: 0 0 0 2px rgb(0 0 0 / .45), 0 0 14px rgb(255 193 24 / .45); }
}
/* la tête de mort : un disque rouge, cerné du fond, à cheval sur le coin haut droit du portrait */
.skull {
  position: absolute; top: calc(-7 * var(--su)); right: calc(-7 * var(--su)); z-index: 1;
  display: grid; place-items: center; width: max(17px, calc(24 * var(--su))); aspect-ratio: 1;
  border: 2px solid #1c2144; border-radius: 50%; background: var(--red-ui); box-shadow: 0 1px 3px rgb(0 0 0 / .5);
}
.skull img { width: 72%; height: auto; }
/* la légende, sur une ligne si elle tient (main.css limite les paragraphes des fenêtres à 68 caractères) */
.legend { max-width: none; }
.skull.small { position: static; display: inline-grid; width: 18px; margin-right: 2px; border-width: 1px; vertical-align: -4px; }

@media (prefers-reduced-motion: reduce) {
  .played, .played .portrait { transition: none; }
  .played:active { transform: none; }
}
</style>
