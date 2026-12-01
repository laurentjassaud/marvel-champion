<script setup>
// Le volet Statistiques de « Mon compte » (AccountModal) : les parties finies du joueur (stores/account.js
// loadStats, calculées par le serveur, private/player.php stats). En tête, le total. Puis par deck, précon ou deck
// perso, du plus récemment joué au plus ancien : parties et victoires, et, dépliées, ses adversaires. Puis par
// adversaire, du plus joué au moins joué : parties et victoires, et, dépliées, par affinité du deck joué. Les
// dépliants sont des <details> : clavier et lecteurs d'écran sans rien de plus.
import { ref, onMounted } from 'vue'
import { useAccountStore } from '../../../stores/account.js'
import { aspectsLabel, deckStatLabel, opponentLabel, winRateLabel } from '../../../game/playerStats.js'

const accountStore = useAccountStore()
const loading = ref(false)
const error = ref('')

/** « 58 % » ; « – » sans partie. */
const rate = ({ played, wins }) => (played ? `${Math.round((100 * wins) / played)} %` : '–')

onMounted(async () => {
  if (accountStore.stats) return
  loading.value = true
  try {
    await accountStore.loadStats()
  } catch (failure) {
    error.value = failure.message
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div class="stats">
    <p v-if="loading" class="note" role="status">Chargement des statistiques…</p>
    <p v-else-if="error" class="form-alert" role="alert">{{ error }}</p>
    <template v-else-if="accountStore.stats">
      <p class="total">
        <strong>{{ accountStore.stats.totals.played }} partie{{ accountStore.stats.totals.played > 1 ? 's' : '' }}</strong>
        <span v-if="accountStore.stats.totals.played"> · {{ winRateLabel(accountStore.stats.totals) }}</span>
      </p>
      <p v-if="!accountStore.stats.totals.played" class="note">Aucune partie finie pour l’instant. Une partie compte à sa fin
        (victoire, héros battu ou manigance achevée), quand vous êtes connecté ; « Annuler » sur la fenêtre de fin la retire.</p>
      <template v-else>
        <h3 class="section">Par deck</h3>
        <details v-for="deck in accountStore.stats.decks" :key="deck.key" class="stat-line">
          <summary>
            <span class="name">{{ deckStatLabel(deck) }}</span>
            <span class="aspect">{{ aspectsLabel(deck.aspects) }}</span>
            <span class="score">{{ deck.wins }} / {{ deck.played }}<span class="rate">{{ rate(deck) }}</span></span>
          </summary>
          <table class="detail">
            <thead><tr><th scope="col">Adversaire</th><th scope="col">Parties</th><th scope="col">Victoires</th><th scope="col">%</th></tr></thead>
            <tbody>
              <tr v-for="opponent in deck.opponents" :key="opponent.scenario">
                <th scope="row">{{ opponentLabel(opponent.scenario) }}</th><td>{{ opponent.played }}</td><td>{{ opponent.wins }}</td><td>{{ rate(opponent) }}</td>
              </tr>
            </tbody>
          </table>
        </details>

        <h3 class="section">Par adversaire</h3>
        <details v-for="opponent in accountStore.stats.opponents" :key="opponent.scenario" class="stat-line">
          <summary>
            <span class="name">{{ opponentLabel(opponent.scenario) }}</span>
            <span class="score">{{ opponent.wins }} / {{ opponent.played }}<span class="rate">{{ rate(opponent) }}</span></span>
          </summary>
          <table class="detail">
            <thead><tr><th scope="col">Affinité du deck</th><th scope="col">Parties</th><th scope="col">Victoires</th><th scope="col">%</th></tr></thead>
            <tbody>
              <tr v-for="line in opponent.byAspects" :key="line.aspects.join('+')">
                <th scope="row">{{ aspectsLabel(line.aspects) }}</th><td>{{ line.played }}</td><td>{{ line.wins }}</td><td>{{ rate(line) }}</td>
              </tr>
            </tbody>
          </table>
        </details>
        <p class="note legend">Victoires / parties. Dépliez une ligne pour le détail.</p>
      </template>
    </template>
  </div>
</template>

<style scoped>
.total { margin: 0 0 6px; font-size: 16px; }
.section {
  margin: 18px 0 8px; font: italic 700 18px/1.1 var(--font-display); letter-spacing: -.01em; text-transform: uppercase;
  color: var(--label);
}
/* une ligne : son nom, son affinité, son score ; dépliée, son tableau dessous */
/* « stat-line » et non « row » : main.css a déjà une rangée .modal .row (en flex) */
.stat-line { border-top: 1px solid rgb(52 66 108 / .55); }
.stat-line:last-of-type { border-bottom: 1px solid rgb(52 66 108 / .55); }
summary {
  position: relative; display: grid; grid-template-columns: 1fr auto auto; gap: 14px; align-items: baseline;
  padding: 8px 4px; cursor: pointer; list-style: none;
}
summary::-webkit-details-marker { display: none; }
/* le chevron, à gauche de la ligne, qui tourne quand elle se déplie */
summary::before {
  content: ''; position: absolute; left: -12px; top: 15px; width: 6px; height: 6px;
  border-right: 2px solid var(--label); border-bottom: 2px solid var(--label); transform: rotate(-45deg);
  transition: transform 160ms var(--ease-out);
}
details[open] > summary::before { transform: rotate(45deg); }
.stats { padding-left: 16px; }
summary:focus-visible { outline: 2px solid var(--yellow); outline-offset: 2px; }
.name { font-weight: 600; }
.aspect { color: var(--muted); font-size: 14px; }
.score { font-variant-numeric: tabular-nums; white-space: nowrap; }
.rate { display: inline-block; min-width: 3.4em; margin-left: 10px; text-align: right; color: var(--muted); }
.detail { width: 100%; margin: 0 0 10px; border-collapse: collapse; font-size: 14px; font-variant-numeric: tabular-nums; }
.detail th, .detail td { padding: 4px 6px; text-align: right; }
.detail th[scope='row'], .detail thead th:first-child { text-align: left; font-weight: 400; }
.detail thead th { color: var(--label); font-weight: 600; border-bottom: 1px solid rgb(52 66 108 / .55); }
.legend { margin-top: 12px; }
@media (hover: hover) and (pointer: fine) {
  summary:hover .name { color: #c2c3fd; }
}
@media (prefers-reduced-motion: reduce) {
  summary::before { transition: none; }
}
</style>
