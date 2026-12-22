// Menus contextuels (clic droit, ou appui long sur écran tactile) des cartes et des piles.

import {
  definitionOf, isCharacter, counterKindOf, discardZoneOf, deckZoneOf, zoneLabel, cardName, takesTokens, characterTakesThreat, isAlterEgo, kangStage3Scheme,
  hasFoulPlay, asideModularSets, encounterTopRuleOf, encounterTopCount
} from '../game/engine.js'
import { STATUS_CARDS } from '../game/data.js'
import { isShadowOfThePast, scenarioRules, heroRules } from '../game/rules.js'
import { useGameStore } from '../stores/game.js'
import { useUiStore } from '../stores/ui.js'

/** Les pioches (et le deck Alliés captifs, face cachée lui aussi) : une carte de l'une d'elles ouvre le menu de la pile. */
export const DECK_PILES = ['playerDeck', 'encounterDeck', 'invocationDeck', 'scenarioDeck', 'captiveAllies']
/**
 * Les piles qui ont leur propre menu au clic droit ou à l'appui long : les pioches, les défausses, « De côté », et les
 * piles de l'identité (openPileMenu : les decks à part, Climat, Travaux, Dons, Sens, Ninja ; la pile « De côté » du
 * joueur, Aura de la Mort de Valkyrie, alliés de New Recruits ; la pile Versions d'Ironheart).
 */
export const PILES_WITH_MENU = [
  ...DECK_PILES, 'playerDiscard', 'encounterDiscard', 'invocationDiscard', 'scenarioDiscard', 'setAside', 'heroSetAside', 'heroSetAside2', 'playerVictory',
  'encounterVictory', 'heroSetAside3'
]

/** Une ligne de menu : son libellé, l'action, et le raccourci clavier affiché à droite. */
const menuItem = (label, run, shortcut) => ({ label, run, key: shortcut })
/** Une ligne à cocher, montrée avec une coche quand elle est active. */
const checkItem = (label, isChecked, run) => ({ label, run, checked: isChecked })

/**
 * La ligne d'une carte qui fait regarder les cartes du dessus du paquet Rencontre (rules.js PLAYER_CARD_ACTIONS,
 * encounterTop) : « Regarder les 3 cartes du paquet Rencontre » ; « les X cartes » quand X se donne dans la fenêtre
 * (Madame Web) ; « Vaincue : … » pour une manigance qui le fait une fois vaincue (Going Undercover).
 */
function encounterTopLabel(game, card, rule) {
  const count = rule.count === 'chosen' ? 'X' : encounterTopCount(game, card)
  let label = `regarder les ${count} cartes du paquet Rencontre`
  if (count === 1) label = 'regarder la carte du dessus du paquet Rencontre'
  else if (count === 0) label = 'regarder les X cartes du paquet Rencontre (X = 0)'
  return rule.whenDefeated ? `Vaincue : ${label}` : label.charAt(0).toUpperCase() + label.slice(1)
}

/** Retire les séparateurs (null) en tête, en fin, et ceux qui se suivent. */
function withoutExtraSeparators(items) {
  const kept = []
  for (const item of items) {
    const previousIsSeparator = !kept.length || !kept[kept.length - 1]
    if (!item && previousIsSeparator) continue
    kept.push(item)
  }
  while (kept.length && !kept[kept.length - 1]) kept.pop()
  return kept
}

/** Menus contextuels des cartes et des piles. */
export function useCardMenu() {
  const gameStore = useGameStore()
  const ui = useUiStore()

  /**
   * Ouvre le menu d'une carte à la position (x, y). La carte du dessus d'une pioche, sur le plateau, ouvre le
   * menu de la pile ; dans la fenêtre d'une pile (inPileWindow), chaque carte a son propre menu.
   */
  function openCardMenu(card, x, y, { inPileWindow = false } = {}) {
    if (DECK_PILES.includes(card.zone) && !inPileWindow) {
      openPileMenu(card.zone, x, y)
      return
    }
    // une carte du groupe sélectionné au lasso : le menu du groupe
    const group = card.zone === 'table' && ui.selectedCardIds.includes(card.id) ? gameStore.selectedGroup() : []
    if (group.length) {
      openGroupMenu(group, x, y)
      return
    }
    ui.selectCard(card.id)
    const items = card.isPawn
      ? [menuItem('Supprimer le pion', () => gameStore.moveCard(card.id, 'discard'), 'Suppr')]
      : [...tableItems(card), ...handItems(card), ...pileItems(card), ...moveItems(card)]
    // une carte d'une pioche est face cachée, mais sa fenêtre la montre : son menu la nomme et la montre
    const isKnown = !card.isPawn && (card.faceUp || card.zone === 'hand' || inPileWindow)
    let title = 'Carte face cachée'
    if (card.isPawn) title = cardName(card)
    else if (isKnown) title = cardName(card)
    // cardId : la carte, montrée en grand à côté du menu sur écran tactile, où l'aperçu de côté est petit
    ui.openContextMenu({ x, y, title, items: withoutExtraSeparators(items), cardId: isKnown ? card.id : null })
  }

  /**
   * Menu du groupe sélectionné au lasso : incliner ou redresser toutes ses cartes, révéler celles qui sont face
   * cachée, ou les envoyer ensemble dans la main, la défausse ou « De côté ». L'identité, le méchant et la manigance
   * principale restent sur la table : le nombre de cartes qui partent est alors précisé ; de même, le nombre de
   * cartes révélées quand certaines sont déjà face visible.
   */
  function openGroupMenu(group, x, y) {
    const leaving = group.filter(gameStore.leavesTableWithGroup)
    const count = leaving.length < group.length ? ` (${leaving.length})` : ''
    const hidden = group.filter(gameStore.revealedWithGroup)
    const hiddenCount = hidden.length < group.length ? ` (${hidden.length})` : ''
    const items = [
      menuItem(group.some(card => !card.exhausted) ? 'Tout incliner' : 'Tout redresser', () => gameStore.toggleGroupExhausted(), 'T'),
      hidden.length ? menuItem(`Tout révéler${hiddenCount}`, () => gameStore.revealGroup(), 'F') : null,
      null,
      ...(leaving.length
        ? [
            menuItem(`Prendre en main${count}`, () => gameStore.moveGroup('hand'), 'H'),
            menuItem(`Défausser${count}`, () => gameStore.moveGroup('discard'), 'Suppr'),
            menuItem(`Mettre de côté${count}`, () => gameStore.moveGroup('setAside'), 'X'),
            null
          ]
        : []),
      menuItem('Désélectionner', () => ui.selectCard(null), 'Échap')
    ]
    ui.openContextMenu({ x, y, title: `${group.length} cartes sélectionnées`, items: withoutExtraSeparators(items) })
  }

  /** Lignes d'une carte sur la table : incliner, retourner, compteurs, stade de Kang, jeton Actif, cartes d'état. */
  function tableItems(card) {
    if (card.zone !== 'table') return []
    const definition = definitionOf(card)
    const cardId = card.id
    // une identité à deux faces héros (La Guêpe) : F va à la face A, l'autre face héros a sa propre ligne
    const heroForms = card.isIdentity && definition.thirdName ? definition.forms ?? ['A', 'C'] : null
    let flipLabel = card.faceUp ? 'Retourner face cachée' : 'Révéler'
    if (card.isIdentity) flipLabel = isAlterEgo(card) ? `Passer en héros${heroForms ? ` (${heroForms[0]})` : ''}` : 'Passer en alter ego'
    else if (definition.backName && card.faceUp) flipLabel = `Retourner (face ${card.side ? 'A' : 'B'})`
    let otherFormItem = null
    // Ironheart : Level Up!, une action de sa face héros, remplace l'identité par sa version suivante (rules.js levelUp)
    const nextVersion = card.isIdentity && !isAlterEgo(card) ? gameStore.nextIdentityVersion() : null
    if (nextVersion) otherFormItem = menuItem(`Level Up! (version ${nextVersion.version})`, () => gameStore.levelUpIdentity())
    // Vilenie (Elektra, héros) : quand elle utilise une capacité de base, une carte de boost face cachée (rules.js villainous)
    const villainousItem = card.isIdentity && !isAlterEgo(card) && heroRules(gameStore.game?.setup?.hero).villainous
      ? menuItem('Carte de boost (Vilenie)', () => gameStore.dealVillainousBoost())
      : null
    if (heroForms && isAlterEgo(card)) otherFormItem = menuItem(`Passer en héros (${heroForms[1]})`, () => gameStore.setIdentityForm(cardId, 2))
    else if (heroForms) {
      const [targetName, targetSide] = card.side === 2 ? [heroForms[0], 0] : [heroForms[1], 2]
      otherFormItem = menuItem(`Passer en ${targetName}`, () => gameStore.setIdentityForm(cardId, targetSide))
    }
    // dégâts sur les personnages, menace sur les manigances, jetons sur le reste ; des jetons en plus sur la
    // manigance principale (jetons Retard de L'Homme Absorbant, jetons Test de Zola), sur l'identité (jetons
    // Charge de Gambit) et sur un personnage qui en porte (jetons Flèche de Hawkeye) ; de la menace en plus sur un
    // sbire qui en reçoit (les sbires RAT de Vermine)
    const counterItems = {
      damage: [menuItem('Dégât +1', () => gameStore.addDamage(cardId, 1), 'G'), menuItem('Dégât −1', () => gameStore.addDamage(cardId, -1), '⇧G')],
      threat: [menuItem('Menace +1', () => gameStore.addThreat(cardId, 1), 'M'), menuItem('Menace −1', () => gameStore.addThreat(cardId, -1), '⇧M')],
      tokens: [menuItem('Jeton +1', () => gameStore.addTokens(cardId, 1), 'J'), menuItem('Jeton −1', () => gameStore.addTokens(cardId, -1), '⇧J')]
    }
    // L'Ombre du Passé révélée : son « Une fois révélée » en une ligne, en tête du menu
    const nemesisItem = card.faceUp && isShadowOfThePast(card.definitionId)
      ? menuItem('Mettre en jeu la Némésis', () => gameStore.putNemesisIntoPlay(cardId))
      : null
    // une carte de joueur dont la table fait l'effet (rules.js PLAYER_CARD_ACTIONS, encounterTop : Chasser les Ombres,
    // Heimdall, Angela…) ouvre la fenêtre des cartes du dessus du paquet Rencontre (EncounterTopModal) ; une manigance
    // qui le fait une fois vaincue (Going Undercover) ne l'a qu'une fois sa menace retirée
    const encounterTop = card.faceUp && !card.isBoost ? encounterTopRuleOf(card) : null
    const playerActionItem = encounterTop && (!encounterTop.whenDefeated || !card.threat)
      ? menuItem(encounterTopLabel(gameStore.game, card, encounterTop), () => ui.openModal('encounterTop', { sourceCardId: cardId }))
      : null
    // cartes attachées : « Détacher » sur la carte attachée ; sur sa cible, une ligne par carte qui lui est attachée
    const detachItems = card.attachedToId
      ? [menuItem('Détacher', () => gameStore.detachCard(cardId))]
      : gameStore.attachmentsOf(cardId).map(attached => menuItem(`Détacher « ${cardName(attached)} »`, () => gameStore.detachCard(attached.id)))
    const items = [
      nemesisItem,
      playerActionItem,
      null,
      menuItem(card.exhausted ? 'Redresser' : 'Incliner', () => gameStore.toggleExhausted(cardId), 'T'),
      menuItem(flipLabel, () => gameStore.flipCard(cardId), 'F'),
      otherFormItem,
      villainousItem,
      null,
      ...detachItems,
      null,
      ...counterItems[counterKindOf(card)],
      ...(characterTakesThreat(card) ? counterItems.threat : []),
      ...(counterKindOf(card) !== 'tokens' && takesTokens(card) ? counterItems.tokens : []),
      null
    ]
    const game = gameStore.game
    // Kang : stade 3 achevé → stade 4 à la fin de la phase, une carte Empire de Kang dessous
    if (kangStage3Scheme(game) === card && !game.pendingStageChange) {
      items.push(menuItem('Stade achevé : passer au stade 4 (Empire de Kang)', () => gameStore.completeKangStage3()), null)
    }
    // The Hood : sa Tricherie (Établir sa Supériorité, Opération de Recrutement, les boosts…), et un set modulaire de
    // côté mélangé dans le paquet Rencontre (Opération de Recrutement)
    if (hasFoulPlay(game) && definition.type === 'villain' && card.faceUp) {
      const setsAside = asideModularSets(game).length
      items.push(menuItem('Tricherie (Spécial)', () => gameStore.resolveFoulPlay()))
      if (setsAside) items.push(menuItem(`Mélanger un set de côté (${setsAside})`, () => gameStore.shuffleAsideModular()))
      items.push(null)
    }
    // plusieurs méchants (Les Démolisseurs, Les Quatre Cavaliers) : donner le jeton Actif à un autre ; les Cavaliers le
    // passent au suivant après chaque activation
    if (game.crew && definition.type === 'villain' && definition.set !== game.activeVillainSet) {
      items.push(menuItem('Rendre actif (jeton Actif)', () => gameStore.setActiveVillain(definition.set)), null)
    } else if (game.crew && definition.type === 'villain' && scenarioRules(game.setup?.scenario).horsemen) {
      items.push(menuItem('Jeton Actif au suivant', () => gameStore.passActiveVillainToken()), null)
    }
    // un méchant à plusieurs formes (Apocalypse d'En Sabah Nur : Biomorphe, Cyberpathe, Géant, ses faces A, B et C)
    if (definition.type === 'villain' && definition.forms && card.faceUp) {
      definition.forms.forEach((form, side) => {
        if (side !== card.side) items.push(menuItem(`Passer sous forme ${form}`, () => gameStore.setVillainForm(cardId, side)))
      })
      items.push(null)
    }
    if (card.faceUp && isCharacter(card)) {
      items.push(...STATUS_CARDS.map(status => checkItem(status.label, !!card[status.id], () => gameStore.toggleStatus(cardId, status.id))), null)
    }
    return items
  }

  /** Lignes d'une carte de la main : la jouer, face visible ou cachée. */
  function handItems(card) {
    if (card.zone !== 'hand') return []
    return [
      menuItem('Jouer sur la table', () => gameStore.playToTable(card.id), '↵'),
      menuItem('Jouer face cachée', () => gameStore.playToTable(card.id, true)),
      null
    ]
  }

  /**
   * Lignes d'une carte d'une pile, montrée dans sa fenêtre (un clic ne fait que l'agrandir) : la mettre en
   * jeu (paquet Rencontre, deck du scénario, « De côté » : une étape du méchant y fait son « Une fois
   * révélée »), la remettre en jeu (défausse Rencontre), la poser sur la table (Invocation) ; « Prendre en
   * main » suit, la seule action d'une carte du paquet ou de la défausse du joueur.
   */
  function pileItems(card) {
    const takeLabels = {
      encounterDeck: 'Mettre en jeu', scenarioDeck: 'Mettre en jeu', setAside: 'Mettre en jeu', encounterDiscard: 'Remettre en jeu',
      scenarioDiscard: 'Remettre en jeu',
      invocationDeck: 'Poser sur la table', invocationDiscard: 'Poser sur la table', heroSetAside: 'Poser sur la table',
      heroSetAside2: 'Poser sur la table', heroSetAside3: 'Poser sur la table'
    }
    const label = takeLabels[card.zone]
    const items = label ? [menuItem(label, () => gameStore.takeFromPile(card.id, card.zone))] : []
    return items.length ? [...items, null] : []
  }

  /**
   * Lignes pour ranger une carte ailleurs (pas l'identité) : main, défausse, de côté, sur ou sous sa pioche, nommée
   * (« Sur le paquet » pour une carte du joueur, « Sur le paquet Rencontre » pour une carte Rencontre, celles de
   * « De côté » comprises, « Sur le deck Armes »…). Une carte d'une pioche qu'on fouille n'a pas « Sur / Sous le
   * paquet » : la pioche est mélangée à la fermeture de sa fenêtre.
   */
  function moveItems(card) {
    if (card.isIdentity) return []
    const items = []
    if (card.zone !== 'hand') items.push(menuItem('Prendre en main', () => gameStore.moveCard(card.id, 'hand'), 'H'))
    if (card.zone !== discardZoneOf(gameStore.game, card)) items.push(menuItem('Défausser', () => gameStore.moveCard(card.id, 'discard'), 'Suppr'))
    // une carte que l'identité met de côté va dans sa pile « De côté » (moteur, moveCard)
    if (!['setAside', 'heroSetAside', 'heroSetAside2', 'heroSetAside3'].includes(card.zone)) items.push(menuItem('Mettre de côté', () => gameStore.moveCard(card.id, 'setAside'), 'X'))
    // un allié Captif de Taskmaster, sorti de son deck : l'y remettre (face cachée, sur le dessus)
    if (gameStore.hasCaptiveAllies && card.zone !== 'captiveAllies' && definitionOf(card).captive) {
      items.push(menuItem('Remettre dans le deck Alliés captifs', () => gameStore.moveCard(card.id, 'captiveAllies')))
    }
    if (!DECK_PILES.includes(card.zone)) {
      const deck = zoneLabel(gameStore.game, deckZoneOf(gameStore.game, card))
      items.push(
        menuItem(`Sur le ${deck}`, () => gameStore.moveCard(card.id, 'deck')),
        menuItem(`Sous le ${deck}`, () => gameStore.moveCard(card.id, 'deck', { bottom: true }))
      )
    }
    return items
  }

  /**
   * Ouvre le menu d'une pile (pioche, défausse, « De côté », pile de l'identité) à la position (x, y). Rend false, sans
   * rien ouvrir, pour une zone qui n'a pas de menu de pile.
   */
  function openPileMenu(zone, x, y) {
    const menus = {
      playerDeck: ['Paquet joueur', [
        menuItem('Piocher 1', () => gameStore.drawCard(), 'D'),
        menuItem('Piocher 3', () => gameStore.drawCards(3)),
        // la carte du dessus, montrée dans une fenêtre (TopCardModal) sans la déplacer ; rien si le paquet est vide
        topCardItem('playerDeck', () => 'Regarder la première carte', () => ui.openModal('topCard', { zone: 'playerDeck' })),
        menuItem('Mélanger', () => gameStore.shuffle('playerDeck')),
        menuItem('Défausser la carte du dessus', () => gameStore.discardTopOfDeck()),
        menuItem('Chercher dans le paquet…', () => ui.openModal('pile', { zone: 'playerDeck' }))
      ]],
      encounterDeck: ['Paquet Rencontre', [
        menuItem('Révéler une carte', () => gameStore.revealEncounterCard(), 'E'),
        menuItem('Carte face cachée (boost)', () => gameStore.dealBoostCard()),
        menuItem('Carte face cachée pour vous', () => gameStore.dealEncounterCardToPlayer()),
        menuItem('Mélanger', () => gameStore.shuffle('encounterDeck')),
        menuItem('Chercher dans le paquet…', () => ui.openModal('pile', { zone: 'encounterDeck' }))
      ]],
      // Docteur Strange : la carte du dessus est face visible ; les capacités des cartes nomment le choix
      invocationDeck: ['Deck Invocation', [
        menuItem('Lancer (Maîtrise des Sorts)', () => gameStore.castInvocation(), 'I'),
        menuItem('Lancer et la garder (Maître des Arts Mystiques)', () => gameStore.castInvocationAndKeep()),
        menuItem('Défausser sans lancer (Talent Naturel, Wong)', () => gameStore.discardInvocation()),
        menuItem('Mélanger', () => gameStore.shuffle('invocationDeck')),
        menuItem('Chercher dans le deck…', () => ui.openModal('pile', { zone: 'invocationDeck' }))
      ]],
      // le deck propre au scénario : Armes Expérimentales (Crossbones), Manigance Annexe (Crâne Rouge), Piège
      // (Kraven, dont les cartes s'attribuent aussi au joueur, face cachée)
      scenarioDeck: [`Deck ${gameStore.scenarioDeck?.name ?? ''}`, [
        menuItem('Révéler la carte du dessus', () => gameStore.revealScenarioDeckCard()),
        gameStore.scenarioDeck?.dealsToPlayer ? menuItem('Carte face cachée pour vous', () => gameStore.dealScenarioDeckCardToPlayer()) : null,
        menuItem('Mélanger', () => gameStore.shuffle('scenarioDeck')),
        menuItem('Chercher dans le deck…', () => ui.openModal('pile', { zone: 'scenarioDeck' }))
      ]],
      // les défausses : y chercher, reprendre la carte du dessus, ou tout remélanger dans le paquet (confirmé
      // dans une fenêtre)
      playerDiscard: ['Défausse', [
        menuItem('Chercher dans la défausse…', () => ui.openModal('pile', { zone: 'playerDiscard' })),
        topCardItem('playerDiscard', name => `Reprendre « ${name} » en main`, cardId => gameStore.moveCard(cardId, 'hand')),
        reshuffleItem('playerDiscard', 'Remélanger dans le paquet…')
      ]],
      encounterDiscard: ['Défausse Rencontre', [
        menuItem('Chercher dans la défausse…', () => ui.openModal('pile', { zone: 'encounterDiscard' })),
        topCardItem('encounterDiscard', name => `Remettre « ${name} » en jeu`, cardId => gameStore.takeFromPile(cardId, 'encounterDiscard')),
        reshuffleItem('encounterDiscard', 'Remélanger dans le paquet Rencontre…')
      ]],
      invocationDiscard: ['Défausse Invocation', [
        menuItem('Chercher dans la défausse…', () => ui.openModal('pile', { zone: 'invocationDiscard' })),
        topCardItem('invocationDiscard', name => `Remettre « ${name} » sur le deck Invocation`, cardId => gameStore.moveCard(cardId, 'deck'))
      ]],
      // Taskmaster : les alliés Captifs, face cachée ; Capturé par Hydra en tire un au hasard
      captiveAllies: ['Deck Alliés captifs', [
        menuItem('Voir les alliés Captifs…', () => ui.openModal('pile', { zone: 'captiveAllies' })),
        menuItem('Mélanger', () => gameStore.shuffle('captiveAllies'))
      ]],
      // les cartes mises de côté (étapes suivantes du méchant, set Némésis…) : y chercher, comme un clic sur la pile
      setAside: ['De côté', [
        menuItem('Chercher dans le paquet…', () => ui.openModal('pile', { zone: 'setAside' }))
      ]],
      // les cartes du joueur au mot-clé Victoire sorties du jeu (manigances annexes de joueur déjouées…)
      playerVictory: ['Victoire', [
        menuItem('Voir la pile…', () => ui.openModal('pile', { zone: 'playerVictory' })),
        topCardItem('playerVictory', name => `Reprendre « ${name} » en main`, cardId => gameStore.moveCard(cardId, 'hand'))
      ]],
      // les cartes Rencontre au mot-clé Victoire vaincues ou déjouées (les sbires PRÉLAT de L'Ère d'Apocalypse)
      encounterVictory: ['Victoire Rencontre', [
        menuItem('Voir la pile…', () => ui.openModal('pile', { zone: 'encounterVictory' })),
        topCardItem('encounterVictory', name => `Remettre « ${name} » en jeu`, cardId => gameStore.takeFromPile(cardId, 'encounterVictory'))
      ]],
      // la défausse du deck du scénario, quand il en a une (Piège, Kraven)
      scenarioDiscard: [`Défausse ${gameStore.scenarioDeck?.name ?? ''}`, [
        menuItem('Chercher dans la défausse…', () => ui.openModal('pile', { zone: 'scenarioDiscard' })),
        topCardItem('scenarioDiscard', name => `Remettre « ${name} » en jeu`, cardId => gameStore.takeFromPile(cardId, 'scenarioDiscard')),
        reshuffleItem('scenarioDiscard', `Remélanger dans le deck ${gameStore.scenarioDeck?.name ?? ''}…`)
      ]]
    }
    const [title, items] = menus[zone] ?? heroDeckMenu(zone) ?? heroSetAsideMenu(zone) ?? []
    if (!items) return false
    ui.openContextMenu({ x, y, title, items: items.filter(Boolean) })
    return true
  }

  /**
   * Le menu d'une pile de l'identité qui n'est pas un deck : « De côté » (l'Aura de la Mort de Valkyrie, les alliés
   * Nouveau de New Recruits…) : y chercher (sa fenêtre), poser sa carte du dessus sur la table ou la prendre en main ;
   * la pile Versions d'Ironheart : la voir (Level Up! est au menu de l'identité). [titre, lignes], ou null.
   */
  function heroSetAsideMenu(zone) {
    const pile = gameStore.heroPiles.find(heroPile => heroPile.zone === zone)
    if (!pile) return null
    if (pile.label !== 'De côté') return [`Pile ${pile.label}`, [menuItem('Voir la pile…', () => ui.openModal('pile', { zone }))]]
    return ['De côté', [
      menuItem('Chercher dans la pile…', () => ui.openModal('pile', { zone })),
      topCardItem(zone, name => `Poser « ${name} » sur la table`, cardId => gameStore.takeFromPile(cardId, zone)),
      topCardItem(zone, name => `Prendre « ${name} » en main`, cardId => gameStore.moveCard(cardId, 'hand'))
    ]]
  }

  /**
   * Le menu d'un deck à part de l'identité (rules.js heroPiles : Climat de Tornade, Travaux et Dons d'Hercule, Sens de
   * Daredevil, Ninja d'Elektra) : ce que fait son clic (mettre en jeu sa carte du dessus, ou la mélanger dans le paquet
   * Rencontre), Mélanger, et Inspecter le deck (sa fenêtre, toutes ses cartes face visible ; un deck face cachée y est
   * mélangé à la fermeture : PileModal). [titre, lignes], ou null pour une pile de l'identité qui n'est pas un deck.
   */
  function heroDeckMenu(zone) {
    const pile = gameStore.heroPiles.find(heroPile => heroPile.zone === zone)
    if (!pile?.isDeck) return null
    const count = gameStore.pileOf(zone).length
    let topItem = null
    if (count && pile.playsTop) topItem = menuItem('Mettre en jeu la carte du dessus', () => gameStore.playTopOfHeroPile(zone))
    else if (count && pile.toEncounter) {
      topItem = menuItem('Mélanger la carte du dessus dans le paquet Rencontre', () => gameStore.shuffleTopOfHeroPileIntoEncounter(zone))
    }
    return [`Deck ${pile.label}`, [
      topItem,
      count > 1 ? menuItem('Mélanger', () => gameStore.shuffle(zone)) : null,
      menuItem('Inspecter le deck…', () => ui.openModal('pile', { zone }))
    ]]
  }

  /** Ligne « Remélanger dans le paquet » d'une défausse, qui ouvre sa fenêtre de confirmation ; rien si elle est vide. */
  function reshuffleItem(zone, label) {
    return gameStore.pileOf(zone).length ? menuItem(label, () => ui.openModal('reshuffle', { zone })) : null
  }

  /** Ligne qui agit sur la carte du dessus d'une pile ; rien si la pile est vide. */
  function topCardItem(zone, labelFor, run) {
    const topCard = gameStore.pileOf(zone).at(-1)
    return topCard ? menuItem(labelFor(cardName(topCard)), () => run(topCard.id)) : null
  }

  return { openCardMenu, openPileMenu }
}
