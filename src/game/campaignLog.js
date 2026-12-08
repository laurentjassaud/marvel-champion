// Le registre de campagne de L'Avènement de Crâne Rouge : ce que chaque scénario gagné laisse pour la suite.
//   Crossbones      on choisit une des 4 améliorations Tech ; les Armes Expérimentales entrées en jeu rejoignent le
//                   paquet Rencontre de chaque scénario suivant
//   L'Homme Absorbant  on choisit une des 4 améliorations Basiques (Condition) ; on note les jetons Retard posés sur
//                   la manigance principale
//   Taskmaster      les alliés Captifs secourus rejoignent le paquet du joueur
//   Zola            on note les sbires engagés avec le héros ; la manigance Prison d'Hydra encore en jeu, les alliés
//                   prisonniers dessous ne peuvent plus être inclus dans le paquet du joueur (un deck qui tombe ainsi
//                   sous 40 cartes doit être changé : campaignDeckCheck) ; sinon, l'amélioration Basique passe sur sa
//                   face Avancée (mêmes PV)
//   Crâne Rouge     mise en place : autant de menace sur la manigance principale que de jetons Retard notés ; en
//                   expert, une carte Rencontre pour le joueur par sbire noté après Zola
// Les améliorations choisies (mot-clé Mise en place) commencent chaque scénario suivant en jeu ; les Basiques
// donnent aussi des PV. Une amélioration Tech s'utilise en se défaussant : passée par une défausse à un moment de la
// partie (même remélangée ou reprise ensuite : engine/moves.js, game.discardedUpgrades), elle sort du registre,
// victoire ou défaite, et ne revient plus aux scénarios suivants.
// Campagne experte : les PV du héros passent d'un scénario à l'autre (la victoire note ses dégâts). À la mise en
// place, le joueur peut revenir à tous ses PV en prenant une obligation de campagne tirée au hasard (set Campagne
// experte), mélangée dans son paquet et gardée secrète ; elle reste d'une partie à l'autre (une défaite la garde) ; la
// victoire du scénario la révèle (la fenêtre « Campagnes » la montre alors), et elle rejoint le paquet du joueur de
// chaque scénario suivant.
// Entre deux scénarios, la campagne garde son héros mais peut changer de deck (stores/campaigns.js changeDeck).
//
// Rien n'est gardé à part : ce que note une partie finie est rangé avec elle dans sa campagne (stores/campaigns.js,
// scenarioRecord : {weapons, delay, rescued, minions, hydraPrison, prisoners, heroHitPoints, damage, obligation,
// usedUpgrades}, et choice, l'amélioration choisie), et le registre se déduit des parties (campaignLog). « Annuler »
// sur la fenêtre de fin retire la partie : ce qu'elle avait noté aussi.
// Fonctions pures, sans Vue ni stockage.

import { CAMPAIGNS, CARD_DEFINITIONS, DEFINITION_BY_ID } from './data.js'
import { cardsInZone, definitionOf, DISCARD_ZONES } from './engine/state.js'

/** Les améliorations Tech de la campagne (set Campagne d'Hydra), au choix après Crossbones. */
export const TECH_UPGRADES = ['rrs-155', 'rrs-156', 'rrs-157', 'rrs-158']
/** Les améliorations Basiques (Condition), au choix après L'Homme Absorbant ; leur face B est l'Avancée. */
export const BASIC_UPGRADES = ['rrs-159', 'rrs-160', 'rrs-161', 'rrs-162']
/** Les PV qu'une amélioration Basique donne au héros (« Vous gagnez +N points de vie », les mêmes sur la face Avancée). */
export const UPGRADE_HIT_POINTS = { 'rrs-159': 2, 'rrs-160': 1, 'rrs-161': 3, 'rrs-162': 4 }
/** La manigance annexe de Zola qui garde un allié du joueur prisonnier. */
export const HYDRA_PRISON = 'rrs-122'
/** Le set des obligations de la campagne experte (quatre obligations, quatre exemplaires chacune). */
export const CAMPAIGN_OBLIGATIONS_SET = 'expert_campaign'
/** Le dernier scénario, dont la mise en place lit les jetons Retard et les sbires notés. */
export const FINAL_SCENARIO = 'red_skull'
/** Le set des Armes Expérimentales (deck propre au scénario Crossbones). */
const WEAPONS_SET = 'experimental_weapons'
/** Les scénarios de la campagne, dans l'ordre. */
const SCENARIO_ORDER = CAMPAIGNS.find(campaign => campaign.id === 'rise_of_red_skull').scenarios

/**
 * Ce que la victoire d'un scénario de la campagne demande (fenêtre de victoire, VillainModal) : choice, l'amélioration
 * à choisir ({label, cardIds}) ; record, ce qui est noté de la partie (scenarioRecord).
 */
export const CAMPAIGN_SCENARIOS = {
  crossbones: { choice: { label: 'amélioration Tech', cardIds: TECH_UPGRADES }, record: 'weapons' },
  absorbing_man: { choice: { label: 'amélioration Basique', cardIds: BASIC_UPGRADES }, record: 'delay' },
  taskmaster: { record: 'rescued' },
  zola: { record: 'prison' }
}

const uniqueSorted = ids => [...new Set(ids)].sort()
/** Les PV que donnent des améliorations (les Basiques ; les Tech, aucun). */
export const upgradeHitPoints = (upgrades = []) => upgrades.reduce((total, definitionId) => total + (UPGRADE_HIT_POINTS[definitionId] ?? 0), 0)

/** Ce que chaque scénario note de sa partie gagnée, d'après l'état de la partie. */
const RECORDS = {
  /** Les Armes Expérimentales entrées en jeu : celles qui ne sont plus dans leur deck. */
  weapons: game => ({
    weapons: uniqueSorted(game.cards
      .filter(card => card.zone !== 'scenarioDeck' && definitionOf(card).set === WEAPONS_SET)
      .map(card => card.definitionId))
  }),
  /** Les jetons Retard posés sur la manigance principale de L'Homme Absorbant. */
  delay: game => ({
    delay: cardsInZone(game, 'table')
      .filter(card => definitionOf(card).type === 'main_scheme')
      .reduce((total, card) => total + (card.tokens ?? 0), 0)
  }),
  /**
   * Les alliés Captifs secourus : sortis de leur deck (ou de côté, dans une partie d'avant ce deck), et plus sous une
   * manigance Capturé par Hydra encore en jeu (déjouée, elle donne son allié au joueur) ; en main, en jeu ou défaussés
   * depuis, ils l'ont été.
   */
  rescued: game => {
    const onTable = new Set(cardsInZone(game, 'table').map(card => card.id))
    return {
      rescued: uniqueSorted(game.cards
        .filter(card => definitionOf(card).captive && !['captiveAllies', 'setAside'].includes(card.zone))
        .filter(card => !(card.zone === 'table' && card.underSchemeId && onTable.has(card.underSchemeId)))
        .map(card => card.definitionId))
    }
  },
  /**
   * Zola : les sbires engagés avec le héros (en jeu, face visible) ; la manigance Prison d'Hydra encore en jeu ou non,
   * et les alliés prisonniers dessous.
   */
  prison: game => {
    const table = cardsInZone(game, 'table')
    const prison = table.find(card => card.definitionId === HYDRA_PRISON && card.faceUp && !card.underSchemeId)
    return {
      minions: table.filter(card => card.faceUp && !card.underSchemeId && !card.isBoost && definitionOf(card).type === 'minion').length,
      hydraPrison: !!prison,
      prisoners: prison
        ? uniqueSorted(table.filter(card => card.underSchemeId === prison.id && definitionOf(card).type === 'ally').map(card => card.definitionId))
        : []
    }
  }
}

/**
 * Campagne experte : les PV imprimés du héros et ses dégâts à la fin de la partie (le compteur du héros, comparé à ses
 * PV avec ceux des améliorations Basiques en jeu) ; null si la partie n'a pas d'identité lisible.
 */
function heroDamage(game) {
  const identity = game.cards.find(card => card.isIdentity)
  const heroHitPoints = identity ? definitionOf(identity).hitPoints : null
  const value = game.counters?.[0]?.value
  if (!Number.isInteger(heroHitPoints) || !Number.isFinite(value)) return null
  const max = heroHitPoints + upgradeHitPoints(game.setup?.campaignCards?.upgrades)
  return { heroHitPoints, damage: Math.max(0, max - value) }
}

/**
 * Ce qu'une partie finie de la campagne note (rangé avec elle, stores/campaigns.js) : à la victoire, ce que son scénario
 * enregistre (CAMPAIGN_SCENARIOS record : {weapons}, {delay}, {rescued} ou {minions, hydraPrison, prisoners}) et, en
 * expert, les PV du héros ({heroHitPoints, damage}) ; victoire ou défaite, l'obligation de campagne prise à la mise en
 * place pour revenir à tous ses PV ({obligation} : elle reste d'une partie à l'autre) et les améliorations Tech
 * utilisées, {usedUpgrades} : passées par une défausse pendant la partie (game.discardedUpgrades, noté par
 * engine/moves.js même si elles en sont ressorties), ou dans une défausse à la fin (une partie d'avant cette note) ;
 * elles sortent du registre. {} s'il n'y a rien à noter.
 */
export function scenarioRecord(game, result) {
  const record = {}
  if (!Array.isArray(game?.cards)) return record
  const kind = CAMPAIGN_SCENARIOS[game?.setup?.scenario]?.record
  if (result === 'victory' && kind) Object.assign(record, RECORDS[kind](game))
  if (result === 'victory' && game.setup?.expert) Object.assign(record, heroDamage(game) ?? {})
  const obligation = game.setup?.expert && game.setup.campaignCards?.heal ? game.setup.campaignCards.healObligation : null
  if (obligation) record.obligation = obligation
  const upgrades = game.setup?.campaignCards?.upgrades ?? []
  const discarded = [
    ...(game.discardedUpgrades ?? []),
    ...game.cards.filter(card => DISCARD_ZONES.includes(card.zone)).map(card => card.definitionId)
  ]
  const used = uniqueSorted(discarded.filter(definitionId => TECH_UPGRADES.includes(definitionId) && upgrades.includes(definitionId)))
  if (used.length) record.usedUpgrades = used
  return record
}

/**
 * Le registre d'une campagne, d'après ses parties finies ({uid, scenario, result, choice?, weapons?, delay?, rescued?,
 * minions?, hydraPrison?, prisoners?, heroHitPoints?, damage?, obligation?, usedUpgrades?}[]) :
 *   upgrades     les améliorations choisies, encore là (une Tech utilisée, usedUpgrades, en sort) ; advanced : les
 *                Basiques sur leur face Avancée (après Zola, Prison d'Hydra plus en jeu)
 *   weapons, delay (null : pas encore noté), rescued (sans les prisonniers), minions (null : pas encore noté),
 *   prisoners    les alliés restés sous Prison d'Hydra, hors du paquet du joueur
 *   obligations  les obligations de campagne prises (expert) et révélées : une par victoire au plus
 *   healed       expert : l'obligation prise par la dernière partie, perdue, pour revenir à tous ses PV ; elle reste
 *                d'une partie à l'autre : le scénario se rejoue avec tous ses PV et elle, toujours secrète (null sinon)
 *   hitPoints    expert : les PV du héros pour la partie suivante, {current, max, damage}, ou null (pas encore notés :
 *                tous ses PV)
 *   pending      la victoire dont l'amélioration n'a pas encore été choisie ({uid, scenario, choice}), ou null
 * Seule la dernière victoire de chaque scénario compte.
 */
export function campaignLog(games = []) {
  const log = {
    upgrades: [], advanced: false, weapons: [], delay: null, rescued: [], minions: null, prisoners: [], obligations: [],
    healed: null, hitPoints: null, pending: null
  }
  const lastVictory = scenario => games.findLast(entry => entry.scenario === scenario && entry.result === 'victory')
  for (const [scenario, step] of Object.entries(CAMPAIGN_SCENARIOS)) {
    const won = lastVictory(scenario)
    if (!won) continue
    if (step.choice && won.choice) log.upgrades.push(won.choice)
    else if (step.choice) log.pending ??= { uid: won.uid, scenario, choice: step.choice }
    if (won.weapons) log.weapons.push(...won.weapons)
    if (Number.isInteger(won.delay)) log.delay = won.delay
    if (won.rescued) log.rescued.push(...won.rescued)
    if (Number.isInteger(won.minions)) log.minions = won.minions
    if (won.prisoners) log.prisoners.push(...won.prisoners)
    if (won.hydraPrison === false) log.advanced = true
  }
  // une amélioration Tech utilisée, victoire ou défaite, ne revient plus
  const used = new Set(games.flatMap(entry => entry.usedUpgrades ?? []))
  log.upgrades = log.upgrades.filter(definitionId => !used.has(definitionId))
  for (const scenario of SCENARIO_ORDER) {
    const obligation = lastVictory(scenario)?.obligation
    if (obligation) log.obligations.push(obligation)
  }
  log.rescued = log.rescued.filter(definitionId => !log.prisoners.includes(definitionId))
  // expert : les dégâts de la dernière victoire, avec les PV des améliorations d'aujourd'hui (une Basique choisie
  // depuis donne ses PV en plus)
  const lastHero = games.findLast(entry => entry.result === 'victory' && Number.isInteger(entry.damage) && Number.isInteger(entry.heroHitPoints))
  if (lastHero) {
    const max = lastHero.heroHitPoints + upgradeHitPoints(log.upgrades)
    log.hitPoints = { current: Math.max(1, max - lastHero.damage), max, damage: lastHero.damage }
  }
  // expert : la dernière partie, perdue, avait pris une obligation pour revenir à tous ses PV (son scénario n'est pas
  // encore gagné) : elle reste, et le héros garde tous ses PV pour rejouer le scénario
  const last = games.at(-1)
  if (last && last.result !== 'victory' && last.obligation && !lastVictory(last.scenario)) {
    log.healed = last.obligation
    if (log.hitPoints) log.hitPoints = { current: log.hitPoints.max, max: log.hitPoints.max, damage: 0 }
  }
  return log
}

/** Le nombre de places de chaque colonne du registre (fenêtre « Campagnes ») : une par scénario avant le dernier. */
export const BOARD_SLOTS = 4

/**
 * Le registre rangé comme dans la fenêtre « Campagnes » (maquette « Campagne(s) »), d'après les parties finies :
 *   cards        les cartes de campagne, une place par scénario ([{id, used?, back?, prisoner?}] ; vide : rien
 *                encore) : l'amélioration Tech (1 ; used : utilisée, elle a quitté le registre), la Basique (2), les
 *                alliés secourus (3), et ce que Zola a laissé (4) : la Basique sur sa face Avancée (back), ou les
 *                alliés restés sous Prison d'Hydra (prisoner)
 *   weapons      les Armes Expérimentales notées après Crossbones (quatre au plus)
 *   obligations  les obligations de la campagne experte, une place par scénario du 2e au 5e ([{id}] ou [])
 * Seule la dernière victoire de chaque scénario compte, comme dans campaignLog : l'obligation d'une partie en cours
 * ou perdue n'y est pas.
 */
export function campaignBoard(games = []) {
  const used = new Set(games.flatMap(entry => entry.usedUpgrades ?? []))
  const won = scenario => games.findLast(entry => entry.scenario === scenario && entry.result === 'victory')
  const chosen = scenario => {
    const choice = won(scenario)?.choice
    return choice ? [{ id: choice, ...(used.has(choice) ? { used: true } : {}) }] : []
  }
  const zola = won('zola')
  const basic = won('absorbing_man')?.choice
  let afterZola = []
  if (zola?.hydraPrison) afterZola = (zola.prisoners ?? []).map(id => ({ id, prisoner: true }))
  else if (zola?.hydraPrison === false && BASIC_UPGRADES.includes(basic)) afterZola = [{ id: basic, back: true }]
  const cards = [chosen('crossbones'), chosen('absorbing_man'), (won('taskmaster')?.rescued ?? []).map(id => ({ id })), afterZola]
  const obligations = SCENARIO_ORDER.slice(1, BOARD_SLOTS + 1).map(scenario => {
    const obligation = won(scenario)?.obligation
    return obligation ? [{ id: obligation }] : []
  })
  return { cards, weapons: (won('crossbones')?.weapons ?? []).slice(0, BOARD_SLOTS), obligations }
}

/**
 * Les cartes du registre pour la mise en place de la partie suivante (engine/setup.js newGame, options.campaignCards),
 * pour son scénario et sa difficulté :
 *   upgrades     en jeu ; advanced : les Basiques sur leur face Avancée
 *   encounter    mélangées dans le paquet Rencontre (Armes Expérimentales)
 *   allies       dans le paquet du joueur (alliés secourus) ; excluded : retirés de son paquet (prisonniers)
 *   obligations  les obligations de campagne déjà prises, mélangées dans le paquet du joueur (dos bleu)
 *   damage       expert : les dégâts du héros, gardés de la partie précédente
 *   heal, healObligation  expert : le scénario se rejoue après une défaite où le héros était revenu à tous ses PV ;
 *                il les garde, et l'obligation prise alors (log.healed) reste, secrète
 *   threat       Crâne Rouge : la menace en plus sur la manigance principale (jetons Retard)
 *   dealt        Crâne Rouge en expert : les cartes Rencontre pour le joueur (sbires notés après Zola)
 * null si le registre n'a rien pour elle. Une carte que la table ne connaît pas est laissée de côté.
 */
export function campaignSetupCards(log, { scenario = null, expert = false } = {}) {
  const known = (ids = []) => ids.filter(definitionId => DEFINITION_BY_ID[definitionId])
  const cards = { upgrades: known(log.upgrades), encounter: known(log.weapons), allies: known(log.rescued) }
  if (log.advanced && cards.upgrades.some(definitionId => BASIC_UPGRADES.includes(definitionId))) cards.advanced = true
  if (log.prisoners?.length) cards.excluded = [...log.prisoners]
  if (known(log.obligations).length) cards.obligations = known(log.obligations)
  if (log.hitPoints?.damage) cards.damage = log.hitPoints.damage
  if (expert && known(log.healed ? [log.healed] : []).length) Object.assign(cards, { heal: true, healObligation: log.healed })
  if (scenario === FINAL_SCENARIO && log.delay) cards.threat = log.delay
  if (scenario === FINAL_SCENARIO && expert && log.minions) cards.dealt = log.minions
  return Object.values(cards).some(value => (Array.isArray(value) ? value.length : value)) ? cards : null
}

/**
 * Expert, retour à tous ses PV : une obligation de campagne tirée au hasard parmi celles du set Campagne experte que la
 * campagne n'a pas encore prises (`taken`) : jamais deux fois la même (la boîte en a 4 exemplaires, un par joueur ; la
 * table se joue seule). null s'il n'en reste pas. `pick(count)` rend un indice tiré au hasard (engine/state.js randomIndex).
 */
export function drawCampaignObligation(taken = [], pick) {
  const left = CARD_DEFINITIONS
    .filter(definition => definition.set === CAMPAIGN_OBLIGATIONS_SET && definition.type === 'obligation' && !taken.includes(definition.id))
    .map(definition => definition.id)
  return left.length ? left[pick(left.length)] : null
}

/** Le nombre de cartes minimum d'un deck du joueur (sans son identité, son obligation ni son set Némésis). */
export const MIN_DECK_SIZE = 40

/**
 * Le deck d'une campagne pour son scénario suivant ([identifiant de carte, exemplaires][], identité comprise), sans les
 * alliés prisonniers d'Hydra (`prisoners`, après Zola) : {size : ses cartes comptées comme un deck (ni l'identité, ni
 * l'obligation et le Némésis du héros, ni les cartes Invocation), sans les prisonniers ; removed : les prisonniers
 * qu'il contenait ; valid}. Un deck qui tombe sous 40 cartes parce que ses prisonniers en sortent n'est plus valide :
 * il faut en changer. Les cartes que la campagne ajoute (améliorations, alliés secourus, obligations) ne comptent pas.
 */
export function campaignDeckCheck(deckList = [], prisoners = []) {
  let size = 0
  const removed = []
  for (const [definitionId, copies] of deckList) {
    const definition = DEFINITION_BY_ID[definitionId]
    if (!definition || definition.type === 'hero' || definition.type === 'obligation' || definition.faction === 'encounter' || definition.set?.endsWith('_invocation')) continue
    if (prisoners.includes(definitionId)) removed.push(definitionId)
    else size += copies
  }
  return { size, removed, valid: !removed.length || size >= MIN_DECK_SIZE }
}

/**
 * Ce qui rend le deck d'une campagne invalide (campaignDeckCheck), en français, pour la fenêtre « Campagnes » et
 * l'erreur de « Continuer la campagne » ; '' si le deck est valide.
 */
export function campaignDeckProblem(check, deckLabel = '') {
  if (!check || check.valid) return ''
  const names = check.removed.map(definitionId => `« ${DEFINITION_BY_ID[definitionId]?.name ?? definitionId} »`).join(', ')
  const deck = deckLabel ? `Le deck « ${deckLabel} »` : 'Ce deck'
  return `${deck} n'a plus que ${check.size} cartes sans ${names}, en prison : il en faut ${MIN_DECK_SIZE}. Changez de deck pour continuer.`
}
