#!/usr/bin/env node
// Régénère src/data/hero-modulars.json : les sets modulaires des paquets héros (Zzzax d'Ironheart, Le Roi d'Ombre de
// Tornade…), et ceux d'EXTRA_PACKS (Fanatique Kree, le set de Ronan à imprimer de FFG), que la table propose à la mise
// en place comme ceux de ses boîtes. Leurs fiches sont celles d'une carte lue
// sur MarvelCDB (game/marvelcdb.js marvelCdbDefinition : identifiant « cdb-<code> », nom français, image du site) ; la
// table n'a pas leurs scans : elle prend les scans français de cgbuilder (src/data/cgbuilder.json, que
// scripts/cgbuilder-images.py tient à jour pour ces cartes aussi), sinon l'image de MarvelCDB (useAssets.js).
//
// Un paquet héros est, sur MarvelCDB, une boîte qui a un seul héros et aucun méchant (pas une grosse boîte, ni un
// paquet de scénario, ni le Set Modulaire Ronan, qui n'a pas de héros : EXTRA_PACKS l'ajoute). Ses cartes Rencontre d'un
// set de type « modular » forment son set modulaire ; les réimpressions n'en font pas partie.
// Le fichier donne aussi chaque set : son identifiant (le `set` de ses cartes), son nom français et sa boîte (« Paquet
// héros Tornade »), dans l'ordre des boîtes de MarvelCDB ; data.js les ajoute à MODULAR_SETS.
//
// Les noms que MarvelCDB n'a pas traduits (son nom français est l'anglais : Bewitched Officer, Hellfire Pawn) sont pris
// sur cgbuilder, qui a les cartes françaises (https://mc.cgbuilder.fr/liste_carte/<dossier>/, le dossier de la boîte
// dans src/data/cgbuilder.json) : Policier Envoûté, Pion des Damnés. Le même nom à une faute près (« Bonbshell ») est
// une coquille de cgbuilder : le nom de MarvelCDB reste ; FRENCH_NAMES corrige les autres, vues sur les scans. Un set
// non traduit prend le nom français de sa carte du même nom (All Versus All : Tous Contre Tous), sinon SET_NAMES.
//
// Utilisation (vite-node, pour lire game/marvelcdb.js et ses fichiers JSON) :
//   npx vite-node scripts/hero-modulars.mjs              # lit https://fr.marvelcdb.com/api/public/cards/?encounter=1
//   npx vite-node scripts/hero-modulars.mjs cartes.json  # une copie de cette page, déjà téléchargée
// À relancer quand MarvelCDB ajoute un paquet héros (puis scripts/cgbuilder-images.py, pour ses scans français).

import { readFileSync, writeFileSync } from 'node:fs'
import { marvelCdbDefinition } from '../src/game/marvelcdb.js'

const CARDS_URL = 'https://fr.marvelcdb.com/api/public/cards/?encounter=1'
const CGBUILDER_SITE_URL = 'https://mc.cgbuilder.fr'
const OUTPUT = new URL('../src/data/hero-modulars.json', import.meta.url)
const CGBUILDER = JSON.parse(readFileSync(new URL('../src/data/cgbuilder.json', import.meta.url), 'utf8'))
/** Les noms français, par code MarvelCDB, que cgbuilder écrit mal (vérifiés sur ses scans). */
const FRENCH_NAMES = { 49042: 'Puissance et Décadence' }
/** Les noms français des sets qu'aucune carte ne nomme (imprimés au pied des cartes : « DAMNÉS (5/5) »). */
const SET_NAMES = { hellfire: 'Damnés' }
const USER_AGENT = { 'User-Agent': 'marvel-champions-table (scripts/hero-modulars.mjs)' }
const MC4DB_SITE_URL = 'https://mc4db.merlindumesnil.net'
/**
 * Les autres boîtes de MarvelCDB dont les sets modulaires sont proposés : code de la boîte → {box : sa boîte, à
 * l'écran ; mc4dbFrench : la boîte de MC4DB qui a ses scans français, quand ni MarvelCDB ni cgbuilder ne les ont}. Le Set
 * Modulaire Ronan (Fanatique Kree, 7 cartes) : un set gratuit à imprimer, publié par FFG en août 2020 (Gen Con Online) ;
 * MarvelCDB n'en a que les scans anglais, MC4DB a ceux du PDF français (FR/ron/<code>.webp), que la table affiche par
 * son relais (mc4dbRelay.js mc4dbDisplayUrl).
 */
const EXTRA_PACKS = { ron: { box: 'Set Modulaire Ronan (à imprimer)', mc4dbFrench: 'ron' } }

async function readCards(path) {
  if (path) return JSON.parse(readFileSync(path, 'utf8'))
  const response = await fetch(CARDS_URL, { headers: USER_AGENT })
  if (!response.ok) throw new Error(`${CARDS_URL} : ${response.status}`)
  return response.json()
}

const ENTITIES = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' }
const unescapeHtml = text => text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (entity, body) => {
  if (body[0] !== '#') return ENTITIES[body.toLowerCase()] ?? entity
  return String.fromCodePoint(body[1].toLowerCase() === 'x' ? parseInt(body.slice(2), 16) : Number(body.slice(1)))
})
/** Les noms des cartes d'un dossier de cgbuilder : {"37": "Zzzax", "1A": …} (comme cgbuilder-images.py cgbuilder_cards). */
async function cgbuilderNames(folder) {
  const response = await fetch(`${CGBUILDER_SITE_URL}/liste_carte/${folder}/`, { headers: USER_AGENT })
  if (!response.ok) throw new Error(`cgbuilder, dossier ${folder} : ${response.status}`)
  const names = {}
  for (const block of (await response.text()).split('<div id="info_bulle_').slice(1)) {
    const titles = [...block.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map(match => unescapeHtml(match[1].replace(/<[^>]+>/g, '')).trim())
    const images = [...block.matchAll(/images\/carte\/(\d+)\/(\d+[A-Z]?)\.jpg/g)]
    images.forEach(([, imageFolder, stem], index) => {
      if (Number(imageFolder) === folder && titles.length) names[stem] = titles[Math.min(index, titles.length - 1)]
    })
  }
  return names
}
/** Un nom réduit à ses lettres et chiffres, sans accents ni majuscules. */
const plainName = name => name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')
/** Distance d'édition entre deux noms réduits : 1 ou 2, une faute de frappe. */
function editDistance(first, second) {
  let previous = Array.from({ length: second.length + 1 }, (_, index) => index)
  for (let i = 1; i <= first.length; i++) {
    const current = [i]
    for (let j = 1; j <= second.length; j++) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (first[i - 1] === second[j - 1] ? 0 : 1))
    }
    previous = current
  }
  return previous[second.length]
}
/**
 * Le nom français d'une carte : celui de MarvelCDB s'il est traduit ; sinon celui de cgbuilder (avec ses accents :
 * Hécate), sauf s'il ne diffère que d'une faute de frappe (une coquille de cgbuilder : « Bonbshell »).
 */
function frenchName(definition, cgbuilderName) {
  if (FRENCH_NAMES[definition.code]) return FRENCH_NAMES[definition.code]
  if (definition.name !== definition.englishName || !cgbuilderName) return definition.name
  const [mine, theirs] = [plainName(definition.name), plainName(cgbuilderName)]
  if (mine !== theirs && editDistance(mine, theirs) <= 2) return definition.name
  return cgbuilderName
}
/** Le dossier de cgbuilder d'un préfixe de code MarvelCDB (src/data/cgbuilder.json), et le fichier d'un numéro. */
const cgbuilderStemOf = code => {
  const pack = CGBUILDER.packs[code.slice(0, 2)]
  const number = `${Number(code.slice(2, 5))}${code.slice(5).toUpperCase()}`
  const entry = pack?.cards.split(' ').find(item => item.split('=')[0] === number)
  return entry ? { folder: pack.folder, stem: entry.split('=').at(-1) } : null
}

const cards = await readCards(process.argv[2])
const packs = new Map()
for (const card of cards) {
  if (!packs.has(card.pack_code)) packs.set(card.pack_code, [])
  packs.get(card.pack_code).push(card)
}
/** Un paquet héros : un seul set de héros, aucun méchant. */
const isHeroPack = packCards => new Set(packCards.filter(card => card.card_set_type_name_code === 'hero').map(card => card.card_set_code)).size === 1
  && !packCards.some(card => card.type_code === 'villain')

const sets = []
const definitions = []
const byCode = (a, b) => a.code.localeCompare(b.code)
for (const packCards of [...packs.values()].sort((a, b) => byCode(a[0], b[0]))) {
  const extra = EXTRA_PACKS[packCards[0].pack_code]
  if (!extra && !isHeroPack(packCards)) continue
  const modularCards = packCards.filter(card => card.card_set_type_name_code === 'modular' && !card.duplicate_of_code).sort(byCode)
  for (const card of modularCards) {
    if (!sets.some(set => set.id === card.card_set_code)) {
      sets.push({ id: card.card_set_code, name: card.card_set_name, box: extra?.box ?? `Paquet héros ${card.pack_name}`, pack: card.pack_code })
    }
    // `revision` ne sert qu'aux fiches gardées avec un deck importé (data.js addImportedDefinitions)
    const { revision, ...definition } = marvelCdbDefinition(card)
    // le scan français de MC4DB, à la place de l'image anglaise de MarvelCDB
    if (extra?.mc4dbFrench) definition.imageUrl = `${MC4DB_SITE_URL}/bundles/cards/FR/${extra.mc4dbFrench}/${card.code}.webp`
    definitions.push(definition)
  }
}

// les noms que MarvelCDB n'a pas traduits, pris sur cgbuilder
const namesByFolder = new Map()
for (const definition of definitions) {
  if (definition.name !== definition.englishName && !FRENCH_NAMES[definition.code]) continue
  const image = cgbuilderStemOf(definition.code)
  if (!image) continue
  if (!namesByFolder.has(image.folder)) namesByFolder.set(image.folder, await cgbuilderNames(image.folder))
  const name = frenchName(definition, namesByFolder.get(image.folder)[image.stem])
  if (name !== definition.name) console.log(`  ${definition.code} « ${definition.name} » → « ${name} » (cgbuilder)`)
  definition.name = name
}
for (const set of sets) {
  const namesake = definitions.find(definition => definition.set === set.id && definition.englishName === set.name)
  set.name = SET_NAMES[set.id] ?? namesake?.name ?? set.name
}

const data = {
  _: `Sets modulaires des paquets héros, et Fanatique Kree (le set de Ronan à imprimer), lus sur MarvelCDB (${CARDS_URL}) par scripts/hero-modulars.mjs le `
    + `${new Date().toISOString().slice(0, 10)} : chaque set (identifiant, nom français, boîte) et les fiches de ses cartes.`,
  sets,
  cards: definitions
}
// une fiche par ligne : un changement de MarvelCDB se lit carte par carte
const lines = [
  '{',
  `  "_": ${JSON.stringify(data._)},`,
  '  "sets": [',
  sets.map(set => `    ${JSON.stringify(set)}`).join(',\n'),
  '  ],',
  '  "cards": [',
  definitions.map(definition => `    ${JSON.stringify(definition)}`).join(',\n'),
  '  ]',
  '}',
  ''
]
writeFileSync(OUTPUT, lines.join('\n'))
console.log(`${sets.length} sets, ${definitions.length} fiches (${definitions.reduce((total, definition) => total + definition.quantity, 0)} cartes) :`)
for (const set of sets) {
  const setCards = definitions.filter(definition => definition.set === set.id)
  console.log(`  ${set.box} : ${set.name} (${set.id}), ${setCards.reduce((total, definition) => total + definition.quantity, 0)} cartes`)
}
