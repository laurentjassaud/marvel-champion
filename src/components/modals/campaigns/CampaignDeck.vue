<script setup>
// Le deck d'une campagne, entre deux scénarios (fenêtre « Campagnes », à la place du registre). La campagne garde son
// héros, mais son deck peut changer : son précon, un deck de Mes decks du même héros (stores/campaigns.js
// deckChoices), ou un deck chargé par son lien (MarvelCDB ou MC4DB, game/onlineDeck.js : un deck modifié sur MarvelCDB
// se recharge ainsi), gardé dans Mes decks. Chaque deck dit ses cartes, sans les alliés prisonniers d'Hydra (Zola) :
// un deck qui tombe ainsi sous 40 cartes n'est plus valide (campaignDeckCheck) et ne se choisit pas ; celui de la
// campagne, s'il l'est devenu, est signalé en tête. Un choix est gardé aussitôt (changeDeck) : le scénario suivant se
// joue avec lui. « Retour » rend la place au registre (close).
import { ref, computed } from 'vue'
import { heroName, DEFINITION_BY_ID } from '../../../game/data.js'
import { ONLINE_PRECONS } from '../../../game/precons.js'
import { campaignDeckCheck, campaignDeckProblem, MIN_DECK_SIZE } from '../../../game/campaignLog.js'
import { fetchDeckByLink, deckSiteOf } from '../../../game/onlineDeck.js'
import { useCampaignsStore } from '../../../stores/campaigns.js'
import { useDecksStore, deckFromRead } from '../../../stores/decks.js'

const props = defineProps({
  /** La campagne ({hero, deckKey, deckLabel…}). */
  campaign: { type: Object, required: true },
  /** Les alliés prisonniers d'Hydra (registre, après Zola) : hors du deck. */
  prisoners: { type: Array, default: () => [] },
  /** Le méchant du scénario suivant. */
  nextVillain: { type: String, default: '' },
  /** Désactive les choix (une partie se prépare). */
  disabled: { type: Boolean, default: false }
})
const emit = defineEmits(['close'])

const campaignsStore = useCampaignsStore()
const decksStore = useDecksStore()

/** Le nom d'un héros : ceux de la table, puis ceux dont le précon se lit sur MarvelCDB. */
const nameOfHero = heroId => heroName(heroId) || ONLINE_PRECONS.find(precon => precon.id === heroId)?.name || heroId
const heroLabel = computed(() => nameOfHero(props.campaign.hero))

/** Les decks possibles, chacun avec ses cartes comptées sans les prisonniers (null : précon lu au lancement). */
const decks = computed(() => campaignsStore.deckChoices(props.campaign)
  .map(deck => ({ ...deck, check: deck.deckList ? campaignDeckCheck(deck.deckList, props.prisoners) : null })))
const current = computed(() => decks.value.find(deck => deck.key === props.campaign.deckKey) ?? null)
/** Le deck de la campagne n'est plus valide, ou plus dans Mes decks : ce qu'il faut savoir, en tête. */
const currentProblem = computed(() => (current.value
  ? campaignDeckProblem(current.value.check, props.campaign.deckLabel)
  : `Le deck « ${props.campaign.deckLabel} » n’est plus dans Mes decks : choisissez-en un autre, ou rechargez-le par son lien.`))

/** Ce que dit chaque deck : « 40 cartes », « 39 cartes sans « Black Cat », en prison : il en faut 40 ». */
function detailOf(deck) {
  if (!deck.check) return 'lu sur MarvelCDB au lancement'
  const { size, removed, valid } = deck.check
  const names = removed.map(definitionId => `« ${DEFINITION_BY_ID[definitionId]?.name ?? definitionId} »`).join(', ')
  return `${size} cartes${removed.length ? ` sans ${names}, en prison` : ''}${valid ? '' : ` : il en faut ${MIN_DECK_SIZE}`}`
}
const isUsable = deck => !deck.check || deck.check.valid

/** Ce qui vient d'être fait (choix, chargement), lu par les lecteurs d'écran. */
const status = ref('')
function choose(deck) {
  if (props.disabled || !isUsable(deck)) return
  campaignsStore.changeDeck(props.campaign, deck)
  status.value = `Deck de la campagne : « ${deck.label} ».`
  error.value = ''
}

/* ---------- un deck par son lien ---------- */

const link = ref('')
const loading = ref(false)
const error = ref('')
/** Où en est la lecture : null, ou {site, step, done, total} (comme « Charger un deck » de « Nouvelle partie »). */
const progress = ref(null)
const progressText = computed(() => {
  if (!progress.value) return ''
  if (progress.value.step === 'cards') return `Lecture des cartes absentes de la table… ${progress.value.done} / ${progress.value.total}`
  if (progress.value.step === 'hero') return 'Lecture du héros…'
  return `Lecture du deck sur ${progress.value.site}…`
})

/**
 * Le deck d'un lien : il doit être du héros de la campagne. Gardé dans Mes decks, il devient le deck de la campagne
 * s'il est valide ; sinon il reste dans la liste, et l'erreur dit pourquoi.
 */
async function load() {
  const input = link.value.trim()
  if (loading.value || !input || props.disabled) return
  loading.value = true
  error.value = ''
  status.value = ''
  progress.value = { site: deckSiteOf(input), step: 'deck' }
  try {
    const loaded = await fetchDeckByLink(input, update => { progress.value = { ...progress.value, ...update } })
    const { read } = loaded
    if (!read.hero) throw new Error(read.heroName ? `Deck de ${read.heroName} : ce héros n'est pas encore disponible sur la table.` : 'Aucune identité reconnue dans ce deck.')
    if (read.hero !== props.campaign.hero) throw new Error(`Ce deck est celui de ${nameOfHero(read.hero)} : la campagne se joue avec ${heroLabel.value}.`)
    const saved = decksStore.saveDeck(deckFromRead(loaded))
    link.value = ''
    const check = campaignDeckCheck(saved.deckList, props.prisoners)
    if (!check.valid) {
      error.value = `« ${saved.label} » est ajouté à Mes decks, mais il n’a que ${detailOf({ check })} pour ce scénario.`
      return
    }
    campaignsStore.changeDeck(props.campaign, saved)
    status.value = `« ${saved.label} » (${check.size} cartes) est ajouté à Mes decks, et devient le deck de la campagne.`
  } catch (failure) {
    error.value = failure.message
  } finally {
    loading.value = false
    progress.value = null
  }
}
</script>

<template>
  <div class="deck">
    <p class="deck-title">Deck de {{ heroLabel }}{{ nextVillain ? ` contre ${nextVillain}` : '' }}</p>
    <p v-if="currentProblem" class="deck-alert" role="alert">{{ currentProblem }}</p>
    <p class="deck-note">Le héros reste, le deck peut changer entre deux scénarios. Les cartes de la campagne s’y ajoutent sans
      compter dans ses {{ MIN_DECK_SIZE }} cartes.</p>

    <ul class="deck-list" :aria-label="`Decks de ${heroLabel}`">
      <li v-for="deck in decks" :key="deck.key">
        <button type="button" class="deck-choice" :class="{ invalid: !isUsable(deck) }" :aria-pressed="deck.key === campaign.deckKey ? 'true' : 'false'"
          :disabled="disabled || !isUsable(deck)" @click="choose(deck)">
          <span class="deck-name">{{ deck.label }}</span>
          <span class="deck-detail">{{ detailOf(deck) }}</span>
          <span v-if="deck.key === campaign.deckKey" class="deck-current">Deck de la campagne</span>
        </button>
      </li>
    </ul>

    <form class="deck-load" :aria-busy="loading" @submit.prevent="load">
      <input v-model="link" class="input" type="text" inputmode="url" enterkeyhint="go" autocomplete="off" autocapitalize="off" spellcheck="false"
        :aria-label="`Lien d’un deck de ${heroLabel} (MarvelCDB ou MC4DB)`" placeholder="Lien MarvelCDB ou MC4DB, ou numéro MarvelCDB" :readonly="loading || disabled">
      <button type="submit" class="modal-btn" :disabled="loading || disabled || !link.trim()">{{ loading ? 'Chargement…' : 'Charger un deck' }}</button>
    </form>
    <p v-if="progress" class="deck-progress" role="status">{{ progressText }}</p>
    <p v-else-if="status" class="deck-status" role="status">{{ status }}</p>
    <p v-if="error" class="deck-error" role="alert">{{ error }}</p>

    <div class="deck-actions">
      <button type="button" class="modal-btn" @click="emit('close')">Retour</button>
    </div>
  </div>
</template>

<style scoped>
/* le volet, comme le choix des PV : à la place du registre, sous un filet en pointillé */
.deck {
  display: grid; gap: 10px; margin-top: calc(24 * var(--su)); padding: 14px 16px; min-height: calc(150 * var(--su)); align-content: start;
  border: 1px dashed rgb(194 195 253 / .35); border-radius: 8px; background: rgb(21 24 53 / .35);
}
.deck-title { margin: 0; font: italic 700 max(18px, calc(22 * var(--su)))/1.15 var(--font-display); letter-spacing: -.02em; text-transform: uppercase; color: #c2c3fd; }
.deck-note { max-width: 78ch; margin: 0; color: var(--muted); line-height: 1.45; }
/* le deck de la campagne devenu invalide : en jaune, l'accent des fenêtres */
.deck-alert { margin: 0; padding: 8px 12px; border-left: 3px solid var(--yellow); background: rgb(255 193 24 / .08); color: var(--yellow); font-weight: 600; line-height: 1.4; }

/* les decks : deux colonnes quand la place le permet ; le deck de la campagne cerné de jaune */
.deck-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr)); gap: 8px; margin: 4px 0 0; padding: 0; list-style: none; }
.deck-choice {
  display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 2px 12px; width: 100%; min-height: 44px; padding: 8px 12px;
  border: 1px solid #34426c; border-radius: 6px; background: rgb(17 23 50 / .6); color: var(--fg); text-align: left; cursor: pointer;
  transition: border-color 150ms ease, background-color 150ms ease, transform 140ms var(--ease-out);
}
.deck-choice:active:not(:disabled) { transform: scale(.98); }
.deck-choice:focus-visible { outline: 2px solid var(--yellow); outline-offset: 2px; }
.deck-choice[aria-pressed='true'] { border-color: var(--yellow); box-shadow: 0 0 0 1px var(--yellow); }
.deck-choice:disabled { cursor: default; }
.deck-choice.invalid { opacity: .6; }
.deck-name { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.deck-detail { grid-column: 1; font-size: 13px; color: var(--muted); }
.deck-choice.invalid .deck-detail { color: var(--yellow); }
.deck-current { grid-column: 2; grid-row: 1 / span 2; font: italic 700 13px/1 var(--font-display); letter-spacing: -.01em; text-transform: uppercase; color: var(--yellow); }
@media (hover: hover) and (pointer: fine) {
  .deck-choice:hover:not(:disabled) { border-color: #6567c6; background: rgb(63 64 121 / .35); }
}

/* un deck par son lien : le champ et son bouton, sur une ligne */
.deck-load { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 4px; }
.input {
  flex: 1 1 280px; min-width: 0; min-height: 40px; padding: 8px 12px;
  background: rgb(17 23 50 / .6); border: 1px solid #34426c; border-radius: 6px; color: var(--fg);
  transition: border-color 150ms ease, box-shadow 150ms ease;
}
.input::placeholder { color: #6567c6; }
.input:focus-visible { outline: none; border-color: var(--yellow); box-shadow: 0 0 0 1px var(--yellow); }
.deck-progress, .deck-status { margin: 0; font-size: 13px; color: #c2c3fd; }
.deck-error { margin: 0; font-size: 13px; color: var(--yellow); }
.deck-actions { display: flex; margin-top: 4px; }
@media (pointer: coarse) {
  .input { font-size: 16px; min-height: 44px; } /* sous 16 px, iOS zoome la page quand le champ prend le focus */
}
@media (prefers-reduced-motion: reduce) {
  .deck-choice:active:not(:disabled) { transform: none; }
}
</style>
