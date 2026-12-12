<script setup>
// La page « Tableau de chasse » (« Tableau de chasse » du menu de l'accueil, maquette Figma « Statistiques ») : les parties
// finies du joueur. Connecté, celles de son compte (stores/account.js loadStats, calculées par le serveur,
// private/player.php stats) ; sinon, celles gardées dans ce navigateur (stores/finishedGames.js, game/playerStats.js
// statsOfGames). Grande fenêtre (wide), centrée sur tout l'écran.
// Deux écrans, sous le même haut : l'emblème des victoires (sur son fond : des ailes, une étoile couronnée, un
// cercle), les victoires sur les parties et le bandeau « Victoires », le pourcentage à droite du mot ; à droite, la
// difficulté, Standard ou Expert (statsOfMode : tout ne compte que les parties de cette difficulté ; la page s'ouvre
// sur Standard, sauf si toutes les parties sont en expert).
//  1. Les héros : l'emblème compte toutes les parties ; dessous, les héros joués à cette difficulté, du plus joué au
//     moins joué (game/playerStats.js heroBoard), en vignettes (portrait, nom, victoires sur parties), qui arrivent
//     en vague à l'ouverture puis rangée par rangée au défilement, puis d'où viennent les parties (le compte, ou ce
//     navigateur, avec « Connectez-vous »), au milieu, au bout du défilement. Un appui sur un héros ouvre son écran.
//     Sans aucune partie finie : sous l'emblème (0/0), « Aucune partie finie pour l'instant. », et rien d'autre.
//     Connecté, si ce navigateur garde des parties jouées sans compte, en tête : les ajouter au compte ?
//     (account/LocalGamesOffer.vue ; ajoutées, la page compte avec elles).
//  2. Un héros (maquette) : l'emblème ne compte que ses parties ; à gauche, sa carte d'identité, inclinée ; à droite,
//     tous les méchants (statsScenarios : ceux de « Nouvelle partie », puis ceux d'une partie finie qui n'y sont plus),
//     dix par rangée au plus, chacun avec son nom au-dessus, une médaille s'il a été vaincu au moins une fois, et
//     dessous le score, victoires/défaites ; jamais affronté par ce héros à cette difficulté, il est éteint. Un appui
//     sur un méchant affronté ouvre le détail (stats/StatsDecks.vue) : les decks du héros qui l'ont affronté à cette
//     difficulté, une pastille au laurier jaune (a gagné) ou bleue (n'a fait que perdre), leurs affinités, les
//     précons signalés, leurs victoires et leurs défaites ;
//     refermé, le focus revient à la case. « Retour », au pied, ramène aux héros, le focus sur sa vignette.
// Seul le bas défile (l'emblème reste en place).
import { ref, computed, watch, nextTick, useId, onBeforeUnmount } from 'vue'
import BaseModal from './BaseModal.vue'
import StatsDecks from './stats/StatsDecks.vue'
import LocalGamesOffer from './account/LocalGamesOffer.vue'
import { portraitOf, cropStyle } from './setup/portraits.js'
import { SCENARIOS, heroName } from '../../game/data.js'
import { ONLINE_PRECONS } from '../../game/precons.js'
import { STATS_MODES, statsOfGames, statsOfMode, statsScenarios, heroBoard, decksAgainst, winRate } from '../../game/playerStats.js'
import { useAccountStore } from '../../stores/account.js'
import { useFinishedGamesStore } from '../../stores/finishedGames.js'
import { useUiStore } from '../../stores/ui.js'
import medalUrl from '../../assets/stats/medaille.svg'
import emblemUrl from '../../assets/stats/embleme-fond.webp'

const accountStore = useAccountStore()
const finishedGames = useFinishedGamesStore()
const ui = useUiStore()
const modeName = useId()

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

/** Toutes les statistiques : {totals, decks}, ou null tant que celles du compte ne sont pas lues. */
const allStats = computed(() => (signedIn.value ? accountStore.stats : statsOfGames(finishedGames.games)))

/* ---------- la difficulté : Standard ou Expert ---------- */

const MODE_LABELS = { standard: 'Standard', expert: 'Expert' }
const chosenMode = ref(null)
/** Celle choisie ; avant tout choix, Standard, sauf si toutes les parties sont en expert. */
const mode = computed({
  get: () => chosenMode.value
    ?? (!statsOfMode(allStats.value, 'standard')?.totals.played && statsOfMode(allStats.value, 'expert')?.totals.played ? 'expert' : 'standard'),
  set: value => { chosenMode.value = value }
})
const modeLabel = computed(() => MODE_LABELS[mode.value].toLowerCase())
/** Les statistiques montrées : celles de la difficulté choisie. */
const stats = computed(() => statsOfMode(allStats.value, mode.value))

/* ---------- les héros et les méchants ---------- */

const plural = (count, word) => `${count} ${word}${count > 1 ? 's' : ''}`
const onlinePrecon = heroId => ONLINE_PRECONS.find(precon => precon.id === heroId)
/** Le nom d'un héros : celui de la table, sinon celui de son précon lu sur MarvelCDB, sinon son identifiant. */
const heroLabel = heroId => heroName(heroId) || onlinePrecon(heroId)?.name || heroId
/** Son portrait ; sans recadrage, l'image entière est sa carte d'identité. */
const heroPortrait = heroId => portraitOf('hero', heroId, onlinePrecon(heroId)?.heroCode)

/**
 * Les méchants, dans l'ordre de la grille : {id, name, scenarioTitle (le titre du scénario, s'il diffère du nom du
 * méchant, ou null), title (pour l'infobulle : « Crossbones · Attaque sur le Mont Athéna »), portrait}.
 */
const villains = computed(() => statsScenarios(stats.value).map(id => {
  const scenario = SCENARIOS.find(candidate => candidate.id === id)
  const name = scenario?.villainName ?? id
  const scenarioTitle = scenario?.title && scenario.title !== name ? scenario.title : null
  return { id, name, scenarioTitle, title: scenarioTitle ? `${name} · ${scenarioTitle}` : name, portrait: portraitOf('villain', id) }
}))
/** Les héros joués à cette difficulté (heroBoard), avec leur nom et leur portrait. */
const rows = computed(() => heroBoard(stats.value, villains.value.map(villain => villain.id)).map(row => ({
  ...row, label: heroLabel(row.hero), portrait: heroPortrait(row.hero)
})))
const anyGame = computed(() => !!allStats.value?.totals?.played)

/* ---------- les deux écrans : les héros, puis un héros ---------- */

/** Le héros choisi (2e écran), ou null (1er écran). */
const heroId = ref(null)
/** Sa ligne ; sans partie à cette difficulté, une ligne vide (tous les méchants éteints). */
const heroRow = computed(() => {
  if (!heroId.value) return null
  return rows.value.find(row => row.hero === heroId.value) ?? {
    hero: heroId.value, played: 0, wins: 0, beatenCount: 0, label: heroLabel(heroId.value), portrait: heroPortrait(heroId.value),
    cells: villains.value.map(villain => ({ scenario: villain.id, played: 0, wins: 0, losses: 0, beaten: false }))
  }
})
// Le bouton appuyé disparaît avec son écran : le focus va, une fois l'écran suivant entré (Transition, after-enter),
// au nom du héros (lu par les lecteurs d'écran), ou au retour à la vignette du héros quitté
const heroHeading = ref(null)
const statsPage = ref(null)
/** {heading: true} ou {hero: identifiant} : où mettre le focus à l'entrée de l'écran ; null sinon. */
let focusOnEnter = null
function openHero(id) {
  focusOnEnter = { heading: true }
  heroId.value = id
}
function backToHeroes() {
  focusOnEnter = { hero: heroId.value }
  heroId.value = null
}
function screenEntered() {
  const target = focusOnEnter
  focusOnEnter = null
  const element = target?.heading ? heroHeading.value
    : target?.hero && statsPage.value?.querySelector(`[data-hero="${CSS.escape(target.hero)}"]`)
  element?.focus({ preventScroll: true })
}

/* ---------- l'arrivée des vignettes des héros ----------
   Chaque vignette arrive une fois (elle monte un peu et apparaît, CSS .arrived), quand elle entre dans la zone qui
   défile (un cinquième visible), en vague avec celles qui arrivent en même temps : rangée par rangée, de gauche à
   droite, 35 ms d'un cran à l'autre (la diagonale : rangée + colonne), 10 crans au plus. À l'ouverture, les
   vignettes visibles arrivent ainsi ; au défilement, chaque rangée qui entre ; au changement de difficulté, toutes
   repartent. Revenir d'un héros ne les rejoue pas. Sans IntersectionObserver, elles sont là d'emblée. */
const STAGGER_MS = 35
const STAGGER_STEPS = 10
/** Les vignettes arrivées : héros → retard de son arrivée, en ms. */
const arrived = ref(new Map())
const staged = typeof IntersectionObserver !== 'undefined'
/** La zone qui défile du 1er écran (null sur l'écran d'un héros) : la racine de l'observateur. */
const heroesArea = ref(null)
let tileObserver = null
function tilesArrive(entries) {
  const coming = entries.filter(entry => entry.isIntersecting)
  if (!coming.length) return
  const top = entry => entry.boundingClientRect.top
  coming.sort((a, b) => top(a) - top(b) || a.boundingClientRect.left - b.boundingClientRect.left)
  const next = new Map(arrived.value)
  let row = 0
  let column = 0
  let rowTop = top(coming[0])
  for (const entry of coming) {
    if (top(entry) - rowTop > 4) {
      row++
      column = 0
      rowTop = top(entry)
    }
    next.set(entry.target.dataset.tile, Math.min(row + column, STAGGER_STEPS) * STAGGER_MS)
    column++
    tileObserver.unobserve(entry.target)
  }
  arrived.value = next
}
// à l'entrée du 1er écran et quand la liste change : suivre les vignettes pas encore arrivées
watch([heroesArea, rows], ([area]) => {
  if (!staged) return
  if (tileObserver?.root !== area) {
    tileObserver?.disconnect()
    tileObserver = area ? new IntersectionObserver(tilesArrive, { root: area, threshold: .2 }) : null
  }
  for (const tile of area?.querySelectorAll('.heroes li') ?? []) {
    if (!arrived.value.has(tile.dataset.tile)) tileObserver.observe(tile)
  }
}, { flush: 'post' })
watch(mode, () => { arrived.value = new Map() })
onBeforeUnmount(() => tileObserver?.disconnect())

/** Ce que compte l'emblème : toutes les parties (1er écran) ou celles du héros (2e). */
const shown = computed(() => {
  const { played = 0, wins = 0 } = heroRow.value ?? stats.value?.totals ?? {}
  return { played, wins, rate: winRate({ played, wins }) }
})
const summaryLabel = computed(() => `${heroRow.value ? `${heroRow.value.label} : ` : ''}${plural(shown.value.wins, 'victoire')} sur `
  + `${plural(shown.value.played, 'partie')} en ${modeLabel.value}${shown.value.played ? `, ${shown.value.rate} %` : ''}`)

const heroTileLabel = row => `${row.label} : ${plural(row.wins, 'victoire')} sur ${plural(row.played, 'partie')}. Voir son tableau de chasse`
const scoreLabel = cell => `${plural(cell.wins, 'victoire')}, ${plural(cell.losses, 'défaite')}`
function cellLabel(row, cell, villain) {
  if (!cell.played) return `${row.label} n’a pas encore affronté ${villain.name} en ${modeLabel.value}`
  return `${row.label} contre ${villain.name} : ${scoreLabel(cell)}${cell.beaten ? ', méchant vaincu' : ''}. Voir les decks`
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
  <BaseModal title="Tableau de chasse" wide without-zoom>
    <div ref="statsPage" class="stats-page">
      <!-- l'accentuation des portraits (#stats-sharpen, aussi dans stats/StatsDecks.vue) : les scans des cartes
           (394 × 560, en JPEG) sont doux une fois réduits ; un filtre de netteté léger, appliqué à la taille d'affichage -->
      <svg class="filters" width="0" height="0" aria-hidden="true" focusable="false">
        <filter id="stats-sharpen" color-interpolation-filters="sRGB">
          <feConvolveMatrix order="3" kernelMatrix="0 -0.5 0 -0.5 3 -0.5 0 -0.5 0" edgeMode="duplicate" preserveAlpha="true" />
        </filter>
      </svg>
      <p v-if="checking || loading" class="note" role="status">Chargement du tableau de chasse…</p>
      <p v-else-if="error" class="form-alert" role="alert">{{ error }}
        <button type="button" class="link-btn" @click="loadAccountStats">Réessayer</button></p>
      <template v-else-if="stats">
        <!-- l'emblème des victoires, au milieu ; la difficulté à droite -->
        <div class="summary">
          <div class="emblem">
            <img class="emblem-art" :src="emblemUrl" width="277" height="162" alt="" draggable="false">
            <p class="count" aria-hidden="true"><span class="count-wins">{{ shown.wins }}</span><span class="count-played">/{{ shown.played }}</span></p>
            <p class="banner" aria-hidden="true">
              <span class="banner-word"><span class="banner-text">Victoires</span><span v-if="shown.played" class="rate">{{ shown.rate }}%</span></span>
            </p>
            <p class="sr-only" aria-live="polite">{{ summaryLabel }}</p>
          </div>
          <div class="modes" role="radiogroup" aria-label="Difficulté">
            <label v-for="option in STATS_MODES" :key="option">
              <input v-model="mode" type="radio" :name="modeName" :value="option">
              <span>{{ MODE_LABELS[option] }}</span>
            </label>
          </div>
        </div>

        <Transition name="screen" mode="out-in" @after-enter="screenEntered">
          <!-- 1er écran : les héros joués, puis d'où viennent les parties, au bout du défilement ; sans partie, une
               phrase et rien d'autre -->
          <section v-if="!heroRow" key="heroes" class="screen" aria-label="Héros joués">
            <div ref="heroesArea" class="scroll-area scroll-y">
              <!-- connecté, si ce navigateur garde des parties jouées sans compte : les ajouter au compte ? -->
              <LocalGamesOffer v-if="signedIn" class="offer" />
              <p v-if="!anyGame" class="empty">Aucune partie finie pour l’instant.</p>
              <p v-else-if="!rows.length" class="empty">Aucune partie finie en {{ modeLabel }} pour l’instant.</p>
              <template v-else>
                <p class="list-title" aria-hidden="true">Choisissez un héros</p>
                <ul class="heroes" :class="{ staged }">
                  <li v-for="row in rows" :key="row.hero" :data-tile="row.hero" :class="{ arrived: arrived.has(row.hero) }"
                    :style="{ '--delay': `${arrived.get(row.hero) ?? 0}ms` }">
                    <button type="button" class="hero-tile" :data-hero="row.hero" :title="heroTileLabel(row)" :aria-label="heroTileLabel(row)"
                      @click="openHero(row.hero)">
                      <span class="portrait" aria-hidden="true">
                        <img v-if="row.portrait.imageUrl" :src="row.portrait.imageUrl" :style="cropStyle(row.portrait.crop)" alt="" draggable="false">
                        <span v-else class="initials">{{ row.label.slice(0, 2) }}</span>
                      </span>
                      <span class="hero-name" aria-hidden="true"><span>{{ row.label }}</span></span>
                      <span class="score" aria-hidden="true"><span class="win">{{ row.wins }}</span><span class="of">/{{ row.played }}</span></span>
                    </button>
                  </li>
                </ul>
              </template>
              <p v-if="anyGame && signedIn" class="note source">Les parties du compte de {{ accountStore.account.name }}, sur tous vos appareils.</p>
              <p v-else-if="anyGame" class="note source">Le tableau de chasse provient des informations conservées dans votre
                navigateur.<template v-if="accountStore.available"><br>Soyez connecté pour retrouver votre tableau de chasse sur
                tous vos appareils.<br><button type="button" class="link-btn" @click="ui.openModal('account', { view: 'stats' })">Connectez-vous</button></template></p>
            </div>
          </section>

          <!-- 2e écran (maquette) : la carte du héros, et ses méchants -->
          <section v-else :key="`hero-${heroRow.hero}`" class="screen" :aria-label="heroRow.label">
            <h3 ref="heroHeading" class="sr-only" tabindex="-1">{{ heroRow.label }}</h3>
            <div class="scroll-area scroll-y">
              <div class="hero-board">
                <div class="hero-card" aria-hidden="true">
                  <img v-if="heroRow.portrait.imageUrl" :src="heroRow.portrait.imageUrl" width="394" height="560" alt="" draggable="false">
                  <span v-else class="card-fallback">{{ heroRow.label }}</span>
                </div>
                <!-- dix méchants par rangée au plus : le nom en haut, le portrait, le score en bas -->
                <ul class="villains">
                  <li v-for="(cell, index) in heroRow.cells" :key="cell.scenario">
                    <button v-if="cell.played" type="button" class="villain played" :class="{ beaten: cell.beaten }"
                      :title="cellLabel(heroRow, cell, villains[index])" :aria-label="cellLabel(heroRow, cell, villains[index])"
                      @click="openDetail(heroRow, villains[index], $event)">
                      <span class="villain-name" aria-hidden="true"><span>{{ villains[index].name }}</span></span>
                      <span class="frame">
                        <span class="portrait">
                          <img v-if="villains[index].portrait.imageUrl" :src="villains[index].portrait.imageUrl"
                            :style="cropStyle(villains[index].portrait.crop)" alt="" draggable="false">
                        </span>
                        <span v-if="cell.beaten" class="medal"><img :src="medalUrl" width="17" height="29" alt="" draggable="false"></span>
                      </span>
                      <span class="score" aria-hidden="true"><span class="win">{{ cell.wins }}</span><span class="of">/{{ cell.losses }}</span></span>
                    </button>
                    <span v-else class="villain unplayed" role="img" :title="cellLabel(heroRow, cell, villains[index])"
                      :aria-label="cellLabel(heroRow, cell, villains[index])">
                      <span class="villain-name" aria-hidden="true"><span>{{ villains[index].name }}</span></span>
                      <span class="frame">
                        <span class="portrait">
                          <img v-if="villains[index].portrait.imageUrl" :src="villains[index].portrait.imageUrl"
                            :style="cropStyle(villains[index].portrait.crop)" alt="" draggable="false">
                        </span>
                      </span>
                      <span class="score" aria-hidden="true">–</span>
                    </span>
                  </li>
                </ul>
              </div>
              <p v-if="!heroRow.played" class="empty-mode note">Aucune partie de {{ heroRow.label }} en {{ modeLabel }} pour l’instant.</p>
            </div>
          </section>
        </Transition>
      </template>
    </div>

    <template #actions>
      <button v-if="heroRow" type="button" class="modal-btn" @click="backToHeroes">Retour</button>
      <span class="sp" />
      <button type="button" class="modal-btn" @click="ui.closeModal()">Fermer</button>
    </template>

    <StatsDecks v-if="detail" :hero-label="detail.row.label" :hero-portrait="detail.row.portrait" :villain="detail.villain"
      :decks="detail.decks" :mode-label="MODE_LABELS[mode]" @close="closeDetail" />
  </BaseModal>
</template>

<style scoped>
/* ---------- le contenu : presque de bord à bord de la fenêtre (24 px des bords, et non à sa marge de 10 %) ----------
   Il prend toute la hauteur du milieu de la fenêtre, qui ne défile plus : le bas d'un écran défile seul, sous
   l'emblème ; il prend la place qu'il lui faut, au plus celle qui reste */
.modal :deep(.box-body) { position: relative; overflow: hidden; grid-template-rows: minmax(0, 1fr); }
/* la fenêtre, plus haute que « Nouvelle partie » (850 px au lieu de 794 sur 1920 × 1080) : la 2e rangée de héros
   s'y voit en entier, scores compris ; sur un écran bas, elle s'approche des bords (5 % de la hauteur au lieu de 10) */
.modal :deep(.box.wide) { height: min(100%, max(640px, calc(850 * var(--u)))); }
@media (max-height: 800px) {
  .modal { padding-block: max(16px, 5svh); }
}
/* le fond illustré (maquette : un ciel étoilé, src/assets/modal/fond-modal.webp, 1158 × 393), du filet qui ferme le
   haut jusqu'au pied, de bord à bord, en couvrant la zone depuis son haut ; sous le contenu (le corps est un contexte
   d'empilement : son clip-path). Le filet est à l'avancée de l'en-tête + 184 px du haut du corps, à toutes les
   hauteurs d'écran (36 px de marge, − 66, + 214 de haut ; sur un écran bas, 21 − 51 + 214) */
.modal :deep(.box-body)::before {
  content: ''; position: absolute; z-index: -1; inset: calc(var(--notch-h) + 184 * var(--su) - 1px) 0 0;
  background: url('../../assets/modal/fond-modal.webp') center top / cover no-repeat; pointer-events: none;
}
.stats-page {
  width: calc(100cqw - 48 * var(--su)); min-height: 0; margin-inline: calc((100% - 100cqw) / 2 + 24 * var(--su));
  display: grid; grid-template-rows: auto minmax(0, max-content); gap: calc(16 * var(--su)); align-content: start;
}
.screen { min-height: 0; display: grid; grid-template-rows: minmax(0, max-content); grid-auto-rows: auto; gap: calc(16 * var(--su)); align-content: start; }
/* le pied : « Retour » à 20 px du bord gauche, comme « Fermer » du bord droit (de même dans CampaignsModal) */
.modal :deep(.box-actions) { padding-left: calc(20 * var(--su)); }
/* la médaille et la carte inclinée débordent un peu de leur case : le défilement leur laisse de la place */
.scroll-area { min-height: 0; overflow: auto; overscroll-behavior: contain; padding: calc(12 * var(--su)) 4px calc(12 * var(--su)) 0; }
/* d'où viennent les parties : au bout du défilement, 50 px sous les héros ; au milieu du bloc, une phrase par ligne
   (main.css limite les paragraphes des fenêtres à 68 caractères) */
.source { max-width: none; margin-top: calc(50 * var(--su)); text-align: center; }
.win { color: var(--yellow); }
.of { color: #c2c3fd; }
/* pas de partie (maquette) : une phrase au milieu, en lavande, le haut de ses lettres à 56 px du filet */
.empty {
  max-width: none; padding: calc(22 * var(--su)) 0 calc(30 * var(--su)); text-align: center;
  font: 600 max(16px, calc(21 * var(--su)))/1.3 var(--font-text); color: var(--label);
}
.empty-mode { margin-top: calc(16 * var(--su)); max-width: none; text-align: center; }
/* connecté, la question des parties de ce navigateur (account/LocalGamesOffer.vue) : un panneau au milieu, au-dessus
   des héros, la question puis les deux boutons ; répondue, la réponse seule */
.offer {
  display: grid; gap: calc(16 * var(--su)); justify-items: center; box-sizing: border-box;
  width: min(100%, max(420px, calc(640 * var(--su)))); margin: 0 auto calc(28 * var(--su));
  padding: calc(20 * var(--su)) calc(24 * var(--su)); border: 1px solid #303365; border-radius: 6px;
  background: rgb(28 33 68 / .92); text-align: center;
}
.offer :deep(p) { max-width: none; font: max(15px, calc(18 * var(--su)))/1.3 var(--font-text); color: #fff; }
.offer :deep(.ask) { display: block; }
.offer :deep(.form-success) { padding: 0; border: 0; background: none; }
.offer :deep(.form-alert) { font-size: 14px; text-align: left; }
.offer :deep(.form-actions) { justify-content: center; }

/* d'un écran à l'autre : un fondu, l'écran qui arrive glisse un peu */
.screen-enter-active, .screen-leave-active { transition: opacity 160ms var(--ease-out), transform 160ms var(--ease-out); }
.screen-enter-from { opacity: 0; transform: translateY(6px); }
.screen-leave-to { opacity: 0; }

/* ---------- le haut (maquette) : l'emblème au milieu ; la difficulté à droite ----------
   Les mesures de la maquette, en pixels (--su) : l'emblème fait 277 × 204 ; un filet de bord à bord le ferme.
   L'emblème descend de 13 px : ce qui s'en voit (de la couronne au bas du bandeau) est à mi-hauteur entre le bord
   de l'en-tête et le filet */
.summary { position: relative; height: calc(214 * var(--su)); margin-top: calc(-66 * var(--su)); }
@media (max-height: 800px) {
  .summary { margin-top: calc(-51 * var(--su)); }
}
.summary::after {
  content: ''; position: absolute; bottom: 0; left: calc(-24 * var(--su)); right: calc(-24 * var(--su));
  height: 1px; background: rgb(53 57 112 / .25);
}
.emblem { position: absolute; top: calc(13 * var(--su)); left: 50%; width: calc(277.145 * var(--su)); height: calc(204 * var(--su)); transform: translateX(-50%); }
/* le fond de l'emblème (ailes, étoile couronnée, cercle ; embleme-fond.webp, 277 × 162, son fond bleu rendu
   transparent) : toute la largeur, 32 px sous le haut, l'étoile à sa place de la maquette */
.emblem-art {
  position: absolute; left: 0; top: calc(32 * var(--su)); width: calc(277 * var(--su)); height: calc(162 * var(--su));
  max-width: none; pointer-events: none; user-select: none;
}
/* les victoires (jaune, 60 px) sur les parties (lavande, 40 px), sur leur ligne de base */
.count {
  position: absolute; left: 50%; top: calc(63 * var(--su)); transform: translateX(-50%);
  display: flex; align-items: baseline; gap: calc(3 * var(--su)); white-space: nowrap;
  font-family: var(--font-display); font-style: italic; font-weight: 700; line-height: 1.2; letter-spacing: -.02em;
}
.count-wins { font-size: calc(60 * var(--su)); color: var(--yellow); }
.count-played { font-size: calc(40 * var(--su)); color: #c2c3fd; }
/* le bandeau : rouge au milieu, fondu dans le bleu nuit des deux côtés ; le mot blanc qui grisonne vers le bas, au
   milieu, et à sa droite le pourcentage, dans un cadre jaune, un peu plus haut que lui */
.banner {
  position: absolute; left: 50%; top: calc(130 * var(--su)); width: calc(314 * var(--su)); height: calc(40 * var(--su));
  transform: translateX(-50%); display: grid; place-items: center;
  background: linear-gradient(90deg, #191e3d, #860909 47.115%, #191e3a); box-shadow: 0 4px 4px rgb(0 0 0 / .25);
}
.banner-word { position: relative; display: block; }
.banner-text {
  display: block;
  font: italic 700 calc(36 * var(--su))/1.2 var(--font-display); letter-spacing: -.02em; text-transform: uppercase;
  background: linear-gradient(180deg, #fff 44.828%, #999); -webkit-background-clip: text; background-clip: text; color: transparent;
  filter: drop-shadow(0 0 4px rgb(0 0 0 / .25));
}
.rate {
  position: absolute; left: calc(100% + 8 * var(--su)); top: calc(5 * var(--su));
  padding: 1px 4px; border: 1px solid var(--yellow); border-radius: 2px; white-space: nowrap;
  font: italic 700 max(11px, calc(14 * var(--su)))/1.2 var(--font-display); letter-spacing: -.02em; color: var(--yellow);
}
/* les chiffres au milieu de leur cadre. text-box rogne la ligne de la hauteur des capitales (0,7 em dans Barlow
   Condensed) à la ligne de base ; la taille de la police (--fs), l'intérieur du cadre (--h : 1,2 em + 2 px, comme
   au-dessus) et la ligne de base (--k, depuis le haut de l'intérieur) tombent sur des pixels entiers, pour que le
   navigateur les arrondisse ensemble, où que tombe le cadre. --k : à mi-hauteur des chiffres ; sur un écran à
   l'échelle 1, 0,2 px plus bas (--rate-bias : le lissage des polices y remonte les chiffres d'un pixel à 14 px).
   Mesuré de 11 à 20 px, aux échelles 1, 1,25, 1,5 et 2 : un pixel d'écart au plus à l'échelle 1 (deux avant) */
@supports (text-box: trim-both cap alphabetic) {
  .rate {
    --fs: max(11px, round(nearest, calc(14 * var(--su)), 1px));
    --h: round(nearest, calc(1.2 * var(--fs) + 2px), 1px);
    --k: round(nearest, calc((var(--h) + .7 * var(--fs)) / 2 + var(--rate-bias, 0px)), 1px);
    font-size: var(--fs); line-height: 1; text-box: trim-both cap alphabetic;
    padding-block: calc(var(--k) - .7 * var(--fs)) calc(var(--h) - var(--k));
  }
  @media (max-resolution: 1.1dppx) {
    .rate { --rate-bias: .2px; }
  }
}
/* la difficulté : deux boutons à filet fin, à droite, à la hauteur du bas du bandeau ; le choix fait est plein */
.modes { position: absolute; right: 0; top: calc(156 * var(--su)); display: flex; gap: 10px; }
.modes label { position: relative; cursor: pointer; }
.modes input { position: absolute; opacity: 0; pointer-events: none; }
.modes span {
  display: block; padding: 10px; border: 1px solid #303365; border-radius: 4px;
  font: 500 14px/1.2 var(--font-text); text-transform: uppercase; color: #c2c3fd;
  transition: background-color 150ms ease, color 150ms ease;
}
.modes input:checked + span { background: rgb(48 51 101 / .85); color: #fff; }
.modes input:focus-visible + span { outline: 2px solid var(--yellow); outline-offset: 2px; }
@media (hover: hover) and (pointer: fine) {
  .modes label:hover input:not(:checked) + span { background: rgb(48 51 101 / .4); color: #fff; }
}

/* ---------- les portraits (héros et méchants) : un carré découpé dans la carte ---------- */
.portrait {
  position: relative; display: grid; place-items: center; overflow: hidden; aspect-ratio: 1;
  border: 1px solid #34426c; border-radius: 6px; background: #202651; box-shadow: 0 0 0 2px rgb(0 0 0 / .45);
}
.portrait img { position: absolute; max-width: none; }
/* plus nets (le filtre en tête de la page) : les portraits des héros, des méchants affrontés, et la carte du héros ;
   un méchant jamais affronté garde son gris. Le SVG du filtre ne prend pas de place */
.filters { position: absolute; width: 0; height: 0; overflow: hidden; }
.hero-tile .portrait img, .played .portrait img, .hero-card img { filter: url(#stats-sharpen); }
.initials { font: italic 700 18px/1 var(--font-display); text-transform: uppercase; color: #fff; }
.score {
  display: flex; justify-content: center;
  font: 700 max(13px, calc(17 * var(--su)))/1 var(--font-display); font-variant-numeric: tabular-nums;
}
/* un bouton : il s'éclaire et luit au survol, s'enfonce à l'appui */
.hero-tile, .played { cursor: pointer; transition: transform 140ms var(--ease-out); }
.hero-tile .portrait, .played .portrait { transition: border-color 150ms ease, box-shadow 150ms ease, filter 150ms ease; }
.hero-tile:active, .played:active { transform: scale(.96); }
.hero-tile:focus-visible, .played:focus-visible { outline: 2px solid var(--yellow); outline-offset: 2px; }
@media (hover: hover) and (pointer: fine) {
  :is(.hero-tile, .played):hover .portrait {
    filter: brightness(1.12); border-color: var(--yellow); box-shadow: 0 0 0 2px rgb(0 0 0 / .45), 0 0 14px rgb(255 193 24 / .45);
  }
}

/* ---------- 1er écran : les héros joués, en vignettes, au milieu ---------- */
.list-title {
  max-width: none; margin-bottom: calc(18 * var(--su)); text-align: center;
  font: italic 700 max(12px, calc(16 * var(--su)))/1.05 var(--font-display); letter-spacing: -.01em; text-transform: uppercase; color: var(--label);
}
/* une grille au milieu, autant de colonnes que de héros (au plus ce qui tient) ; chaque vignette prend trois rangées
   de la grille (sous-grille) : les noms d'une rangée de vignettes ont la même hauteur (deux lignes si l'un en
   prend deux), les scores restent alignés */
.heroes {
  --tile: max(84px, calc(118 * var(--su)));
  display: grid; grid-template-columns: repeat(auto-fit, var(--tile)); justify-content: center;
  gap: calc(24 * var(--su)) calc(18 * var(--su)); margin: 0; padding: 0; list-style: none;
}
.heroes li { display: grid; grid-row: span 3; grid-template-rows: subgrid; row-gap: 0; }
.hero-tile {
  display: grid; grid-row: span 3; grid-template-rows: subgrid; row-gap: calc(7 * var(--su)); justify-items: center;
  width: var(--tile); padding: calc(3 * var(--su)) 0; border: 0; border-radius: 6px; background: none; color: inherit; font: inherit;
}
.hero-tile .portrait { width: max(64px, calc(96 * var(--su))); }
.hero-name {
  display: grid; align-items: start; width: 100%;
  font: italic 700 max(13px, calc(17 * var(--su)))/1.05 var(--font-display); letter-spacing: -.01em; text-transform: uppercase; color: #fff;
}
.hero-name span { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; overflow-wrap: anywhere; text-align: center; }
.hero-tile .score { font-size: max(15px, calc(20 * var(--su))); }
/* l'arrivée d'une vignette (script : « l'arrivée des vignettes ») : en attendant, cachée, 20 px plus bas et un peu
   plus petite, sans transition (quand la difficulté change, elle s'efface d'un coup avant de revenir) ; elle arrive
   en 300 ms, après son retard (--delay). Une vignette qui a le focus est toujours là. Mouvement réduit : le fondu
   seul */
.heroes.staged li:not(.arrived, :focus-within) { opacity: 0; transform: translateY(calc(20 * var(--su))) scale(.94); }
.heroes.staged li.arrived {
  transition: opacity 240ms var(--ease-out), transform 300ms var(--ease-out);
  transition-delay: var(--delay);
}
@media (prefers-reduced-motion: reduce) {
  .heroes.staged li:not(.arrived, :focus-within) { transform: none; }
  .heroes.staged li.arrived { transition: opacity 200ms ease; transition-delay: var(--delay); }
}

/* ---------- 2e écran (maquette) : la carte du héros, inclinée, puis ses méchants ---------- */
.hero-board {
  display: grid; grid-template-columns: max(150px, calc(214 * var(--su))) minmax(0, 1fr); align-items: center;
  padding-top: calc(12 * var(--su));
}
.hero-card { justify-self: start; width: max(110px, calc(176 * var(--su))); margin-left: calc(4 * var(--su)); rotate: 4deg; }
.hero-card img {
  display: block; width: 100%; height: auto; aspect-ratio: 394 / 560; object-fit: cover;
  border-radius: calc(9 * var(--su)); box-shadow: 0 0 0 2px rgb(0 0 0 / .45), 0 8px 18px rgb(0 0 0 / .45);
}
.card-fallback {
  display: grid; place-items: center; aspect-ratio: 394 / 560; padding: 8px; border: 1px solid #34426c; border-radius: calc(9 * var(--su));
  background: #202651; text-align: center; font: italic 700 18px/1.1 var(--font-display); text-transform: uppercase; color: #fff;
}
/* les méchants : dix par rangée au plus, les suivants dessous */
.villains {
  display: grid; grid-template-columns: repeat(10, minmax(0, 1fr)); gap: calc(14 * var(--su)) calc(6 * var(--su));
  margin: 0; padding: 0; list-style: none;
}
.villains li { display: grid; justify-items: center; min-width: 0; }
/* un méchant : son nom, son portrait (la médaille en haut à droite s'il a été vaincu), et dessous le score */
.villain {
  display: grid; justify-items: center; gap: calc(5 * var(--su)); width: 100%; max-width: calc(86 * var(--su));
  padding: calc(3 * var(--su)) 0; border: 0; border-radius: 6px; background: none; color: inherit; font: inherit;
}
/* deux lignes au plus (« Kraven le Chasseur », « L'Homme Absorbant ») ; la place de deux lignes toujours prise, pour
   que les portraits d'une rangée restent alignés, le nom collé au portrait */
.villain-name {
  display: grid; align-items: end; width: 100%; min-height: 2.1em;
  font: italic 700 max(11px, calc(14 * var(--su)))/1.05 var(--font-display); letter-spacing: -.01em; text-transform: uppercase; color: var(--label);
}
.villain-name span { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; overflow-wrap: anywhere; text-align: center; }
.frame { position: relative; display: block; width: min(100%, calc(58 * var(--su))); min-width: 30px; }
.villain .portrait { width: 100%; }
/* jamais affronté : éteint */
.unplayed .villain-name { opacity: .45; }
.unplayed .portrait { border-color: rgb(52 66 108 / .5); box-shadow: none; }
.unplayed .portrait img { filter: grayscale(1) brightness(.55); opacity: .3; }
.unplayed .score { color: #4b4f94; }
/* la médaille : un disque rouge, cerné du fond, à cheval sur le coin haut droit du portrait. Largeur et hauteur
   fixées toutes les deux (--medal) : la médaille, plus haute que large, ne l'étire pas en ovale */
.medal {
  --medal: max(18px, calc(26 * var(--su)));
  position: absolute; top: calc(-8 * var(--su)); right: calc(-8 * var(--su)); z-index: 1;
  display: grid; place-items: center; box-sizing: border-box; width: var(--medal); height: var(--medal); overflow: hidden;
  border: 2px solid #1c2144; border-radius: 50%; background: var(--red-ui); box-shadow: 0 1px 3px rgb(0 0 0 / .5);
}
.medal img { width: auto; height: calc(var(--medal) * .6); }

@media (prefers-reduced-motion: reduce) {
  .hero-tile, .played, .hero-tile .portrait, .played .portrait, .screen-enter-active, .screen-leave-active { transition: none; }
  .hero-tile:active, .played:active { transform: none; }
  .screen-enter-from { transform: none; }
}
</style>
