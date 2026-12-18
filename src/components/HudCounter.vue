<script setup>
// Un compteur en grand (maquette « RHINO II / 21 PV ») : son nom au-dessus de sa valeur, avec − et + à côté.
// Sert aux PV du méchant et à la menace (VillainHud), et aux PV du héros (PlayerDock ; VillainHud sur tablette
// en paysage). Le nom de la menace
// se modifie ; ceux du méchant et du héros sont un simple texte, qui ne prend jamais le focus. Pendant la lecture
// d'une partie chargée, rien ne change : − et + sont éteints, le nom ne se modifie pas.
import { ref, computed, watch } from 'vue'
import { useGameStore } from '../stores/game.js'

const props = defineProps({
  /** Numéro du compteur : 0 PV du héros, 1 PV du méchant, 2 menace de la manigance principale. */
  index: { type: Number, required: true },
  /** Couleur de l'ombre portée : 'villain' (rouge), 'hero' (bleu), 'threat' (violet). */
  tone: { type: String, default: 'villain' },
  /** Taille : 'xl' (le méchant, comme la maquette), 'l' (le héros), 'm' (la menace). */
  size: { type: String, default: 'l' },
  /** Unité écrite après la valeur ('PV'), ou rien. */
  unit: { type: String, default: '' },
  /**
   * Le seuil écrit à la fin du nom (« Menace /7 ») passe après la valeur (« 3/7 ») ; le nom complet
   * reparaît pendant qu'on le modifie (le moteur y lit le seuil de la manigance).
   */
  splitLimit: Boolean,
  /** Le nom se modifie (un champ) ; sinon c'est un simple texte, qu'on ne peut ni sélectionner ni atteindre au clavier. */
  renamable: { type: Boolean, default: true }
})

const gameStore = useGameStore()
const counter = computed(() => gameStore.game?.counters[props.index] ?? null)
/**
 * Ce que les cartes attachées ajoutent (engine/attachments.js), montré après la valeur sous la forme (+x) : le seuil
 * de la manigance principale (« 0/7 (+4) », Sous Surveillance), les PV du méchant ou du héros (déjà dans la valeur).
 */
const bonus = computed(() => gameStore.counterBonus(props.index))

/** Le seuil à la fin d'un nom : « /7 ». */
const LIMIT_PATTERN = /\s*(\/\s*\d+)\s*$/
/** On est en train de modifier le nom. */
const isEditing = ref(false)
/** Le seuil montré après la valeur (« /7 »), ou null. */
const limit = computed(() => (props.splitLimit ? counter.value?.label.match(LIMIT_PATTERN)?.[1].replace(/\s/g, '') ?? null : null))
/** Le nom montré : sans son seuil quand il est écrit après la valeur, sauf pendant qu'on le modifie. */
const shownLabel = computed(() => (limit.value && !isEditing.value ? counter.value.label.replace(LIMIT_PATTERN, '') : counter.value?.label))

// La valeur qui change fait un petit bond : un retour visible au clic sur − ou +, et aux dégâts reçus
// depuis la table. Web Animations : une nouvelle animation remplace la précédente sans à-coup.
const valueElement = ref(null)
const reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
watch(() => counter.value?.value, (value, previousValue) => {
  if (previousValue == null || value === previousValue || reducedMotion?.matches) return
  valueElement.value?.animate(
    [{ transform: `translateY(${value < previousValue ? 3 : -3}px) scale(1.07)` }, { transform: 'none' }],
    { duration: 260, easing: 'cubic-bezier(.23, 1, .32, 1)' }
  )
})
</script>

<template>
  <div v-if="counter" class="counter" :class="[tone, size]">
    <span class="name">
      <!-- modifiable : le champ prend la largeur de son nom (une copie cachée derrière) ; size="1" : sans lui, sa
           largeur par défaut (une vingtaine de caractères) élargirait le compteur -->
      <template v-if="renamable">
        <span class="sizer" aria-hidden="true">{{ shownLabel }}</span>
        <input
          :id="`counter-${index}`"
          size="1"
          :value="shownLabel"
          :readonly="gameStore.isReplaying"
          aria-label="Nom du compteur"
          @focus="isEditing = true"
          @blur="isEditing = false"
          @change="gameStore.renameCounter(index, $event.target.value)"
        >
      </template>
      <span v-else class="label">{{ shownLabel }}</span>
    </span>
    <div class="value-row">
      <output ref="valueElement" class="value" :for="renamable ? `counter-${index}` : undefined"><span class="number">{{ counter.value }}</span><small v-if="limit" class="limit">{{ limit }}</small><small v-if="unit">{{ unit }}</small><small v-if="bonus" class="bonus" :title="index === 2 ? 'Seuil de menace ajouté par une carte attachée' : 'PV ajoutés par une carte attachée'">(+{{ bonus }})</small></output>
      <span class="steps">
        <button type="button" class="slant step" :disabled="gameStore.isReplaying" :aria-label="`${counter.label} : retirer 1`" @click="gameStore.changeCounter(index, -1)">−</button>
        <button type="button" class="slant step" :disabled="gameStore.isReplaying" :aria-label="`${counter.label} : ajouter 1`" @click="gameStore.changeCounter(index, 1)">+</button>
      </span>
    </div>
  </div>
</template>

<style scoped>
/* tailles (en pixels de la maquette, suivant l'écran, jamais sous 20 px) et ombre portée franche, décalée */
.counter {
  --shade: var(--red); --name-size: max(28px, calc(72 * var(--u))); --value-size: max(44px, calc(96 * var(--u)));
  --shadow: max(3px, calc(6 * var(--u))) max(3px, calc(5 * var(--u))) 0 var(--shade); --stroke: 6px;
  display: grid; justify-items: start; color: #fff; line-height: 1;
}
.counter.hero { --shade: var(--blue); }
.counter.threat { --shade: var(--threat); }
.counter.l { --name-size: max(24px, calc(40 * var(--u))); --value-size: max(36px, calc(64 * var(--u))); --shadow: max(3px, calc(4 * var(--u))) 3px 0 var(--shade); --stroke: 5px; }
.counter.m { --name-size: max(20px, calc(28 * var(--u))); --value-size: max(30px, calc(52 * var(--u))); --shadow: 3px 3px 0 var(--shade); --stroke: 4px; }
.name { display: inline-grid; max-width: 100%; }
.name > * {
  grid-area: 1 / 1; padding: 0 .12em .04em 0; white-space: pre;
  font: italic 900 var(--name-size)/1 var(--font-display); letter-spacing: -.02em; text-transform: uppercase; text-shadow: var(--shadow);
}
/* les lettres blanches cernées d'un contour de la couleur du compteur (rouge du méchant, bleu du héros, violet
   de la menace) : un trait peint avant la lettre (paint-order), dont la moitié intérieure passe dessous ;
   3 px visibles pour le méchant, un peu moins pour les compteurs plus petits */
.name > *, .value { -webkit-text-stroke: var(--stroke) var(--shade); paint-order: stroke fill; }
/* un champ coupe ce qui sort de sa zone de texte : la copie cachée, plus large que le nom, lui laisse la
   place du contour à gauche (le texte du champ est décalé d'autant), et à droite de la pente de l'italique,
   de l'ombre portée et du contour */
.sizer { visibility: hidden; overflow: hidden; padding-left: 4px; padding-right: .45em; }
/* le nom non modifiable, aligné comme le texte du champ (décalé pour la place du contour) */
.label { padding-left: 4px; cursor: default; }
/* pas d'effet au survol, flèche ordinaire ; le curseur de texte et le trait jaune seulement pendant la modification */
input { width: 100%; min-width: 2ch; background: transparent; border: 0; border-bottom: 2px solid transparent; border-radius: 0; color: #fff; cursor: default; text-indent: 4px; }
input:focus { cursor: text; }
input:focus-visible { outline: none; border-bottom-color: var(--yellow); }
/* la valeur décalée vers la droite, en escalier sous le nom, comme sur la maquette */
.value-row { display: flex; align-items: center; gap: max(8px, calc(16 * var(--u))); margin-left: calc(var(--name-size) * .5); }
.value {
  display: inline-block; font: italic 900 var(--value-size)/.95 var(--font-display); letter-spacing: -.02em;
  text-transform: uppercase; text-shadow: var(--shadow); font-variant-numeric: tabular-nums; white-space: nowrap;
}
/* le nombre garde la place de deux chiffres, aligné à droite : passé de 10 à 9, il ne fait bouger ni ce qui le
   suit (« PV », « /7 ») ni les boutons − et + (chiffres de même largeur : tabular-nums). Deux chiffres de Barlow
   Condensed italique noir font 1,008 em (mesuré) ; l'unité ch, calculée sur une autre graisse, n'y suffit pas */
.value .number { display: inline-block; min-width: 1.02em; text-align: right; }
.value small { font-size: inherit; margin-left: .2em; }
.value .limit { margin-left: .06em; font-size: .62em; color: var(--muted); text-shadow: none; }
/* ce qu'ajoutent les cartes attachées : (+4), plus petit, d'un blanc bleuté, cerné de la couleur du compteur comme
   le nombre (violet pour la menace, rouge pour le méchant, bleu pour le héros) */
.value .bonus { margin-left: .14em; font-size: .5em; color: #e0e3fd; }
.steps { display: flex; }
.step { --h: 38px; --lip-h: 5px; padding-inline: 26px; font-size: 26px; }
.step + .step { margin-left: -15px; }
.counter.m .step { --h: 34px; padding-inline: 22px; font-size: 22px; }
.counter.m .step + .step { margin-left: -13px; }
@media (pointer: coarse) {
  .step, .counter.m .step { --h: 44px; padding-inline: 28px; }
  .step + .step, .counter.m .step + .step { margin-left: -17px; }
  /* le champ du nom, plus haut sous le doigt (44 px) sans rien déplacer : sa marge négative reprend sa hauteur */
  input { padding-block: 10px; margin-block: -10px; }
}
/* tablette en paysage (1024 à 1365 px de large ; au-delà, rien ne change) : les textes à 85 % (noms, valeurs,
   − et +), planchers compris ; les boutons gardent leur taille. Le tout, boutons compris, multiplié par --hud-k
   (1 par défaut) : les compteurs du bloc du méchant, où ceux du héros le rejoignent, y passent aux trois quarts
   (VillainHud) */
@media (min-width: 1024px) and (max-width: 1365px) {
  .counter {
    --k: var(--hud-k, 1);
    --name-size: calc(max(24px, calc(72 * .85 * var(--u))) * var(--k)); --value-size: calc(max(37px, calc(96 * .85 * var(--u))) * var(--k));
    --stroke: calc(6px * var(--k));
  }
  .counter.l {
    --name-size: calc(max(20px, calc(40 * .85 * var(--u))) * var(--k)); --value-size: calc(max(31px, calc(64 * .85 * var(--u))) * var(--k));
    --stroke: calc(5px * var(--k));
  }
  .counter.m {
    --name-size: calc(max(17px, calc(28 * .85 * var(--u))) * var(--k)); --value-size: calc(max(26px, calc(52 * .85 * var(--u))) * var(--k));
    --stroke: calc(4px * var(--k));
  }
  .step { --h: calc(38px * var(--k)); --lip-h: calc(5px * var(--k)); padding-inline: calc(26px * var(--k)); font-size: calc(22px * var(--k)); }
  .step + .step { margin-left: calc(-15px * var(--k)); }
  .counter.m .step { --h: calc(34px * var(--k)); padding-inline: calc(22px * var(--k)); font-size: calc(19px * var(--k)); }
  .counter.m .step + .step { margin-left: calc(-13px * var(--k)); }
}
@media (pointer: coarse) and (min-width: 1024px) and (max-width: 1365px) {
  .step, .counter.m .step { --h: calc(44px * var(--k)); padding-inline: calc(28px * var(--k)); }
  .step + .step, .counter.m .step + .step { margin-left: calc(-17px * var(--k)); }
}
/* téléphones : le compteur reste lisible sans couvrir la table */
@media (max-width: 700px) {
  .counter { --name-size: 22px; --value-size: 34px; }
  .counter.l { --name-size: 20px; --value-size: 30px; --stroke: 4px; }
  .counter.m { --name-size: 20px; --value-size: 26px; --stroke: 4px; }
}
</style>
