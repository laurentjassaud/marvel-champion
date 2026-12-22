// Règles spéciales de chaque héros et de chaque scénario, réunies au même endroit : tout ce que leurs
// cartes demandent en plus des règles de base.
//
// Chaque entrée donne deux listes de phrases, en français tel qu'affiché au joueur :
//   automated  ce que la table fait d'elle-même (le moteur lit pour cela les autres champs de l'entrée) ;
//   byHand     ce qui se joue à la main (le journal le rappelle quand une note donne le bon moment).
// Les capacités ordinaires des cartes (Action, Réponse, Interruption…) se jouent à la main et ne sont pas
// reprises ici, pas plus que les règles de base que suit toute partie (moteur, src/game/engine/).
//
// Les identifiants de cartes sont ceux de data.js : "<boîte>-<numéro>" pour les boîtes écrites à la main,
// le GUID OCTGN pour la boîte de base (son nom en commentaire à côté). Un test (engine.test.js) vérifie que
// chaque identifiant cité ici existe et a le bon type.

/* ---------------------------------------------------------------------------------------------------- */
/* Héros                                                                                                 */
/* ---------------------------------------------------------------------------------------------------- */
// Une entrée par héros de HEROES (data.js). Champs lus par le moteur :
//   setupCard              carte que la « Mise en place » de l'identité ajoute à la main, ou met en jeu, après le
//                          mulligan ; le paquet est mélangé ensuite (engine/setup.js, identitySetupOf). La carte
//                          cherchée :
//                            {id}           cette carte (le Bouclier de Captain America : 'cap-09')
//                            {code}         cette carte, par son code MarvelCDB : un héros lu sur MarvelCDB
//                                           (le Pistolet Élémentaire de Star-Lord : '17007')
//                            {type, trait?, label}  une carte de ce type (qui a ce trait), au choix du joueur
//                                           s'il en a plusieurs différentes (fenêtre du mulligan) ; label la
//                                           nomme dans cette fenêtre (T'Challa : une amélioration Black Panther)
//                          fromDiscard : elle est cherchée dans le paquet et la défausse (sinon le paquet seul)
//                          zones, fromText : elle est cherchée dans ces zones, que fromText nomme dans la fenêtre
//                          (Tornade : sa pile heroSetAside, « du deck Climat ») ; le paquet n'est mélangé que s'il
//                          a été fouillé
//                          intoPlay : elle entre en jeu au lieu de rejoindre la main ; une manigance annexe avec
//                          sa menace de départ, sur la rangée du méchant (Cable : une manigance annexe de joueur),
//                          une autre carte à côté de l'identité (Tornade : un soutien Climat)
//   discardsHandAtTurnEnd  sous forme de héros, la main est défaussée à la fin du tour (Hulk, « Enragé »)
//   handSizeBonus          sous forme de héros, la taille de main augmente de 1 par amélioration contrôlée
//                          qui a un trait donné : {trait, label: [singulier, pluriel] pour le journal, max}
//                          (Iron Man : Tech, 7 au plus)
//   startsInPlay           cartes du deck qui commencent en jeu : tous leurs exemplaires, posés sur la table,
//                          face A, avant la main de départ ; par leur code MarvelCDB, pour servir aussi aux héros
//                          lus sur MarvelCDB, dont les cartes s'appellent "cdb-<code>". Une entrée est un code
//                          (Intangible de Vision : '26002'), ou {code | codes, faceDown?, previewFace?, tokens?,
//                          tokenName?} : face cachée (les formes d'énergie de Spectrum), face cachée mais montrée
//                          au joueur par l'aperçu, au survol ou au toucher (Spectrum choisit laquelle retourner),
//                          jetons posés dessus (les 4 jetons Pouvoir de la Force Phénix). Ces cartes s'allument
//                          un instant une fois distribuées.
//   heroPiles              les piles de l'identité, hors jeu, dans le bandeau du joueur entre le paquet et la
//                          défausse (deux au plus : zones heroSetAside et heroSetAside2 ; heroSetAside3 reçoit les
//                          cartes liées, engine/state.js HERO_PILE_ZONES) : cartes qu'elle met de côté, ou decks à
//                          part. Chaque pile :
//                            cards          ses cartes, par leur code MarvelCDB : un code (tous les exemplaires
//                                           du deck : Aura de la Mort de Valkyrie, '25002'), ou {code, copies}
//                                           quand le deck ne les contient pas : la mise en place crée les
//                                           exemplaires (les 6 Pris Dans la Glace d'Iceberg, le deck Climat de
//                                           Tornade), que l'import de MarvelCDB lit dans la boîte du héros
//                            label          son nom (« De côté » par défaut ; « Climat », « Travaux », « Sens »)
//                            faceDown       ses cartes sont face cachée (les decks d'Hercule)
//                            shuffled       false : un deck à part qui n'est pas mélangé à la mise en place ; tous
//                                           les autres le sont (Climat, Travaux, Dons, Sens, Ninja), pas une pile
//                                           (deck: false) ni « De côté » (engine/state.js heroPilesOf). Le clic droit
//                                           sur un deck à part : son action, Mélanger, Inspecter le deck
//                            playsTop       un clic met en jeu sa carte du dessus, à côté de l'identité (Travaux
//                                           et Dons d'Hercule, Sens de Daredevil) ; sinon il ouvre la pile
//                            returnsUnder   une de ses cartes qui quitte le jeu y retourne, dessous (Daredevil :
//                                           une amélioration Sens)
//                            deck           false : une pile et non un deck, dans le journal et sa fenêtre
//                                           (les « Versions » d'Ironheart)
//                            encounter      ses cartes sont des cartes Rencontre : défaussées dans la défausse
//                                           Rencontre, mélangées dans le paquet Rencontre (le deck Ninja d'Elektra)
//                            shufflesIn     une carte qu'on y range (« Mettre de côté », X) y est mélangée (Ninja)
//                            toEncounter    un clic mélange sa carte du dessus dans le paquet Rencontre (Ninja :
//                                           « mélangez la carte du dessus du deck Ninja dans le paquet Rencontre »)
//                          « Mettre de côté » (X) range une de ses cartes dans sa pile. Elles s'allument un instant
//                          une fois les cartes distribuées. Les cartes liées d'une carte du deck (LINKED_CARDS : les
//                          alliés Nouveau de New Recruits, les traîtrises de Double-Cross…) rejoignent la pile « De
//                          côté », quel que soit le héros.
//   identity               l'identité d'un héros lu sur MarvelCDB, assemblée à l'import avec d'autres cartes de sa
//                          boîte (marvelcdb.js assembleIdentity) :
//                            thirdFace      sa troisième face, une autre forme héros (Archangel d'Angel : '42001c'),
//                                           avec forms : les noms de ses deux formes héros, comme Ant-Man
//                            alterEgo       son alter ego est cette carte, et non le dos de sa carte héros (Peni
//                                           Parker de SP//dr : '31002a' ; le dos de la carte héros est la combinaison)
//                            companion      {code, backCode} : la carte qui l'accompagne, recto (en héros) et verso
//                                           (en alter ego) pris sur deux cartes ; en jeu dès la mise en place, à côté
//                                           de l'identité, elle se retourne avec elle (SP//dr : la carte « SP//dr »
//                                           de Peni en héros, la combinaison face Inactive en alter ego)
//   showsTopCard           [{zone, phase?}] : sous forme de héros (et pendant cette phase), la carte du dessus de
//                          cette pioche se montre face visible ; seul l'affichage change (Magik : son paquet ;
//                          Faucon : le paquet Rencontre, pendant la phase du joueur, 'hero'). Glissée sur la table,
//                          elle y arrive face visible
//   regeneratesAtZero      sous forme de héros, tombé à 0 PV, il n'est pas battu (Deadpool, « Le Dégénéré qui
//                          Régénère ») : ses PV reviennent à 1, il passe en alter ego et la manigance principale
//                          reçoit 1 pion Accélération ; une fenêtre l'explique (moteur : villains.js addDamage)
//   levelUp                les codes des identités suivantes, dans l'ordre (Ironheart : ses versions 2 et 3, qui
//                          attendent dans sa pile « Versions ») : « Level Up! », au menu de l'identité, la remplace
//                          par la suivante, à sa place, sur sa face héros, redressée, avec ses jetons et ses cartes
//                          d'état
//   villainous             Vilenie (Elektra, héros) : « Carte de boost (Vilenie) », au menu de l'identité, lui donne la
//                          carte du dessus du paquet Rencontre face cachée, comme boost (piles.js dealVillainousBoost)
//   chi                    {tokenName, keep, redirectTo} : jetons de l'identité sous forme de héros (Iron Fist, « Maître
//                          des Arts Martiaux ») ; une carte jouée de la main sur la table, face visible, en pose 1 sur
//                          l'identité, ou sur la carte `redirectTo` si elle est en jeu (Manque de Chi, défaussée à
//                          `keep` jetons) ; à la fin de la phase du joueur, au-delà de `keep`, les jetons en trop sont
//                          retirés et l'identité soignée d'autant (engine/heroAbilities.js)
//   keepsTemporary         {trait} : sous forme d'alter ego, ses cartes de ce trait ne sont pas Temporaires (Danny Rand :
//                          ses Technique). Les autres cartes Temporaires (« Temporary » de MarvelCDB, fiche `temporary`)
//                          sont défaussées à la fin du round, quel que soit le héros (heroAbilities.js)
//   searchesMinion         [{code, statuses?, attach?, cost?}] : la carte de ce code, jouée de la main sur la table face
//                          visible, met en jeu le premier sbire trouvé dans le paquet Rencontre, sinon dans sa défausse,
//                          engagé avec vous, avec ces cartes d'état ('stunned', 'confused') ; attach : elle s'attache à
//                          lui (Traqué de Tigra) ; cost : c'est son coût additionnel, et sans sbire, il ne se paie pas :
//                          elle revient dans la main (sinon elle reste en jeu : Moon Knight) (heroAbilities.js)
// Le deck Invocation (Docteur Strange) vient du set "<héros>_invocation" de ses cartes ; la troisième face
// (Ant-Man, La Guêpe) des champs thirdName / thirdHandSize / forms de sa carte d'identité.

export const HERO_RULES = {
  spider_man: {},
  captain_marvel: {},
  she_hulk: {},
  iron_man: {
    automated: ['Iron Man (héros) : taille de main 1, +1 par amélioration Tech que vous contrôlez sur la table (7 au plus), comptée quand la main est complétée en fin de phase.'],
    handSizeBonus: { trait: 'tech', label: ['amélioration Tech', 'améliorations Tech'], max: 7 }
  },
  black_panther: {
    automated: ['Mise en place de T\'Challa : après le mulligan, vous choisissez une amélioration Black Panther de votre paquet, qui rejoint votre main ; le paquet est mélangé.'],
    setupCard: { type: 'upgrade', trait: 'black panther', label: 'une amélioration Black Panther' }
  },
  black_widow: {},
  doctor_strange: {
    automated: ['Stephen Strange débute avec son deck Invocation, mélangé, face visible : clic sur le deck (ou I) pour lancer la carte du dessus ; vide, sa défausse est remélangée sans pénalité.']
  },
  captain_america: {
    automated: ['Mise en place de Steve Rogers : le Bouclier de Captain America, cherché dans le paquet ou la défausse, rejoint la main après le mulligan ; le paquet est mélangé.'],
    byHand: ['Légende vivante : le premier allié joué à chaque round coûte 1 de moins.'],
    setupCard: { id: 'cap-09', fromDiscard: true }
  },
  hulk: {
    automated: ['Enragé : sous forme de héros, la main est défaussée à la fin de votre tour (avant de piocher).'],
    discardsHandAtTurnEnd: true
  },
  ms_marvel: {},
  thor: {},
  hawkeye: {},
  spider_woman: {
    automated: ['Agent Double : son deck prend deux affinités (Agressivité et Justice), à parts égales ; le précon les a déjà.']
  },
  quicksilver: {},
  scarlet_witch: {},
  wasp: {
    automated: ['Deux faces de héros : Minuscule (A) et Géant (C), l\'alter ego (B) entre les deux ; chaque face a sa taille de main (clic droit sur l\'identité → changer de forme).']
  },
  ant_man: {
    automated: ['Deux faces de héros : Minuscule (A) et Géant (C), l\'alter ego (B) entre les deux ; chaque face a sa taille de main (clic droit sur l\'identité → changer de forme).']
  }
}

/**
 * Héros lus sur MarvelCDB que la table refuse pour l'instant, leurs règles n'y étant pas encore gérées : un deck de
 * l'un d'eux ne se charge pas (« héros non disponible sur cette plateforme »), et un deck déjà gardé n'est plus
 * proposé. Par le set de leur identité sur MarvelCDB et son code (sans la lettre de la face) : {set, code, name}.
 * Aucun pour l'instant (Elektra et Iron Fist, refusés un temps, sont jouables : IMPORTED_HERO_RULES).
 */
export const UNAVAILABLE_HEROES = []
/** Le héros refusé pour ce set ou ce code d'identité MarvelCDB (« 63001a »), ou null. */
export const unavailableHeroOf = ({ set, code } = {}) => UNAVAILABLE_HEROES
  .find(hero => hero.set === set || (code && String(code).startsWith(hero.code))) ?? null

/**
 * Héros lus sur MarvelCDB (leur boîte n'est pas sur la table : un deck importé les amène), par le set de leur
 * identité sur MarvelCDB ('vision', 'stld' pour Star-Lord) ; mêmes champs que HERO_RULES. Leurs cartes ne sont connues qu'une fois le
 * deck importé : elles sont citées par leur code MarvelCDB.
 */
export const IMPORTED_HERO_RULES = {
  vision: {
    automated: ['Mise en place de Vision : Intangible commence en jeu, sur sa face A ; « retourner » (F) la fait passer sur Dense, et inversement.'],
    startsInPlay: ['26002']
  },
  wolverine: {
    automated: ['Mise en place de Logan : les Griffes de Wolverine commencent en jeu.'],
    startsInPlay: ['35002']
  },
  x23: {
    automated: ['Mise en place de Laura Kinney : les Griffes de X-23 commencent en jeu.'],
    startsInPlay: ['43002']
  },
  wonder_man: {
    automated: ['Mise en place de Simon Williams : Ionic Physiology commence en jeu.'],
    startsInPlay: ['58002']
  },
  jessica_jones: {
    automated: ['Mise en place de Jessica Jones : son soutien Alias Investigations commence en jeu.'],
    startsInPlay: ['61002']
  },
  shadowcat: {
    automated: ['Mise en place de Kitty Pryde : sa forme de masse commence en jeu, face Corporelle ; « retourner » (F) la fait passer sur Phased, et inversement.'],
    startsInPlay: ['32031a']
  },
  nick_fury: {
    automated: ['Mise en place de Nick Fury : sa tenue commence en jeu, face Assault ; « retourner » (F) la fait passer sur Stealth, et inversement.'],
    startsInPlay: ['50035a']
  },
  psylocke: {
    automated: ['Mise en place de Betsy Braddock : ses 2 améliorations Énergie-Psi commencent en jeu, face Psi-Couteau ; « retourner » (F) en fait passer une sur Psi-Katana, et inversement.'],
    startsInPlay: ['41002a']
  },
  phoenix: {
    automated: ['Mise en place de Jean Grey : la Force Phénix commence en jeu, face Contenue, avec 4 jetons Pouvoir.'],
    startsInPlay: [{ code: '34002a', tokens: 4, tokenName: 'Pouvoir' }]
  },
  spectrum: {
    automated: ['Mise en place de Monica Rambeau : ses 3 formes d\'énergie (Gamma, Photon, Pulsar) commencent en jeu, face cachée ; la souris sur l\'une d\'elles, ou le toucher qui la sélectionne, montre sa face dans l\'aperçu ; « retourner » (F) la révèle.'],
    startsInPlay: [{ codes: ['21002', '21003', '21004'], faceDown: true, previewFace: true }]
  },
  // Star-Lord
  stld: {
    automated: ['Mise en place de Peter Quill : après le mulligan, un exemplaire du Pistolet Élémentaire, cherché dans le paquet ou la défausse, rejoint la main ; le paquet est mélangé.'],
    setupCard: { code: '17007', fromDiscard: true }
  },
  colossus: {
    automated: ['Mise en place de Piotr Rasputin : après le mulligan, un exemplaire d\'Acier Organique, cherché dans le paquet, rejoint la main ; le paquet est mélangé.'],
    setupCard: { code: '32006' }
  },
  valk: {
    automated: ['Mise en place de Brunnhilde : l\'Aura de la Mort commence de côté, dans la pile « De côté » du bandeau du joueur ; glissez-la sur la table pour la jouer, « Mettre de côté » (X) l\'y range.'],
    heroPiles: [{ cards: ['25002'] }]
  },
  rogue: {
    automated: ['Mise en place d\'Anna Marie : Touché commence de côté, dans la pile « De côté » du bandeau du joueur ; glissez-la sur la table pour l\'attacher, « Mettre de côté » (X) l\'y range.'],
    heroPiles: [{ cards: ['38002'] }]
  },
  iceman: {
    automated: ['Mise en place de Bobby Drake : 6 Pris Dans la Glace commencent de côté, dans la pile « De côté » du bandeau du joueur ; glissez-en un sur la table pour l\'attacher, « Mettre de côté » (X) l\'y range.'],
    heroPiles: [{ cards: [{ code: '46002', copies: 6 }] }]
  },
  // Tornade : son deck Climat (4 soutiens, hors de la liste du deck sur MarvelCDB, que l'import lit dans sa boîte)
  // est sa pile du bandeau ; après le mulligan, elle en met un en jeu, au choix
  storm: {
    automated: ['Mise en place d\'Ororo Munroe : son deck Climat (Ciel Dégagé, Ouragan, Orage, Blizzard), mélangé, est la pile « Climat » du bandeau du joueur ; après le mulligan, vous choisissez le soutien Climat qui entre en jeu. Contrôle Climatique : glissez un autre soutien de la pile sur la table, « Mettre de côté » (X) y range l\'ancien.'],
    heroPiles: [{ label: 'Climat', cards: [{ code: '36002', copies: 1 }, { code: '36003', copies: 1 }, { code: '36004', copies: 1 }, { code: '36005', copies: 1 }] }],
    setupCard: { type: 'support', zones: ['heroSetAside'], fromText: 'du deck Climat', label: 'un soutien Climat', intoPlay: true }
  },
  angel: {
    automated: ['Angel : trois faces, Angel (héros), Warren Worthington III (alter ego) et Archangel (héros), comme Ant-Man ; le menu de l\'identité passe de l\'une à l\'autre.'],
    identity: { thirdFace: '42001c', forms: ['Angel', 'Archangel'] }
  },
  ironheart: {
    automated: ['Ironheart : la partie commence avec la version 1 (Riri Williams) ; les versions 2 et 3 attendent dans la pile « Versions » du bandeau. Level Up! (menu de l\'identité) : la version suivante la remplace, sur sa face héros, redressée, avec ses jetons et ses cartes d\'état.'],
    heroPiles: [{ label: 'Versions', deck: false, cards: [{ code: '29002a', copies: 1 }, { code: '29003a', copies: 1 }] }],
    levelUp: ['29002a', '29003a']
  },
  spdr: {
    automated: ['SP//dr : l\'identité est SP//dr Suit (héros, main de 3) et Peni Parker (alter ego, main de 4) ; la combinaison est en jeu dès la mise en place, face Inactive, et se retourne avec l\'identité (face « SP//dr » en héros).'],
    identity: { alterEgo: '31002a', companion: { code: '31002b', backCode: '31001b' } }
  },
  deadpool: {
    automated: ['Le Dégénéré qui Régénère : Deadpool, sous forme de héros, n\'est jamais battu ; tombé à 0 PV, il revient à 1 PV, passe en alter ego (Wade Wilson) et la manigance principale reçoit 1 pion Accélération. Une fenêtre l\'explique.'],
    regeneratesAtZero: true
  },
  magik: {
    automated: ['Magik (héros) : la carte du dessus de votre paquet est face visible ; glissée sur la table, elle y arrive face visible.'],
    showsTopCard: [{ zone: 'playerDeck' }]
  },
  falcon: {
    automated: ['Faucon (héros), pendant la phase du joueur : la carte du dessus du paquet Rencontre est face visible.'],
    showsTopCard: [{ zone: 'encounterDeck', phase: 'hero' }]
  },
  // Hercule : ses decks Travaux et Dons (3 cartes chacun, hors de la liste du deck sur MarvelCDB), mélangés, face
  // cachée ; un clic sur l'un met en jeu sa carte du dessus
  hercules: {
    automated: ['Mise en place d\'Hercule : ses decks Travaux et Dons, mélangés et face cachée, sont les piles « Travaux » et « Dons » du bandeau du joueur. Nouveaux Travaux d\'Hercule (clic sur « Travaux ») : révèle la carte du dessus ; Expiation (clic sur « Dons ») : met en jeu la carte du dessus.'],
    heroPiles: [
      { label: 'Travaux', cards: [{ code: '59002', copies: 1 }, { code: '59003', copies: 1 }, { code: '59004', copies: 1 }], faceDown: true, playsTop: true },
      { label: 'Dons', cards: [{ code: '59005', copies: 1 }, { code: '59006', copies: 1 }, { code: '59007', copies: 1 }], faceDown: true, playsTop: true }
    ]
  },
  // Daredevil : son deck Sens (5 améliorations, hors de la liste du deck sur MarvelCDB), mélangé, face visible
  // (on peut le consulter, pas changer l'ordre) ; une amélioration Sens qui quitte le jeu retourne dessous
  daredevil: {
    automated: ['Mise en place de Matt Murdock : son deck Sens, mélangé et face visible, est la pile « Sens » du bandeau du joueur. Sens Surhumains (clic sur la pile) : met en jeu la carte du dessus (payez son coût) ; une amélioration Sens qui quitte le jeu retourne sous le deck.'],
    heroPiles: [
      { label: 'Sens', cards: [{ code: '60002', copies: 1 }, { code: '60003', copies: 1 }, { code: '60004', copies: 1 }, { code: '60005', copies: 1 }, { code: '60006', copies: 1 }], playsTop: true, returnsUnder: true }
    ]
  },
  // une manigance annexe de joueur est lue sur MarvelCDB comme une manigance annexe (type side_scheme) ; dans le
  // paquet du joueur, il n'y a que les siennes
  cable: {
    automated: ['Mise en place de Nathan Summers : après le mulligan, vous choisissez une manigance annexe de joueur de votre paquet ou de votre défausse, qui entre en jeu avec sa menace de départ ; le paquet est mélangé.'],
    setupCard: { type: 'side_scheme', label: 'une manigance annexe de joueur', fromDiscard: true, intoPlay: true }
  },
  // Elektra : son deck Ninja (6 traîtrises NINJA, 2 exemplaires de 3 cartes, hors de la liste du deck sur MarvelCDB),
  // des cartes Rencontre mélangées une à une dans le paquet Rencontre
  elektra: {
    automated: [
      'Mise en place d\'Elektra Natchios : son deck Ninja (6 cartes NINJA), mélangé et face cachée, est la pile « Ninja » du bandeau du joueur. Clic sur la pile : sa carte du dessus est mélangée dans le paquet Rencontre (Entraînement Ninja, en passant en héros ; Coup Fatal, Déplacement Invisible, Frappe au Saï, Tigre Blanc).',
      'Vilenie (Elektra) : clic droit sur l\'identité → Carte de boost (Vilenie) : la carte du dessus du paquet Rencontre lui est donnée face cachée, comme boost.',
      'Une carte NINJA mise de côté (X) est mélangée dans le deck Ninja ; défaussée, elle va dans la défausse Rencontre.'
    ],
    byHand: [
      'Une carte NINJA révélée (Afflux) : donnez-la à Elektra face cachée, comme boost (« Retourner face cachée », F), puis révélez une autre carte.',
      'Instinct de Tueur : le « Boost » d\'une carte de boost d\'Elektra retournée est annulé, la carte gagne une icône de boost.'
    ],
    villainous: true,
    heroPiles: [
      { label: 'Ninja', cards: [{ code: '63002', copies: 2 }, { code: '63003', copies: 2 }, { code: '63004', copies: 2 }], faceDown: true, encounter: true, shufflesIn: true, toEncounter: true }
    ]
  },
  // Iron Fist : ses jetons Chi, sur l'identité, et ses cartes Technique, Temporaires sauf sous forme d'alter ego
  iron_fist: {
    automated: [
      'Maître des Arts Martiaux (Iron Fist, héros) : chaque carte jouée de la main sur la table, face visible, pose 1 jeton Chi sur l\'identité (sur Manque de Chi à la place, si elle est en jeu : à 4 jetons, elle est défaussée). À la fin de la phase du joueur, au-delà de 4 jetons Chi, les autres sont retirés et Iron Fist est soigné d\'autant.',
      'Temporaire : à la fin du round, les cartes Technique en jeu sont défaussées, sauf si l\'identité est Danny Rand (alter ego).'
    ],
    byHand: [
      'Les jetons Chi dépensés : Jeton −1 sur l\'identité (⇧J). Un événement joué sans passer par la table ne compte pas : ajoutez son jeton (J).',
      'Manque de Chi révélée : déplacez les jetons Chi de l\'identité sur la carte.'
    ],
    chi: { tokenName: 'Chi', keep: 4, redirectTo: '64026' },
    keepsTemporary: { trait: 'technique' }
  },
  // Tigra : le coût additionnel de Traqué (« cherchez un sbire dans le paquet Rencontre et sa défausse, mettez-le en
  // jeu engagé avec vous ; attachez-lui Traqué et sonnez-le ») et la réponse forcée de Moon Knight, son allié (« après
  // l'entrée en jeu de Moon Knight, cherchez un sbire… ; sonnez-le et désorientez-le »)
  tigra: {
    automated: [
      'Traqué, jouée de la main sur la table : la table paie son coût additionnel. Le premier sbire trouvé dans le paquet Rencontre, sinon dans sa défausse, entre en jeu engagé avec vous et sonné, Traqué s\'attache à lui et le paquet Rencontre est mélangé ; sans sbire, Traqué revient dans la main.',
      'Moon Knight, joué de la main sur la table : le premier sbire trouvé dans le paquet Rencontre, sinon dans sa défausse, entre en jeu engagé avec vous, sonné et désorienté, et le paquet Rencontre est mélangé ; sans sbire, Moon Knight reste en jeu.'
    ],
    byHand: [
      'Tigra (héros) : les sbires qui portent un exemplaire de Traqué perdent Garde.',
      'Traqué, interruption : quand le sbire attaché est vaincu, redressez Tigra.'
    ],
    searchesMinion: [
      { code: '56007', statuses: ['stunned'], attach: true, cost: true },
      { code: '56002', statuses: ['stunned', 'confused'] }
    ]
  }
}

/** Règles spéciales d'un héros ; {} pour un héros sans règle particulière. */
export const heroRules = heroId => HERO_RULES[heroId] ?? IMPORTED_HERO_RULES[heroId] ?? {}

/**
 * Les codes MarvelCDB des cartes des piles d'un héros (heroPiles) ; outsideDeck : seulement celles que la mise en
 * place crée, hors de la liste du deck (`copies` : le deck Climat de Tornade, les Pris Dans la Glace d'Iceberg).
 */
export const heroPileCodes = (heroId, { outsideDeck = false } = {}) => (heroRules(heroId).heroPiles ?? [])
  .flatMap(pile => pile.cards ?? [])
  .filter(entry => !outsideDeck || (typeof entry !== 'string' && entry.copies))
  .map(entry => (typeof entry === 'string' ? entry : entry.code))

/**
 * Cartes de joueur qui amènent des cartes liées (mot-clé « Linked (…) » / « Liée (…) » : ces cartes n'entrent pas
 * dans un deck, elles accompagnent celle à laquelle elles sont liées), par le code MarvelCDB de la carte qui les
 * amène : quand le deck la contient, ses cartes liées commencent de côté, dans la pile « De côté » du bandeau du
 * joueur (celle de l'identité si elle en a une : Malicia, Iceberg ; sinon une pile de plus, même après les deux
 * d'Hercule).
 * Chaque carte liée : {code, copies}, comme une entrée de heroPiles, et encounter quand elle va dans le paquet
 * Rencontre (une carte Rencontre pour la table : défaussée dans la défausse Rencontre) ; la mise en place crée les
 * exemplaires que le deck n'a pas, et l'import de MarvelCDB les lit avec le deck (engine/state.js heroPilesOf).
 * Toutes les cartes liées de MarvelCDB, et ce qu'en fait la table : docs/cartes-liees.md. Les alliés liés aux sbires
 * de Trickster Takeover (Absorbing Man, Titania, Whirlwind, Zzzax) n'y sont pas : ce set Rencontre n'est pas dans la
 * table.
 */
export const LINKED_CARDS = {
  // Entraînement Spécialisé (X-23, Basique) : « Une fois vaincue : chaque joueur qui ne contrôle pas d'amélioration
  // SPÉCIALISATION en choisit 1 mise de côté et la met en jeu » ; ses 4 Spécialistes, « Liée (Entraînement Spécialisé) »
  43021: [{ code: '43034', copies: 1 }, { code: '43035', copies: 1 }, { code: '43036', copies: 1 }, { code: '43037', copies: 1 }],
  // New Recruits (Magneto, Commandement) : « Une fois vaincue : chaque joueur choisit 1 allié Nouveau mis de côté
  // et l'ajoute à sa main » ; ses 4 alliés Nouveau, « Linked (New Recruits) »
  49020: [{ code: '49033', copies: 1 }, { code: '49034', copies: 1 }, { code: '49035', copies: 1 }, { code: '49036', copies: 1 }],
  // Show of Empathy (Black Panther, Justice) : déjouée sur un sbire, « attachez-lui 1 exemplaire mis de côté de
  // Redemption » ; Redemption, « Linked (Show of Empathy) »
  51017: [{ code: '51036', copies: 1 }],
  // Captain America (Falcon, amélioration Commandement) : « trouvez le Bouclier de Captain America et ajoutez-le à
  // votre main » ; Captain America's Shield, « Linked (Captain America upgrade) »
  53023: [{ code: '53034', copies: 1 }],
  // Double-Cross (Elektra, Justice) : « Une fois vaincue : mélangez Backstab, Misdirect et Sabotage, mises de côté,
  // dans les 10 cartes du dessus du paquet Rencontre » ; ces 3 traîtrises, « Linked (Double-Cross) », des cartes
  // Rencontre une fois dans le paquet
  63034: [{ code: '63035', copies: 1, encounter: true }, { code: '63036', copies: 1, encounter: true }, { code: '63037', copies: 1, encounter: true }]
}

/**
 * Ce que fait, une fois vaincue, une carte de joueur à cartes liées (LINKED_CARDS), quand la table le fait : sortie du
 * jeu pour la pile Victoire du joueur (engine/moves.js linkedCardsAfterDefeat).
 *   shuffleIntoEncounterTop  ses cartes liées encore de côté sont mélangées dans les N cartes du dessus du paquet
 *                            Rencontre (dans tout le paquet s'il en a moins)
 *   unlessInVictory          rien si un autre exemplaire de la carte est déjà dans la pile Victoire
 */
export const LINKED_CARDS_ON_DEFEAT = {
  // Double-Cross (Elektra) : « Une fois vaincue : s'il n'y a pas déjà un exemplaire de Double-Cross dans la pile de
  // victoire, mélangez Backstab, Misdirect et Sabotage, mises de côté, dans les 10 cartes du dessus du paquet
  // Rencontre (dans tout le paquet s'il en a moins de 10) »
  63034: { shuffleIntoEncounterTop: 10, unlessInVictory: true }
}
/** Les cartes liées qu'amènent les cartes de ces codes MarvelCDB (LINKED_CARDS) : [{code, copies}], sans doublon. */
export const linkedCardEntries = codes => [...new Set(codes)].flatMap(code => LINKED_CARDS[code] ?? [])
/** Les codes MarvelCDB des cartes liées qu'amènent les cartes de ces codes (LINKED_CARDS). */
export const linkedCardCodes = codes => linkedCardEntries(codes).map(entry => entry.code)

/**
 * Cartes de joueur dont la table fait l'effet une fois sur la table, face visible : une ligne de plus à leur menu (clic
 * droit ou appui long), par le code MarvelCDB de la carte, quel que soit le héros (ce sont souvent des cartes de base).
 *   encounterTop  « regardez (cherchez parmi) les X cartes du dessus du deck Rencontre » : la ligne « Regarder les X
 *                 cartes du paquet Rencontre » ouvre la fenêtre de ces cartes (EncounterTopModal) ; ce qu'on y choisit
 *                 est fait une fois validé (engine/encounterTop.js resolveEncounterTop) :
 *     count       X : un nombre ; 'sideSchemesInVictory', les manigances annexes de la pile Victoire ; 'chosen', donné
 *                 dans la fenêtre (countLabel : ce qu'il compte ; au moins minCount)
 *     pick        la carte qu'on choisit : 'onTop' posée sur le paquet mélangé, 'discard' défaussée, 'minion' un sbire
 *                 mis en jeu engagé avec vous, 'tuck' glissée sous la carte, 'victory' ajoutée à la pile Victoire (pas
 *                 une carte du set du méchant), 'none' aucune
 *     optional    « vous pouvez » : Valider sans carte choisie
 *     rest        les autres : 'sameOrder' remises dans le même ordre, 'anyOrder' dans l'ordre choisi, 'topOrBottom'
 *                 dessus ou dessous dans l'ordre choisi, 'shuffle' mélangées dans le paquet
 *     afterwards  'discard' : la carte est ensuite défaussée (un événement ; une manigance de joueur au mot-clé Victoire
 *                 va dans la pile Victoire)
 *     withoutPick 'discardSource' : sans carte choisie (aucun sbire), la carte est défaussée
 *     forced      réponse forcée : la fenêtre s'ouvre d'elle-même quand la carte est jouée de la main (stores/game.js)
 *     whenDefeated  « une fois vaincue » : la ligne n'est au menu que quand la manigance n'a plus de menace
 *     countsTreacheries   le journal compte les traîtrises regardées (Le Faucon : 1 menace retirée par traîtrise)
 *     readiesPerBoostIcon le journal rappelle de redresser 1 personnage par icône du champ de boost du sbire
 */
export const PLAYER_CARD_ACTIONS = {
  // Le Faucon (Captain America, Commandement) : « Réponse : après que Le Faucon est entré en jeu, regardez les 3 cartes
  // du dessus du deck de Rencontre. Pour chaque traîtrise ainsi regardée, retirez 1 menace d'une manigance. »
  '03011': { encounterTop: { count: 3, pick: 'none', rest: 'sameOrder', countsTreacheries: true } },
  // Heimdall (Thor, Basique) : « Réponse : après que Heimdall est entré en jeu, regardez les 3 cartes du dessus du deck
  // Rencontre. Défaussez 1 de ces cartes et remettez les autres sur le deck dans l'ordre de votre choix. »
  '06020': { encounterTop: { count: 3, pick: 'discard', rest: 'anyOrder' } },
  // Angela (Gamora, Agressivité) : « Réponse forcée : après qu'Angela est entrée en jeu sous votre contrôle, cherchez un
  // sbire parmi les 10 cartes du dessus du deck Rencontre et mettez-le en jeu engagé avec vous. Mélangez le deck
  // Rencontre. Si aucun sbire n'a été mis en jeu par cet effet, défaussez Angela. »
  18011: { encounterTop: { count: 10, pick: 'minion', rest: 'shuffle', withoutPick: 'discardSource', forced: true } },
  // Posture de Combat Élancée (Nebula) : « Spécial : regardez les 3 premières cartes du deck Rencontre. Défaussez-en 1
  // et remettez les autres sur le deck dans l'ordre de votre choix. »
  22008: { encounterTop: { count: 3, pick: 'discard', rest: 'anyOrder' } },
  // Blindfold (Cyclope, Justice) : « Réponse : après que Blindfold est entrée en jeu, regardez les 5 cartes du dessus du
  // deck Rencontre. Défaussez 1 de ces cartes et remettez les autres dans le même ordre. »
  33014: { encounterTop: { count: 5, pick: 'discard', rest: 'sameOrder' } },
  // Précognition (Cable) : « Action de héros : regardez les X cartes du dessus du deck Rencontre, X étant le nombre de
  // manigances annexes dans la pile de victoire. Vous pouvez défausser 1 de ces cartes consultées. Remettez les autres
  // dans l'ordre de votre choix. »
  40004: { encounterTop: { count: 'sideSchemesInVictory', pick: 'discard', optional: true, rest: 'anyOrder', afterwards: 'discard' } },
  // Gambit (allié du paquet Diablo, Basique) : « X est le nombre d'icônes de boost de la carte qui se trouve sous
  // Gambit. Réponse : après que Gambit est entré en jeu, regardez les 3 cartes du dessus du deck Rencontre et intercalez
  // l'une d'elles sous Gambit de telle sorte que seul son champ de boost soit visible. »
  48021: { encounterTop: { count: 3, pick: 'tuck', rest: 'sameOrder' } },
  // Going Undercover (Black Panther, Justice, manigance annexe de joueur, Victoire 0) : « Une fois vaincue : le joueur
  // qui l'a vaincue regarde les 5 cartes du dessus du deck Rencontre. Il peut en ajouter 1 qui n'est pas propre au
  // scénario à la pile de victoire, puis remet les autres sur le dessus et/ou le dessous du deck, dans l'ordre de son
  // choix. »
  51016: { encounterTop: { count: 5, pick: 'victory', optional: true, rest: 'topOrBottom', afterwards: 'discard', whenDefeated: true } },
  // Madame Web (Silk, Basique) : « Réponse : après que Madame Web est entrée en jeu, regardez les X cartes du dessus du
  // deck Rencontre, X étant le nombre de cartes Web-Warrior que vous contrôlez. Vous pouvez défausser 1 de ces cartes et
  // remettre les autres dans l'ordre de votre choix. » La table ne connaît pas les traits des alliés : X se donne dans
  // la fenêtre
  52021: {
    encounterTop: {
      count: 'chosen', minCount: 1, countLabel: 'cartes Web-Warrior que vous contrôlez, Madame Web comprise',
      pick: 'discard', optional: true, rest: 'anyOrder'
    }
  },
  // Hugin & Munin (Falcon, Commandement) : « Réponse : après que Hugin & Munin sont entrés en jeu, cherchez un sbire
  // parmi les 10 cartes du dessus du deck Rencontre et mettez-le en jeu engagé avec vous → redressez 1 personnage que
  // vous contrôlez par icône (étoile et boost) du champ de boost de ce sbire. » Une recherche : le paquet est mélangé
  // ensuite (FAQ de MarvelCDB, « anytime you Search, you always shuffle »)
  53017: { encounterTop: { count: 10, pick: 'minion', rest: 'shuffle', readiesPerBoostIcon: true } },
  // Chasser les Ombres (Elektra, Basique) : « Action de héros : cherchez une carte parmi les 8 cartes du dessus du deck
  // Rencontre et mettez-la de côté. Mélangez le deck Rencontre et mettez la carte mise de côté au-dessus. »
  63023: { encounterTop: { count: 8, pick: 'onTop', rest: 'shuffle', afterwards: 'discard' } }
}
/** L'effet que la table fait pour cette carte de joueur (PLAYER_CARD_ACTIONS), d'après sa fiche, ou null. */
export const playerCardActionOf = definition => (definition?.code ? PLAYER_CARD_ACTIONS[definition.code] ?? null : null)

/* ---------------------------------------------------------------------------------------------------- */
/* Scénarios                                                                                             */
/* ---------------------------------------------------------------------------------------------------- */
// Une entrée par scénario de SCENARIOS (data.js) ; son identifiant est aussi le set du méchant et des
// manigances principales. Champs lus par le moteur :
//   extraSets          autres sets Rencontre toujours utilisés par le scénario (Taskmaster : Patrouille d'Hydra)
//   setupSteps         ce que la face 1A de la manigance principale met en jeu, étape par étape :
//                        {cardId}           cette carte, cherchée dans le paquet Rencontre (elle entre en jeu
//                                           avec ses jetons ; une manigance annexe avec sa menace de départ)
//                        {type}             la première carte de ce type depuis le dessus du paquet mélangé
//                                           (L'Homme Absorbant : un environnement)
//                        {cardId, allyUnder: true}  en plus, l'allié propre au héros passe dessous, face
//                                           cachée (Prison d'Hydra)
//                        {cardId, attachToVillain: true}  attachée au méchant, et non posée dans la zone
//                                           Rencontre (la Queue du Scorpion)
//                        {type, set}        une carte de ce type et de ce set, au hasard (Les Quatre Cavaliers :
//                                           une de leurs manigances annexes)
//                        expertOnly: true   seulement en mode expert (Le Fauve Noir : Lunettes High-Tech)
//                      un soutien Rencontre se pose dans la rangée du héros, sous votre contrôle (J. Jonah Jameson ;
//                      state.js inHeroRow)
//   setAside           cartes du set du méchant mises de côté, hors jeu (Le Dormeur, les Empire de Kang)
//   asideSets          sets entiers mis de côté avant la mise en jeu des cartes « Mise en place » (Le Fauve Noir : ses
//                      sets d'environnements, révélés un à un par revealAsideEnvironment)
//   setupEffects       effets faits par la table à la fin de la mise en place (engine/ageOfApocalypse.js :
//                      'revealRandomPrelate')
//   dealAtSetup        {standard?, expert?} : cartes Rencontre attribuées face cachée à la mise en place, une fois le
//                      paquet mélangé (En Sabah Nur ; Unus, en expert)
//   stagesUsed         {standard, expert} : les étapes du méchant utilisées, la première en jeu, les autres de côté,
//                      quand ce ne sont pas I et II (II et III en expert) : Apocalypse II, III et IV
//   scenarioDeck       deck propre au scénario, à côté du paquet Rencontre, fait d'un set (ou de ses cartes
//                      d'un type) : {set, type?, name, shortName, dealsToPlayer?, discard?} ; dealsToPlayer : son
//                      menu attribue aussi sa carte du dessus au joueur, face cachée ; discard : ses cartes défaussées
//                      vont dans sa propre défausse, à côté de lui, et non dans la défausse Rencontre (Kraven : deck
//                      Piège)
//   oneEnvironment     un environnement qui entre en jeu défausse les autres (Personne ne Passe) ; sans cette règle,
//                      un environnement SITUATION défausse les autres environnements SITUATION (Rues Malfamées), dans
//                      tous les scénarios (moves.js discardOtherEnvironments)
//   asideModulars      les sets modulaires choisis sont mis de côté à la mise en place, et un seul, tiré au hasard, est
//                      mélangé dans le paquet Rencontre (The Hood) ; les effets shuffleAsideModular en mélangent un autre
//   foulPlay           la « Tricherie » du méchant (The Hood, engine/theHood.js) : {exceptSet, stages: {I: {discard,
//                      deal}, …}} ; à chaque étape, les `discard` cartes du dessus du paquet Rencontre sont défaussées, et
//                      celles qui ne sont pas du set `exceptSet` vous sont attribuées face cachée : la première (deal :
//                      'first') ou chacune ('each')
//   schemeEffects      ce que la table fait elle-même pour une carte du scénario, par identifiant : {onRevealA, onRevealB,
//                      eachVillainPhase} (une manigance principale qui arrive sur sa face A, retournée sur sa face B, ou
//                      en jeu au début de chaque phase du méchant ; une manigance annexe en jeu, de même ; une autre
//                      carte Rencontre révélée, onRevealA : theHood.js runRevealEffects), chacun une liste
//                      d'effets : 'shuffleAsideModular' (un set modulaire de côté mélangé dans le paquet Rencontre),
//                      'accelerationToken' (1 pion Accélération), 'foulPlay' (la Tricherie), 'foulPlayOrThreat' (la
//                      Tricherie, puis 2 menaces sur la manigance principale si aucune carte ne vous a été attribuée),
//                      et ceux de L'Ère d'Apocalypse (engine/ageOfApocalypse.js) ; ou {revealCardId} : une carte (ou un
//                      exemplaire parmi plusieurs fiches) cherchée dans le paquet Rencontre puis sa défausse et mise en jeu,
//                      comme pour villainStages ; ou {mainSchemeThreat, discardSelf} : autant de menaces sur la
//                      manigance principale, puis la carte défaussée (Enlèvement Aérien) ; ou {note} : un rappel écrit au
//                      journal ; une manigance annexe déjouée (plus de
//                      menace) a aussi les siens : onDefeatA, onDefeatB (Cœur de l'Empire, Le Trône du Tyran)
//   expertSet          en expert, les cartes du méchant forment un set à part (Kang Expert), toutes ses étapes servent
//   removesObligation  l'obligation du héros est retirée de la partie (Kang)
//   kang               les stades de Kang le Conquérant (moteur, villains.js) ; empireCardId : Empire de Kang
//   crew               plusieurs méchants à la fois (Les Démolisseurs), un set Rencontre chacun, le premier
//                      actif ; ni set modulaire, ni Standard ou Expert, ni obligation, ni Némésis
//   horsemen           Les Quatre Cavaliers : quatre méchants à la fois (leurs sets), dans un ordre tiré au hasard,
//                      sur un seul paquet Rencontre ; un méchant à 0 PV reste en jeu tant qu'un autre a des PV, le
//                      jeton Actif passe au suivant (engine/ageOfApocalypse.js) ; crewName : leur nom, à la victoire
//   apocalypse         Apocalypse (villains.js, engine/ageOfApocalypse.js) : {worthyCardId, throneCardId,
//                      lockedSchemes} ; la manigance achevée le fait passer à l'étape suivante, il se relève tant qu'il
//                      n'a pas Devenu Digne (worthyCardId), les manigances lockedSchemes ne perdent pas de menace tant
//                      qu'un sbire PRÉLAT est en jeu
//   thresholdFromVillain  le seuil de la manigance principale est la valeur imprimée des PV du méchant (Apocalypse : X)
//   mainSchemes        manigances principales, rappels au journal : ce que demande leur « Une fois révélée »
//                      sur la face A (onRevealA, quand le stade entre en jeu) ou B (onRevealB, quand on la
//                      retourne), et leur réponse forcée après l'étape 1 de la phase du méchant (eachVillainPhase)
//   villainHitPointsFromSchemes  manigances annexes qui donnent des PV au méchant tant qu'elles sont en jeu,
//                      par identifiant : {cardId: PV} (Klaw « l'Immortel » : +10) ; quand elle quitte le jeu
//                      (vaincue, défaussée), le méchant les perd, et peut en être vaincu
//   villainStages      étapes du méchant : leur « Une fois révélée » quand l'étape remplace celle qui est
//                      vaincue (ou est posée depuis « De côté »). Fait par la table :
//                        revealCardId           carte cherchée dans le paquet Rencontre et sa défausse, puis
//                                               révélée (manigance annexe avec sa menace de départ,
//                                               attachement pour le méchant) ; le paquet est ensuite mélangé
//                        dealIfAlreadyInPlay    si cette carte est déjà en jeu, une carte Rencontre pour vous
//                        dealEncounterCards     ce nombre de cartes Rencontre pour vous, face cachée devant
//                                               votre identité
//                        dealScenarioDeckCards  ce nombre de cartes du deck du scénario pour vous, de même
//                                               (Kraven III : une carte Piège)
//                        revealScenarioDeckTop  la carte du dessus du deck du scénario est révélée
//                        stunHero               votre identité est sonnée, si elle est sous forme de héros
//                        shuffleAsideModular    un set modulaire de côté est mélangé dans le paquet Rencontre (The Hood)
//                        revealAsideEnvironment un environnement mis de côté (asideSets) révélé au hasard, le reste de
//                                               son set mélangé dans le paquet Rencontre (Le Fauve Noir)
//                      À jouer à la main, rappelé au journal : onRevealA, ou onRevealB quand la carte est
//                      retournée (Norman Osborn devenant Le Bouffon Vert)
//   damageCards        cartes qui reçoivent des dégâts sans être des personnages (boutons + et −, G), par identifiant :
//                      {limit, setAside?, discards?, villainDamage?} ; à `limit` dégâts, la carte quitte le jeu : mise
//                      de côté, hors jeu (setAside), sinon défaussée ; les cartes `discards` en jeu sont défaussées,
//                      puis le méchant subit `villainDamage` dégâts (villains.js damageCardFull). La Queue du Scorpion :
//                      10, de côté, 8 dégâts à Scorpion ; l'Armure Caudale : défaussée à 8
//   returnsToVillain   cette carte, si elle n'est pas attachée au méchant quand la phase du méchant se termine (bouton
//                      Phase du héros), est remise en jeu et attachée à lui (attachments.js returnCardToVillain : la
//                      Queue du Scorpion, d'où qu'elle vienne, sauf hors jeu)
//   woundCard          {cardId, limit, tokenName, defeat, stamp} : les jetons de cette carte sont des jetons tokenName ;
//                      au `limit`-ième, les joueurs perdent la partie (fenêtre de défaite : defeat, la phrase ; stamp,
//                      le tampon sur la carte). J. Jonah Jameson : 4 jetons Blessure en solo (3 + 1 par joueur)
//   schemeWounds       manigances principales qui, achevées, placent des jetons sur la carte woundCard, par
//                      identifiant : {wounds, instead?} ; instead : le stade n'est pas achevé, sa menace et celle des
//                      cartes qui y sont attachées reviennent à 0 (Traque Vengeresse)

// Ce que plusieurs cartes demandent, rappelé au journal
const DEAL_YOURSELF = 'attribuez-vous une carte Rencontre (clic droit sur le paquet Rencontre → Carte face cachée pour vous)'
const PUT_MINION_INTO_PLAY = 'défaussez des cartes du paquet Rencontre jusqu\'à défausser un sbire, et mettez-le en jeu engagé avec vous'
const PUT_DRONE_INTO_PLAY = 'mettez en jeu la carte du dessus de votre paquet, face cachée, engagée avec vous en tant que sbire Drone (glissez-la du paquet sur la table)'
const PLACE_TEST_COUNTER = 'placez 1 jeton Test sur la manigance (J) ; à 3 jetons, défaussez des cartes Rencontre jusqu\'à un sbire, mettez-le en jeu engagé avec vous et retirez 3 jetons'
const REVEAL_SIDE_SCHEME = 'révélez la carte du dessus du deck Manigance Annexe (clic sur la pile Annexes)'
const REVEAL_WEAPON = 'révélez la carte du dessus du deck Armes Expérimentales (clic sur la pile Armes) et attachez-la au méchant'
const RATS_SPECIAL = 'si la menace sur les sbires RAT et sur la manigance principale atteint son seuil, le stade est achevé (complétez la menace de la manigance principale jusqu\'au seuil)'
const RATS_THREAT = `placez 1 menace sur chaque sbire RAT (clic droit → Menace +1), puis résolvez le « Spécial » d'Encore Plus de Rats : ${RATS_SPECIAL}`

export const SCENARIO_RULES = {
  rhino: {
    automated: [
      'Rhino (II) révélé : la manigance annexe Casser et Emporter est cherchée dans le paquet Rencontre et sa défausse, et révélée (avec 1 menace de plus par héros, son « Une fois révélée »).',
      'Rhino (III) entre en jeu Tenace (Ténacité) ; révélé, il sonne votre héros (pas votre alter ego).'
    ],
    villainStages: {
      'd02475f1-4bfb-476a-a76d-b69dbd33e47a': { revealCardId: 'ef2f8584-2a72-46a2-81ac-076f10e7b883' }, // Rhino (II) : Casser et Emporter
      'bb54b9af-cada-43e0-8602-258169423892': { stunHero: true } // Rhino (III)
    }
  },
  klaw: {
    automated: [
      'Mise en place : la manigance annexe Réseau de Défense est révélée, avec sa menace de départ et 1 menace de plus par héros (son « Une fois révélée »).',
      'Klaw (II) révélé : la manigance annexe Klaw « l\'Immortel » est cherchée dans le paquet Rencontre et sa défausse, et révélée.',
      'Tant que Klaw « l\'Immortel » est en jeu, Klaw a +10 PV (une nouvelle étape de Klaw aussi) ; la manigance vaincue ou défaussée, il les perd.',
      'Klaw (III) entre en jeu Tenace (Ténacité).'
    ],
    byHand: [
      'Klaw reçoit 1 carte de boost supplémentaire à chacune de ses attaques.',
      'Stade 1B et stade 2A révélés : un sbire du paquet Rencontre (le journal le rappelle).'
    ],
    setupSteps: [{ cardId: 'f37279a7-bbef-433f-b756-d078081a23be' }], // Réseau de Défense
    mainSchemes: {
      '77e9fb39-e38c-4b35-bf58-39072e9c6c10': { onRevealB: PUT_MINION_INTO_PLAY }, // Trafic Clandestin
      '76806fd2-3552-44be-98a5-17ab83880eca': { onRevealA: PUT_MINION_INTO_PLAY } // Rendez-Vous Secret
    },
    villainHitPointsFromSchemes: { '41d90a95-581a-40c6-b73f-acfc209b6522': 10 }, // Klaw « l'Immortel »
    villainStages: {
      '87da60fb-2502-4e5d-a8fc-9f06c447ab67': { revealCardId: '41d90a95-581a-40c6-b73f-acfc209b6522' } // Klaw (II) : Klaw « l'Immortel »
    }
  },
  ultron: {
    automated: [
      'Mise en place : l\'environnement Drones d\'Ultron est mis en jeu.',
      'Ultron (III) révélé : la manigance annexe Ordre d\'Ultron est cherchée dans le paquet Rencontre et sa défausse, et révélée.'
    ],
    byHand: [
      'Sbires Drone : la carte du dessus de votre paquet, mise en jeu face cachée (Ultron I et II quand il vous attaque, stades 1B, 2A et 3A, le journal rappelle ces derniers).',
      'Ultron (III) : chaque Drone gagne +1 ATQ et +1 PV ; Ultron ne peut pas subir de dégâts tant qu\'un Drone est en jeu.'
    ],
    setupSteps: [{ cardId: '551b46f8-e92a-47c8-8506-70127a0aca16' }], // Drones d'Ultron
    mainSchemes: {
      '741ee538-008d-4f5b-8b54-be47c3b37160': { onRevealB: PUT_DRONE_INTO_PLAY }, // Le Crimson Cowl
      '79ae1bd9-628f-40f7-8e00-049526f13041': { onRevealA: PUT_DRONE_INTO_PLAY, eachVillainPhase: `placez 2 menaces sur la manigance, ou ${PUT_DRONE_INTO_PLAY}` }, // Assaut sur le NORAD
      'af49444f-d93e-4ef5-b2fb-2035cd386d41': { onRevealA: PUT_DRONE_INTO_PLAY } // Compte à Rebours pour l'Enfer
    },
    villainStages: {
      '2a8069a6-044c-409c-a633-ded41dde6670': { revealCardId: '0f38393d-c11d-49c7-b9a0-4c7c61f098d4' } // Ultron (III) : Ordre d'Ultron
    }
  },
  risky_business: {
    automated: ['Mise en place : Entreprise Criminelle en jeu avec 2 jetons Infamie ; retournée en Accès de Folie, 2 jetons Folie.'],
    byHand: [
      'Norman Osborn n\'attaque pas : il place des jetons Infamie sur Entreprise Criminelle ; ses dégâts retirent des jetons Infamie à la place. Sans jeton, retournez Norman Osborn et Entreprise Criminelle (F).',
      'Le Bouffon Vert ne manigance pas : il retire des jetons Folie d\'Accès de Folie. Sans jeton, retournez-les de nouveau.'
    ],
    setupSteps: [{ cardId: 'gob-06' }], // Entreprise Criminelle
    villainStages: {
      // la face B de chaque Norman Osborn est Le Bouffon Vert : son « Une fois révélée » quand on le retourne
      'gob-01': { onRevealB: 'infligez 3 dégâts indirects à chaque joueur sous forme de héros' },
      'gob-02': { onRevealB: 'infligez 4 dégâts indirects à chaque joueur' },
      'gob-03': { onRevealB: 'infligez 4 dégâts à chaque joueur' }
    }
  },
  mutagen_formula: {
    automated: [
      'Mise en place : un Esclave Bouffon en jeu, engagé avec vous.',
      'Le Bouffon Vert (II) et (III) révélés : 2 et 3 cartes Rencontre pour vous, face cachée devant votre identité.'
    ],
    byHand: [
      'Quand le Bouffon Vert vous attaque et vous blesse : 1 menace sur la manigance principale (2 pour le III).',
      'Nuage Mutagène (2B) : le seuil est le nombre d\'ennemis Bouffon en jeu.'
    ],
    setupSteps: [{ cardId: 'gob-24' }], // Esclave Bouffon
    villainStages: {
      'gob-15': { dealEncounterCards: 2 }, // Le Bouffon Vert (II)
      'gob-16': { dealEncounterCards: 3 } // Le Bouffon Vert (III)
    }
  },
  wrecking_crew: {
    automated: [
      'Les quatre méchants en jeu en même temps (version A, B en expert), chacun avec sa manigance annexe et son paquet Rencontre de 15 cartes ; ni set modulaire, ni Standard ou Expert, ni obligation, ni Némésis.',
      'Jeton Actif : les piles Rencontre affichées sont celles du méchant actif ; un méchant vaincu quitte la partie avec sa manigance, le jeton passe à celui dont la manigance a le plus de menaces.'
    ],
    byHand: ['Chaque méchant manigance sur sa propre manigance annexe. Après l\'étape 1 de la phase des méchants (stade 1B) : 1 menace sur chaque manigance annexe, puis jeton Actif au méchant dont la manigance a le plus de menaces (le journal le rappelle).'],
    crew: ['wrecker', 'thunderball', 'piledriver', 'bulldozer'],
    mainSchemes: {
      'dem-01': { eachVillainPhase: 'placez 1 menace sur chaque manigance annexe, puis donnez le jeton Actif au méchant dont la manigance a le plus de menaces (clic droit sur le méchant → Rendre actif)' } // Évasion
    }
  },
  crossbones: {
    automated: [
      'Deck Armes Expérimentales mélangé, à côté du paquet Rencontre (pile Armes).',
      'Crossbones (II) révélé : la Mitrailleuse de Crossbones est cherchée dans le paquet Rencontre et sa défausse, et mise en jeu avec ses 2 jetons Munition ; Crossbones (III) révélé : la carte du dessus du deck Armes est révélée.'
    ],
    byHand: [
      'Tant que Crossbones a un attachement Arme, ses attaques gagnent Perçant.',
      'Stades 1B, 2B et 3B : la carte du dessus du deck Armes (le journal le rappelle).'
    ],
    scenarioDeck: { set: 'experimental_weapons', name: 'Armes Expérimentales', shortName: 'Armes' },
    mainSchemes: {
      'rrs-061': { onRevealB: REVEAL_WEAPON }, // Attaque sur le Mont Athéna
      'rrs-062': { onRevealB: REVEAL_WEAPON }, // La Pierre d'Infinité
      'rrs-063': { onRevealB: REVEAL_WEAPON } // La Fuite
    },
    villainStages: {
      'rrs-059': { revealCardId: 'rrs-064' }, // Crossbones (II) : Mitrailleuse de Crossbones
      'rrs-060': { revealScenarioDeckTop: true } // Crossbones (III) : une Arme Expérimentale
    }
  },
  absorbing_man: {
    automated: [
      'Mise en place : les cartes du paquet Rencontre sont défaussées jusqu\'à un environnement, mis en jeu ; les autres retournent dans le paquet, mélangé.',
      'Personne ne Passe : un environnement qui entre en jeu défausse les autres.',
      'L\'Homme Absorbant (II) révélé : Pouvoir Super Absorbant est cherché dans le paquet Rencontre et sa défausse, et révélé ; s\'il est déjà en jeu, une carte Rencontre pour vous.'
    ],
    byHand: [
      'L\'Homme Absorbant gagne le trait de chaque environnement en jeu (III : Glace ou Pierre, 1 menace ; Métal ou Bois, 1 dégât indirect, après son activation).',
      'Stade 1B : 1 jeton Retard par phase du méchant (le journal le rappelle).'
    ],
    setupSteps: [{ type: 'environment' }],
    oneEnvironment: true,
    mainSchemes: {
      'rrs-079': { eachVillainPhase: 'placez 1 jeton Retard sur la manigance (J)' } // Personne ne Passe
    },
    villainStages: {
      'rrs-077': { revealCardId: 'rrs-092', dealIfAlreadyInPlay: true } // L'Homme Absorbant (II) : Pouvoir Super Absorbant
    }
  },
  taskmaster: {
    automated: [
      'Mise en place : les alliés Captifs en deck, face cachée et mélangés, à côté de la défausse Rencontre (deck Alliés captifs) ; Patrouille d\'Hydra en jeu (le set Patrouille d\'Hydra est toujours utilisé).',
      'Capturé par Hydra : un allié Captif du deck Alliés captifs, tiré au hasard, dessous, face cachée.',
      'Taskmaster (II) et (III) révélés : une carte Rencontre pour vous, face cachée devant votre identité.'
    ],
    byHand: [
      'Après chaque passage sous forme de héros : défaussez la carte du dessus du paquet Rencontre et subissez autant de dégâts que ses icônes de boost.',
      'Stade 1B : 1 menace ou 1 dégât par phase du méchant (le journal le rappelle).'
    ],
    extraSets: ['hydra_patrol'],
    setupSteps: [{ cardId: 'rrs-154' }], // Patrouille d'Hydra
    mainSchemes: {
      'rrs-096': { eachVillainPhase: 'placez 1 menace sur la manigance ou subissez 1 dégât' } // Traquer les Héros
    },
    villainStages: {
      'rrs-094': { dealEncounterCards: 1 }, // Taskmaster (II)
      'rrs-095': { dealEncounterCards: 1 } // Taskmaster (III)
    }
  },
  zola: {
    automated: [
      'Mise en place : Prison d\'Hydra révélée, votre propre allié dessous, face cachée (sa menace augmente de son coût) ; un Bio-Serviteur Ultime en jeu, engagé avec vous.',
      'Zola (II) révélé : la manigance annexe Cobayes est cherchée dans le paquet Rencontre et sa défausse, et révélée.',
      'Campagne, à la victoire : les sbires engagés avec vous sont notés ; Prison d\'Hydra encore en jeu, ses alliés prisonniers quittent votre paquet pour la suite de la campagne ; sinon, votre amélioration Basique passe sur sa face Avancée.'
    ],
    byHand: [
      'Stades 1B et 2B : 1 jeton Test par phase du méchant, un sbire à 3 jetons ; stade 2A et Zola (III) révélés : un sbire au choix (le journal les rappelle).'
    ],
    setupSteps: [{ cardId: 'rrs-122', allyUnder: true }, { cardId: 'rrs-114' }], // Prison d'Hydra, Bio-Serviteur Ultime
    mainSchemes: {
      'rrs-112': { eachVillainPhase: PLACE_TEST_COUNTER }, // L'Île du Dr Zola
      'rrs-113': { onRevealA: 'cherchez un sbire dans le paquet Rencontre ou sa défausse et révélez-le', eachVillainPhase: PLACE_TEST_COUNTER } // Le Savant Fou
    },
    villainStages: {
      'rrs-110': { revealCardId: 'rrs-123' }, // Zola (II) : Cobayes
      'rrs-111': { onRevealA: 'cherchez un sbire dans le paquet Rencontre ou sa défausse, révélez-le et mélangez le paquet Rencontre' } // Zola (III)
    }
  },
  red_skull: {
    automated: [
      'Mise en place : La Maison Rouge en jeu ; les autres manigances annexes du set Crâne Rouge forment le deck Manigance Annexe, mélangé (pile Annexes) ; Le Dormeur mis de côté, hors jeu.',
      'Crâne Rouge (II) et (III) révélés : une carte Rencontre pour vous, face cachée devant votre identité.',
      'Campagne, mise en place : autant de menace sur la manigance principale que de jetons Retard notés après L\'Homme Absorbant ; en expert, une carte Rencontre pour vous, face cachée, par sbire noté à la fin de Zola.'
    ],
    byHand: [
      'Crâne Rouge gagne +1 ATQ par manigance annexe en jeu.',
      'Stades 1B, 2A et 2B : la manigance du dessus du deck Annexes (le journal le rappelle).'
    ],
    setupSteps: [{ cardId: 'rrs-139' }], // La Maison Rouge
    setAside: ['rrs-130'], // Le Dormeur
    scenarioDeck: { set: 'red_skull', type: 'side_scheme', name: 'Manigance Annexe', shortName: 'Annexes' },
    mainSchemes: {
      'rrs-128': { eachVillainPhase: REVEAL_SIDE_SCHEME }, // L'Avènement de Crâne Rouge
      'rrs-129': { onRevealA: REVEAL_SIDE_SCHEME, eachVillainPhase: REVEAL_SIDE_SCHEME } // Nouvel Ordre Mondial d'Hydra
    },
    villainStages: {
      'rrs-126': { dealEncounterCards: 1 }, // Crâne Rouge (II)
      'rrs-127': { dealEncounterCards: 1 } // Crâne Rouge (III)
    }
  },
  // Kang (I) d'abord ; tous les Kang (II), Kang (III) et les Empire de Kang mis de côté
  kang: {
    automated: [
      'Mise en place : Kang (I) en jeu, Tenace ; les Kang (II), Kang (III) et les quatre Empire de Kang mis de côté ; l\'obligation du héros retirée de la partie. En expert, les cartes Kang Expert à la place.',
      'Changements de stade à la fin de la phase : Kang (I) vaincu, stade 2 (Le Maître du Temps, pions Accélération), stade 3A tiré au hasard avec son Kang (II) et une carte Rencontre pour vous ; Kang (II) vaincu, stade 4 avec Kang (III) et les Empire de Kang gagnés.'
    ],
    byHand: [
      'Quand Kang vous attaque : 1 menace sur la manigance principale, ou +2 ATQ pour cette attaque.',
      'Stade 1B : une carte Rencontre pour vous ; stade 4B : votre sbire Némésis en jeu (le journal les rappelle).'
    ],
    expertSet: 'kang_expert',
    removesObligation: true,
    setAside: ['kng-23'], // Empire de Kang
    kang: { empireCardId: 'kng-23' },
    // les stades 2 à 4 sont mis en jeu par le moteur (villains.js, partie Kang) : seules leurs faces B sont rappelées
    mainSchemes: {
      'kng-07': { onRevealB: DEAL_YOURSELF }, // L'Arrivée de Kang
      'kng-13': { onRevealB: 'cherchez votre sbire Némésis (De côté, paquet ou défausse Rencontre), mettez-le en jeu engagé avec vous et mélangez le paquet Rencontre' } // La Colère de Kang
    }
  },
  // fan-made : le deck Piège attend à côté du paquet Rencontre ; ses cartes s'attribuent face cachée au joueur
  kraven: {
    automated: [
      'Mise en place : le deck Piège mélangé, à côté du paquet Rencontre (pile Pièges), avec sa propre défausse ; « attribuez-vous une carte PIÈGE » : clic droit sur la pile → Carte face cachée pour vous.',
      'Kraven le Chasseur (II) révélé : le Collier de Dents est cherché dans le paquet Rencontre et sa défausse, et attaché au méchant ; Kraven le Chasseur (III) révélé : une carte Piège pour vous, face cachée devant votre identité.',
      'Stade 2A révélé : la manigance annexe Le Sérum de Calypso est cherchée dans le paquet Rencontre puis sa défausse, et révélée avec sa menace de départ.'
    ],
    byHand: [
      'Quand un de vos personnages attaque Kraven le Chasseur : une carte Piège pour vous, puis révélez (F) chaque carte Piège attribuée, une fois par round.',
      'Stade 1B : 2 menaces quand vous passez sous forme de héros, 1 de moins quand vous repassez en alter ego ; stade 2B : 1 menace après chaque carte Piège révélée, une fois par round.'
    ],
    scenarioDeck: { set: 'kraven_traps', name: 'Piège', shortName: 'Pièges', dealsToPlayer: true, discard: true },
    schemeEffects: {
      'krv-05': { onRevealA: [{ revealCardId: 'krv-12' }] } // La Grande Chasse : Le Sérum de Calypso
    },
    villainStages: {
      'krv-02': { revealCardId: 'krv-11' }, // Kraven le Chasseur (II) : Collier de Dents
      'krv-03': { dealScenarioDeckCards: 1 } // Kraven le Chasseur (III)
    }
  },
  // fan-made : les sbires RAT reçoivent de la menace (carriesThreat, data.js) ; l'effet « Spécial » d'Encore Plus de
  // Rats, qui additionne leur menace et celle de la manigance principale, se joue à la main
  vermine: {
    automated: [
      'Mise en place : l\'environnement Encore Plus de Rats en jeu, et un sbire Rats Ordinaires engagé avec vous.',
      'Les sbires RAT (Rats Ordinaires, Rats Sauvages, Clone de Vermine) reçoivent de la menace : clic droit → Menace +1, ou la touche M.',
      'Stade 2A révélé : la manigance annexe Porteur de Peste est cherchée dans le paquet Rencontre puis sa défausse, et révélée avec sa menace de départ.'
    ],
    byHand: [
      'Rats Ordinaires et Rats Sauvages : leurs PV valent le nombre de sbires RAT engagés avec vous (3 au plus) ; défaussez-les quand ils sont vaincus.',
      'Après que Vermine s\'est activé contre vous : la carte du dessus du paquet Rencontre défaussée (les 2 du dessus pour Vermine II et III), et le sbire RAT défaussé mis en jeu, engagé avec vous (le premier pour Vermine II, chacun pour Vermine III, qui résout aussi le « Spécial » d\'Encore Plus de Rats).',
      `Encore Plus de Rats : la menace sur les sbires RAT ne peut pas être contrée ; « Spécial » : ${RATS_SPECIAL}.`,
      'Stades 1B et 2B : après l\'étape 1 de la phase du méchant, 1 menace sur chaque sbire RAT, puis le « Spécial » (le journal le rappelle).',
      'Porteur de Peste révélée : autant de menaces en plus que sur les sbires RAT en jeu (le journal le rappelle) ; Clonage de Vermine révélée : un Clone de Vermine engagé avec vous.'
    ],
    setupSteps: [{ cardId: 'vrm-06' }, { cardId: 'vrm-07' }], // Encore Plus de Rats, Rats Ordinaires
    mainSchemes: {
      'vrm-04': { eachVillainPhase: RATS_THREAT }, // Des Rats et Encore des Rats
      'vrm-05': { eachVillainPhase: RATS_THREAT } // Des Rats, des Rats et Encore des Rats
    },
    schemeEffects: {
      'vrm-05': { onRevealA: [{ revealCardId: 'vrm-21' }] } // Des Rats, des Rats et Encore des Rats : Porteur de Peste
    }
  },
  // fan-made : J. Jonah Jameson à protéger (ses jetons Blessure), la Queue du Scorpion qui prend des dégâts à la place
  // de Scorpion ; les attachements QUEUE, qui s'attachent à la Queue sur les cartes, s'attachent ici à Scorpion
  scorpion: {
    automated: [
      'Mise en place : le soutien J. Jonah Jameson en jeu sous votre contrôle, dans votre rangée, et la Queue du Scorpion attachée à Scorpion.',
      'La Queue du Scorpion reçoit des dégâts (boutons + et −, clic droit → Dégât +1, ou la touche G) : à 10, elle est mise de côté, hors jeu, les attachements QUEUE et Enserré en jeu sont défaussés, et Scorpion subit 8 dégâts.',
      'L\'Armure Caudale reçoit aussi des dégâts : à 8, elle est défaussée.',
      'Fin de la phase du méchant (bouton Phase du héros) : si la Queue du Scorpion n\'est pas attachée à Scorpion, elle est remise en jeu et attachée à lui.',
      'J. Jonah Jameson reçoit des jetons Blessure (boutons + et −, clic droit → Jeton +1, ou la touche J) : au 4e, les joueurs perdent la partie.',
      'Stade 1B achevé : 1 jeton Blessure sur J. Jonah Jameson, puis le stade 2 ; stade 2B censé être achevé : 1 jeton Blessure à la place, et sa menace revient à 0.',
      'Scorpion (III) révélé : le Laser Caudal est cherché dans le paquet Rencontre et sa défausse, et attaché à Scorpion.'
    ],
    byHand: [
      'Quand Scorpion est censé subir des dégâts, vous pouvez les placer sur la Queue du Scorpion à la place (sur l\'Armure Caudale, si elle est en jeu).',
      'J. Jonah Jameson : quand un personnage ami est censé subir des dégâts, placez 1 jeton Blessure sur lui pour les prévenir.',
      'Armure Caudale, Dard Affûté, Laser Caudal et Enserré révélés : déplacez 5 dégâts de la Queue du Scorpion vers Scorpion ; ils ne s\'attachent que si la Queue est attachée à Scorpion (sinon Renfort). Les attachements QUEUE se posent sur Scorpion.',
      'Queue du Scorpion : après que Scorpion a attaqué et blessé un personnage, sonnez-le (s\'il est déjà sonné, 1 dégât).'
    ],
    setupSteps: [{ cardId: 'scp-06' }, { cardId: 'scp-07', attachToVillain: true }], // J. Jonah Jameson, Queue du Scorpion
    damageCards: {
      'scp-07': { limit: 10, setAside: true, discards: ['scp-08', 'scp-09', 'scp-10', 'scp-11'], villainDamage: 8 }, // Queue du Scorpion
      'scp-08': { limit: 8 } // Armure Caudale
    },
    returnsToVillain: 'scp-07',
    woundCard: { cardId: 'scp-06', limit: 4, tokenName: 'Blessure', defeat: 'Scorpion a eu sa vengeance : J. Jonah Jameson ne s\'en relèvera pas.', stamp: 'Blessé' },
    schemeWounds: {
      'scp-04': { wounds: 1 }, // Soif de Vengeance
      'scp-05': { wounds: 1, instead: true } // Traque Vengeresse
    },
    villainStages: {
      'scp-03': { revealCardId: 'scp-10' } // Scorpion (III) : Laser Caudal
    }
  },
  // fan-made : le méchant a deux faces, Curtis Connors (face A, qui commence la partie) et le Lézard (face B), à retourner
  // à la main (F) ; les jetons Honte de la Rage Reptilienne se posent à la main
  lezard: {
    automated: [
      'Mise en place : l\'environnement Rage Reptilienne en jeu ; le méchant commence sur sa face Curtis Connors.',
      'La Rage Reptilienne reçoit les jetons Honte (boutons + et −, clic droit → Jeton +1, ou la touche J).',
      'Stade 2A révélé : un exemplaire de la manigance annexe Recherches sur les Reptiles est cherché dans le paquet Rencontre puis sa défausse, et révélé avec sa menace de départ.',
      'Set modulaire Esclaves du Lézard : Réveillez le Lézard en Vous entre en jeu avec 1 menace de plus ; tant qu\'elle est en jeu, au début de chaque phase du méchant, un Esclave du Lézard est cherché dans le paquet Rencontre puis sa défausse et mis en jeu, engagé avec vous.'
    ],
    byHand: [
      'Curtis Connors ne peut pas subir de dégâts. Quand il est censé attaquer, il place 1 jeton Honte sur la Rage Reptilienne à la place (2 au stade III) ; à 3 jetons, il manigance. Après avoir manigancé, Curtis Connors comme le Lézard se retournent (F).',
      'Le Lézard gagne +1 ATQ par jeton Honte (3 au plus), et Déferlement tant qu\'il en reste un ; après son attaque, retirez 2 jetons Honte (stade I), 1 (stade II) ou aucun (stade III).',
      'Fin de chaque phase du méchant, avec le Lézard en jeu : défaussez les cartes du dessus du paquet Rencontre (1 aux stades I et II, 2 au stade III) ; au stade I, révélez chaque attachement REPTILE ainsi défaussé ; aux stades II et III, révélez l\'attachement REPTILE le plus proche du dessus de la défausse Rencontre.',
      'Attachements REPTILE révélés : Curtis Connors manigance avec +1 MNG, puis ils s\'attachent au Lézard ; leurs Actions de héros les placent sous la pile de défausse Rencontre. L\'Étreinte du Boa s\'attache à votre identité et se défausse à la fin de la phase des joueurs.',
      'Stade 1B achevé et stade 3A révélé : des jetons Honte sur la Rage Reptilienne jusqu\'à 3, et Curtis Connors retourné si le Lézard n\'est pas en jeu (le journal les rappelle).',
      'Stade 2B : sa menace de départ et son accélération valent X, le nombre de cartes REPTILE en jeu (le Lézard compris). Stade 3B : le Lézard ne peut plus être retourné, et les menaces ne peuvent pas être retirées de la manigance.',
      'Recherches sur les Reptiles révélée : 1 menace de plus par carte REPTILE en jeu. L\'Iguane gagne +1 MNG et +1 ATQ par carte REPTILE en jeu (+4 au plus) ; le Caméléon a la MNG et l\'ATQ du méchant.',
      'Esclave du Lézard : quand il est censé manigancer, il attaque à la place, et quand il est censé attaquer, il manigance à la place.'
    ],
    setupSteps: [{ cardId: 'lez-07' }], // Rage Reptilienne
    mainSchemes: {
      'lez-05': { // Le Cerveau Reptilien Prend le Dessus
        onRevealA: 'le stade 1B achevé, placez des jetons Honte sur la Rage Reptilienne jusqu\'à ce qu\'elle en ait 3 et, si le Lézard n\'est pas en jeu, retournez Curtis Connors (F)',
        onRevealB: 'placez X menaces sur cette manigance, X étant le nombre de cartes REPTILE en jeu (le Lézard compris) ; son accélération vaut aussi X'
      },
      'lez-06': { // Plus Rien d'Humain
        onRevealA: 'si le Lézard n\'est pas en jeu, retournez Curtis Connors (F), puis placez des jetons Honte sur la Rage Reptilienne jusqu\'à ce qu\'elle en ait 3',
        onRevealB: 'le Lézard ne peut plus être retourné, et les menaces ne peuvent pas être retirées de cette manigance'
      }
    },
    schemeEffects: {
      'lez-05': { onRevealA: [{ revealCardId: 'lez-25' }] } // Le Cerveau Reptilien Prend le Dessus : Recherches sur les Reptiles
    }
  },
  // fan-made : le trait AÉRIEN, que gagnent et perdent le Vautour, les identités et les alliés, se suit à la main ; les
  // attachements se glissent sur le Vautour, l'obligation Emporté dans les Airs sur l'identité (attachments.json)
  vautour: {
    automated: [
      'Mise en place : l\'environnement Wingsuits du S.H.I.E.L.D. en jeu.',
      'Enlèvement Aérien : au début de chaque phase du méchant, 3 menaces sur la manigance principale, puis la carte est défaussée ; déjouée, le journal rappelle que le Vautour perd le trait AÉRIEN jusqu\'à la fin du tour du joueur actif.',
      'Set modulaire Vautour Rouge : la manigance annexe Le Vautour Rouge, révélée, met en jeu le Vautour (James Natale), cherché dans le paquet Rencontre puis sa défausse, engagé avec vous.'
    ],
    byHand: [
      'Tant que le Vautour a le trait AÉRIEN, l\'attaquant ou l\'attaque doit avoir le trait AÉRIEN, ou l\'attaque doit être À Distance, pour l\'attaquer. Wingsuits du S.H.I.E.L.D. (Action de héros, 1 ressource de n\'importe quel type) : votre héros et vos alliés gagnent le trait AÉRIEN jusqu\'à la fin du round.',
      'Chaos Aérien (1B) : après qu\'un personnage sans le trait AÉRIEN a contré la manigance principale, 1 dégât à ce personnage ou 1 menace sur elle. Elle n\'a qu\'un stade : achevée, la partie est perdue.',
      'Le Vautour (II et III) : +1 ATQ contre un personnage qui a moins de la moitié de ses PV. Harnais Ailé : +1 ATQ contre un personnage AÉRIEN ; Serres de Métal : Riposte 1, et ses attaques gagnent Perçant ; Plumes Projectiles : quand le Vautour vous attaque, défaussées, et 2 dégâts indirects (3 si vous êtes AÉRIEN).',
      'Emporté dans les Airs (sur votre identité) : vous avez le trait AÉRIEN et ne pouvez pas passer sous forme d\'alter ego ; après que vous avez attaqué le Vautour, 2 dégâts ou une ressource physique, puis défaussez-la.',
      'Un Festin pour Vautours révélée : 1 menace de plus par personnage qui a moins de la moitié de ses PV.',
      'Le Tatou, Lapin Blanc et le Gibbon, Abattu en Plein Vol, Coup en Piqué et Assaut Vorace : leurs effets se jouent à la main.',
      'Vautour Rouge : le Vautour (James Natale) a Coup Rapide (il vous attaque quand il s\'engage avec vous) et Vilenie ; Jet d\'Acide et Embuscade Vorace se jouent à la main (pour l\'Embuscade, s\'il est dans la défausse Rencontre, glissez-le sous le méchant).'
    ],
    setupSteps: [{ cardId: 'vtr-05' }], // Wingsuits du S.H.I.E.L.D.
    schemeEffects: {
      'vtr-15': { // Enlèvement Aérien
        eachVillainPhase: [{ mainSchemeThreat: 3, discardSelf: true }],
        onDefeatA: [{ note: 'le Vautour perd le trait AÉRIEN jusqu\'à la fin du tour du joueur actif' }]
      }
    }
  },
  // The Hood : 7 sets modulaires de côté, mélangés un à un dans le paquet Rencontre au fil de la partie ; sa « Tricherie »
  // vous attribue les cartes Rencontre qui ne sont pas de son set (engine/theHood.js)
  the_hood: {
    automated: [
      'Mise en place : les 7 sets modulaires choisis sont mis de côté (pile De côté) ; un, tiré au hasard, est mélangé dans le paquet Rencontre.',
      'Tricherie (clic droit sur The Hood → Tricherie) : la carte du dessus du paquet Rencontre est défaussée (les 2 du dessus pour The Hood II et III) ; si elle n\'est pas du set The Hood, elle vous est attribuée face cachée (II : la première qui n\'en est pas ; III : chacune).',
      'Faits par la table : stade 1B retourné, Tricherie ; stade 2A révélé, un set de côté mélangé et 1 pion Accélération ; stade 2B retourné, Tricherie puis 2 menaces si aucune carte ne vous a été attribuée ; stade 3A révélé, un set, 1 pion Accélération et Tricherie ; stade 3B et Ambition Démesurée en jeu, Tricherie au début de chaque phase du méchant ; The Hood II et III révélés, un set de côté mélangé.',
      'Un environnement SITUATION (Rues Malfamées) qui entre en jeu défausse les autres environnements SITUATION.'
    ],
    byHand: [
      'Établir sa Supériorité : après que The Hood s\'est activé contre vous, Tricherie (clic droit sur The Hood).',
      'Opération de Recrutement révélée : un set de côté mélangé (clic droit sur The Hood → Mélanger un set de côté), puis Tricherie, et la carte est retirée de la partie (le journal le rappelle). Les boosts ★ et les autres cartes qui demandent la Tricherie, de même.'
    ],
    asideModulars: true,
    foulPlay: { exceptSet: 'the_hood', stages: { I: { discard: 1, deal: 'each' }, II: { discard: 2, deal: 'first' }, III: { discard: 2, deal: 'each' } } },
    schemeEffects: {
      'hod-04': { onRevealB: ['foulPlay'] }, // Se Faire des Relations
      'hod-05': { onRevealA: ['shuffleAsideModular', 'accelerationToken'], onRevealB: ['foulPlayOrThreat'] }, // Promesse de Prospérité
      'hod-06': { onRevealA: ['shuffleAsideModular', 'accelerationToken', 'foulPlay'], eachVillainPhase: ['foulPlay'] }, // État Criminel
      'hod-11': { eachVillainPhase: ['foulPlay'] } // Ambition Démesurée
    },
    villainStages: {
      'hod-02': { shuffleAsideModular: true }, // The Hood (II)
      'hod-03': { shuffleAsideModular: true } // The Hood (III)
    }
  },
  // L'Ère d'Apocalypse (engine/ageOfApocalypse.js)
  unus: {
    automated: [
      'Mise en place : la Réserve de Gènes (set Infinis, « Mise en place ») est révélée avec ses 4 menaces ; en expert, une carte Rencontre vous est attribuée face cachée.',
      'Stade 1B : 1 menace sur la Réserve de Gènes au début de chaque phase du méchant.'
    ],
    byHand: [
      'Unus gagne des mots-clés selon la menace sur la Réserve de Gènes (3, 6 et 9 menaces : voir sa carte).',
      'Réserve de Gènes : 3 menaces quand un allié est vaincu autrement que par des dégâts consécutifs.'
    ],
    extraSets: ['infinites'],
    dealAtSetup: { expert: 1 },
    schemeEffects: {
      'aoa-062': { eachVillainPhase: ['genePoolThreat'] } // Traquer les Traîtres Génétiques
    }
  },
  four_horsemen: {
    automated: [
      'Mise en place : les quatre Cavaliers (version A, B en expert) révélés dans un ordre tiré au hasard, de gauche à droite, jeton Actif sur celui de gauche ; une de leurs manigances annexes révélée au hasard. Un seul paquet Rencontre, avec obligation et Némésis.',
      'Le compteur du méchant suit le méchant actif (ses dégâts restent sur sa carte). Un Cavalier à 0 PV reste en jeu tant qu\'un autre a des PV ; le dernier à tomber à 0 PV donne la victoire.'
    ],
    byHand: [
      'Seul le méchant actif s\'active ; « le méchant » des cartes Rencontre est le méchant actif. Après chacune de ses activations (stade 1B), passez le jeton Actif au suivant : clic droit sur lui → Jeton Actif au suivant (le journal le rappelle).',
      'Les réponses forcées des Cavaliers ne s\'appliquent que s\'ils ont au moins 1 PV.'
    ],
    horsemen: ['war', 'famine', 'pestilence', 'death'],
    crewName: 'Les Quatre Cavaliers',
    setupSteps: [{ type: 'side_scheme', set: 'four_horsemen' }],
    mainSchemes: {
      'aoa-085': { eachVillainPhase: 'après chaque activation du méchant actif, passez le jeton Actif au méchant suivant, à sa droite (clic droit sur le méchant actif → Jeton Actif au suivant)' } // Les Cavaliers d'Apocalypse
    }
  },
  apocalypse: {
    automated: [
      'Mise en place : Apocalypse II en jeu, III et IV de côté (III, puis IV en expert) ; les sbires PRÉLAT, Le Trône du Tyran et Devenu Digne de côté ; Cœur de l\'Empire révélé ; un sbire PRÉLAT révélé au hasard, engagé avec vous.',
      'Seuil de la manigance : X, les PV imprimés de l\'étape d\'Apocalypse en jeu. Achevée, toute sa menace est retirée et Apocalypse passe à l\'étape suivante ; achevée avec Apocalypse IV, défaite.',
      'Apocalypse à 0 PV sans Devenu Digne : ses attachements sont défaussés, il est soigné de tous ses dégâts et X menaces sont retirées de la manigance. Avec Devenu Digne : victoire.',
      'Un sbire PRÉLAT vaincu (Victoire 3) va dans la pile Victoire R., à côté de la défausse Rencontre.',
      'Cœur de l\'Empire déjouée : un sbire PRÉLAT révélé, elle se retourne (La Majestueuse Citadelle, 3 menaces) ; la Citadelle déjouée : un PRÉLAT, Le Trône du Tyran révélé ; le Trône déjoué : un PRÉLAT, Devenu Digne attaché à Apocalypse, soigné de 5 PV. Tant qu\'un PRÉLAT est en jeu, aucune menace n\'est retirée de ces manigances et Apocalypse Devenu Digne ne subit pas de dégâts.'
    ],
    byHand: ['Ce que les cartes Rencontre font à Apocalypse et aux sbires PRÉLAT.'],
    extraSets: ['prelates'],
    stagesUsed: { standard: ['II', 'III', 'IV'], expert: ['III', 'IV'] },
    setupSteps: [{ cardId: 'aoa-104' }], // Cœur de l'Empire
    // Le Trône du Tyran, Devenu Digne (sa face B), les sbires PRÉLAT
    setAside: ['aoa-105', 'aoa-105b', 'aoa-179', 'aoa-180', 'aoa-181', 'aoa-182', 'aoa-183'],
    setupEffects: ['revealRandomPrelate'],
    thresholdFromVillain: true,
    apocalypse: { worthyCardId: 'aoa-105b', throneCardId: 'aoa-105', lockedSchemes: ['aoa-104', 'aoa-105'] },
    schemeEffects: {
      'aoa-104': { onDefeatA: ['revealRandomPrelate', 'flipSideScheme'], onDefeatB: ['revealRandomPrelate', 'revealTyrantThrone', 'removeFromGame'] }, // Cœur de l'Empire / La Majestueuse Citadelle
      'aoa-105': { onDefeatA: ['revealRandomPrelate', 'becomeWorthy'] } // Le Trône du Tyran
    }
  },
  dark_beast: {
    automated: [
      'Mise en place : les sets Lune Bleue, Génosha et Terre Sauvage de côté ; en expert, Lunettes High-Tech attachées au Fauve Noir.',
      'Chaque étape du Fauve Noir révélée : un environnement de côté révélé au hasard, le reste de son set mélangé dans le paquet Rencontre (II et III : une carte Rencontre vous est aussi attribuée). Un environnement SITUATION défausse les autres.'
    ],
    byHand: ['Le « Spécial » de l\'environnement SITUATION, quand le Fauve Noir vous attaque ou qu\'une carte le demande.'],
    extraSets: ['blue_moon', 'genosha', 'savage_land'],
    asideSets: ['blue_moon', 'genosha', 'savage_land'],
    setupSteps: [{ cardId: 'aoa-122', attachToVillain: true, expertOnly: true }], // Lunettes High-Tech
    villainStages: {
      'aoa-118': { revealAsideEnvironment: true }, // Le Fauve Noir (I)
      'aoa-119': { revealAsideEnvironment: true, dealEncounterCards: 1 }, // Le Fauve Noir (II)
      'aoa-120': { revealAsideEnvironment: true, dealEncounterCards: 1 } // Le Fauve Noir (III)
    }
  },
  en_sabah_nur: {
    automated: [
      'Mise en place : Apocalypse sous sa forme Biomorphe (face A) ; une carte Rencontre vous est attribuée face cachée.',
      'Formes d\'Apocalypse : clic droit sur lui → Passer sous forme Biomorphe, Cyberpathe ou Géant (faces A, B et C) ; Géant, il est soigné ; Cyberpathe, de la menace sur chaque manigance.',
      'Stades 1B et 2B, à chaque phase du méchant : 1 jeton Pouvoir sur la manigance ; à 4, ils sont retirés et des cartes Rencontre défaussées jusqu\'à une carte SUPER-POUVOIR, révélée. Stade 2A révélé : de même.'
    ],
    byHand: [
      'Biomorphe : les dégâts indirects. Les cartes qui font changer Apocalypse de forme (le menu), et les jetons Pouvoir qu\'elles posent (Jeton +1 sur la manigance).'
    ],
    dealAtSetup: { standard: 1, expert: 1 },
    schemeEffects: {
      'aoa-147': { eachVillainPhase: ['powerToken'] }, // Pyramide d'En Sabah Nur
      'aoa-148': { onRevealA: ['discardUntilSuperPower'], eachVillainPhase: ['powerToken'] } // L'Avènement d'Apocalypse
    }
  }
}

/** Règles spéciales d'un scénario ; {} pour un identifiant inconnu. */
export const scenarioRules = scenarioId => SCENARIO_RULES[scenarioId] ?? {}

/** Les quatre Esclaves du Lézard (set modulaire fan-made Esclaves du Lézard) : une fiche par illustration. */
export const LIZARD_THRALL_IDS = ['esl-02', 'esl-03', 'esl-04', 'esl-05']

/**
 * Règles des sets modulaires, par identifiant de set (comme `setAside` d'un scénario) : `setAside`, les cartes du set
 * mises de côté à la mise en place (engine/setup.js). Dreadpool (paquet héros Deadpool) : seule Des Deadpools à Gogo
 * est mélangée dans le paquet Rencontre ; révélée, elle met en jeu le sbire Dreadpool et la manigance Semer la Terreur,
 * mélange le reste du set dans le paquet et se retire de la partie (SCHEME_EFFECTS, d'après son texte : « Reveal the
 * set-aside Dreadpool minion and Dreadful Deeds side scheme. Shuffle the rest of the set-aside Dreadpool encounter set
 * into the encounter deck. Remove this card from the game. »).
 */
export const MODULAR_SET_RULES = {
  dreadpool: { setAside: ['cdb-44038', 'cdb-44039', 'cdb-44040', 'cdb-44041', 'cdb-44042'] }
}
export const modularSetRules = setId => MODULAR_SET_RULES[setId] ?? {}

/**
 * Effets faits par la table pour les cartes de tous les scénarios, par identifiant de carte (voir schemeEffects), et
 * pour deux cartes de sets qui vont avec n'importe quel scénario : Poursuivi par le Passé (set Standard III), arrivé sur
 * sa face B, retourné à la main ou par son 4e jeton Poursuite (villains.js addTokens), amène votre Némésis
 * (engine/ageOfApocalypse.js) ; il reste sur sa face B, à retourner sur sa face A à la main, ce qui ne fait rien.
 * Réveillez le Lézard en Vous (set modulaire fan-made Esclaves du Lézard), au début de chaque phase du méchant, met en
 * jeu un Esclave du Lézard, cherché dans le paquet Rencontre puis sa défausse. Le Vautour Rouge (set modulaire fan-made
 * Vautour Rouge), révélée, met en jeu le Vautour (James Natale), cherché de même (theHood.js runRevealEffects).
 * Les sets des paquets héros : Des Deadpools à Gogo (set Dreadpool, MODULAR_SET_RULES) ; Tous Contre Tous (All Versus All,
 * set du paquet héros Hercules), déjouée, est mise de côté, et Hécate révélée ou Foules en Mouvement déjouée la retrouvent
 * (« Find the All Versus All side scheme and reveal it » : de côté, dans le paquet Rencontre ou dans sa défausse,
 * `fromSetAside`). Hécate vaincue, qui la retrouve aussi, reste à faire à la main.
 */
export const SCHEME_EFFECTS = Object.assign(
  {
    'aoa-075': { onRevealB: ['pursuedByThePast'] },
    'esl-01': { eachVillainPhase: [{ revealCardId: LIZARD_THRALL_IDS }] },
    'vro-02': { onRevealA: [{ revealCardId: 'vro-01' }] },
    'cdb-44037': { // Des Deadpools à Gogo : Dreadpool, Semer la Terreur, puis le reste du set
      onRevealA: [{ revealCardId: 'cdb-44038', fromSetAside: true }, { revealCardId: 'cdb-44039', fromSetAside: true },
        { shuffleSetAside: 'dreadpool' }, 'removeFromGame']
    },
    'cdb-59041': { onDefeatA: ['setAsideSelf'] }, // Tous Contre Tous
    'cdb-59042': { onRevealA: [{ revealCardId: 'cdb-59041', fromSetAside: true }] }, // Hécate
    'cdb-59045': { onDefeatA: [{ revealCardId: 'cdb-59041', fromSetAside: true }] } // Foules en Mouvement
  },
  ...Object.values(SCENARIO_RULES).map(rules => rules.schemeEffects ?? {})
)

/** Rappels des manigances principales de tous les scénarios, par identifiant de carte : {onRevealA, onRevealB, eachVillainPhase}. */
export const MAIN_SCHEME_NOTES = Object.assign({}, ...Object.values(SCENARIO_RULES).map(rules => rules.mainSchemes ?? {}))

/** Règles des étapes du méchant de tous les scénarios, par identifiant de carte (voir villainStages ci-dessus). */
export const VILLAIN_STAGE_RULES = Object.assign({}, ...Object.values(SCENARIO_RULES).map(rules => rules.villainStages ?? {}))

/** PV que donnent au méchant les manigances annexes de tous les scénarios, par identifiant de carte (voir villainHitPointsFromSchemes). */
export const VILLAIN_HIT_POINTS_FROM_SCHEMES = Object.assign({}, ...Object.values(SCENARIO_RULES).map(rules => rules.villainHitPointsFromSchemes ?? {}))

/** Les cartes qui reçoivent des dégâts sans être des personnages, de tous les scénarios, par identifiant de carte (voir damageCards). */
export const DAMAGE_CARD_RULES = Object.assign({}, ...Object.values(SCENARIO_RULES).map(rules => rules.damageCards ?? {}))

/* ---------------------------------------------------------------------------------------------------- */
/* Cartes Rencontre communes                                                                             */
/* ---------------------------------------------------------------------------------------------------- */

/**
 * L'Ombre du Passé (set Standard, et celle du set Standard II) : son menu propose « Mettre en jeu la Némésis » (moteur,
 * piles.js : putNemesisIntoPlay) ; révélée, le journal le rappelle.
 */
export const SHADOW_OF_THE_PAST_ID = '6d4aa932-4d9b-40d3-bf02-283bdfff9abf'
export const SHADOW_OF_THE_PAST_IDS = [SHADOW_OF_THE_PAST_ID, 'hod-53']
export const isShadowOfThePast = definitionId => SHADOW_OF_THE_PAST_IDS.includes(definitionId)
