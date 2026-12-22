<script setup>
// La fenêtre d'aide : les gestes sur écran tactile, la colonne de droite, et tous les raccourcis clavier (ceux de la
// lecture d'une partie chargée en une phrase, sous le lasso) ; dessous,
// la case « Raccourcis OCTGN » (ui.octgnShortcuts, gardée dans le navigateur), ceux qu'elle ajoute
// (composables/octgnKeys.js : tenir les deux à jour ensemble), et ce qu'il faut savoir des touches F.
import BaseModal from './BaseModal.vue'
import { useUiStore } from '../../stores/ui.js'

const ui = useUiStore()
/** Les raccourcis d'OCTGN repris, par groupe, au même format que SHORTCUT_GROUPS. */
const OCTGN_GROUPS = [
  {
    title: 'Carte',
    rows: [
      ['F3', 'Dégât +1 (sans carte : le méchant)'], ['⇧ F3', 'Dégât −1'],
      ['F5', 'Menace +1 (sans carte : la manigance principale)'], ['⇧ F5', 'Menace −1'],
      ['→', 'Jeton +1'], ['←', 'Jeton −1'],
      ['↑', 'Compteur de la carte +1 (dégâts, menace ou jetons, sans défausser à 0)'], ['↓', 'Compteur de la carte −1'],
      ['F7', 'Incliner / redresser (le groupe du lasso aussi)'], ['Ctrl F', 'Retourner, changer de forme (le groupe du lasso : le révéler)'],
      ['Alt S', 'Sonné'], ['Alt C', 'Désorienté'], ['Alt T', 'Tenace'],
      ['Ctrl Alt S', 'Retirer Sonné (C : Désorienté, T : Tenace)'],
      ['Ctrl A', 'Rendre actif ce méchant (Les Démolisseurs)'], ['Suppr', 'Défausser']
    ]
  },
  {
    title: 'Partie et piles',
    rows: [
      ['Ctrl D', 'Piocher'], ['Ctrl ⇧ D', 'Piocher 3 (OCTGN demande combien)'],
      ['Ctrl S', 'Mélanger le paquet sous la souris'], ['Alt Entrée', 'Carte Rencontre face cachée (boost)'],
      ['Ctrl Q', 'Redresser toutes vos cartes'], ['F4', 'Pion Accélération +1'], ['⇧ F4', 'Pion Accélération −1'],
      ['F12', 'Phase suivante (du méchant, puis du héros)'], ['Ctrl H', 'Nouvelle partie (charger un héros ; pas en campagne)'],
      ['Ctrl V', 'Nouvelle partie (charger un méchant ; pas en campagne)'], ['Échap', 'Désélectionner']
    ]
  }
]
/** Les raccourcis, par groupe : [touches d'une combinaison séparées par une espace (⇧ : Maj), effet]. */
const SHORTCUT_GROUPS = [
  { title: 'Dégâts, menace, jetons', rows: [['G', 'Dégât +1'], ['⇧ G', 'Dégât −1 (soin)'], ['M', 'Menace +1'], ['⇧ M', 'Menace −1 (contrecarrer)'], ['J', 'Jeton +1'], ['⇧ J', 'Jeton −1']] },
  { title: 'Partie', rows: [['D', 'Piocher'], ['V', 'Phase du méchant (fin de votre phase)'], ['N', 'Phase du héros (tour suivant)'], ['E', 'Révéler une carte Rencontre'], ['I', 'Lancer l\'invocation (Docteur Strange)'], ['Ctrl Z', 'Annuler la dernière action'], ['?', 'Afficher cette aide']] },
  { title: 'Carte', rows: [['T', 'Incliner / redresser'], ['F', 'Retourner, changer de forme'], ['H', 'Prendre en main'], ['X', 'Mettre de côté'], ['Suppr', 'Défausser'], ['Entrée', 'Jouer depuis la main'], ['Échap', 'Fermer menu ou fenêtre, désélectionner']] }
]
</script>

<template>
  <BaseModal title="Raccourcis clavier" without-zoom>
    <!--
    <p>À la souris : survolez une carte pour l'agrandir, glissez-la pour la déplacer, double-clic pour l'incliner ou la jouer depuis la main, clic droit pour toutes ses options. Glissez une carte d'état (sonné, désorienté, tenace) hors de sa carte pour la retirer. <br> La tirette « Taille », en bas à droite, règle la taille des cartes de la table ; le titre « Marvel Champions Table » ramène à la page d'accueil.</p>
    <p>Sur tablette : touchez une carte pour l'agrandir, glissez-la pour la déplacer, double tap pour l'incliner ou la jouer depuis la main, appui long pour toutes ses options ; une carte d'état glissée hors de sa carte est retirée. Clic droit ou appui long sur un paquet ou une défausse : chercher dedans, piocher, mélanger, reprendre la carte du dessus, remélanger la défausse dans son paquet (un paquet vide ne se reconstitue pas tout seul : piocher dedans propose de le faire). Dans un paquet ou une défausse ouverts, touchez une carte pour l'agrandir, appui long pour ses options.</p>
    <p>Les raccourcis de carte visent la carte sous la souris, sinon la carte sélectionnée.</p>
    <p>Colonne de droite : onglets Carte (la carte agrandie, qui reste visible par-dessus les fenêtres) et Journal, qui compte les entrées arrivées pendant que vous regardiez la carte. Faites glisser le bord gauche de la colonne pour l'élargir, et la carte avec ; double-clic sur ce bord : largeur d'origine.</p>
    -->
    <div class="help-cols">
      <div v-for="group in SHORTCUT_GROUPS" :key="group.title" class="keys">
        <div class="lab">{{ group.title }}</div>
        <template v-for="[keys, effect] in group.rows" :key="effect">
          <!-- une combinaison : ses touches, chacune dans son cadre, reliées par « + » -->
          <span>
            <template v-for="(key, index) in keys.split(' ')" :key="key">
              <span v-if="index" class="plus" aria-hidden="true">+</span>
              <kbd :title="key === '⇧' ? 'Maj (Shift)' : undefined">{{ key }}</kbd>
            </template>
          </span>
          <span>{{ effect }}</span>
        </template>
      </div>
    </div>
    <!-- le lasso (usePointer) : ce n'est pas un raccourci, mais T, F, H, X et Suppr s'y appliquent -->
    <p class="note">Plusieurs cartes à la fois : glissez sur la table, hors des cartes, pour les entourer (lasso). Le groupe se
      glisse d'un bloc, sur la table ou dans une défausse ; T, H, X, Suppr et le clic droit agissent sur toutes ses cartes,
      F révèle toutes celles qui sont face cachée.
      Un allié, un sbire, une manigance ou une carte à jetons sélectionnés ont leurs boutons + et − à côté d'eux : les
      dégâts d'un personnage (+ : un dégât de plus), sinon la menace ou les jetons ; à 0 PV, sans menace ou sans jeton
      d'Utilisations, la carte part à la défausse.</p>
    <!-- revoir une partie (stores/gameReplay.js, useKeyboard.js) : ses touches ne marchent que pendant la lecture -->
    <p class="note">Revoir une partie : « Enregistrer », dans la fenêtre de fin d'une partie, la télécharge ; « Importer une partie »,
      sur l'accueil, la rejoue sur la table. Pendant la lecture : <kbd>←</kbd> <kbd>→</kbd> étape précédente,
      suivante, <kbd>Espace</kbd> lecture ou pause, <kbd>Origine</kbd> <kbd>Fin</kbd> début, fin de la partie.</p>

    <!-- les raccourcis d'OCTGN : la case, ce qu'elle ajoute (estompé tant qu'elle n'est pas cochée), où ils marchent -->
    <section class="fieldset octgn" aria-labelledby="octgn-title">
      <h3 id="octgn-title" class="lab">Raccourcis OCTGN</h3>
      <div class="check">
        <input id="octgn-keys" v-model="ui.octgnShortcuts" class="checkbox" type="checkbox" aria-describedby="octgn-where">
        <label for="octgn-keys" class="check-label">Ajouter les raccourcis du module Marvel Champions d'OCTGN à ceux de la table</label>
      </div>
      <div class="help-cols" :class="{ off: !ui.octgnShortcuts }">
        <div v-for="group in OCTGN_GROUPS" :key="group.title" class="keys">
          <div class="lab">{{ group.title }}</div>
          <template v-for="[keys, effect] in group.rows" :key="effect">
            <span>
              <template v-for="(key, index) in keys.split(' ')" :key="key">
                <span v-if="index" class="plus" aria-hidden="true">+</span>
                <kbd :title="key === '⇧' ? 'Maj (Shift)' : undefined">{{ key }}</kbd>
              </template>
            </span>
            <span>{{ effect }}</span>
          </template>
        </div>
      </div>
      <ul id="octgn-where" class="note where">
        <li>F3, F4, F5, F7 et F12 sont retirées au navigateur partout dans l'appli tant que la case est cochée : F5 ne
          recharge plus la page (Ctrl+R, Ctrl+F5 ou le bouton du navigateur le font toujours). Certains navigateurs gardent
          F7 (navigation au curseur) et F12 (outils de développement) pour eux.</li>
        <li>Sur Mac et sur beaucoup de portables, les touches F règlent d'abord la luminosité ou le son : appuyez aussi sur
          Fn. Sur Mac, Alt est la touche Option, et Ctrl reste Ctrl (pas Cmd). Sur tablette sans clavier, aucun.</li>
      </ul>
    </section>
    <!--
    <p class="note">Les dégâts ne vont que sur les personnages (identité, alliés, méchant, sbires), la menace que sur les manigances, les jetons sur toutes les autres cartes (et sur un personnage qui entre en jeu avec des jetons, comme Hawkeye et ses jetons Flèche : ses dégâts à gauche, ses jetons à droite). Dégâts sur le méchant ou sur votre identité : ses PV, écrits en grand (le méchant à gauche de la table, vous en bas à droite), baissent. Menace sur la manigance principale : la menace, sous les PV du méchant, monte, et un pion triangle la montre aussi sur la carte. Ailleurs, un pion se pose sur la carte, un peu de travers : rond pour les dégâts, triangle pour la menace, carré pour les jetons ; il se voit aussi, en grand, sur la carte agrandie. Sans carte visée, G frappe le méchant et M agit sur la manigance principale.</p>
    -->
    <template #actions>
      <button type="button" class="modal-btn primary" @click="ui.closeModal()">Fermer</button>
    </template>
  </BaseModal>
</template>

<style scoped>
.plus { margin: 0 5px; color: var(--muted); }

/* les raccourcis d'OCTGN : sous un filet, la case et son libellé, les deux colonnes (estompées tant que la case
   n'est pas cochée), puis où ils marchent */
.octgn { display: grid; gap: 14px; margin-top: 18px; padding-top: 16px; border-top: 1px solid #34426c; }
.octgn > .lab { margin: 0; }
.check { display: grid; grid-template-columns: auto 1fr; gap: 12px; align-items: center; }
.check-label { color: #c2c3fd; cursor: pointer; }
.help-cols { transition: opacity 200ms ease; }
.help-cols.off { opacity: .5; }
.where { display: grid; gap: 6px; margin: 0; padding-left: 18px; }
@media (prefers-reduced-motion: reduce) {
  .help-cols { transition: none; }
}
</style>
