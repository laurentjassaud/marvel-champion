// Les portraits de la fenêtre « Préparation de la partie » : un carré découpé dans l'illustration d'une carte
// (la carte d'identité d'un héros, la première étape d'un méchant, la manigance annexe d'un set modulaire),
// montré dans les vignettes à choisir et dans les hexagones une fois le choix fait.
import { CARD_DEFINITIONS, MODULAR_SETS } from '../../../game/data.js'
import { imageUrlOfDefinition, frenchImageUrl } from '../../../composables/useAssets.js'

/**
 * Le carré gardé de chaque illustration : [gauche, haut, côté], en fractions de la largeur de la carte (une
 * carte debout fait 394 × 560 px, une manigance couchée 560 × 394). Réglés à l'œil sur les scans de la boîte
 * de base et des paquets héros proposés ; un set absent d'ici prend DEFAULT_CROP.
 */
const CROPS = {
  spider_man: [0.24, 0.2, 0.42],
  captain_marvel: [0.3, 0.24, 0.38],
  she_hulk: [0.3, 0.18, 0.4],
  iron_man: [0.38, 0.17, 0.4],
  black_panther: [0.38, 0.3, 0.4],
  captain_america: [0.22, 0.16, 0.42],
  hulk: [0.25, 0.18, 0.45],
  thor: [0.42, 0.15, 0.42],
  rhino: [0.25, 0.15, 0.45],
  klaw: [0.48, 0.15, 0.42],
  ultron: [0.28, 0.17, 0.42],
  bomb_scare: [0, 0.08, 0.32],
  masters_of_evil: [0.05, 0.06, 0.3],
  under_attack: [0, 0.12, 0.32],
  legions_of_hydra: [0, 0.08, 0.32],
  the_doomsday_chair: [0.06, 0, 0.3],
  // Le Bouffon Vert : Norman Osborn, le Bouffon Vert ; le Planeur du Bouffon (Gadgets du Bouffon n'a ni
  // manigance ni sbire), Scorpion, Electro et Tombstone sur leur manigance annexe
  risky_business: [0.39, 0.13, 0.38],
  mutagen_formula: [0.43, 0.14, 0.4],
  goblin_gimmicks: [0.25, 0, 0.45],
  a_mess_of_things: [0.14, 0.1, 0.28],
  power_drain: [0.05, 0.03, 0.3],
  running_interference: [0.08, 0, 0.3],
  // L'Avènement de Crâne Rouge : la première étape de chaque méchant ; le Soldat Lance-Flammes d'Hydra (Offensive
  // d'Hydra), le Couteau de Combat (Maîtrise des Armes), les soldats de la manigance Patrouille d'Hydra
  crossbones: [0.2, 0.14, 0.4],
  absorbing_man: [0.33, 0.14, 0.4],
  taskmaster: [0.3, 0.13, 0.4],
  zola: [0.33, 0.15, 0.42],
  red_skull: [0.24, 0.12, 0.34],
  hydra_assault: [0.35, 0.12, 0.45],
  weapon_master: [0.28, 0, 0.45],
  hydra_patrol: [0, 0.1, 0.35],
  // Les Démolisseurs : Le Démolisseur (A), leur chef (PORTRAIT_CARD_IDS)
  wrecking_crew: [0.32, 0.2, 0.44],
  // Kang le Conquérant : Kang (I) ; le Tyrannosaure Rex de la manigance Portail Temporel (Temporel), le groupe de
  // la manigance Les Anachronautes, et Kang (Le Maître du Temps), le sbire de son set (PORTRAIT_CARD_IDS)
  kang: [0.3, 0.16, 0.38],
  temporal: [0, 0.02, 0.3],
  anachronauts: [0, 0.08, 0.32],
  master_of_time: [0.3, 0.15, 0.4],
  // The Hood : The Hood (I) ; ses sets modulaires, par leur manigance annexe (Mode Bestial, Incendie au Large) ou leur
  // sbire (Les Frères Grimm, le Garde Blindé de l'Armurerie Pillée) ; d'autres par la carte de PORTRAIT_CARD_IDS
  the_hood: [0.32, 0.1, 0.4],
  beasty_boys: [0.02, 0.12, 0.33],
  brothers_grimm: [0.3, 0.12, 0.45],
  crossfire_crew: [0.22, 0.14, 0.45],
  mister_hyde: [0.3, 0.13, 0.45],
  ransacked_armory: [0.42, 0.1, 0.42],
  sinister_syndicate: [0.25, 0.16, 0.45],
  state_of_emergency: [0.01, 0.17, 0.36],
  streets_of_mayhem: [0.15, 0.2, 0.55],
  wrecking_crew_modular: [0.2, 0.12, 0.5],
  // fan-made : Kraven le Chasseur (I) ; le Vautour et King Cobra sur la manigance Les Savage Six
  kraven: [0.4, 0.13, 0.42],
  savage_six: [0, 0.13, 0.42],
  // fan-made : Vermine (I) ; la gueule de la bête sur l'attachement Instincts Sauvages
  vermine: [0.24, 0.12, 0.42],
  feral_instincts: [0.3, 0, 0.62],
  // fan-made : Scorpion (I)
  scorpion: [0.32, 0.14, 0.45],
  // fan-made : le Lézard (I), sur sa face B (PORTRAIT_SIDES) ; un Esclave du Lézard (PORTRAIT_CARD_IDS)
  lezard: [0.38, 0.115, 0.46],
  lizard_thralls: [0.33, 0.22, 0.52],
  // fan-made : le Vautour (I) ; le Vautour (James Natale), sbire du set Vautour Rouge (PORTRAIT_CARD_IDS)
  vautour: [0.32, 0.15, 0.42],
  red_vulture: [0.39, 0.14, 0.4],
  // héros lus sur MarvelCDB (decks importés), réglés sur le scan français de cgbuilder : Tornade
  storm: [0.5, 0.15, 0.36]
}
/** Carte debout sans réglage : le haut de l'illustration, sous le bandeau du nom. */
const DEFAULT_CROP = [0.2, 0.16, 0.6]

/**
 * La carte dont l'illustration représente ce set : identité, méchant (étape I), ou pour un set modulaire sa
 * manigance annexe, sinon son sbire, sinon son attachement ou sa traîtrise (Gadgets du Bouffon).
 */
const PORTRAIT_TYPES = { hero: ['hero'], villain: ['villain'], modular: ['side_scheme', 'minion', 'attachment', 'treachery'] }
/**
 * Un set modulaire d'un paquet héros, ou Fanatique Kree (data.js `box`), montre d'abord son sbire, le personnage qui lui
 * donne son nom (Zzzax, Le Tatou, Lady Deathstrike, Ronan l'Accusateur) : sa carte debout, que DEFAULT_CROP découpe sans
 * réglage.
 */
const HERO_PACK_MODULAR_TYPES = ['minion', 'side_scheme', 'attachment', 'treachery']
const HERO_PACK_MODULARS = new Set(MODULAR_SETS.filter(modular => modular.box).map(modular => modular.id))
/**
 * Les sets dont le portrait vient d'une autre carte : Le Maître du Temps, dont la manigance annexe (Lueur des Sphères
 * Séculaires) est une sphère presque blanche, montre son sbire Kang (Le Maître du Temps) ; Les Démolisseurs, dont
 * chaque méchant a son propre set (aucun n'est celui du scénario), leur chef, Le Démolisseur (A). Les sets de The Hood :
 * leur personnage principal plutôt que leur manigance (Crossfire, Mister Hyde, Shocker, Le Démolisseur), Incendie au
 * Large pour État d'Urgence, et les Tunnels des Égouts pour Rues Malfamées, qui n'a que des environnements.
 */
const PORTRAIT_CARD_IDS = {
  master_of_time: 'kng-47',
  wrecking_crew: 'dem-02',
  crossfire_crew: 'hod-26',
  mister_hyde: 'hod-35',
  sinister_syndicate: 'hod-45',
  state_of_emergency: 'hod-57',
  streets_of_mayhem: 'hod-62',
  wrecking_crew_modular: 'hod-65',
  // L'Ère d'Apocalypse : Mort pour Les Quatre Cavaliers (dont les méchants ont chacun leur set), et un personnage pour
  // chaque set modulaire plutôt que sa manigance
  four_horsemen: 'aoa-084a',
  infinites: 'aoa-069',
  dystopian_nightmare: 'aoa-073',
  hounds: 'aoa-097',
  dark_riders: 'aoa-112',
  savage_land: 'aoa-129',
  genosha: 'aoa-136',
  blue_moon: 'aoa-140',
  celestial_tech: 'aoa-157',
  clan_akkaba: 'aoa-159',
  // Esclaves du Lézard (fan-made) : l'Esclave du Lézard (5/5), plutôt que la manigance annexe, où Spider-Man est en avant ;
  // Vautour Rouge (fan-made) : le Vautour (James Natale), de même
  lizard_thralls: 'esl-05',
  red_vulture: 'vro-01',
  // les sets des paquets héros Spider-Cochon et SP//dr : Morlun, à la tête des Héritiers, plutôt que Bora, leur premier
  // sbire ; Iron Spider, plutôt que Bombshell
  inheritors: 'cdb-30036',
  ironspider_sinister: 'cdb-31034'
}
/**
 * Les scénarios dont le portrait est pris sur la face B de la carte : le Lézard, dont la face A est Curtis Connors.
 */
const PORTRAIT_SIDES = {
  lezard: 'b'
}
function portraitCard(kind, setId) {
  const chosen = PORTRAIT_CARD_IDS[setId] && CARD_DEFINITIONS.find(candidate => candidate.id === PORTRAIT_CARD_IDS[setId])
  if (chosen) return chosen
  for (const type of (kind === 'modular' && HERO_PACK_MODULARS.has(setId) ? HERO_PACK_MODULAR_TYPES : PORTRAIT_TYPES[kind])) {
    // la première des fiches ; pour un héros, la première par code : la version 1 d'Ironheart, dont les trois
    // identités ont le même set
    const candidates = CARD_DEFINITIONS.filter(candidate => candidate.type === type && candidate.set === setId)
    if (kind === 'hero') candidates.sort((first, second) => String(first.code).localeCompare(String(second.code)))
    const [definition] = candidates
    if (definition) return definition
  }
  return null
}

/**
 * {imageUrl, crop} du portrait d'un héros, d'un scénario ou d'un set modulaire (kind : hero, villain, modular).
 * Un héros dont la table n'a pas encore la carte (un précon à lire en ligne, game/precons.js) : `code`, celui de
 * son identité sur MarvelCDB, donne son scan français chez cgbuilder ou MC4DB (frenchImageUrl), sinon le scan anglais
 * de MarvelCDB.
 */
export function portraitOf(kind, setId, code = null) {
  const definition = portraitCard(kind, setId)
  let imageUrl = definition ? imageUrlOfDefinition(definition.id, PORTRAIT_SIDES[setId]) : ''
  if (!imageUrl && code) imageUrl = frenchImageUrl(code) ?? `https://marvelcdb.com/bundles/cards/${code}.png`
  return { imageUrl, crop: CROPS[setId] ?? DEFAULT_CROP }
}

/**
 * Style de l'image dans un cadre carré (overflow: hidden) pour n'en montrer que le carré `crop` : l'image
 * est agrandie et décalée, en pourcentages du cadre, qui suivent sa taille.
 */
export function cropStyle([left, top, side]) {
  return {
    width: `${100 / side}%`,
    left: `${(-100 * left) / side}%`,
    top: `${(-100 * top) / side}%`
  }
}
