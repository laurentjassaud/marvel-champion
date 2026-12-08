<script setup>
// L'avancée d'une campagne, devant son nom (maquette « Campagne(s) ») : un anneau de 64 px en cinq arcs, un par
// scénario, dans l'ordre des aiguilles d'une montre depuis le haut ; ceux des scénarios gagnés sont jaunes. Au
// milieu, un calendrier (calendar.svg) porte le numéro du scénario à jouer. Les arcs sont ceux de la maquette
// (tracés pour cinq scénarios : L'Avènement de Crâne Rouge), dessinés ici pour prendre leur couleur de l'avancée.
import calendarUrl from '../../../assets/campaigns/calendar.svg'

defineProps({
  /** Le nombre de scénarios gagnés (0 à 5). */
  won: { type: Number, required: true },
  /** Le numéro du scénario à jouer (ou du dernier, la campagne finie). */
  current: { type: Number, required: true },
  /** Le nombre de scénarios de la campagne, pour les lecteurs d'écran. */
  total: { type: Number, required: true }
})

/** Les cinq arcs de la maquette, du haut vers la droite, puis le bas, la gauche, et de nouveau le haut. */
const ARCS = [
  'M60.1224 23.5303C56.6827 11.977 45.9868 3.68232 33.5 2.89432L33.6606 0.530336C47.1848 1.3835 58.7762 10.3655 62.5 22.8786L60.1224 23.5303Z',
  'M50.8789 57.5303L49.5 55.5958C56.7992 50.1923 61.153 41.487 61.153 32.3219C61.153 30.5546 60.9887 28.7514 60.6601 26.9722L62.9661 26.5303C63.324 28.4529 63.5 30.4053 63.5 32.3219C63.5 42.2513 58.7825 51.6731 50.8789 57.5303Z',
  'M31.9969 63.5303C26.5841 63.5303 21.2207 62.1876 16.5 59.6473L17.6864 57.5303C22.0487 59.8711 26.9981 61.111 31.9969 61.111C36.9957 61.111 41.9451 59.8711 46.3075 57.5303L47.5 59.6473C42.7731 62.1876 37.4159 63.5303 31.9969 63.5303Z',
  'M13.1217 57.5303C5.21554 51.6731 0.5 42.2513 0.5 32.3219C0.5 30.4053 0.681818 28.4529 1.03372 26.5303L3.34457 26.9722C3.01026 28.7514 2.84604 30.5486 2.84604 32.3219C2.84604 41.487 7.20381 50.1923 14.5 55.5958L13.1217 57.5303Z',
  'M3.84788 23.5303L1.5 22.8791C5.22359 10.2454 16.8224 1.26444 30.3655 0.530336L30.5 2.8925C18.0024 3.57332 7.29022 11.8675 3.84788 23.5303Z'
]
</script>

<template>
  <span class="ring" role="img" :aria-label="`Scénario ${current} sur ${total}, ${won} gagné${won > 1 ? 's' : ''}`">
    <!-- chaque arc a le filet extérieur d'un demi-pixel de la maquette (stroke de 1 px de sa couleur) -->
    <svg class="arcs" width="64" height="64.0303" viewBox="0 0 64 64.0303" aria-hidden="true">
      <path v-for="(arc, index) in ARCS" :key="index" :d="arc" :class="{ won: index < won }" />
    </svg>
    <img class="calendar" :src="calendarUrl" width="27" height="36" alt="" draggable="false">
    <span class="number" aria-hidden="true">{{ current }}</span>
  </span>
</template>

<style scoped>
/* 64 px ; le calendrier (27 × 36) au milieu, son numéro dans le bas du calendrier (sous sa barre du haut) */
.ring { position: relative; flex: none; display: block; width: calc(64 * var(--su)); height: calc(64 * var(--su)); }
.arcs { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.arcs path { fill: #c2c3fd; stroke: #c2c3fd; stroke-width: 1px; transition: fill 200ms ease, stroke 200ms ease; }
.arcs path.won { fill: #ffc118; stroke: #ffc118; }
.calendar {
  position: absolute; left: calc(18.5 * var(--su)); top: calc(14.5 * var(--su)); max-width: none;
  width: calc(27 * var(--su)); height: calc(36 * var(--su));
}
.number {
  position: absolute; left: calc(18.5 * var(--su)); top: calc(21.5 * var(--su)); width: calc(27 * var(--su)); height: calc(27 * var(--su));
  display: grid; place-items: center;
  font: 800 max(14px, calc(20 * var(--su)))/1 var(--font-text); letter-spacing: -.02em; color: #c2c3fd;
}
</style>
