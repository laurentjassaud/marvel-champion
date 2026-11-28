#!/usr/bin/env node
// Régénère src/data/attachments.json : les cartes des boîtes de la table qui s'attachent, par identifiant de fiche,
// avec leur règle {attachTo, attachBonus?} (src/game/attachRules.js : à quoi elles s'attachent, ce qu'elles donnent
// en chiffres à la carte qui les porte). data.js l'ajoute à leurs fiches ; les cartes lues sur MarvelCDB ont la
// même règle, lue à l'import (marvelcdb.js).
//
// Source : docs/textes-des-cartes.json (scripts/card-texts.mjs), texte anglais de chaque carte. Les cartes de
// Kraven le Chasseur (fan-made), sans texte dans ce fichier, sont décrites ici, d'après leurs images.
//
// Utilisation (Node 20+, sans dépendance) : node scripts/card-attachments.mjs
// À relancer après scripts/card-texts.mjs, ou quand la table gagne une boîte.

import { readFileSync, writeFileSync } from 'node:fs'
import { attachRuleOf } from '../src/game/attachRules.js'

const TEXTS = new URL('../docs/textes-des-cartes.json', import.meta.url)
const OUTPUT = new URL('../src/data/attachments.json', import.meta.url)

/** Kraven le Chasseur : ses armes s'attachent à Kraven, ses Pièges à votre identité (« Choisissez d'incliner votre identité ou d'attacher cette carte à votre identité »). */
const KRAVEN_RULES = {
  'krv-08': { attachTo: 'villain' }, // Dague Empoisonnée
  'krv-09': { attachTo: 'villain' }, // Lance de Kraven
  'krv-10': { attachTo: 'villain' }, // Fusil de Chasse
  'krv-11': { attachTo: 'villain' }, // Collier de Dents
  'pge-05': { attachTo: 'identity' }, // Piège à Ours
  'pge-07': { attachTo: 'identity' }, // Filet de Capture
  'pge-09': { attachTo: 'identity' } // Sables Mouvants
}

const rules = {}
for (const card of JSON.parse(readFileSync(TEXTS, 'utf8'))) {
  // une carte de la table (pas un verso rangé sur la fiche de sa face A), avec son texte
  if (!card.table || card.table.includes(' ') || !card.code || card.reimpression_de) continue
  const rule = attachRuleOf(card.type, card.texte_en)
  if (rule) rules[card.table] = rule
}
Object.assign(rules, KRAVEN_RULES)

const lines = Object.entries(rules).map(([id, rule]) => `  ${JSON.stringify(id)}: ${JSON.stringify(rule)}`)
writeFileSync(OUTPUT, `{\n${lines.join(',\n')}\n}\n`)
const byTarget = Object.values(rules).reduce((counts, rule) => ({ ...counts, [rule.attachTo]: (counts[rule.attachTo] ?? 0) + 1 }), {})
console.log(`${lines.length} cartes qui s'attachent écrites dans src/data/attachments.json :`, byTarget)
