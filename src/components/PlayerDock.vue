<script setup>
// Le bandeau du joueur, en bas de l'écran (maquette) : à gauche ses piles (paquet, « De côté » de Valkyrie,
// Malicia et Iceberg ou « Climat » de Tornade, défausse, Victoire quand le deck a des cartes au mot-clé Victoire, deck
// Invocation de Docteur Strange) ; au milieu sa main en éventail ;
// à droite le tour, les deux phases et ses PV en grand, et dessous ce qu'on fait de sa main (carte au hasard,
// piocher) en onglets posés sur la bande rouge du bas de l'écran ; le mulligan n'y est pas, sa fenêtre
// s'ouvre d'elle-même au début de la partie (App.vue). Pendant la lecture d'une partie chargée (onglet Journal,
// stores/gameReplay.js), ces onglets laissent la place aux boutons du lecteur : début, étape précédente, lecture ou
// pause, étape suivante, fin ; les phases ne se changent pas. Tout au bout, en bas à droite de
// l'écran, la tirette « Taille » des cartes de la table. Sur tablette en paysage (1024 à 1365 px de large), les
// PV du héros passent à gauche, sous ceux du méchant et la menace (VillainHud), les phases sous le tour, et la
// tirette laisse la place à « Taille − + » (CardSizeSlider).
import { computed, nextTick } from 'vue'
import CardPile from './CardPile.vue'
import CardSizeSlider from './CardSizeSlider.vue'
import HandStrip from './HandStrip.vue'
import HudCounter from './HudCounter.vue'
import { useGameStore } from '../stores/game.js'
import { useUiStore } from '../stores/ui.js'

const gameStore = useGameStore()
const ui = useUiStore()
// la main de départ, avant le mulligan, n'est pas encore dans le bandeau (HandStrip)
const handCount = computed(() => (gameStore.handAwaitsMulligan ? 0 : gameStore.cardsIn('hand').length))
// Les Démolisseurs : plusieurs méchants. Le début du libellé (« Phase du ») disparaît sur les écrans moins larges.
const villainPhaseStart = computed(() => (gameStore.game?.crew ? 'Phase des ' : 'Phase du '))
const villainPhaseNoun = computed(() => (gameStore.game?.crew ? 'méchants' : 'méchant'))
/** La lecture d'une partie chargée en est au début ou à la fin : les boutons qui y mènent n'ont rien à faire. */
const atStart = computed(() => !gameStore.replay?.position)
const atEnd = computed(() => !!gameStore.replay && gameStore.replay.position >= gameStore.replay.length - 1)

/**
 * Le nombre de piles du bandeau (paquet, piles de l'identité, défausse, Victoire, deck Invocation et sa défausse) : sur
 * téléphone, elles rétrécissent pour toutes tenir dans la largeur de l'écran (six pour Hercule avec des cartes liées).
 */
const pileCount = computed(() => 2 + gameStore.heroPiles.length + (gameStore.hasVictoryPile ? 1 : 0) + (gameStore.hasInvocationDeck ? 2 : 0))

/** La bulle d'aide d'une pile de l'identité : ce que fait un clic. */
function heroPileTitle(pile) {
  // un deck à part (Climat, Travaux, Dons, Sens, Ninja) : son menu, au clic droit ou à l'appui long (useCardMenu)
  const menu = ' · appui long ou clic droit : mélanger, inspecter le deck'
  if (pile.toEncounter) return `Deck ${pile.label} · clic : mélanger la carte du dessus dans le paquet Rencontre${menu}`
  if (pile.playsTop) return `Deck ${pile.label} · clic : mettre en jeu la carte du dessus${menu}`
  if (pile.isDeck) return `Deck ${pile.label} · clic : voir · glissez la carte du dessus sur la table pour la jouer${menu}`
  if (pile.label !== 'De côté') return `Pile ${pile.label} · clic : voir`
  return 'Vos cartes mises de côté · clic : voir · glissez la carte du dessus sur la table pour la jouer · appui long ou clic droit : chercher dans la pile, poser ou prendre en main la carte du dessus'
}

/** Tire une carte de la main au hasard et, sur téléphone (la main y défile), la fait venir à l'écran. */
async function pickRandomCard() {
  gameStore.pickRandomHandCard()
  await nextTick()
  document.querySelector(`.hand-row .card[data-id="${ui.randomlyPickedCardId}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}
</script>

<template>
  <footer class="dock" :class="{ inv: gameStore.hasInvocationDeck, replaying: gameStore.isReplaying }">
    <div class="dock-left">
      <div class="piles" :style="{ '--piles': pileCount }">
        <CardPile zone="playerDeck" label="Paquet" variant="p" title="Clic : piocher" />
        <!-- les piles de l'identité : les cartes qu'elle met de côté (Aura de la Mort de Valkyrie, Touché de Malicia,
             Pris Dans la Glace d'Iceberg) ou ses decks à part (Climat de Tornade, Travaux et Dons d'Hercule, Sens de
             Daredevil) -->
        <CardPile v-for="pile in gameStore.heroPiles" :key="pile.zone" :zone="pile.zone" :label="pile.label" variant="p"
          :title="heroPileTitle(pile)" />
        <CardPile zone="playerDiscard" label="Défausse" variant="p" title="Clic : voir" />
        <!-- les cartes au mot-clé Victoire sorties du jeu (manigances annexes de joueur…), quand le deck en a -->
        <CardPile v-if="gameStore.hasVictoryPile" zone="playerVictory" label="Victoire" variant="p"
          title="Vos cartes au mot-clé Victoire sorties du jeu (défaussées depuis la table) · clic : voir" />
        <template v-if="gameStore.hasInvocationDeck">
          <CardPile zone="invocationDeck" label="Invocation" variant="i"
            title="Clic : lancer l'invocation du dessus · appui long ou clic droit : autres choix" />
          <CardPile zone="invocationDiscard" label="Défausse I." variant="i" title="Clic : voir" />
        </template>
      </div>
    </div>

    <HandStrip />

    <div class="dock-right">
      <div class="turn-row">
        <div class="turn" aria-live="polite"><span>Tour</span><output>{{ gameStore.turn }}</output></div>
        <!-- le round va phase du héros → phase du méchant → phase du héros du round suivant ; l'onglet allumé est la phase en cours -->
        <div class="phases" role="group" aria-label="Phase du tour">
          <button type="button" class="slant" :class="gameStore.phase === 'hero' ? 'blue' : 'dim'"
            :aria-pressed="gameStore.phase === 'hero'"
            :title="gameStore.phase === 'hero' ? 'Phase en cours : jouez votre tour' : 'Tour suivant'"
            @click="gameStore.startHeroPhase()">
            <span><span class="long">Phase du </span>héros</span><kbd>N</kbd>
          </button>
          <button type="button" class="slant" :class="gameStore.phase === 'villain' ? 'red' : 'dim'"
            :aria-pressed="gameStore.phase === 'villain'"
            :title="gameStore.phase === 'villain' ? 'Phase en cours' : 'Complète votre main et redresse vos cartes ; la phase du méchant se joue ensuite à la main'"
            @click="gameStore.startVillainPhase()">
            <span><span class="long">{{ villainPhaseStart }}</span>{{ villainPhaseNoun }}</span><kbd>V</kbd>
          </button>
        </div>
      </div>
      <HudCounter class="hero-hp" :index="0" tone="hero" size="l" unit="PV" :renamable="false" />
      <!-- lecture d'une partie chargée : les boutons du lecteur, sur la bande rouge, à la place des onglets de la main ;
           lecture et pause, au milieu, ont la place et le rouge de « Piocher » -->
      <div v-if="gameStore.replay" class="actions player" role="group" aria-label="Lecture de la partie chargée">
        <button type="button" class="slant foot ctl" :disabled="atStart" title="Début de la partie (Origine)" aria-label="Début de la partie"
          @click="gameStore.seekReplay(0)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h3v14H5zM19 5v14L9 12z" /></svg>
        </button>
        <button type="button" class="slant foot ctl" :disabled="atStart" title="Étape précédente (←)" aria-label="Étape précédente"
          @click="gameStore.stepReplay(-1)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 5v14L6 12z" /></svg>
        </button>
        <button type="button" class="slant foot draw play" :aria-pressed="gameStore.replay.playing"
          :title="gameStore.replay.playing ? 'Pause (Espace)' : 'Lecture (Espace)'" @click="gameStore.toggleReplayPlay()">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path v-if="gameStore.replay.playing" d="M6 5h4v14H6zM14 5h4v14h-4z" />
            <path v-else d="M7 4.5v15L19.5 12z" />
          </svg>
          <span class="sr-only">{{ gameStore.replay.playing ? 'Pause' : 'Lecture' }}</span>
        </button>
        <button type="button" class="slant foot ctl" :disabled="atEnd" title="Étape suivante (→)" aria-label="Étape suivante"
          @click="gameStore.stepReplay(1)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5v14l11-7z" /></svg>
        </button>
        <button type="button" class="slant foot ctl" :disabled="atEnd" title="Fin de la partie (Fin)" aria-label="Fin de la partie"
          @click="gameStore.seekReplay(gameStore.replay.length - 1)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5v14l10-7zM16 5h3v14h-3z" /></svg>
        </button>
      </div>
      <!-- les onglets de la main, posés sur la bande rouge, dans l'ordre de la maquette -->
      <div v-else class="actions" role="group" aria-label="Actions sur la main">
        <button type="button" class="slant foot random" :disabled="!handCount"
          title="Marque en rouge une carte de la main tirée au hasard" @click="pickRandomCard">Au hasard</button>
        <button type="button" class="slant foot draw" @click="gameStore.drawCard()">Piocher<kbd>D</kbd></button>
      </div>
    </div>

    <CardSizeSlider class="card-size" />
  </footer>
</template>

<style scoped>
/* trois colonnes : les côtés à leur largeur, la main au milieu ; elle se resserre quand la place manque.
   Le bandeau va jusqu'au bas de l'écran : la bande rouge et les onglets de la main y sont posés */
.dock {
  position: relative;
  z-index: 2;
  display: grid;
  align-items: end;
  grid-template-columns: minmax(max-content, 1fr) minmax(calc(var(--hw) * 2.2), calc(var(--hw) * 5)) minmax(max-content, 1fr);
  column-gap: max(16px, calc(24 * var(--u)));
  padding: 0 max(12px, calc(20 * var(--u)));
}

/* la bande rouge au ras de l'écran (maquette : 9 px visibles), sous les onglets, par-dessus l'arc de la main.
   Sur iPad et iPhone, la page laisse en bas la zone de la barre d'accueil (marge env(safe-area-inset-bottom) de
   .app, main.css) : la bande y descend, jusqu'au bord de l'écran, au lieu de flotter au-dessus d'elle (de même
   sur les côtés) ; ailleurs ces marges valent 0 */
.dock::before {
  content: '';
  position: absolute;
  left: calc(-1 * env(safe-area-inset-left, 0px));
  right: calc(-1 * env(safe-area-inset-right, 0px));
  bottom: calc(-1 * env(safe-area-inset-bottom, 0px));
  height: calc(9px + env(safe-area-inset-bottom, 0px));
  background: #a21212;
}

/* les piles, à l'écart de la main, au ras de la bande rouge (maquette) */
.dock-left {
  justify-self: end;
  margin: 0 calc(190 * var(--u)) max(12px, calc(10 * var(--u))) 0;
}

/* le même écart que les piles Rencontre de la colonne de droite (main.css) */
.piles {
  display: flex;
  align-items: flex-end;
  gap: var(--pile-gap);
}

/* le tour et les PV du héros, bien à l'écart de l'éventail : sa dernière carte, inclinée, déborde de sa colonne */
.dock-right {
  --hud-gap: max(28px, calc(60 * var(--u)));
  justify-self: start;
  display: grid;
  justify-items: start;
  gap: max(8px, calc(14 * var(--u)));
  margin-left: var(--hud-gap);
}

/* les onglets de la main : ils dépassent à gauche sous la fin de l'éventail, comme sur la maquette (l'écart
   ajouté au bloc du héros est repris, ils restent à leur place) */
.actions {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: flex-end;
  margin-left: calc(-80 * var(--u) - var(--hud-gap));
}

/* onglets du bas : le liseré passe en haut (le bord libre), le texte suit la maquette (14 et 16 px) */
.foot {
  --lip-h: 4px;
  --h: 34px;
  justify-content: center;
  padding: 0 0 var(--lip-h);
  font-size: 14px;
  background: linear-gradient(var(--lip), var(--lip)) top / 100% var(--lip-h) no-repeat, var(--fill-paint, var(--fill));
}

.foot.random {
  --fill: #990000;
  --lip: #860909;
  width: 120px;
}

/* Piocher, le plus haut : le dégradé rouge « actif » ; la touche D écrite comme le reste du mot */
.foot.draw {
  --h: 55px;
  --lip-h: 7px;
  --fill-paint: linear-gradient(90deg, #990000, #ff0000);
  --lip: #a21212;
  width: 112.75px;
  margin-left: -13.75px;
  padding: 0;
  gap: .22em;
  font-size: 16px;
}

.foot.draw kbd {
  font: inherit;
  opacity: 1;
}

/* indisponible : seul le texte s'efface (20 % de blanc), la forme reste */
.foot:disabled {
  opacity: 1;
  color: rgb(255 255 255 / .2);
}

/* le lecteur d'une partie chargée : des onglets étroits de part et d'autre de lecture / pause, aussi haut que
   « Piocher » ; leurs icônes penchent comme le texte des onglets */
.foot.ctl {
  --fill: #990000;
  --lip: #860909;
  width: 64px;
}

.player .slant + .slant {
  margin-left: -13.75px;
}

.foot svg {
  width: 20px;
  height: 20px;
  fill: currentColor;
  transform: skewX(-10deg);
}

.foot.play svg {
  width: 26px;
  height: 26px;
}

/* les phases se revoient, elles ne se changent pas */
.dock.replaying .phases {
  pointer-events: none;
}

.turn-row {
  display: flex;
  align-items: center;
  gap: 14px;
}

.turn {
  display: flex;
  align-items: baseline;
  gap: 6px;
}

.turn span {
  font: italic 700 20px/1 var(--font-display);
  letter-spacing: -.01em;
  text-transform: uppercase;
  color: var(--muted);
}

.turn output {
  font: italic 900 32px/1 var(--font-display);
  font-variant-numeric: tabular-nums;
}

/* les deux phases, en onglets bord à bord ; celle en cours est allumée (bleu héros, rouge méchant) */
.phases {
  display: flex;
}

.phases .slant+.slant {
  margin-left: -16px;
}

.phases .slant[aria-pressed="true"] {
  cursor: default;
}

.phases .slant[aria-pressed="true"]:active {
  transform: none;
}

/* écrans moins larges : « Héros » et « Méchant » suffisent */
@media (max-width: 1500px) {
  .long {
    display: none;
  }
}

@media (max-width: 1100px) {
  .dock {
    column-gap: 14px;
  }
}

/* la tirette « Taille » : en bas à droite de l'écran, au-dessus de la bande rouge, alignée sur le bord droit
   de la colonne de droite. Sous 1460 px, les onglets de la main (« Piocher ») la toucheraient : elle monte
   juste au-dessus du bandeau, au pied de la colonne de droite (qui lui garde la place, main.css). Sur
   téléphone, elle se range, centrée, sous la main */
.card-size {
  position: absolute;
  right: max(12px, calc(20 * var(--u)));
  bottom: calc(9px + max(8px, calc(14 * var(--u))));
}

@media (min-width: 701px) and (max-width: 1459px) {
  .card-size {
    bottom: calc(100% + 12px);
  }
}

@media (max-width: 700px) {
  .card-size {
    position: static;
    order: -1;
    justify-self: center;
  }
}

/* tablette en paysage (1024 à 1365 px de large ; au-delà, rien ne change) : les textes à 85 % ; les PV du héros
   sont à gauche, sous la menace (VillainHud) ; le tour, puis dessous les phases, plus petites, au-dessus des
   onglets de la main ; « Taille − + » (CardSizeSlider) revient en bas à droite de l'écran, comme sur grand
   écran : les phases n'y sont plus */
@media (min-width: 1024px) and (max-width: 1365px) {
  .turn span {
    font-size: 17px;
  }

  .turn output {
    font-size: 27px;
  }

  .foot {
    font-size: 12px;
  }

  .foot.draw {
    font-size: 13.6px;
  }

  /* les piles près du bord gauche de l'écran, la main juste après elles : sans les PV du héros, la colonne de
     droite, plus étroite, ne la repousse plus vers la gauche ; celle des piles prend sa largeur, pas la moitié
     de la place qui reste */
  .dock {
    grid-template-columns: max-content minmax(calc(var(--hw) * 2.2), calc(var(--hw) * 5)) minmax(max-content, 1fr);
  }

  .dock-left {
    justify-self: start;
    margin-left: calc(44 * var(--u));
  }

  .dock-right > .hero-hp {
    display: none;
  }

  /* « Tour 1 » au-dessus des phases, aligné sur le haut de la première, en biais */
  .turn-row {
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
  }

  .turn {
    margin-left: 15px;
  }

  /* les phases : 34 px de haut, 100 px de large, le texte des onglets de la main */
  .phases .slant {
    --h: 34px;
    --lip-h: 4px;
    width: 100px;
    padding: 0 0 var(--lip-h);
    font-size: 12px;
  }

  .phases .slant + .slant {
    margin-left: -13.75px;
  }

  .card-size {
    bottom: calc(9px + max(8px, calc(14 * var(--u))));
  }
}

/* tablette en portrait : la main prend toute la largeur ; dessous, les piles à gauche, le héros à droite */
@media (min-width: 701px) and (max-width: 900px) {
  .dock { grid-template-columns: auto 1fr; grid-template-areas: "hand hand" "left right"; row-gap: 4px; }
  .hand { grid-area: hand; }
  .dock-left { grid-area: left; justify-self: start; margin-right: 0; }
  .dock-right { grid-area: right; justify-self: end; }
}

/* tablette : le nom du héros remonte de 5 px au-dessus de ses PV */
@media (pointer: coarse) and (min-width: 701px) {
  .hero-hp :deep(.name) {
    translate: 0 -5px;
  }
}

/* tactile : les petits onglets un peu plus hauts, pour le doigt */
@media (pointer: coarse) {
  .foot {
    --h: 40px;
  }

  .foot.draw {
    --h: 55px;
  }
}

/* téléphones : une rangée par partie, la main d'abord */
@media (max-width: 700px) {
  .dock {
    grid-template-columns: 1fr;
    row-gap: 12px;
    padding-top: 8px;
  }

  .hand {
    order: -1;
  }

  /* les piles tiennent dans la largeur de l'écran : elles rétrécissent avec leur nombre (pileCount), comme les piles
     Rencontre (main.css .encrow), et leurs libellés avec elles ; trois ou quatre gardent leur taille */
  .dock-left {
    justify-self: stretch;
    margin-right: 0;
    container-type: inline-size;
  }

  .piles .pile {
    --pw: min(var(--hw), calc((100cqw - (var(--piles) - 1) * var(--pile-gap)) / var(--piles) - 8px));
    width: calc(var(--pw) + 8px);
    min-width: 0;
  }

  .piles :deep(.zone-label) {
    max-width: calc(100% + var(--pile-gap));
    overflow: hidden;
    text-overflow: ellipsis;
    font-size: min(20px, calc((var(--pw) + 8px + var(--pile-gap)) / 4.4));
  }

  .dock-right {
    justify-self: stretch;
    margin-left: 0;
  }

  .actions {
    margin-left: 0;
  }
}
</style>
