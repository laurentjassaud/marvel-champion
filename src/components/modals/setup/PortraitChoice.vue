<script setup>
// Une case de la grille de la fenêtre « Préparation de la partie » (maquette Figma, 2e version) : 88 × 88 px,
// fond sombre, filet discret et coins marqués de traits de 20 px ; dedans, le portrait (78 px, coins de 8 px,
// cerné de noir). Une grille peut la faire plus petite (--cell, sa taille en px de la maquette : 74 pour les héros,
// HeroDecks) : le portrait et les traits des coins suivent. Choisie, ses coins et son filet passent au lavande ; au jaune dans un choix à plusieurs (les sets
// modulaires d'un méchant qui en prend plusieurs). Une case spéciale (« Au hasard ») montre
// son nom sur un carré violet, comme la case « Random » de la maquette ; le slot peut y ajouter un signe
// au-dessus du nom. Une case vide (filler) complète la rangée, comme sur la maquette.
// Le nom et le détail ne s'affichent pas dans la case : la fenêtre les montre au pied quand on la survole ou
// qu'elle a le focus ; ils sont dans l'aria-label pour les lecteurs d'écran. Un scénario ou un set fait par des
// fans porte un badge « Fan-made » au pied de son portrait. Un choix qui se prépare (busy : un précon lu sur
// MarvelCDB) estompe son portrait sous un anneau qui tourne.
import { cropStyle } from './portraits.js'

defineProps({
  /** Nom du choix (« Spider-Man »), écrit dans une case spéciale. */
  label: { type: String, default: '' },
  /** Seconde ligne (aspect d'un héros, niveau d'un scénario, « Deck importé »). */
  detail: { type: String, default: '' },
  /** Portrait et son cadrage ([gauche, haut, côté], portraits.js). */
  imageUrl: { type: String, default: '' },
  crop: { type: Array, default: () => [0, 0, 1] },
  /** La case est le choix fait. */
  selected: Boolean,
  /** Une case d'un choix à plusieurs (les 3 sets modulaires de Crossbones) : choisie, elle se cerne de jaune. */
  multiple: Boolean,
  /** Choix conseillé (set modulaire du méchant) : une petite pastille jaune. */
  advised: Boolean,
  /** Scénario ou set fait par des fans : un badge « Fan-made » sur le bas du portrait. */
  fanMade: Boolean,
  /** Case spéciale : une action plutôt qu'un portrait (tirer au hasard). */
  special: Boolean,
  /** Son choix se prépare (un précon lu sur MarvelCDB) : le portrait s'estompe sous un anneau qui tourne. */
  busy: Boolean,
  /** Case vide, qui complète la grille : ni bouton, ni contenu. */
  filler: Boolean
})
defineEmits(['pick'])
</script>

<template>
  <span v-if="filler" class="choice filler" aria-hidden="true" />
  <button v-else type="button" class="choice" :class="{ selected, multiple, special, busy }" :aria-pressed="selected" :aria-busy="busy || undefined"
    :aria-label="[label, detail, advised ? 'conseillé' : '', fanMade ? 'fan-made' : ''].filter(Boolean).join(', ')" @click="$emit('pick')">
    <span class="thumb">
      <span v-if="special" class="special-label" aria-hidden="true"><slot />{{ label }}</span>
      <!-- lazy : dans une grille qui défile (les précons), seuls les portraits en vue se chargent -->
      <img v-else-if="imageUrl" :src="imageUrl" :style="cropStyle(crop)" alt="" draggable="false" loading="lazy" decoding="async">
      <span v-if="fanMade" class="fan-made" aria-hidden="true">Fan-made</span>
      <span v-if="busy" class="spinner" aria-hidden="true" />
    </span>
    <span v-if="advised" class="advised" aria-hidden="true">★</span>
  </button>
</template>

<style scoped>
/* la case (--cell, 88 par défaut) ; ses quatre coins : deux traits de 20 px chacun (à 88), par-dessus le filet (--corner) */
.choice {
  --corner: #3f4079; --c: calc(var(--cell, 88) * 20 / 88 * var(--su));
  position: relative; display: grid; place-items: center;
  width: calc(var(--cell, 88) * var(--su)); height: calc(var(--cell, 88) * var(--su)); padding: 0;
  border: 1px solid rgb(52 66 108 / .5); background: rgb(13 16 37 / .5); color: inherit;
  transition: border-color 150ms ease;
}
.choice::before {
  content: ''; position: absolute; inset: -1px; pointer-events: none;
  background:
    linear-gradient(var(--corner), var(--corner)) left top / var(--c) 1px no-repeat,
    linear-gradient(var(--corner), var(--corner)) left top / 1px var(--c) no-repeat,
    linear-gradient(var(--corner), var(--corner)) right top / var(--c) 1px no-repeat,
    linear-gradient(var(--corner), var(--corner)) right top / 1px var(--c) no-repeat,
    linear-gradient(var(--corner), var(--corner)) left bottom / var(--c) 1px no-repeat,
    linear-gradient(var(--corner), var(--corner)) left bottom / 1px var(--c) no-repeat,
    linear-gradient(var(--corner), var(--corner)) right bottom / var(--c) 1px no-repeat,
    linear-gradient(var(--corner), var(--corner)) right bottom / 1px var(--c) no-repeat;
}

/* le portrait : 78 px (10 de moins que la case), 5 px du bord de la case */
.thumb {
  position: relative; display: grid; place-items: center; overflow: hidden;
  width: calc((var(--cell, 88) - 10) * var(--su)); height: calc((var(--cell, 88) - 10) * var(--su));
  border: 1px solid #34426c; border-radius: 8px; background: #202651;
  box-shadow: 0 0 0 2px rgb(0 0 0 / .45);
  transition: transform 160ms var(--ease-out), border-color 150ms ease;
}
/* aspect-ratio : avant son chargement, l'image a déjà la forme d'une carte debout (394 × 560), puis la sienne
   (auto). Sans elle, une image pas encore chargée (lazy) n'a pas de hauteur : remontée par son cadrage, elle
   sortirait de la grille qui défile, et le navigateur, la croyant hors de vue, ne la chargerait jamais */
.thumb img { position: absolute; max-width: none; aspect-ratio: auto 394 / 560; transition: filter 150ms ease; }
/* case spéciale : le carré violet, son nom en blanc, ombré */
.special .thumb {
  background: #3f4079;
  box-shadow: 0 0 0 2px rgb(0 0 0 / .45), inset -2px -2px 4px rgb(0 0 0 / .15);
}
.special-label {
  display: grid; justify-items: center; gap: 2px; padding: 0 4px; text-align: center;
  font: italic 500 max(13px, calc(16 * var(--su)))/1.05 var(--font-display); text-transform: uppercase; color: #fff;
  text-shadow: 0 0 8px rgb(0 0 0 / .85);
}

/* choisie : coins, filet et cadre du portrait en lavande */
.choice.selected { --corner: #c2c3fd; border-color: rgb(194 195 253 / .45); }
.selected .thumb { border-color: #c2c3fd; }
/* choisie parmi plusieurs (sets modulaires de Crossbones, de Crâne Rouge) : en jaune, on compte d'un coup d'œil
   les sets pris ; le cadre du portrait s'épaissit */
.choice.selected.multiple { --corner: var(--yellow); border-color: rgb(255 194 25 / .55); }
.selected.multiple .thumb { border-color: var(--yellow); box-shadow: 0 0 0 1px var(--yellow), 0 0 0 3px rgb(0 0 0 / .45); }
.choice:active .thumb { transform: scale(.96); }

/* conseillé : une pastille jaune, à cheval sur le coin haut droit, par-dessus la case voisine (dessinée après) */
.advised {
  position: absolute; z-index: 1; right: calc(-8 * var(--su)); top: calc(-8 * var(--su));
  display: grid; place-items: center; width: calc(22 * var(--su)); height: calc(19 * var(--su));
  clip-path: polygon(25% 0, 75% 0, 100% 50%, 75% 100%, 25% 100%, 0 50%);
  background: var(--yellow); color: var(--brass-ink); font-size: calc(12 * var(--su)); line-height: 1;
}

/* fan-made : un bandeau sur le bas du portrait, par-dessus l'illustration */
.fan-made {
  position: absolute; left: 0; right: 0; bottom: 0; z-index: 1;
  padding: calc(2 * var(--su)) 0 calc(3 * var(--su)); text-align: center;
  background: rgb(13 16 37 / .82); border-top: 1px solid #c2c3fd;
  font: italic 500 max(10px, calc(11 * var(--su)))/1 var(--font-display); letter-spacing: .04em;
  text-transform: uppercase; color: #c2c3fd;
}

/* en préparation : le portrait estompé, un anneau lavande qui tourne au milieu */
.busy .thumb img { filter: brightness(.45); }
.spinner {
  position: absolute; width: calc(28 * var(--su)); height: calc(28 * var(--su)); border-radius: 50%;
  border: 3px solid rgb(194 195 253 / .25); border-top-color: #c2c3fd;
  animation: portrait-spin 800ms linear infinite;
}
@keyframes portrait-spin { to { transform: rotate(1turn); } }
@media (prefers-reduced-motion: reduce) {
  .spinner { animation-duration: 2400ms; }
}

@media (hover: hover) and (pointer: fine) {
  .choice:not(.filler):hover { --corner: #6567c6; }
  .choice.selected:hover { --corner: #c2c3fd; }
  .choice.selected.multiple:hover { --corner: var(--yellow); }
  .choice:hover .thumb img { filter: brightness(1.12); }
}
.choice:focus-visible { outline: 2px solid var(--yellow); outline-offset: 2px; }
</style>
