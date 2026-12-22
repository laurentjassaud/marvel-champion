// Le camp du méchant : dégâts, menace et jetons posés sur les cartes, la défaite d'une étape du méchant
// (l'étape suivante la remplace et fait son « Une fois révélée »), le jeton Actif des Démolisseurs, et les
// stades de Kang le Conquérant.

import { DEFINITION_BY_ID, STATUS_CARDS, TYPE_LABELS, SCENARIOS, heroName, isFeminineHero } from '../data.js'
import { VILLAIN_STAGE_RULES, VILLAIN_HIT_POINTS_FROM_SCHEMES, heroRules } from '../rules.js'
import {
  definitionOf, cardName, cardLabel, cardsInZone, identityCard, isAlterEgo, counterKindOf, plural, logMessage,
  randomIndex, moveToTop, shuffleZone, encounterPile, activeVillainCard, activeVillainName, sideSchemeOfSet,
  scenarioRulesOf, scenarioDeckOf, mainSchemesInPlay, attachmentBonus, attachmentsOf, characterHitPoints, listInFrench,
  damageCardRuleOf, woundCardRuleOf, revealHint
} from './state.js'
import { SPOTS, DEFAULT_LAYOUT, nextEncounterSpot } from './layout.js'
import { moveCard, entryTokensNote, setIdentityForm } from './moves.js'
import { takeAttachments, carryAttachments, attachCard, canAttach } from './attachments.js'
import { applyStartingThreat, dealEncounterCardToPlayer, dealEncounterCardsToPlayer, dealScenarioDeckCardsToPlayer, revealScenarioDeckCard } from './piles.js'
import { shuffleAsideModularIntoDeck, runScenarioEffects } from './theHood.js'
import {
  villainDamagePrevented, threatRemovalPrevented, isWorthy, apocalypseRecovers, pursuitTokensAdded, revealAsideEnvironment
} from './ageOfApocalypse.js'

const ROMAN_STAGES = ['I', 'II', 'III', 'IV', 'V']
/** Ordre des étapes : "I" < "II" < "III" < "IV" (Apocalypse), "A" < "B" (Cavaliers), et "1A" < "2A"… pour les manigances. */
export const byStage = (first, second) => {
  const [firstRank, secondRank] = [ROMAN_STAGES.indexOf(first.stage), ROMAN_STAGES.indexOf(second.stage)]
  if (firstRank >= 0 && secondRank >= 0) return firstRank - secondRank
  return first.stage.length - second.stage.length || first.stage.localeCompare(second.stage)
}

/* ---------------------------------------------------------------------------------------------------- */
/* Dégâts, menace, jetons                                                                                */
/* ---------------------------------------------------------------------------------------------------- */

/**
 * Inflige des dégâts (amount > 0) ou soigne (amount < 0), aux personnages seulement. Le méchant et
 * l'identité utilisent les compteurs de PV du haut de l'écran ; alliés et sbires reçoivent un jeton de
 * dégâts. Sans carte (card = null) : le méchant. Avec les Démolisseurs, chaque méchant garde ses dégâts
 * sur sa carte et le compteur montre le méchant actif. Une carte qui reçoit des dégâts sans être un personnage
 * (rules.js damageCards : la Queue du Scorpion) les porte aussi, et quitte le jeu à sa limite (damageCardFull).
 * Rend ce qu'a donné la défaite d'un méchant (voir defeatVillain) ou celle du héros, tombé à 0 PV
 * (heroDefeated), pour que l'écran le présente.
 */
export function addDamage(game, card, amount, layout = DEFAULT_LAYOUT) {
  if (card && counterKindOf(card) !== 'damage') return undefined
  const isVillain = !card || definitionOf(card).type === 'villain'

  if (game.crew && isVillain) {
    const villain = card ?? activeVillainCard(game)
    if (!villain) return undefined
    const hitPoints = crewVillainHitPoints(game, villain)
    const hitPointsBefore = hitPoints - villain.damage
    villain.damage = Math.max(0, villain.damage + amount)
    const hitPointsLeft = Math.max(0, hitPoints - villain.damage)
    logMessage(game, `${amount > 0 ? 'Dégât' : 'Soin'} sur ${cardName(villain)} : ${hitPointsLeft} PV.`)
    syncVillainCounterWithActive(game)
    if (hitPointsBefore > 0 && hitPointsLeft === 0) return defeatVillain(game, villain, layout)
    return undefined
  }
  if (isVillain) {
    // Apocalypse Devenu Digne : pas de dégâts tant qu'un sbire PRÉLAT est en jeu (ageOfApocalypse.js)
    if (villainDamagePrevented(game, amount)) return undefined
    const villainCounter = game.counters[1]
    const hitPointsBefore = villainCounter.value
    villainCounter.value = Math.max(0, villainCounter.value - amount)
    logMessage(game, `${amount > 0 ? 'Dégât' : 'Soin'} sur ${villainCounter.label} : ${villainCounter.value} PV.`)
    const villain = card ?? cardsInZone(game, 'table').find(candidate => definitionOf(candidate).type === 'villain')
    if (hitPointsBefore > 0 && villainCounter.value === 0 && villain) return defeatVillain(game, villain, layout)
    return undefined
  }
  if (card.isIdentity) {
    const heroCounter = game.counters[0]
    const hitPointsBefore = heroCounter.value
    heroCounter.value = Math.max(0, heroCounter.value - amount)
    logMessage(game, `${amount > 0 ? 'Dégât' : 'Soin'} sur ${cardName(card)} : ${heroCounter.value} PV.`)
    if (amount > 0 && hitPointsBefore > 0 && heroCounter.value === 0) {
      // Deadpool, sous forme de héros, n'est pas battu (rules.js regeneratesAtZero)
      const regenerates = heroRules(game.setup?.hero).regeneratesAtZero && !isAlterEgo(card)
      return regenerates ? heroRegenerates(game, card) : heroDefeated(game, card)
    }
    return undefined
  }
  card.damage = Math.max(0, card.damage + amount)
  logMessage(game, `${cardLabel(card)} : ${plural(card.damage, 'dégât')}.`)
  const damageRule = damageCardRuleOf(card)
  if (damageRule && amount > 0 && card.damage >= damageRule.limit) return damageCardFull(game, card, damageRule, layout)
  return undefined
}

/**
 * Une carte qui reçoit des dégâts (rules.js damageCards) en a `limit` : elle quitte le jeu, mise de côté, hors jeu
 * (setAside), sinon défaussée ; les cartes `discards` en jeu sont défaussées ; puis le méchant subit `villainDamage`
 * dégâts. La Queue du Scorpion : « mettez de côté la Queue du Scorpion, hors jeu. Ensuite, Scorpion subit 8 dégâts » ;
 * les attachements QUEUE, attachés à elle sur les cartes (à Scorpion sur la table), et Enserré la suivent à la
 * défausse. Rend ce qu'a donné la défaite du méchant, à présenter ; sinon undefined.
 */
function damageCardFull(game, card, rule, layout) {
  const label = cardLabel(card)
  const discarded = cardsInZone(game, 'table')
    .filter(other => other !== card && other.faceUp && !other.isBoost && (rule.discards ?? []).includes(other.definitionId))
  for (const other of discarded) moveCard(game, other, 'discard', { layout }, true)
  moveCard(game, card, rule.setAside ? 'setAside' : 'discard', { layout }, true)
  const villain = rule.villainDamage ? soleVillain(game) : null
  const effects = [
    `${label} a ${plural(rule.limit, 'dégât')} : ${rule.setAside ? 'mise de côté, hors jeu' : 'à la défausse'}`,
    discarded.length ? `${listInFrench(discarded.map(cardLabel))} à la défausse` : '',
    villain ? `${cardName(villain)} subit ${plural(rule.villainDamage, 'dégât')}` : ''
  ].filter(Boolean)
  logMessage(game, `${effects.join(' ; ')}.`, true)
  return villain ? addDamage(game, villain, rule.villainDamage, layout) : undefined
}

/** "Le Bouffon Vert" → "le Bouffon Vert", "L'Homme Absorbant" → "l'Homme Absorbant" : un nom au milieu d'une phrase. */
const inSentence = name => name.replace(/^(Les|Le|La) /, article => article.toLowerCase()).replace(/^L'/, 'l\'')

/**
 * Le méchant qui a battu le héros, pour la phrase de défaite : celui en jeu (la face visible : Le Bouffon
 * Vert plutôt que Norman Osborn), les Démolisseurs tous ensemble, sinon le nom du méchant du scénario.
 */
function winningVillainName(game) {
  const scenarioName = SCENARIOS.find(scenario => scenario.id === game.setup?.scenario)?.villainName ?? 'le méchant'
  const villain = !game.crew && cardsInZone(game, 'table').find(card => definitionOf(card).type === 'villain')
  return inSentence(villain ? cardName(villain) : scenarioName)
}

/**
 * Les PV de l'identité tombent à 0 : le héros est battu, les joueurs perdent la partie. Rend
 * {kind: 'heroDefeat', fromCardId, text} ; text : « Spider-Man a été battu par Rhino. »
 */
function heroDefeated(game, identity) {
  const hero = game.setup?.hero
  const text = `${heroName(hero) || cardName(identity)} a été ${isFeminineHero(hero) ? 'battue' : 'battu'} par ${winningVillainName(game)}.`
  logMessage(game, `${text.slice(0, -1)} au tour ${game.turn} : défaite.`, true)
  return { kind: 'heroDefeat', fromCardId: identity.id, text }
}

/**
 * Deadpool, sous forme de héros, tombe à 0 PV (rules.js regeneratesAtZero, « Le Dégénéré qui Régénère ») : il
 * n'est pas battu. Ses PV reviennent à 1, il passe en alter ego, et la manigance principale reçoit 1 pion
 * Accélération (Kang : sur Le Maître du Temps, comme ceux du paquet Rencontre épuisé). Rend {kind:
 * 'heroRegenerates', fromCardId, text, accelerationTokens}, que la fenêtre de défaite présente autrement.
 */
function heroRegenerates(game, identity) {
  const heroLabel = cardName(identity)
  game.counters[0].value = 1
  setIdentityForm(game, identity, 1)
  game.accelerationTokens += 1
  const masterOfTime = masterOfTimeScheme(game)
  if (masterOfTime) masterOfTime.tokens = game.accelerationTokens
  const text = `${heroLabel} n'est pas mort !`
  logMessage(game, `${heroLabel} tombe à 0 PV mais n'est pas battu (Le Dégénéré qui Régénère) : 1 PV, alter ego (${cardName(identity)}), pion Accélération ${game.accelerationTokens} sur la manigance principale.`, true)
  return { kind: 'heroRegenerates', fromCardId: identity.id, text, accelerationTokens: game.accelerationTokens }
}

/**
 * Ajoute (amount > 0) ou retire (amount < 0) des pions Accélération à la main (raccourcis OCTGN F4 / ⇧F4), comme
 * ceux qu'apporte le paquet Rencontre épuisé : +1 menace par pion à chaque phase du méchant. Kang : tant que Le
 * Maître du Temps attend, les pions sont posés sur lui.
 */
export function addAccelerationTokens(game, amount) {
  const tokens = Math.max(0, game.accelerationTokens + amount)
  if (tokens === game.accelerationTokens) return
  game.accelerationTokens = tokens
  const masterOfTime = masterOfTimeScheme(game)
  if (masterOfTime) masterOfTime.tokens = tokens
  logMessage(game, tokens ? `Pions Accélération : ${tokens} (+${tokens} menace par phase du méchant).` : 'Plus de pion Accélération.')
}

/**
 * Ajoute de la menace (amount > 0) ou en retire (contre, amount < 0), sur les manigances et les sbires qui en
 * reçoivent (characterTakesThreat). La manigance principale utilise le compteur de menace ; une manigance annexe
 * ou un sbire reçoit un jeton de menace. Sans carte : la manigance principale. Quand la menace de la manigance
 * principale atteint son seuil, elle est achevée (mainSchemeCompleted) : rend ce que cela a donné, pour que
 * l'écran le présente. `layout` : la disposition de la table, pour les cartes que le stade suivant vous attribue (The Hood).
 */
export function addThreat(game, card, amount, layout = DEFAULT_LAYOUT) {
  if (card && counterKindOf(card) !== 'threat' && !characterTakesThreat(card)) return undefined
  if (card && definitionOf(card).type !== 'main_scheme') {
    // Cœur de l'Empire et ses suites : pas de menace retirée tant qu'un sbire PRÉLAT est en jeu (ageOfApocalypse.js)
    if (threatRemovalPrevented(game, card, amount)) return undefined
    const threatBefore = card.threat ?? 0
    card.threat = Math.max(0, threatBefore + amount)
    logMessage(game, `${cardLabel(card)} : ${plural(card.threat, 'menace')}.`)
    // une manigance annexe déjouée (plus de menace) : son « Une fois déjouée », quand la table le fait (rules.js
    // schemeEffects onDefeatA / onDefeatB : Cœur de l'Empire se retourne, Le Trône du Tyran révèle Devenu Digne…)
    if (amount < 0 && threatBefore > 0 && !card.threat && definitionOf(card).type === 'side_scheme') {
      const name = cardName(card)
      const done = runScenarioEffects(game, card, card.side ? 'onDefeatB' : 'onDefeatA', layout)
      if (done) logMessage(game, `« ${name} » déjouée : ${done}.`, true)
    }
    return undefined
  }
  const threatCounter = game.counters[2]
  threatCounter.value = Math.max(0, threatCounter.value + amount)
  logMessage(game, `Menace sur la manigance principale : ${threatCounter.value}.`)
  return amount > 0 ? checkMainSchemeCompleted(game, layout) : undefined
}

/**
 * La menace de la manigance principale a atteint son seuil (avec ce qu'y ajoutent ses cartes attachées) : elle est
 * achevée (mainSchemeCompleted) ; rend ce que cela a donné, sinon undefined. Après de la menace ajoutée, ou un
 * seuil abaissé (Sous Surveillance détachée).
 */
export function checkMainSchemeCompleted(game, layout = DEFAULT_LAYOUT) {
  const threshold = effectiveThreatThreshold(game)
  return threshold && game.counters[2].value >= threshold ? mainSchemeCompleted(game, layout) : undefined
}

/**
 * La manigance principale, face visible sur la table : sa menace est le compteur, mais la carte peut
 * aussi recevoir des jetons génériques (jetons Retard de L'Homme Absorbant, jetons Test de Zola).
 */
export const mainSchemeTakesTokens = card => card.zone === 'table' && card.faceUp && definitionOf(card).type === 'main_scheme'

/**
 * Un personnage qui porte aussi des jetons : l'identité, toujours (Gambit se charge de jetons Charge, Groot de
 * jetons Croissance, Ironheart de jetons Progrès, War Machine de jetons Munitions… ; ses PV restent dans le grand
 * compteur, seuls ses jetons vont sur sa carte) ; un allié ou un sbire dont la face en jeu a des jetons d'entrée
 * (Hawkeye entre en jeu avec 4 jetons Flèche, Iron Fist avec ses jetons Mystique), ou qui en porte déjà ; ou qui en
 * reçoit pendant la partie (`carriesTokens`, lu dans le texte des cartes de MarvelCDB : Bishop et ses jetons
 * Énergie) ; ou dont les PV sont des jetons (tokenHitPoints). Il prend des dégâts et des jetons, posés chacun à sa
 * place sur la carte (GameCard).
 */
export function characterTakesTokens(card) {
  if (counterKindOf(card) !== 'damage') return false
  if (card.isIdentity) return true
  const definition = definitionOf(card)
  return !!(card.side ? definition.backEntryTokens : definition.entryTokens) || card.tokens > 0 || !!definition.carriesTokens || tokenHitPoints(card)
}

/**
 * Un personnage sans PV imprimés, dont les PV sont les jetons posés sur lui (Ant-Man et La Guêpe alliés : +1 PV
 * par jeton Pym, posés en entrant en jeu selon ce qu'on a payé en trop) : sur la table, face visible.
 */
export const tokenHitPoints = card => counterKindOf(card) === 'damage' && !!definitionOf(card).hitPointsPerToken

/**
 * Un sbire qui reçoit aussi de la menace (`carriesThreat` : les sbires RAT de Vermine, « placez 1 menace sur
 * chaque sbire RAT ») : il prend des dégâts et de la menace, posés chacun à sa place.
 */
export const characterTakesThreat = card => counterKindOf(card) === 'damage' && !!definitionOf(card).carriesThreat

/**
 * La carte prend des jetons génériques : ce sont ses seuls pions (ni personnage ni manigance), ou ils
 * s'ajoutent à la menace de la manigance principale ou aux dégâts d'un personnage qui en porte.
 */
export const takesTokens = card => counterKindOf(card) === 'tokens' || mainSchemeTakesTokens(card) || characterTakesTokens(card)

/**
 * Ajoute (amount > 0) ou retire (amount < 0) des jetons génériques sur une carte qui en prend (takesTokens :
 * utilisations, compteurs, jetons Flèche de Hawkeye, jetons de la manigance principale…). À ne pas
 * confondre avec addPawn, qui pose un pion libre sur la table. Les jetons Blessure de J. Jonah Jameson (rules.js
 * woundCard) peuvent faire perdre la partie : rend alors {kind: 'scenarioDefeat', …} (woundsPlaced), à présenter.
 */
export function addTokens(game, card, amount, layout = DEFAULT_LAYOUT) {
  if (!card || !takesTokens(card)) return undefined
  const tokensBefore = card.tokens || 0
  card.tokens = Math.max(0, tokensBefore + amount)
  if (woundCardRuleOf(game, card)) return woundsPlaced(game, card, tokensBefore)
  // un personnage dont les PV sont ses jetons : « 3 jetons Pym, 3 PV » (moins ses dégâts)
  const hitPointsNote = tokenHitPoints(card)
    ? `${definitionOf(card).entryTokenName ? ` ${definitionOf(card).entryTokenName}` : ''}, ${Math.max(0, characterHitPoints(game, card) - (card.damage ?? 0))} PV`
    : ''
  logMessage(game, `${cardLabel(card)} : ${plural(card.tokens, 'jeton')}${hitPointsNote}.`)
  // Poursuivi par le Passé (Standard III) : à 4 jetons Poursuite en solo, ils sont retirés (ageOfApocalypse.js)
  pursuitTokensAdded(game, card, tokensBefore, layout)
  return undefined
}

/**
 * Des jetons Blessure viennent d'être posés sur la carte woundCard (rules.js : J. Jonah Jameson), ou retirés ; elle
 * en avait `tokensBefore`. Le journal les compte (sauf `quiet` : l'appelant l'a écrit) ; à la limite (4 en solo),
 * les joueurs perdent la partie : rend {kind: 'scenarioDefeat', fromCardId, text, detail, stamp}, que la fenêtre de
 * défaite présente ; sinon undefined.
 */
function woundsPlaced(game, card, tokensBefore, { quiet = false } = {}) {
  const rule = woundCardRuleOf(game, card)
  const tokens = `${plural(card.tokens, 'jeton')} ${rule.tokenName}`
  const defeated = card.tokens >= rule.limit && tokensBefore < rule.limit
  if (!quiet) logMessage(game, `${cardLabel(card)} : ${tokens} (${rule.limit} : défaite).`, defeated)
  if (!defeated) return undefined
  const detail = `${tokens} sur ${cardLabel(card)} au tour ${game.turn} : les joueurs perdent la partie.`
  logMessage(game, detail, true)
  return { kind: 'scenarioDefeat', fromCardId: card.id, text: rule.defeat, detail, stamp: rule.stamp }
}

/** Les compteurs des boutons + et − d'une carte (CardCounterSteps), du plus prioritaire au moins prioritaire. */
export const STEP_KINDS = ['damage', 'threat', 'tokens']
/** Les cartes « Utilisations » : sans jeton, elles sont défaussées (« quand il n'y en a plus, défaussez cette carte »). */
const USES_TYPES = ['upgrade', 'support', 'attachment']
/** Les jetons avec lesquels la face en jeu de la carte entre en jeu (0 sans). */
const entryTokensOf = card => (card.side ? definitionOf(card).backEntryTokens : definitionOf(card).entryTokens) ?? 0

/**
 * Le compteur que visent les boutons + et − d'une carte de la table, ou null si elle n'en a pas : les dégâts d'un
 * allié ou d'un sbire (avant ses jetons), sauf les jetons d'un personnage dont ce sont les PV (Ant-Man et La
 * Guêpe alliés : on les pose en entrant en jeu), la menace d'une manigance, sinon ses jetons. Ils sont là même à 0
 * pour un allié, un sbire, une manigance et une carte qui entre en jeu avec des jetons (Utilisations) ; pour les
 * autres cartes (carte face cachée…), seulement si elles portent ce compteur ; même à 0 aussi, les dégâts d'une carte
 * qui en reçoit (la Queue du Scorpion) et les jetons Blessure (J. Jonah Jameson). Le méchant et l'identité gardent
 * leurs PV dans les grands compteurs : seuls des jetons sur leur carte leur en donnent (ou les dégâts d'un des
 * Démolisseurs, qui les garde sur sa carte).
 */
export function counterStepKindOf(game, card) {
  if (!card || card.zone !== 'table' || card.isPawn) return null
  // la Queue du Scorpion et ses dégâts, J. Jonah Jameson et ses jetons Blessure : même à 0
  if (damageCardRuleOf(card)) return 'damage'
  if (woundCardRuleOf(game, card)) return 'tokens'
  const definition = definitionOf(card)
  const isMainSchemeWithCounter = card.faceUp && definition.type === 'main_scheme' && threatCounterScheme(game) === card
  const threat = card.threat || (isMainSchemeWithCounter ? game.counters[2].value : 0)
  if (tokenHitPoints(card)) return 'tokens'
  if (card.faceUp && ['ally', 'minion'].includes(definition.type) && counterKindOf(card) === 'damage') return 'damage'
  if (card.faceUp && counterKindOf(card) === 'threat') return 'threat'
  if (threat > 0) return 'threat'
  if (card.tokens > 0 || (card.faceUp && entryTokensOf(card) > 0)) return 'tokens'
  if (card.damage > 0) return 'damage' // un méchant des Démolisseurs, qui garde ses dégâts sur sa carte
  return null
}

/**
 * Un appui sur + (amount 1) ou − (amount -1) d'une carte de la table (CardCounterSteps) : 1 de plus ou de moins
 * sur ce compteur (addDamage, addThreat, addTokens) ; pour un personnage, + lui pose un dégât, − lui en retire un.
 * La carte est défaussée quand elle n'a plus de quoi rester : un allié ou un sbire dont les dégâts atteignent ses
 * PV, une manigance annexe qui n'a plus de menace, une carte à Utilisations (amélioration, soutien, attachement)
 * qui n'a plus de jeton, un personnage dont les PV sont ses jetons (La Guêpe alliée) quand − lui en retire un et
 * qu'ils ne dépassent plus ses dégâts. Ne le sont jamais : la manigance principale, un environnement (Entreprise
 * Criminelle), un personnage qui porte d'autres jetons (Hawkeye garde sa carte sans Flèche), le méchant, l'identité.
 * Rend ce qu'a donné l'action, pour que l'écran le présente (la défaite du méchant qui perd les PV de Klaw
 * « l'Immortel », une manigance principale achevée…).
 */
export function stepCounter(game, card, kind, amount, layout = DEFAULT_LAYOUT) {
  let result
  const tokensBefore = card.tokens ?? 0
  if (kind === 'damage') result = addDamage(game, card, amount, layout)
  else if (kind === 'threat') result = addThreat(game, card, amount, layout)
  else if (kind === 'tokens') result = addTokens(game, card, amount, layout)
  if (card.zone !== 'table' || !card.faceUp) return result
  const definition = definitionOf(card)
  let emptied = ''
  // ses PV : ceux de sa carte, plus ceux que lui donnent ses cartes attachées (attachments.js) et ses jetons quand
  // ce sont ses PV (La Guêpe alliée) ; un autre personnage imprimé sans PV (0) n'est jamais défaussé ici
  const hasHitPoints = ['ally', 'minion'].includes(definition.type) && (definition.hitPoints > 0 || tokenHitPoints(card))
  const outOfHitPoints = hasHitPoints && card.damage >= characterHitPoints(game, card)
  if (kind === 'damage' && outOfHitPoints && card.damage > 0) emptied = 'de PV'
  else if (kind === 'tokens' && outOfHitPoints && tokenHitPoints(card) && card.tokens < tokensBefore) emptied = 'de PV'
  else if (kind === 'threat' && amount < 0 && definition.type === 'side_scheme' && !card.threat) emptied = 'de menace'
  else if (kind === 'tokens' && amount < 0 && USES_TYPES.includes(definition.type) && entryTokensOf(card) > 0 && !card.tokens) emptied = 'de jeton'
  if (!emptied) return result
  logMessage(game, `${cardLabel(card)} n'a plus ${emptied} : à la défausse.`)
  return moveCard(game, card, 'discard', { layout }, true) ?? result
}

/** Seuil de menace imprimé de la manigance principale, lu dans le libellé de son compteur ("Menace /7" → 7) ; null s'il est inconnu. */
export function threatThreshold(game) {
  return Number((game.counters[2].label.match(/\/(\d+)/) || [])[1]) || null
}

/** Le seuil de menace que les cartes attachées à la manigance principale lui ajoutent (Sous Surveillance : 4), ou 0. */
export function threatThresholdBonus(game) {
  const mainScheme = threatCounterScheme(game)
  return mainScheme ? attachmentBonus(game, mainScheme, 'threshold') : 0
}

/** Le seuil de menace de la manigance principale avec ses cartes attachées (7 + 4 = 11) ; null s'il est inconnu. */
export function effectiveThreatThreshold(game) {
  const threshold = threatThreshold(game)
  return threshold && threshold + threatThresholdBonus(game)
}

/** Les PV que les cartes attachées donnent à l'identité (compteur 0) ou au méchant du compteur (1 ; le méchant actif des Démolisseurs) ; 0 pour la menace (2). */
export function counterHitPointsBonus(game, index) {
  if (index === 0) return identityCard(game) ? attachmentBonus(game, identityCard(game), 'hitPoints') : 0
  if (index !== 1) return 0
  const villain = game.crew ? activeVillainCard(game) : cardsInZone(game, 'table').find(card => definitionOf(card).type === 'villain')
  return villain ? attachmentBonus(game, villain, 'hitPoints') : 0
}

/* ---------------------------------------------------------------------------------------------------- */
/* PV donnés au méchant par une manigance annexe                                                         */
/* ---------------------------------------------------------------------------------------------------- */
// Klaw « l'Immortel » : « Klaw gagne +10 PV » tant qu'elle est en jeu ; vaincue, Klaw perd ces PV
// (rules.js villainHitPointsFromSchemes). Le compteur du méchant montre ses PV restants : il gagne les PV
// quand la manigance entre en jeu, et les perd quand elle en sort ; une nouvelle étape du méchant arrive
// avec (moves.js, updateCountersForNewStage). Les Démolisseurs n'ont pas de telle manigance.

/** PV que cette carte donne au méchant : en jeu (face visible sur la table, pas un boost) et nommée par rules.js ; sinon 0. */
const hitPointsGivenBy = card => (card.zone === 'table' && card.faceUp && !card.isBoost ? VILLAIN_HIT_POINTS_FROM_SCHEMES[card.definitionId] ?? 0 : 0)

/** Le méchant sur la table, s'il n'y en a qu'un (pas avec les Démolisseurs). */
const soleVillain = game => (game.crew ? null : cardsInZone(game, 'table').find(card => definitionOf(card).type === 'villain') ?? null)

/** PV que les manigances en jeu donnent en plus au méchant. */
export const villainHitPointsBonus = game => (game.crew ? 0 : cardsInZone(game, 'table').reduce((total, card) => total + hitPointsGivenBy(card), 0))

/** " (+10 : « Klaw "l'Immortel" »)" : d'où viennent les PV en plus du méchant, pour le journal ; '' s'il n'en a pas. */
export const villainHitPointsBonusNote = game => (game.crew ? '' : cardsInZone(game, 'table')
  .filter(hitPointsGivenBy).map(card => ` (+${hitPointsGivenBy(card)} : « ${cardName(card)} »)`).join(''))

/** ", Klaw gagne 10 PV (24 PV)" : ce qu'une carte qui vient d'entrer en jeu a donné au méchant ; '' sinon. */
export function villainHitPointsGainNote(game, card) {
  const villain = soleVillain(game)
  return villain && hitPointsGivenBy(card) ? `, ${cardName(villain)} gagne ${hitPointsGivenBy(card)} PV (${game.counters[1].value} PV)` : ''
}

/**
 * Une carte vient d'entrer en jeu face visible (entering), ou d'en sortir : si elle donne des PV au méchant,
 * le compteur du méchant les gagne ou les perd. Rend {text, villain, villainDefeated} (text pour le
 * journal : « Klaw perd ses 10 PV de plus (4 PV) » ; villainDefeated : tombé à 0 PV en les perdant, il est
 * vaincu, à l'appelant d'appeler defeatVillain), ou null si la carte n'en donne pas.
 */
export function villainHitPointsChanged(game, card, entering) {
  const bonus = VILLAIN_HIT_POINTS_FROM_SCHEMES[card.definitionId]
  const villain = soleVillain(game)
  if (!bonus || !villain) return null
  const counter = game.counters[1]
  const hitPointsBefore = counter.value
  counter.value = Math.max(0, counter.value + (entering ? bonus : -bonus))
  const text = entering
    ? `${cardName(villain)} gagne ${bonus} PV (${counter.value} PV)`
    : `${cardName(villain)} perd ses ${bonus} PV de plus (${counter.value} PV)`
  return { text, villain, villainDefeated: !entering && hitPointsBefore > 0 && counter.value === 0 }
}

/* ---------------------------------------------------------------------------------------------------- */
/* Manigance principale achevée                                                                          */
/* ---------------------------------------------------------------------------------------------------- */

/**
 * La menace de la manigance principale atteint son seuil : le stade est achevé.
 *   - Kang, stade 3 : une carte Empire de Kang passe sous le stade 4A, le stade 4 arrive à la fin de la
 *     phase (completeKangStage3, présenté dans la fenêtre du méchant) ;
 *   - un stade suivant attend de côté : il le remplace (advanceMainScheme) ;
 *   - sinon c'est le dernier stade (« Si ce stade est achevé, les joueurs perdent la partie ») : défaite.
 *     Les stades 2 à 4 de Kang ne se suivent pas dans l'ordre : ses stades 1 et 4 achevés sont des défaites.
 * Avant cela, un stade qui blesse (rules.js schemeWounds) pose ses jetons Blessure sur J. Jonah Jameson (schemeWounded).
 * Rend {kind: 'pending', …} (Kang), {kind: 'schemeAdvance', …}, {kind: 'schemeDefeat', …} ou {kind: 'scenarioDefeat', …} ;
 * undefined quand le stade n'est pas achevé (Traque Vengeresse : la blessure à la place).
 */
function mainSchemeCompleted(game, layout) {
  const kangStage3 = kangStage3Scheme(game)
  if (kangStage3) return completeKangStage3(game) ?? undefined
  const mainScheme = threatCounterScheme(game)
  if (!mainScheme) return undefined
  const nextStage = scenarioRulesOf(game).kang ? null : nextMainSchemeStage(game, mainScheme)
  const reachedThreat = game.counters[2].value
  const threshold = effectiveThreatThreshold(game)
  const wounds = scenarioRulesOf(game).schemeWounds?.[mainScheme.definitionId]
  if (wounds) {
    const wounded = schemeWounded(game, mainScheme, wounds, { reachedThreat, threshold })
    if (wounded || wounds.instead) return wounded
  }
  // Apocalypse : la manigance achevée le fait passer à l'étape suivante (l'Interruption forcée de ses étapes)
  if (scenarioRulesOf(game).apocalypse) return villainAdvancesWithScheme(game, mainScheme, { reachedThreat, threshold }, layout)
  if (nextStage) return advanceMainScheme(game, mainScheme, nextStage, { reachedThreat, threshold }, layout)
  logMessage(game, `« ${cardName(mainScheme)} » est achevée (${reachedThreat}/${threshold}) : les joueurs perdent la partie.`, true)
  return { kind: 'schemeDefeat', fromCardId: mainScheme.id, reachedThreat, threshold }
}

/**
 * La manigance principale achevée pose des jetons Blessure sur la carte woundCard (rules.js schemeWounds : « placez
 * 1 jeton Blessure sur le soutien J. Jonah Jameson ») ; avec `instead`, à la place d'être achevée : sa menace, et
 * celle des cartes qui y sont attachées, revient à 0 (Traque Vengeresse). Rend la défaite si ces jetons l'amènent
 * (woundsPlaced) ; sinon undefined.
 */
function schemeWounded(game, mainScheme, { wounds, instead }, { reachedThreat, threshold }) {
  const rule = scenarioRulesOf(game).woundCard
  const woundCard = cardsInZone(game, 'table').find(card => woundCardRuleOf(game, card))
  const reason = `« ${cardName(mainScheme)} » ${instead ? 'est censée être achevée' : 'est achevée'} (${reachedThreat}/${threshold}) : `
  let defeat
  if (woundCard) {
    const tokensBefore = woundCard.tokens || 0
    woundCard.tokens = tokensBefore + wounds
    const placed = `${plural(wounds, 'jeton')} ${rule.tokenName} sur ${cardLabel(woundCard)}${instead ? ' à la place' : ''}`
    logMessage(game, `${reason}${placed} (${woundCard.tokens} en tout ; ${rule.limit} : défaite).`, true)
    defeat = woundsPlaced(game, woundCard, tokensBefore, { quiet: true })
  } else {
    logMessage(game, `${reason}« ${DEFINITION_BY_ID[rule.cardId]?.name} » n'est pas en jeu, posez ${plural(wounds, 'jeton')} ${rule.tokenName} à la main.`, true)
  }
  if (defeat || !instead) return defeat
  game.counters[2].value = 0
  const attachments = attachmentsOf(game, mainScheme)
  for (const attachment of attachments) attachment.threat = 0
  logMessage(game, `« ${cardName(mainScheme)} » n'est pas achevée : toute sa menace est retirée${attachments.length ? ', et celle des cartes qui y sont attachées' : ''}.`, true)
  return undefined
}

/**
 * Apocalypse : quand la manigance principale est achevée, toute sa menace est retirée et Apocalypse passe à l'étape
 * suivante (« retournez cette carte et révélez Apocalypse (II) », « retirez cette carte de la partie et révélez
 * Apocalypse (III) ») ; sans étape suivante (Apocalypse IV), les joueurs perdent la partie. Rend {kind: 'stage', …,
 * stageLeft} ou {kind: 'schemeDefeat', …}.
 */
function villainAdvancesWithScheme(game, mainScheme, { reachedThreat, threshold }, layout) {
  const villain = cardsInZone(game, 'table').find(card => definitionOf(card).type === 'villain')
  const nextStage = villain && nextVillainStageOf(game, villain)
  const completed = `« ${cardName(mainScheme)} » est achevée (${reachedThreat}/${threshold})`
  if (!nextStage) {
    const lastStage = villain ? ` et « ${cardName(villain)} » ${definitionOf(villain).stage} n'a plus d'étape suivante` : ''
    logMessage(game, `${completed}${lastStage} : les joueurs perdent la partie.`, true)
    return { kind: 'schemeDefeat', fromCardId: mainScheme.id, reachedThreat, threshold }
  }
  game.counters[2].value = 0
  logMessage(game, `${completed} : toute sa menace est retirée, et « ${cardName(villain)} » passe à l'étape ${definitionOf(nextStage).stage}.`, true)
  return replaceVillainStage(game, villain, nextStage, layout, { left: true })
}

/** Le stade suivant de la manigance principale, mis de côté à la mise en place (le premier dans l'ordre des stades), ou undefined. */
const nextMainSchemeStage = (game, mainScheme) => cardsInZone(game, 'setAside')
  .filter(card => definitionOf(card).type === 'main_scheme' && definitionOf(card).set === definitionOf(mainScheme).set)
  .sort((first, second) => byStage(definitionOf(first), definitionOf(second)))[0]

/**
 * Le stade achevé quitte la partie ; le stade suivant prend sa place, face A, avec ses propres valeurs :
 * le compteur de menace repart de sa menace de départ, avec son seuil (moveCard depuis « De côté ») ; la
 * menace en trop ne passe pas au stade suivant. Le journal rappelle son « Une fois révélée ». Ses cartes
 * attachées passent au stade suivant (Sous Surveillance garde son +4 au seuil).
 * Rend {kind: 'schemeAdvance', fromCardId, toCardId, reachedThreat, threshold}.
 */
function advanceMainScheme(game, mainScheme, nextStage, { reachedThreat, threshold }, layout) {
  const { x, y } = mainScheme // le stade suivant se pose à la même place
  logMessage(game, `« ${cardName(mainScheme)} » est achevée (${reachedThreat}/${threshold}) : le stade suivant la remplace.`, true)
  const attachments = takeAttachments(game, mainScheme)
  moveCard(game, mainScheme, 'outOfGame', {}, true)
  // depuis « De côté » : nouveau compteur, « Nouvelle manigance » au journal (et son « Une fois révélée », rules.js schemeEffects)
  moveCard(game, nextStage, 'table', { x, y, effectsLayout: layout }, true)
  const carried = carryAttachments(game, attachments, nextStage)
  if (carried) logMessage(game, `${carried}.`)
  return { kind: 'schemeAdvance', fromCardId: mainScheme.id, toCardId: nextStage.id, reachedThreat, threshold }
}

/* ---------------------------------------------------------------------------------------------------- */
/* Défaite d'une étape du méchant                                                                        */
/* ---------------------------------------------------------------------------------------------------- */

/**
 * Un méchant tombe à 0 PV. Son étape suivante, mise de côté, prend sa place : même endroit, même forme,
 * cartes d'état gardées (les attachements sont des cartes à part et restent), dégâts non ; puis elle fait
 * son « Une fois révélée » (revealVillainStage). Avec les Démolisseurs, le méchant quitte la partie avec
 * sa manigance annexe et le jeton Actif passe à un autre. Plus aucun méchant : victoire. Les stades de
 * Kang ont leurs propres règles (plus bas) : ses changements de stade attendent la fin de la phase.
 * Rend, avec des identifiants de cartes :
 *   {kind: 'stage', fromCardId, toCardId, keptStatuses, note?, stageLeft?, hitPoints?}
 *        étape suivante (keptStatuses : cartes d'état passées à la suivante ; note : ce qu'a fait son « Une
 *        fois révélé », ou, Kang, ce que le changement de stade a amené ; stageLeft : le stade 3 de Kang a
 *        été achevé et non le méchant vaincu ; hitPoints : ses PV en entrant en jeu, avec ceux que donne une
 *        manigance, Klaw « l'Immortel »)
 *   {kind: 'pending', fromCardId, note, title?}  Kang : changement de stade à la fin de la phase
 *   {kind: 'crew', fromCardId, activeVillainId, sideSchemeId}  Démolisseurs : méchant parti, nouveau méchant actif
 *   {kind: 'victory', villainId, mainSchemeId}  victoire (la manigance principale en jeu, pour le texte de victoire)
 */
export function defeatVillain(game, villain, layout = DEFAULT_LAYOUT) {
  const definition = definitionOf(villain)
  if (scenarioRulesOf(game).kang && ['I', 'II'].includes(definition.stage)) return kangVillainDefeated(game, villain)

  const mainScheme = mainSchemesInPlay(game).at(-1)
  const victory = () => {
    // avec les Démolisseurs, crewVillainLeftTable a déjà annoncé la victoire en retirant le dernier méchant
    if (!game.crew) logMessage(game, `Victoire : « ${cardName(villain)} » est vaincu en ${plural(game.turn, 'tour')} !`, true)
    return { kind: 'victory', villainId: villain.id, mainSchemeId: mainScheme?.id }
  }

  // Les Quatre Cavaliers : un Cavalier ne peut pas être vaincu tant qu'un autre méchant a au moins 1 PV ; il reste en
  // jeu à 0 PV, et le dernier à y tomber donne la victoire
  if (scenarioRulesOf(game).horsemen) {
    const standing = cardsInZone(game, 'table').filter(card => card !== villain && definitionOf(card).type === 'villain'
      && crewVillainHitPoints(game, card) - card.damage > 0)
    if (standing.length) {
      const others = listInFrench(standing.map(card => `« ${cardName(card)} »`))
      logMessage(game, `« ${cardName(villain)} » tombe à 0 PV, mais ne peut pas être vaincu tant qu'un autre méchant a des PV (${others}).`, true)
      return undefined
    }
    logMessage(game, `Victoire : les quatre Cavaliers sont à 0 PV, vaincus en ${plural(game.turn, 'tour')} !`, true)
    return { kind: 'victory', villainId: villain.id, mainSchemeId: mainScheme?.id }
  }
  // Apocalypse : sans Devenu Digne, il se relève (Interruption forcée du stade 1B) ; avec, sa défaite donne la victoire
  if (scenarioRulesOf(game).apocalypse) return isWorthy(game, villain) ? victory() : apocalypseRecovers(game, villain)

  if (game.crew) {
    const sideScheme = sideSchemeOfSet(game, definition.set)
    moveCard(game, villain, 'outOfGame', { layout }, true) // crewVillainLeftTable : manigance retirée, colonnes resserrées, jeton Actif déplacé
    if (!cardsInZone(game, 'table').some(card => definitionOf(card).type === 'villain')) return victory()
    return { kind: 'crew', fromCardId: villain.id, activeVillainId: activeVillainCard(game)?.id, sideSchemeId: sideScheme?.id }
  }

  const nextStage = nextVillainStageOf(game, villain)
  if (!nextStage) return victory()
  return replaceVillainStage(game, villain, nextStage, layout)
}

/** L'étape suivante du méchant, mise de côté à la mise en place (la première dans l'ordre des étapes), ou undefined. */
export const nextVillainStageOf = (game, villain) => cardsInZone(game, 'setAside')
  .filter(card => definitionOf(card).type === 'villain' && definitionOf(card).set === definitionOf(villain).set)
  .sort((first, second) => byStage(definitionOf(first), definitionOf(second)))[0]

/**
 * L'étape suivante du méchant, mise de côté, prend sa place : même endroit, même forme, cartes d'état gardées, cartes
 * attachées passées à elle, dégâts non ; puis elle fait son « Une fois révélée » (revealVillainStage). `left` : le
 * méchant n'est pas vaincu mais quitte la partie (Apocalypse, quand la manigance principale est achevée).
 * Rend {kind: 'stage', fromCardId, toCardId, keptStatuses, note?, hitPoints, stageLeft?}.
 */
export function replaceVillainStage(game, villain, nextStage, layout = DEFAULT_LAYOUT, { left = false } = {}) {
  const definition = definitionOf(villain)
  const keptStatuses = STATUS_CARDS.filter(status => villain[status.id]).map(status => status.id)
  const { x, y, side } = villain
  const statusNote = keptStatuses.length ? ', ses cartes d\'état passent à l\'étape suivante' : ''
  logMessage(game, `« ${cardName(villain)} » ${definition.stage} ${left ? 'quitte la partie' : 'est vaincu'}${statusNote}.`, true)
  // ses cartes attachées passent à l'étape suivante, avec les PV qu'elles donnent
  const attachments = takeAttachments(game, villain)
  moveCard(game, villain, 'outOfGame', {}, true)
  nextStage.side = side
  moveCard(game, nextStage, 'table', { x, y }, true) // depuis « De côté » : nouveau compteur, « Nouvelle étape du méchant » au journal
  for (const statusId of keptStatuses) nextStage[statusId] = true
  game.counters[1].label = `${cardName(nextStage)} ${definitionOf(nextStage).stage}`
  const carried = carryAttachments(game, attachments, nextStage, layout)
  if (carried) logMessage(game, `${carried}.`, true)
  // ce qu'a fait son « Une fois révélé » (Casser et Emporter révélée…) est aussi montré dans la fenêtre
  const note = revealVillainStage(game, nextStage, layout) || undefined
  // ses PV : ceux de la carte, plus ceux que donne une manigance en jeu (Klaw « l'Immortel »)
  return { kind: 'stage', fromCardId: villain.id, toCardId: nextStage.id, keptStatuses, note, hitPoints: game.counters[1].value, ...(left ? { stageLeft: true } : {}) }
}

/**
 * Une étape du méchant vient d'entrer en jeu (elle remplace l'étape vaincue, est posée depuis « De côté »,
 * ou commence la partie, en expert) : la table fait son « Une fois révélée » quand elle le peut (rules.js
 * villainStages : revealCardId, dealEncounterCards, dealScenarioDeckCards, revealScenarioDeckTop, stunHero,
 * shuffleAsideModular) et
 * l'écrit au journal.
 * Ce qui se joue à la main (onRevealA) est rappelé par moveCard ; une étape qui arrive sur sa face B n'a
 * que des rappels. Rend la phrase du journal ('' si la table n'a rien fait).
 *   quiet  ne pas l'écrire au journal (la mise en place l'écrit à sa place parmi ses messages)
 */
export function revealVillainStage(game, villain, layout, { quiet = false } = {}) {
  const stageRules = VILLAIN_STAGE_RULES[definitionOf(villain).id]
  if (!stageRules || villain.side) return ''
  const effects = []
  if (stageRules.revealCardId) effects.push(revealCardFromEncounter(game, stageRules, layout))
  if (stageRules.revealAsideEnvironment) effects.push(revealAsideEnvironment(game, layout))
  if (stageRules.dealEncounterCards) effects.push(dealEncounterCardsToPlayer(game, layout, stageRules.dealEncounterCards))
  if (stageRules.dealScenarioDeckCards) effects.push(dealScenarioDeckCardsToPlayer(game, layout, stageRules.dealScenarioDeckCards))
  if (stageRules.stunHero) effects.push(stunIdentity(game))
  if (stageRules.shuffleAsideModular) effects.push(shuffleAsideModularIntoDeck(game))
  const scenarioDeck = stageRules.revealScenarioDeckTop && scenarioDeckOf(game)
  if (scenarioDeck) effects.push(`la carte du dessus du deck ${scenarioDeck.name} est révélée`)
  const text = effects.length ? `« ${cardName(villain)} » ${definitionOf(villain).stage}, une fois révélé : ${effects.join(' ; ')}.` : ''
  if (text && !quiet) logMessage(game, text, true)
  if (scenarioDeck) revealScenarioDeckCard(game, layout) // écrit la carte révélée au journal
  return text
}

/**
 * La carte que nomme une étape (rules.js revealCardId), cherchée dans le paquet Rencontre puis sa défausse,
 * et révélée : une manigance annexe avec sa menace de départ, un attachement attaché au méchant (avec ses
 * jetons), un sbire mis en jeu, engagé avec vous ; le paquet est ensuite mélangé. Si elle est déjà en jeu et que
 * les règles le prévoient (dealIfAlreadyInPlay), une carte Rencontre vous est attribuée à la place. revealCardId peut
 * aussi être une liste : un exemplaire d'une carte dont chaque exemplaire a sa fiche (les Esclaves du Lézard, que
 * Réveillez le Lézard en Vous met en jeu : rules.js SCHEME_EFFECTS). Ce qui reste à faire de son propre « Une fois
 * révélée » (state.js revealHint : Recherches sur les Reptiles, Porteur de Peste) est ajouté à la phrase du journal,
 * qu'elle rend. Avec `fromSetAside`, la carte est d'abord cherchée de côté (« Find » : Tous Contre Tous, qu'Hécate
 * retrouve ; Dreadpool, que Des Deadpools à Gogo met en jeu).
 */
export function revealCardFromEncounter(game, stageRules, layout) {
  const ids = [stageRules.revealCardId].flat()
  const name = `« ${DEFINITION_BY_ID[ids[0]].name} »`
  // un exemplaire en jeu ne compte que pour une carte unique (une seule fiche) : il en reste peut-être d'autres
  const alreadyInPlay = ids.length === 1 && cardsInZone(game, 'table').some(card => card.definitionId === ids[0] && card.faceUp)
  if (alreadyInPlay && stageRules.dealIfAlreadyInPlay) {
    return `${name} est déjà en jeu, ${dealEncounterCardsToPlayer(game, layout, 1)}`
  }
  const setAside = stageRules.fromSetAside ? cardsInZone(game, 'setAside') : []
  const card = [...setAside, ...encounterPile(game, 'encounterDeck'), ...encounterPile(game, 'encounterDiscard')]
    .find(candidate => ids.includes(candidate.definitionId))
  const nowhere = stageRules.fromSetAside ? 'n\'est ni de côté, ni dans le paquet Rencontre, ni dans sa défausse' : 'n\'est ni dans le paquet Rencontre ni dans sa défausse'
  if (!card) return `${name} ${alreadyInPlay ? 'est déjà en jeu' : nowhere}`
  moveCard(game, card, 'table', nextEncounterSpot(game, layout, card), true) // face visible, avec ses jetons (enterPlay)
  const details = applyStartingThreat(game, card, layout) + entryTokensNote(card)
  // un attachement glisse sous le méchant, s'il peut s'y attacher (attachments.js)
  const villain = definitionOf(card).type === 'attachment' ? soleVillain(game) : null
  if (villain && canAttach(game, card, villain)) attachCard(game, card, villain, layout, { quiet: true })
  shuffleZone(game, 'encounterDeck')
  const how = { attachment: 'attachée au méchant', minion: 'mis en jeu, engagé avec vous' }[definitionOf(card).type] ?? 'révélée'
  const todo = revealHint(card).trim().replace(/^Une fois révélée : /, '').replace(/\.$/, '')
  return `${name} ${how} (${TYPE_LABELS[definitionOf(card).type] ?? definitionOf(card).type}${details}${todo ? ` ; à faire : ${todo}` : ''}), paquet Rencontre mélangé`
}

/** « Sonnez chaque héros » : votre identité, si elle est sous forme de héros. Rend la phrase du journal. */
function stunIdentity(game) {
  const identity = identityCard(game)
  if (!identity) return 'aucun héros à sonner'
  if (isAlterEgo(identity)) return `${cardName(identity)} est en alter ego : aucun héros à sonner`
  identity.stunned = true
  return `${cardName(identity)} reçoit une carte d'état Sonné`
}

/* ---------------------------------------------------------------------------------------------------- */
/* Plusieurs méchants : Les Démolisseurs                                                                 */
/* ---------------------------------------------------------------------------------------------------- */

const TIE_ADVICE = ' (égalité : le premier joueur choisit, clic droit sur un autre méchant → Rendre actif)'

/** PV d'un des Démolisseurs : ceux de sa carte, plus ceux que lui donnent ses cartes attachées (Provocations Agaçantes). */
const crewVillainHitPoints = (game, villain) => definitionOf(villain).hitPoints + attachmentBonus(game, villain, 'hitPoints')

/**
 * PV restants d'un des méchants de game.crew (Démolisseurs, Cavaliers), qui garde ses dégâts sur sa carte : le compteur
 * du méchant montre ceux du méchant actif.
 */
export const crewVillainHitPointsLeft = (game, villain) => Math.max(0, crewVillainHitPoints(game, villain) - villain.damage)

/** Le compteur du méchant suit le méchant actif (ses dégâts restent sur sa carte). */
export function syncVillainCounterWithActive(game) {
  const villain = activeVillainCard(game)
  if (!villain) return
  const definition = definitionOf(villain)
  Object.assign(game.counters[1], { label: `${definition.name} ${definition.stage}`, value: crewVillainHitPointsLeft(game, villain) })
}

/**
 * Le méchant encore en jeu dont la manigance annexe a le plus de menaces : {set, tie}. En cas d'égalité,
 * le méchant actif garde le jeton s'il en fait partie ; `tie` signale l'égalité (le joueur choisit).
 */
function mostThreatenedVillainSet(game) {
  const villainsLeft = game.crew.filter(set => cardsInZone(game, 'table').some(card => definitionOf(card).type === 'villain' && definitionOf(card).set === set))
  const threatOf = set => sideSchemeOfSet(game, set)?.threat ?? 0
  const highestThreat = Math.max(...villainsLeft.map(threatOf))
  const leaders = villainsLeft.filter(set => threatOf(set) === highestThreat)
  return { set: leaders.includes(game.activeVillainSet) ? game.activeVillainSet : leaders[0], tie: leaders.length > 1 }
}

/** Donne le jeton Actif au méchant du set Rencontre `set` (menu « Rendre actif »). */
export function setActiveVillain(game, set) {
  if (!game.crew?.includes(set) || set === game.activeVillainSet) return
  game.activeVillainSet = set
  syncVillainCounterWithActive(game)
  logMessage(game, `Jeton Actif sur « ${activeVillainName(game)} » : les piles Rencontre affichées sont les siennes.`, true)
}

/**
 * Un des méchants a quitté la table : sa colonne ne reste pas vide. Celles de sa droite (les méchants restants, chacun
 * avec sa manigance annexe dessous, puis la manigance principale) glissent chacune à la place de la précédente, avec
 * leurs cartes attachées : d'après les places des cartes, qui restent alignées même après un changement de taille des
 * cartes. Seules bougent les cartes du haut de la rangée des méchants ; une carte posée ailleurs à la main y reste.
 */
function closeCrewColumn(game, villain, layout) {
  const tolerance = layout.cardWidth / 2
  const isCrewVillain = card => definitionOf(card).type === 'villain' && game.crew.includes(definitionOf(card).set)
  const heads = cardsInZone(game, 'table').filter(card => !card.attachedToId && Math.abs(card.y - villain.y) < tolerance
    && (isCrewVillain(card) || definitionOf(card).type === 'main_scheme'))
  const columns = [...heads, villain].sort((first, second) => first.x - second.x)
  const columnsX = columns.map(card => card.x)
  const shift = (card, dx) => {
    card.x += dx
    for (const attachment of attachmentsOf(game, card)) attachment.x += dx
  }
  for (let index = columns.indexOf(villain) + 1; index < columns.length; index++) {
    const head = columns[index]
    const dx = columnsX[index - 1] - columnsX[index]
    // sa manigance annexe, si elle est restée dans sa colonne (Démolisseurs)
    const sideScheme = isCrewVillain(head) ? sideSchemeOfSet(game, definitionOf(head).set) : null
    if (sideScheme && Math.abs(sideScheme.x - head.x) < tolerance) shift(sideScheme, dx)
    shift(head, dx)
  }
}

/**
 * Un des Démolisseurs a quitté la table (vaincu, ou déplacé à la main) : il emmène sa manigance annexe
 * hors de la partie, et les colonnes de sa droite se resserrent (closeCrewColumn) ; s'il avait le jeton Actif, le
 * jeton passe au méchant dont la manigance a le plus de menaces. S'il n'en reste plus aucun : victoire (c'est le
 * seul endroit qui l'annonce, défaite ou pas).
 */
export function crewVillainLeftTable(game, villain, layout = DEFAULT_LAYOUT) {
  const set = definitionOf(villain).set
  const sideScheme = sideSchemeOfSet(game, set)
  if (sideScheme) moveCard(game, sideScheme, 'outOfGame', {}, true)
  closeCrewColumn(game, villain, layout)
  const withScheme = sideScheme ? ` avec sa manigance « ${definitionOf(sideScheme).name} »` : ''
  logMessage(game, `« ${definitionOf(villain).name} » quitte la partie${withScheme}.`, true)
  const next = mostThreatenedVillainSet(game)
  if (!next.set) {
    logMessage(game, `Victoire : les quatre Démolisseurs sont vaincus en ${plural(game.turn, 'tour')}, vous gagnez la partie !`, true)
    return
  }
  if (game.activeVillainSet !== set) return
  game.activeVillainSet = next.set
  syncVillainCounterWithActive(game)
  logMessage(game, `Jeton Actif sur « ${activeVillainName(game)} », dont la manigance annexe a le plus de menaces${next.tie ? TIE_ADVICE : ''}.`, true)
}

/* ---------------------------------------------------------------------------------------------------- */
/* Kang le Conquérant                                                                                    */
/* ---------------------------------------------------------------------------------------------------- */
// En solo, les aires de jeu du scénario se ramènent à ses stades, dans l'ordre : Kang (I) et le stade 1 ;
// un stade 3 tiré au hasard avec son Kang (II), pendant que Le Maître du Temps (stade 2) attend à côté
// avec les pions Accélération ; puis le stade 4 avec Kang (III). Comme le disent les cartes, un changement
// de stade attend la fin de la phase : il est gardé dans game.pendingStageChange =
// {step: 3 | 4, fromVillainId, x, y, empires?, stageLeft?} et résolu par resolvePendingStageChange
// (startVillainPhase, startHeroPhase).

const STAGE_4_NEXT = 'À la fin de la phase, vous rejoignez Le Maître du Temps : la manigance principale avancera au stade 4A, avec Kang (III)'

/** La manigance principale de ce stade, sur la table, dans le scénario de Kang ; null sinon. */
const kangSchemeAtStage = (game, stage) =>
  (scenarioRulesOf(game).kang ? mainSchemesInPlay(game).find(card => definitionOf(card).stage === stage) : null) ?? null

/** Le Maître du Temps sur la table : le stade 2, qui attend pendant le stade 3 ; null sinon. */
export const masterOfTimeScheme = game => kangSchemeAtStage(game, '2A')

/**
 * La manigance principale dont la menace est le compteur de menace (game.counters[2]) : celle en jeu, hors
 * Le Maître du Temps de Kang (qui garde, lui, ses pions Accélération en jetons) ; null s'il n'y en a pas.
 */
export const threatCounterScheme = game => mainSchemesInPlay(game).find(card => card !== masterOfTimeScheme(game)) ?? null

/** Le stade 3 en jeu ; null sinon. */
export const kangStage3Scheme = game => kangSchemeAtStage(game, '3A')

/**
 * Kang (I) ou Kang (II) vaincu : il quitte la table tout de suite, le changement de stade attend la fin
 * de la phase. Kang (II) retire aussi son stade 3 de la partie aussitôt.
 */
function kangVillainDefeated(game, villain) {
  const stage = definitionOf(villain).stage
  const { x, y } = villain
  moveCard(game, villain, 'outOfGame', {}, true)
  if (stage === 'I') {
    game.pendingStageChange = { step: 3, fromVillainId: villain.id, x, y }
    const note = 'À la fin de la phase, la manigance principale avancera au stade 2, Le Maître du Temps, puis un stade 3 tiré au hasard entrera en jeu avec son Kang (II).'
    logMessage(game, `« ${cardName(villain)} » I est vaincu. ${note}`, true)
    return { kind: 'pending', fromCardId: villain.id, note }
  }
  const stage3 = kangStage3Scheme(game)
  if (stage3) moveCard(game, stage3, 'outOfGame', {}, true)
  // un stade 3 achevé plus tôt dans la phase a déjà glissé son Empire de Kang sous le stade 4A
  game.pendingStageChange = { step: 4, fromVillainId: villain.id, x, y, empires: game.pendingStageChange?.empires ?? 0 }
  const note = `${stage3 ? `« ${cardName(stage3)} » quitte la partie. ` : ''}${STAGE_4_NEXT}.`
  logMessage(game, `« ${cardName(villain)} » II est vaincu. ${note}`, true)
  return { kind: 'pending', fromCardId: villain.id, note }
}

/**
 * Fin d'une phase : le changement de stade en attente (Kang) est résolu. Rend ce qu'il a donné (une
 * nouvelle étape du méchant, pour que l'écran la présente), ou null s'il n'y en avait pas.
 */
export function resolvePendingStageChange(game, layout) {
  const pending = game.pendingStageChange
  if (!pending) return null
  delete game.pendingStageChange
  return pending.step === 3 ? advanceToKangStage3(game, layout, pending) : advanceToKangStage4(game, layout, pending)
}

/** Pose une carte sur la table sans jetons ni message (son effet est géré par l'appelant). */
function placeWithoutEffects(game, card, spot) {
  Object.assign(card, spot, { zone: 'table', faceUp: true, zIndex: ++game.topZIndex })
  moveToTop(game, card)
}

/**
 * Fin de la phase après la défaite de Kang (I) : stade 2, Le Maître du Temps. Un pion Accélération dessus
 * par manigance annexe en jeu, puis ces manigances sont défaussées ; un stade 3A tiré au hasard entre en
 * jeu avec son Kang (II), les autres stades 3 et Kang (II) quittent la partie ; vous recevez une carte
 * Rencontre. Le Maître du Temps reste à côté, sur sa face B : les pions Accélération vont sur lui au lieu
 * du stade 3.
 */
function advanceToKangStage3(game, layout, { fromVillainId, x, y }) {
  const setAside = cardsInZone(game, 'setAside')
  const isMainSchemeAtStage = (card, stage) => definitionOf(card).type === 'main_scheme' && definitionOf(card).stage === stage
  const masterOfTime = setAside.find(card => isMainSchemeAtStage(card, '2A'))
  const stage3Candidates = setAside.filter(card => isMainSchemeAtStage(card, '3A'))
  if (!masterOfTime || !stage3Candidates.length) return null

  logMessage(game, 'Fin de la phase : la manigance principale avance au stade 2, Le Maître du Temps.', true)
  for (const scheme of mainSchemesInPlay(game)) moveCard(game, scheme, 'outOfGame', {}, true)
  const sideSchemes = cardsInZone(game, 'table').filter(card => definitionOf(card).type === 'side_scheme')
  game.accelerationTokens += sideSchemes.length
  for (const sideScheme of sideSchemes) moveCard(game, sideScheme, 'discard', {}, true)
  placeWithoutEffects(game, masterOfTime, SPOTS.masterOfTime(layout))
  Object.assign(masterOfTime, { side: 1, tokens: game.accelerationTokens })

  const stage3 = stage3Candidates[randomIndex(stage3Candidates.length)]
  const isKang2 = card => definitionOf(card).type === 'villain' && definitionOf(card).stage === 'II'
  const kang2 = setAside.find(card => isKang2(card) && definitionOf(card).name === definitionOf(stage3).bringsKang)
  for (const other of stage3Candidates.filter(card => card !== stage3)) moveCard(game, other, 'outOfGame', {}, true)
  for (const other of setAside.filter(card => isKang2(card) && card !== kang2)) moveCard(game, other, 'outOfGame', {}, true)
  moveCard(game, stage3, 'table', SPOTS.mainScheme(layout), true) // compteur de menace, « Nouvelle manigance » au journal
  if (kang2) moveCard(game, kang2, 'table', { x, y }, true) // compteur de PV, « Nouvelle étape du méchant » au journal
  const dealtCard = dealEncounterCardToPlayer(game, layout)

  const tokens = game.accelerationTokens
  const fromSideSchemes = sideSchemes.length ? ` (${sideSchemes.length} pour les manigances annexes défaussées)` : ''
  const tokensNote = tokens ? `avec ${plural(tokens, 'pion')} Accélération${fromSideSchemes}` : 'sans pion Accélération'
  const dealtNote = dealtCard ? ' Vous recevez une carte Rencontre face cachée, posée devant votre identité.' : ''
  const note = `Stade 3 tiré au hasard : « ${cardName(stage3)} ». Le Maître du Temps (2B) attend à côté ${tokensNote}.${dealtNote}`
  logMessage(game, note, true)
  return { kind: 'stage', fromCardId: fromVillainId, toCardId: (kang2 ?? masterOfTime).id, keptStatuses: [], note }
}

/**
 * Fin de la phase après la fin du stade 3 (Kang (II) vaincu, ou stade achevé : `empires` cartes Empire de
 * Kang sont passées sous le stade 4A, Kang (II) et le stade quittent la partie maintenant) : vous rejoignez
 * Le Maître du Temps, la seule autre aire de jeu, et la manigance principale avance au stade 4A : Kang (III)
 * entre en jeu, les cartes Empire de Kang sous le stade sont révélées.
 */
function advanceToKangStage4(game, layout, { fromVillainId, x, y, empires = 0, stageLeft = false }) {
  const setAside = cardsInZone(game, 'setAside')
  const stage4 = setAside.find(card => definitionOf(card).type === 'main_scheme' && definitionOf(card).stage === '4A')
  const kang3 = setAside.find(card => definitionOf(card).type === 'villain' && definitionOf(card).stage === 'III')
  if (!stage4 || !kang3) return null
  // Kang (II) si le stade a été achevé, le stade 3 s'il est encore là, Le Maître du Temps
  for (const villain of cardsInZone(game, 'table').filter(card => definitionOf(card).type === 'villain')) moveCard(game, villain, 'outOfGame', {}, true)
  for (const scheme of mainSchemesInPlay(game)) moveCard(game, scheme, 'outOfGame', {}, true)
  moveCard(game, stage4, 'table', SPOTS.mainScheme(layout), true)
  moveCard(game, kang3, 'table', { x, y }, true)
  const empireCards = setAside.filter(card => card.definitionId === scenarioRulesOf(game).kang.empireCardId).slice(0, empires)
  for (const empire of empireCards) {
    moveCard(game, empire, 'table', nextEncounterSpot(game, layout, empire), true)
    empire.threat = definitionOf(empire).startingThreat ?? 0
  }
  const empiresNote = empireCards.length
    ? `, ${plural(empireCards.length, 'carte')} Empire de Kang ${empireCards.length > 1 ? 'sont révélées' : 'est révélée'}`
    : ''
  const note = `Fin de la phase : vous rejoignez Le Maître du Temps, la manigance avance au stade 4A et Kang (III) entre en jeu${empiresNote}. Retournez la manigance (F).`
  logMessage(game, note, true)
  return { kind: 'stage', fromCardId: fromVillainId, toCardId: kang3.id, keptStatuses: [], note, stageLeft }
}

/**
 * Le stade 3 de Kang est achevé (sa menace a atteint le seuil ; menu de la manigance) : une carte Empire
 * de Kang passe sous le stade 4A tout de suite ; à la fin de la phase, Kang (II) et le stade quittent la
 * partie et le stade 4 arrive (advanceToKangStage4).
 */
export function completeKangStage3(game) {
  const stage3 = kangStage3Scheme(game)
  const kang2 = cardsInZone(game, 'table').find(card => definitionOf(card).type === 'villain' && definitionOf(card).stage === 'II')
  if (!stage3 || !kang2 || game.pendingStageChange) return null
  game.pendingStageChange = { step: 4, fromVillainId: kang2.id, x: kang2.x, y: kang2.y, empires: 1, stageLeft: true }
  const note = `Une carte Empire de Kang passe sous le stade 4A. À la fin de la phase, « ${cardName(kang2)} » et « ${cardName(stage3)} » quitteront la partie et vous rejoindrez Le Maître du Temps : la manigance principale avancera au stade 4A, avec Kang (III).`
  logMessage(game, `« ${cardName(stage3)} » est achevé. ${note}`, true)
  return { kind: 'pending', fromCardId: stage3.id, title: `« ${cardName(stage3)} » est achevé`, note }
}
