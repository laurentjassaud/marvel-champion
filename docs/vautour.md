# Le Vautour — traduction du scénario fan-made

Traduction française des 24 cartes du set « Vulture » (fan-made, Marvel Champions Custom Project, cycle 2, par Nugget). Les cartes françaises sont faites dans le même style que celles de Vermine, de Scorpion et du Lézard (`docs/vermine.md`, `docs/scorpion.md`, `docs/lezard.md`).

Les images françaises sont rendues par `python scripts/fan-made-cards.py vautour ../vautour/en ../vautour/fr`. Elles vont dans `vautour/fr/`, à côté du dépôt. Il y a une image par carte différente : 18 images pour 17 cartes, de `vtr-01.png` à `vtr-23.png`, plus la face B de la manigance principale (`vtr-04.b.png`). Les scans anglais font 1500 × 2150 px et ont la mise en page de ceux de Vermine.

Le vocabulaire suit la VF officielle (`docs/textes-des-cartes.json`) :

| Anglais | Français |
|---|---|
| Villain / Main Scheme / Side Scheme / Environment | Méchant / Manigance principale / Manigance annexe / Environnement |
| Minion / Attachment / Treachery / Obligation | Sbire / Attachement / Traîtrise / Obligation |
| SCH / ATK / Hit Points | MNG / ATQ / Points de vie |
| When Revealed (Alter-Ego) / (Hero) | Une fois révélée (alter ego) / (héros) |
| When Defeated (manigance annexe) | Une fois déjouée |
| Forced Response / Forced Interrupt / Hero Action / Hero Response / Boost | Réponse forcée / Interruption forcée / Action de héros / Réponse de héros / Boost |
| surge / guard / retaliate 1 | Renfort / Garde / Riposte 1 |
| piercing / ranged | Perçant / À Distance |
| Aerial / Criminal / Elite / Mutate / Mutant (traits) | Aérien / Criminel / Élite / Altéré / Mutant |
| Armor / Tech / Weapon (traits) | Armure / Tech / Arme |
| gains the AERIAL trait until the end of the round | gagne le trait AÉRIEN jusqu'à la fin du round |
| until the end of the active player's turn | jusqu'à la fin du tour du joueur actif |
| As an additional cost to attack … | comme coût supplémentaire pour attaquer … |
| a character with less than half of their maximum hit points remaining | un personnage dont les points de vie restants sont inférieurs à la moitié de ses points de vie maximum |
| would take any amount of damage, prevent 1 of that damage | est censé subir n'importe quelle quantité de dégâts, prévenez 1 de ces dégâts |
| spend a resource of any type | dépensez 1 ressource de n'importe quel type |
| take 2 indirect damage | subissez 2 dégâts indirects |
| You cannot change to alter-ego form. | Vous ne pouvez pas passer sous forme d'alter ego. |
| the activating character … gets an additional boost card | l'ennemi actif … donnez-lui 1 carte de boost supplémentaire |
| exhaust your hero / stun your identity | inclinez votre héros / sonnez votre identité |

Les traits s'écrivent en capitales, en gras (**AÉRIEN**), comme **RAT** sur les cartes de Vermine. Dans les textes ci-dessous, « [énergie] » et « [physique] » marquent les icônes de ressource.

## Noms des cartes

| N° | Anglais | Français | Type | Exemplaires |
|---|---|---|---|---|
| 1 | Vulture (I) | Le Vautour (I) | Méchant | 1 |
| 2 | Vulture (II) | Le Vautour (II) | Méchant | 1 |
| 3 | Vulture (III) | Le Vautour (III) | Méchant | 1 |
| 4 | Aerial Mayhem (1A / 1B) | Chaos Aérien | Manigance principale | 1 |
| 5 | S.H.I.E.L.D. Wingsuits | Wingsuits du S.H.I.E.L.D. | Environnement | 1 |
| 6 | Armadillo | Le Tatou | Sbire | 1 |
| 7 | White Rabbit | Lapin Blanc | Sbire | 1 |
| 8 | Gibbon | Le Gibbon | Sbire | 1 |
| 9 | Wing Harness | Harnais Ailé | Attachement | 1 |
| 10 | Metal Talons | Serres de Métal | Attachement | 1 |
| 11-12 | Projectil Feathers | Plumes Projectiles | Attachement | 2 |
| 13-14 | Forcefully Elevated | Emporté dans les Airs | Obligation | 2 |
| 15-16 | Aerial Kidnapping | Enlèvement Aérien | Manigance annexe | 2 |
| 17 | A Feast For Vultures | Un Festin pour Vautours | Manigance annexe | 1 |
| 18-20 | Knocked Out of the Sky | Abattu en Plein Vol | Traîtrise | 3 |
| 21-22 | Sweeping Swoop | Coup en Piqué | Traîtrise | 2 |
| 23-24 | Ravenous Onslaught | Assaut Vorace | Traîtrise | 2 |

Le méchant, le Tatou, Lapin Blanc et le Gibbon sont uniques (✦). Set modulaire conseillé : *Red Vulture*, traduit « Vautour Rouge ».

## Méchants

### Le Vautour (I) — LE VAUTOUR (1/24)

- Méchant, stade I — MNG 2, ATQ 2
- Pied : LE VAUTOUR (1/24) / POINTS DE VIE 13 par joueur
- Traits : **AÉRIEN. CRIMINEL.**

Tant que le Vautour a le trait **AÉRIEN**, comme coût supplémentaire pour attaquer le Vautour, l'attaquant ou l'attaque doit avoir le trait **AÉRIEN**, ou l'attaque doit avoir le mot-clé À Distance.

*« Les vautours se repaissent des faibles. »*

### Le Vautour (II) — LE VAUTOUR (2/24)

- Méchant, stade II — MNG 2, ATQ 2★
- Pied : LE VAUTOUR (2/24) / POINTS DE VIE 16 par joueur
- Traits : **AÉRIEN. CRIMINEL.**

Tant que le Vautour a le trait **AÉRIEN**, comme coût supplémentaire pour attaquer le Vautour, l'attaquant ou l'attaque doit avoir le trait **AÉRIEN**, ou l'attaque doit avoir le mot-clé À Distance.

★ **Interruption forcée** : quand le Vautour attaque un personnage dont les points de vie restants sont inférieurs à la moitié de ses points de vie maximum, il gagne +1 ATQ pour cette attaque.

### Le Vautour (III) — LE VAUTOUR (3/24)

- Méchant, stade III — MNG 3, ATQ 2★
- Pied : LE VAUTOUR (3/24) / POINTS DE VIE 19 par joueur
- Traits : **AÉRIEN. CRIMINEL.**

Tant que le Vautour a le trait **AÉRIEN**, comme coût supplémentaire pour attaquer le Vautour, l'attaquant ou l'attaque doit avoir le trait **AÉRIEN**, ou l'attaque doit avoir le mot-clé À Distance.

★ **Interruption forcée** : quand le Vautour attaque un personnage dont les points de vie restants sont inférieurs à la moitié de ses points de vie maximum, il gagne +1 ATQ pour cette attaque.

## Manigance principale

### Chaos Aérien — 1A — LE VAUTOUR (4/24)

**Contenu** : le Vautour (I) et le Vautour (II). *(Le Vautour (II) et le Vautour (III) à la place en mode expert.)* Les sets de rencontre Vautour et Standard. Un set de rencontre modulaire *(recommandé : Vautour Rouge).*

**Mise en place** : cherchez l'environnement Wingsuits du S.H.I.E.L.D. dans le deck Rencontre et la pile de défausse Rencontre, et mettez-le en jeu. Avancez au stade 1B.

### Chaos Aérien — 1B — LE VAUTOUR (4/24)

- Seuil de menace : 11 par joueur
- Accélération : +1 par joueur
- Menace de départ : 3 par joueur

*Le Vautour vole au-dessus de la ville et agresse les gens sans raison apparente. Attrapez-le avant que les victimes ne soient trop nombreuses.*

**Réponse forcée** : après qu'un personnage sans le trait **AÉRIEN** que vous contrôlez a contré et retiré de la menace de cette manigance, choisissez : soit vous infligez 1 dégât à ce personnage, soit vous placez 1 menace sur cette manigance.

**Si cette manigance est achevée, les joueurs perdent la partie.**

## Environnement

### Wingsuits du S.H.I.E.L.D. — LE VAUTOUR (5/24)

- Environnement — aucune icône de boost

**Action de héros** : dépensez 1 ressource de n'importe quel type → votre héros et chaque allié que vous contrôlez gagnent le trait **AÉRIEN** jusqu'à la fin du round.

*« Votre adversaire refuse de redescendre du ciel. Avec ça, vous aurez une chance de l'attaquer. » – Agent du S.H.I.E.L.D.*

## Sbires

### ✦ Le Tatou — LE VAUTOUR (6/24)

- Sbire — MNG 1, ATQ 3★, 7 points de vie — boost ★ et 1 icône de boost
- Traits : **CRIMINEL. ÉLITE. ALTÉRÉ.**

★ **Réponse forcée** : après que le Tatou a attaqué et blessé un personnage, ce personnage gagne le trait **AÉRIEN** jusqu'à la fin du round.

★ **Boost** : si cette attaque vous inflige des dégâts, vous gagnez le trait **AÉRIEN** jusqu'à la fin du round.

### ✦ Lapin Blanc — LE VAUTOUR (7/24)

- Sbire — MNG 1, ATQ 1★, 4 points de vie — boost ★
- Trait : **CRIMINEL.**

★ **Réponse forcée** : après que Lapin Blanc vous a attaqué et blessé, si vous n'avez pas le trait **AÉRIEN**, défaussez 1 carte prise au hasard dans votre main.

★ **Boost** : si cette attaque vous inflige des dégâts, défaussez 1 carte de votre main.

*« Mon chou, cette tenue me grossit, tu trouves ? »*

### ✦ Le Gibbon — LE VAUTOUR (8/24)

- Sbire — MNG 1, ATQ 2, 4 points de vie — 2 icônes de boost
- Traits : **CRIMINEL. MUTANT.**

Garde.

**Interruption forcée** : quand le Gibbon est censé subir n'importe quelle quantité de dégâts, prévenez 1 de ces dégâts.

*« Je ne supporte pas qu'on se moque de moi ! »*

## Attachements

Les trois attachements s'attachent au Vautour.

### Harnais Ailé — LE VAUTOUR (9/24)

- Attachement — MNG +1, ATQ ★, 2 icônes de boost
- Traits : **ARMURE. TECH.**

Attachez cette carte au Vautour.

★ **Interruption forcée** : quand le Vautour attaque un personnage qui a le trait **AÉRIEN**, il gagne +1 ATQ pour cette attaque.

**Action de héros** : inclinez votre héros et défaussez 2 cartes de votre main → défaussez le Harnais Ailé. Le Vautour perd le trait **AÉRIEN** jusqu'à la fin du tour du joueur actif.

### Serres de Métal — LE VAUTOUR (10/24)

- Attachement — ATQ ★, 2 icônes de boost
- Trait : **ARME.**

Attachez cette carte au Vautour.

Le Vautour gagne Riposte 1.

★ **Interruption forcée** : quand le Vautour attaque, l'attaque gagne Perçant.

**Réponse de héros** : après que vous avez attaqué le Vautour, défaussez 1 carte de votre main → défaussez les Serres de Métal.

*« Ne te débats pas. Ce sera bientôt fini. » – Le Vautour*

### Plumes Projectiles — LE VAUTOUR (11/24 et 12/24), 2 exemplaires

- Attachement — 1 icône de boost
- Trait : **ARME.**

Attachez cette carte au Vautour.

**Interruption forcée** : quand le Vautour vous attaque, défaussez les Plumes Projectiles et subissez 2 dégâts indirects (3 dégâts indirects à la place si vous avez le trait **AÉRIEN**).

**Action de héros** : dépensez les ressources [énergie] [énergie] → défaussez les Plumes Projectiles. Le Vautour perd le trait **AÉRIEN** jusqu'à la fin du tour du joueur actif.

## Obligation

### Emporté dans les Airs — LE VAUTOUR (13/24 et 14/24), 2 exemplaires

- Obligation — aucune icône de boost

Vous gagnez le trait **AÉRIEN**. Vous ne pouvez pas passer sous forme d'alter ego.

**Réponse forcée** : après que vous avez attaqué le Vautour, choisissez : soit vous subissez 2 dégâts, soit vous dépensez une ressource [physique]. Défaussez Emporté dans les Airs.

*« Tonton Vautour a deux mots à te dire ! » – Le Vautour*

## Manigances annexes

### Enlèvement Aérien — LE VAUTOUR (15/24 et 16/24), 2 exemplaires

- Manigance annexe — menace de départ 3
- 1 icône de boost

*Le Vautour a enlevé un civil et menace de le lâcher du haut du ciel.*

Renfort.

**Interruption forcée** : quand la phase du Méchant commence, placez 3 menaces sur la manigance principale et défaussez l'Enlèvement Aérien.

**Une fois déjouée** : le Vautour perd le trait **AÉRIEN** jusqu'à la fin du tour du joueur actif.

### Un Festin pour Vautours — LE VAUTOUR (17/24)

- Manigance annexe — menace de départ 3
- Icône d'accélération — 3 icônes de boost

*Le Vautour fait honneur à son nom en s'attaquant aux faibles et aux blessés.*

**Une fois révélée** : placez 1 menace supplémentaire sur cette carte pour chaque personnage dont les points de vie restants sont inférieurs à la moitié de ses points de vie maximum.

## Traîtrises

### Abattu en Plein Vol — LE VAUTOUR (18/24 à 20/24), 3 exemplaires

- Traîtrise — 1 icône de boost

Renfort.

**Une fois révélée** : si vous avez le trait **AÉRIEN**, vous perdez le trait **AÉRIEN** jusqu'à la fin du round. Si vous avez perdu le trait **AÉRIEN** par cet effet, subissez 2 dégâts.

*« Quand comprendras-tu ? L'air est mon élément ! » – Le Vautour*

### Coup en Piqué — LE VAUTOUR (21/24 et 22/24), 2 exemplaires

- Traîtrise — boost ★ et 1 icône de boost

**Une fois révélée** : sonnez votre identité et défaussez 1 carte de votre main. Si vous avez le trait **AÉRIEN**, cette carte gagne Renfort.

★ **Boost** : si l'ennemi actif a le trait **AÉRIEN**, donnez-lui 1 carte de boost supplémentaire pour cette activation.

### Assaut Vorace — LE VAUTOUR (23/24 et 24/24), 2 exemplaires

- Traîtrise — 1 icône de boost

**Une fois révélée (alter ego)** : le Vautour manigance. Si vos points de vie restants sont inférieurs à la moitié de vos points de vie maximum, cette carte gagne Renfort.

**Une fois révélée (héros)** : le Vautour vous attaque. Si vos points de vie restants sont inférieurs à la moitié de vos points de vie maximum, cette carte gagne Renfort.

## Remarques sur les cartes d'origine

- **Noms officiels** : le Vautour, le Tatou, Lapin Blanc (sans article, comme dans la VF officielle) et Coup en Piqué (« Sweeping Swoop », le nom de la traîtrise du Vautour de la boîte de base) reprennent la VF officielle. Les autres noms sont des propositions. Pour l'environnement, « Wingsuits du S.H.I.E.L.D. » est préféré à « Combinaisons Ailées du S.H.I.E.L.D. », trop long pour la barre du titre. « Forcefully Elevated » devient « Emporté dans les Airs ». Le set modulaire conseillé, « Red Vulture », est traduit « Vautour Rouge ».
- **Aérien** : « Aerial » est traduit **AÉRIEN**, comme dans la VF officielle ; « Mutate » devient **ALTÉRÉ**, comme sur les cartes de Vermine.
- **Une seule manigance principale** : le scénario n'a qu'un stade (1A / 1B), et la partie est perdue s'il est achevé.
- **L'obligation** fait partie du set du méchant : elle entre dans le deck Rencontre avec les autres cartes du set.
- **Plumes Projectiles** : le titre anglais porte une coquille, « Projectil » ; le texte de la carte écrit bien « Projectile Feathers ».
- **Chaos Aérien (1A)** : la carte écrit « Wing Suits » en deux mots ; l'environnement s'appelle « Wingsuits ».
- **Le Vautour** : « the attack must have ranged » est traduit « l'attaque doit avoir le mot-clé À Distance ».
- **Harnais Ailé** : « discard two card » est au singulier sur la carte anglaise ; la traduction met le pluriel.
- **Le Gibbon** : « take any amount damage » oublie le « of » ; le sens est clair.
- **Assaut Vorace (héros)** : la virgule est mal placée sur la carte anglaise (« remaining this card, gains surge »).
- **Lapin Blanc** : la citation anglaise n'a pas de guillemet fermant. La citation de l'environnement écrit « S.H.I.E.L.D Agent », sans le dernier point.
- **Coup en Piqué** : « the activating character » est traduit « l'ennemi actif », la formule de la VF officielle.
