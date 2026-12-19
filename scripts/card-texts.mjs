#!/usr/bin/env node
// Régénère docs/textes-des-cartes.json : le texte, en français et en anglais, de toutes les cartes de Marvel
// Champions, pour s'y reporter avant d'écrire une règle (quelle carte fait quoi, avec quelles valeurs) sans rouvrir
// MarvelCDB. Ce n'est pas une donnée de l'appli : rien ne l'importe, il ne part pas dans le build.
//
// Source : l'API publique de MarvelCDB en français, en une demande (toutes les cartes, Rencontre comprises ;
// chaque fiche y porte aussi le nom, les traits et le texte anglais). Les deux faces d'une carte sont deux
// fiches (01001a Spider-Man, 01001b Peter Parker). Le fichier est un tableau JSON, une carte par ligne, rangées
// par code, pour qu'une recherche (grep) rende la fiche entière. Champs, absents quand ils sont vides :
//   code        code MarvelCDB ("06031", "01097b")
//   table       identifiant de la fiche dans la table ("thor-31" ; « (face B) » pour un verso que la table range
//               sur la même fiche) ; absent si la table n'a pas la carte (elle la lit alors sur MarvelCDB)
//   boite, set, type, affinite (codes MarvelCDB : "thor", "upgrade", "justice"…)
//   nom, nom_en, sous_titre, traits, traits_en
//   texte, texte_en   texte de règles, balises HTML retirées, [[Trait]] et icônes [energy]… gardés tels quels
//   verso, verso_texte  face B décrite sur la même fiche (quelques cartes)
//   errata, valeurs   coût, ressources, PV, menaces et leurs « par héros »… (noms de champs de MarvelCDB)
//   reimpression_de   une réimpression ne répète pas son texte : il est à ce code
// Les cartes des scénarios fan-made Kraven le Chasseur, Vermine, Scorpion, Le Lézard et Le Vautour (src/data/kraven.json,
// vermine.json, scorpion.json, lezard.json, vautour.json), absentes de MarvelCDB, sont ajoutées à la fin avec leur nom,
// leur type et leurs valeurs, sans texte : la table n'a que leurs images (leur texte est traduit dans docs/vermine.md,
// docs/instincts-sauvages.md, docs/scorpion.md, docs/lezard.md, docs/esclaves-du-lezard.md et docs/vautour.md).
//
// Utilisation (Node 20+, sans dépendance) : node scripts/card-texts.mjs
// À relancer quand MarvelCDB ajoute une boîte ou corrige une carte.

import { readFileSync, writeFileSync } from 'node:fs'

const FRENCH_API = 'https://fr.marvelcdb.com/api/public/cards/?encounter=1'
const OUTPUT = new URL('../docs/textes-des-cartes.json', import.meta.url)
const DATA_JS = new URL('../src/game/data.js', import.meta.url)
const DATA_DIR = new URL('../src/data/', import.meta.url)
/** Valeurs gardées d'une fiche MarvelCDB (les autres champs sont la mise en page du site ou d'OCTGN). */
const VALUE_KEYS = [
  'cost', 'cost_per_hero', 'resource_energy', 'resource_mental', 'resource_physical', 'resource_wild',
  'thwart', 'thwart_cost', 'attack', 'attack_cost', 'defense', 'recover', 'scheme', 'hand_size',
  'health', 'health_per_hero', 'health_per_group', 'stage', 'boost', 'boost_star',
  'base_threat', 'base_threat_fixed', 'base_threat_per_group', 'escalation_threat', 'escalation_threat_fixed',
  'threat', 'threat_fixed', 'threat_per_group', 'scheme_acceleration', 'scheme_amplify', 'scheme_crisis', 'scheme_hazard',
  'quantity', 'deck_limit', 'is_unique', 'permanent', 'double_sided'
]

/** Texte de règles lisible : sans balises HTML, espaces resserrés, sauts de ligne gardés. */
const plain = text => (text ?? '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').trim()

/**
 * Code MarvelCDB → identifiant de la fiche dans la table, comme DEFINITION_BY_CODE (data.js) : les boîtes de
 * PACKS qui ont un `codePrefix`, leurs fichiers lus tels quels ; une réimpression gardée répond aussi au code de
 * sa première impression (`orig`).
 */
function tableIds() {
  const source = readFileSync(DATA_JS, 'utf8')
  const fileOf = Object.fromEntries([...source.matchAll(/import (\w+) from '\.\.\/data\/([\w-]+)\.json'/g)].map(([, name, file]) => [name, file]))
  const ids = {}
  for (const [, prefix, cardsName] of source.matchAll(/codePrefix: '(\d+)'[^\n]*?cards: (\w+)/g)) {
    for (const raw of JSON.parse(readFileSync(new URL(`${fileOf[cardsName]}.json`, DATA_DIR), 'utf8'))) {
      const code = /^\d{5}/.test(raw.code)
        ? raw.code
        : prefix + raw.code.replace(/\D/g, '').padStart(3, '0') + raw.code.replace(/\d/g, '').toLowerCase()
      ids[code] = raw.id
      if (raw.orig) ids[raw.orig] ??= raw.id
    }
  }
  return ids
}

/** Identifiant dans la table d'une carte MarvelCDB ; un verso « b » rangé sur la fiche de sa face « a ». */
function tableIdOf(ids, code) {
  if (ids[code]) return ids[code]
  const front = code.endsWith('b') ? ids[`${code.slice(0, -1)}a`] ?? ids[code.slice(0, -1)] : null
  return front ? `${front} (face B)` : undefined
}

/** Une fiche MarvelCDB → la ligne du fichier (champs vides omis). */
function entryOf(card, ids) {
  const values = Object.fromEntries(VALUE_KEYS.filter(key => card[key] !== null && card[key] !== undefined && card[key] !== false && card[key] !== '').map(key => [key, card[key]]))
  const entry = {
    code: card.code,
    table: tableIdOf(ids, card.code),
    boite: card.pack_code,
    set: card.card_set_code,
    type: card.type_code,
    affinite: card.faction_code,
    nom: card.name,
    nom_en: card.real_name !== card.name ? card.real_name : undefined,
    sous_titre: card.subname,
    traits: card.traits,
    traits_en: card.real_traits !== card.traits ? card.real_traits : undefined
  }
  if (card.duplicate_of_code) {
    entry.reimpression_de = card.duplicate_of_code
  } else {
    Object.assign(entry, {
      texte: plain(card.text) || undefined,
      texte_en: plain(card.real_text) || undefined,
      verso: card.back_name,
      verso_texte: plain(card.back_text) || undefined,
      errata: plain(card.errata) || undefined,
      valeurs: Object.keys(values).length ? values : undefined
    })
  }
  return Object.fromEntries(Object.entries(entry).filter(([, value]) => value !== undefined && value !== null && value !== ''))
}

/** Les cartes d'une boîte fan-made (Kraven le Chasseur, Vermine, Scorpion, Le Lézard, Le Vautour) : nom, type, valeurs, sans texte. */
function fanMadeEntries(box) {
  const names = { n: 'nom', t: 'type', f: 'affinite', s: 'set', st: 'stade', hp: 'pv', th: 'seuil', bth: 'menace_de_depart', esc: 'acceleration', bn: 'verso', q: 'quantite' }
  return JSON.parse(readFileSync(new URL(`${box}.json`, DATA_DIR), 'utf8')).map(raw => {
    const entry = { code: null, table: raw.id, boite: `${box} (fan-made)` }
    for (const [key, name] of Object.entries(names)) if (raw[key] !== undefined && raw[key] !== '') entry[name] = raw[key]
    if (raw.tr?.length) entry.traits = raw.tr.join(', ')
    entry.texte = null
    return entry
  })
}

const response = await fetch(FRENCH_API)
if (!response.ok) throw new Error(`MarvelCDB : ${response.status} ${response.statusText}`)
const cards = await response.json()
const ids = tableIds()
const entries = cards.map(card => entryOf(card, ids)).sort((a, b) => a.code.localeCompare(b.code))
entries.push(...fanMadeEntries('kraven'), ...fanMadeEntries('vermine'), ...fanMadeEntries('scorpion'), ...fanMadeEntries('lezard'),
  ...fanMadeEntries('vautour'))
writeFileSync(OUTPUT, `[\n${entries.map(entry => JSON.stringify(entry)).join(',\n')}\n]\n`)
const inTable = entries.filter(entry => entry.table).length
console.log(`${entries.length} cartes écrites dans docs/textes-des-cartes.json, dont ${inTable} que la table possède.`)
