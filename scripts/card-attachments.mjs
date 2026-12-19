#!/usr/bin/env node
// Régénère src/data/attachments.json : les cartes des boîtes de la table qui s'attachent, par identifiant de fiche,
// avec leur règle {attachTo, attachBonus?} (src/game/attachRules.js : à quoi elles s'attachent, ce qu'elles donnent
// en chiffres à la carte qui les porte). data.js l'ajoute à leurs fiches ; les cartes lues sur MarvelCDB ont la
// même règle, lue à l'import (marvelcdb.js).
//
// Source : docs/textes-des-cartes.json (scripts/card-texts.mjs), texte anglais de chaque carte. Les cartes de
// Kraven le Chasseur, de Vermine, de Scorpion, du Lézard et du Vautour (fan-made), sans texte dans ce fichier, sont décrites ici, d'après
// leurs images. Celles dont le texte ne dit pas assez (« Attachez cette carte à The Hood », « à Apocalypse ») ont aussi
// leur règle ici.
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

/** Vermine : Submergé par les Rats s'attache à votre identité, les attachements d'Instincts Sauvages au méchant. */
const VERMIN_RULES = {
  'vrm-18': { attachTo: 'identity' }, // Submergé par les Rats
  'ins-01': { attachTo: 'villain' }, // Instincts Sauvages
  'ins-02': { attachTo: 'villain' } // Force Primitive
}

/**
 * Scorpion : la Queue du Scorpion s'attache à Scorpion ; les attachements QUEUE, attachés à la Queue sur les cartes,
 * s'attachent ici à Scorpion (la table n'attache pas une carte à une carte attachée) ; Enserré, à votre identité.
 */
const SCORPION_RULES = {
  'scp-07': { attachTo: 'villain' }, // Queue du Scorpion
  'scp-08': { attachTo: 'villain' }, // Armure Caudale
  'scp-09': { attachTo: 'villain' }, // Dard Affûté
  'scp-10': { attachTo: 'villain' }, // Laser Caudal
  'scp-11': { attachTo: 'identity' } // Enserré
}

/** Le Lézard : ses attachements REPTILE s'attachent au Lézard (le méchant) ; l'Étreinte du Boa, à votre identité. */
const LIZARD_RULES = {
  'lez-08': { attachTo: 'villain' }, // Sens Aiguisés du Lézard
  'lez-10': { attachTo: 'villain' }, // Griffes de Komodo
  'lez-12': { attachTo: 'villain' }, // Queue de Lézard
  'lez-13': { attachTo: 'villain' }, // Mâchoires d'Alligator
  'lez-14': { attachTo: 'villain' }, // Cerveau Reptilien Ancestral
  'lez-15': { attachTo: 'identity' } // Étreinte du Boa
}

/**
 * Le Vautour : ses trois attachements s'attachent au Vautour (le méchant) ; l'obligation Emporté dans les Airs, qui
 * reste en jeu (« Vous gagnez le trait AÉRIEN »), se pose sur votre identité.
 */
const VULTURE_RULES = {
  'vtr-09': { attachTo: 'villain' }, // Harnais Ailé
  'vtr-10': { attachTo: 'villain' }, // Serres de Métal
  'vtr-11': { attachTo: 'villain' }, // Plumes Projectiles
  'vtr-13': { attachTo: 'identity' } // Emporté dans les Airs
}

/**
 * The Hood : la Cape et le Pistolet s'attachent à The Hood (« Attachez cette carte à The Hood », que le texte ne dit pas
 * en tant que méchant) ; les objets des Frères Grimm à un sbire MYSTIQUE, sinon au méchant : à un ennemi.
 */
const THE_HOOD_RULES = {
  'hod-08': { attachTo: 'villain' }, // La Cape de The Hood
  'hod-09': { attachTo: 'villain' }, // Pistolet de The Hood
  'hod-19': { attachTo: 'enemy' }, // Projectile à Corbeaux
  'hod-20': { attachTo: 'enemy' }, // Œuf Corrosif
  'hod-21': { attachTo: 'enemy' }, // Poussière d'Étoile Paralysante
  'hod-22': { attachTo: 'enemy' } // Fil Incassable
}

/**
 * L'Ère d'Apocalypse : les cartes qui s'attachent au méchant en le nommant (« Attachez cette carte à Unus », « à Mort »,
 * « à Apocalypse », « au Fauve Noir »), et Cruelle Expérience, au sbire qu'elle fait sortir (+2 PV).
 */
const AGE_OF_APOCALYPSE_RULES = {
  'aoa-063': { attachTo: 'villain' }, // Arme de Poing de Prélat
  'aoa-064': { attachTo: 'villain' }, // Armure de Prélat
  'aoa-091': { attachTo: 'villain' }, // Ailes Métalliques
  'aoa-105b': { attachTo: 'villain' }, // Devenu Digne
  'aoa-106': { attachTo: 'villain' }, // Cyberpathie
  'aoa-107': { attachTo: 'villain' }, // Biomorphisme
  'aoa-108': { attachTo: 'villain' }, // Contrôle Moléculaire
  'aoa-122': { attachTo: 'villain' }, // Lunettes High-Tech
  'aoa-123': { attachTo: 'villain' }, // Amélioration Génétique
  'aoa-124': { attachTo: 'minion', attachBonus: { hitPoints: 2 } }, // Cruelle Expérience
  'aoa-149': { attachTo: 'villain' } // Force Ahurissante
}

const rules = {}
for (const card of JSON.parse(readFileSync(TEXTS, 'utf8'))) {
  // une carte de la table (pas un verso rangé sur la fiche de sa face A), avec son texte
  if (!card.table || card.table.includes(' ') || !card.code || card.reimpression_de) continue
  const rule = attachRuleOf(card.type, card.texte_en)
  if (rule) rules[card.table] = rule
}
Object.assign(rules, THE_HOOD_RULES, AGE_OF_APOCALYPSE_RULES, KRAVEN_RULES, VERMIN_RULES, SCORPION_RULES, LIZARD_RULES, VULTURE_RULES)

const lines = Object.entries(rules).map(([id, rule]) => `  ${JSON.stringify(id)}: ${JSON.stringify(rule)}`)
writeFileSync(OUTPUT, `{\n${lines.join(',\n')}\n}\n`)
const byTarget = Object.values(rules).reduce((counts, rule) => ({ ...counts, [rule.attachTo]: (counts[rule.attachTo] ?? 0) + 1 }), {})
console.log(`${lines.length} cartes qui s'attachent écrites dans src/data/attachments.json :`, byTarget)
