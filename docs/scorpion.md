# Scorpion — traduction du scénario fan-made

Traduction française des 24 cartes du set « Scorpion » (fan-made, Marvel Champions Custom Project, cycle 2, par Nugget). Les cartes françaises sont faites dans le même style que celles de Vermine (`docs/vermine.md`).

Les images françaises sont rendues par `python scripts/fan-made-cards.py scorpion ../scorpion/en ../scorpion/fr`. Elles vont dans `scorpion/fr/`, à côté du dépôt, avec une image par carte différente : 21 faces, de `scp-01.png` à `scp-23.png`, plus `scp-04.b.png` et `scp-05.b.png`.

Le vocabulaire suit la VF officielle (`docs/textes-des-cartes.json`) :

| Anglais | Français |
|---|---|
| Villain / Main Scheme / Side Scheme | Méchant / Manigance principale / Manigance annexe |
| Minion / Attachment / Treachery / Support | Sbire / Attachement / Traîtrise / Soutien |
| SCH / ATK / Hit Points | MNG / ATQ / Points de vie |
| THW / ATK / DEF (sur Enserré) | CTR / ATQ / DÉF |
| When Revealed (Alter-Ego) / (Hero) | Une fois révélée (alter ego) / (héros) |
| When Completed | Une fois achevé |
| Forced Response / Interrupt / Forced Interrupt / Boost | Réponse forcée / Interruption / Interruption forcée / Boost |
| Permanent / Toughness / Surge | Permanent / Ténacité / Renfort |
| piercing / ranged / overkill | Perçant / À Distance / Déferlement |
| Criminal / Aerial / Mutate (traits) | Criminel / Aérien / Altéré |
| Tech / Weapon / Armor / Tail (traits) | Tech / Arme / Armure / Queue |
| Persona / Condition (traits) | Individu / Condition |
| stunned / confused | sonné / désorienté |
| stun your identity / exhaust your hero | sonnez votre identité / inclinez votre héros |
| would take any amount of damage | est censé subir n'importe quelle quantité de dégâts |
| prevent all of that damage | prévenez tous ces dégâts |
| set … aside, out of play | mettez de côté …, hors jeu |
| deal yourself this card as a facedown encounter card | attribuez-vous cette carte comme carte Rencontre face cachée |
| When the villain phase ends | quand la phase du Méchant se termine |
| under the first player's control | sous le contrôle du premier joueur |
| additional threat | menace(s) supplémentaire(s) |
| (Limit once per round.) | (Limite d'une fois par round.) |
| wound counter | jeton Blessure |

Les traits s'écrivent en capitales, en gras (**QUEUE**), comme **RAT** sur les cartes de Vermine. Dans les textes ci-dessous, « [par joueur] » marque l'icône par joueur, et « [physique] » l'icône de ressource physique.

## Noms des cartes

| N° | Anglais | Français | Type | Exemplaires |
|---|---|---|---|---|
| 1 | Scorpion (I) | Scorpion (I) | Méchant | 1 |
| 2 | Scorpion (II) | Scorpion (II) | Méchant | 1 |
| 3 | Scorpion (III) | Scorpion (III) | Méchant | 1 |
| 4 | Thirst for Revenge (1A / 1B) | Soif de Vengeance | Manigance principale | 1 |
| 5 | Vengeful Pursuit (2A / 2B) | Traque Vengeresse | Manigance principale | 1 |
| 6 | J. Jonah Jameson | J. Jonah Jameson | Soutien | 1 |
| 7 | Scorpion's Tail | Queue du Scorpion | Attachement | 1 |
| 8 | Tail Armor | Armure Caudale | Attachement | 1 |
| 9 | Honed Stinger | Dard Affûté | Attachement | 1 |
| 10 | Tail Laser | Laser Caudal | Attachement | 1 |
| 11-12 | Coiled Up | Enserré | Attachement | 2 |
| 13-14 | Human Fly | Mouche Humaine | Sbire | 2 |
| 15 | Grizzly | Grizzly | Sbire | 1 |
| 16 | Hippo | Hippo | Sbire | 1 |
| 17 | Luring Out Prey | Attirer la Proie | Manigance annexe | 1 |
| 18 | A Mess of Things | Un Immense Gâchis | Manigance annexe | 1 |
| 19-20 | Tail Enhancements | Modifications de la Queue | Traîtrise | 2 |
| 21-22 | Stinger Stab | Coup de Dard | Traîtrise | 2 |
| 23-24 | Restraining Pincers | Pinces Entravantes | Traîtrise | 2 |

Scorpion, J. Jonah Jameson, Grizzly et Hippo sont uniques (✦). Set modulaire conseillé : *Feral Instincts*, traduit « Instincts Sauvages » (`docs/instincts-sauvages.md`).

## Méchants

### Scorpion (I) — SCORPION (1/24)

- Méchant, stade I — MNG 1, ATQ 2
- Pied : SCORPION (1/24) / POINTS DE VIE 15 par joueur
- Trait : **CRIMINEL.**

★ **Interruption forcée** : quand la phase du Méchant se termine, si la Queue du Scorpion n'est pas attachée à Scorpion, mettez-la en jeu et attachez-la à Scorpion.

*« Je ne suis pas obligé de te faire mal. J'en ai envie. »*

### Scorpion (II) — SCORPION (2/24)

- Méchant, stade II — MNG 2, ATQ 2
- Pied : SCORPION (2/24) / POINTS DE VIE 16 par joueur
- Trait : **CRIMINEL.**

Scorpion ne peut pas être sonné.

★ **Interruption forcée** : quand la phase du Méchant se termine, si la Queue du Scorpion n'est pas attachée à Scorpion, mettez-la en jeu et attachez-la à Scorpion.

*« Maintenant, le Scorpion est obligé de te faire mal. »*

### Scorpion (III) — SCORPION (3/24)

- Méchant, stade III — MNG 2, ATQ 3
- Pied : SCORPION (3/24) / POINTS DE VIE 18 par joueur
- Trait : **CRIMINEL.**

Scorpion ne peut pas être sonné.

**Une fois révélée** : cherchez le Laser Caudal dans le deck Rencontre ou la pile de défausse Rencontre et révélez-le.

★ **Interruption forcée** : quand la phase du Méchant se termine, si la Queue du Scorpion n'est pas attachée à Scorpion, mettez-la en jeu et attachez-la à Scorpion.

## Manigances principales

### Soif de Vengeance — 1A — SCORPION (4/24)

**Contenu** : Scorpion (I) et Scorpion (II). *(Scorpion (II) et Scorpion (III) à la place en mode expert.)* Les sets de rencontre Scorpion et Standard. Un set de rencontre modulaire *(recommandé : Instincts Sauvages)*.

**Mise en place** : mettez en jeu le soutien J. Jonah Jameson sous le contrôle du premier joueur. Mettez en jeu la Queue du Scorpion et attachez-la à Scorpion. Avancez au stade 1B.

### Soif de Vengeance — 1B — SCORPION (4/24)

- Seuil de menace : 6 par joueur
- Accélération : +1 par joueur
- Menace de départ : 1 par joueur

*Scorpion veut se venger de J. Jonah Jameson, qui a fait de lui le monstre qu'il est aujourd'hui.*

**Une fois achevé** : placez 1 jeton Blessure sur le soutien J. Jonah Jameson.

### Traque Vengeresse — 2A — SCORPION (5/24)

*Scorpion a retrouvé la trace de JJJ et ne le lâchera pas tant qu'il ne l'aura pas éliminé.*

**Une fois révélée** : avancez au stade 2B.

### Traque Vengeresse — 2B — SCORPION (5/24)

- Seuil de menace : 3 par joueur
- Accélération : +1 par joueur
- Menace de départ : 0

*Protégez JJJ de toutes vos forces, même si vous ne le portez pas dans votre cœur !*

**Interruption forcée** : quand cette manigance est censée être achevée, placez 1 jeton Blessure sur le soutien J. Jonah Jameson à la place. Ensuite, retirez toutes les menaces de cette manigance et des améliorations et attachements qui y sont attachés.

## Soutien

### J. Jonah Jameson — SCORPION (6/24)

- Soutien unique
- Trait : **INDIVIDU.**

Permanent.

**Interruption** : quand un personnage ami est censé subir n'importe quelle quantité de dégâts, placez 1 jeton Blessure sur cette carte → prévenez tous ces dégâts.

**Interruption forcée** : quand il y a au moins 3 + 1 [par joueur] jetons Blessure sur cette carte, **les joueurs perdent la partie.**

## Attachements

### Queue du Scorpion — SCORPION (7/24)

- Attachement — ATQ +1★, aucune icône de boost
- Traits : **TECH. ARME.**

★ **Réponse forcée** : après que Scorpion a attaqué et blessé un personnage, sonnez ce personnage. S'il est déjà sonné, infligez-lui 1 dégât.

**Interruption** : quand Scorpion est censé subir n'importe quelle quantité de dégâts, ces dégâts peuvent être placés sur cette carte à la place. Ensuite, s'il y a au moins 10 [par joueur] dégâts sur cette carte, mettez de côté la Queue du Scorpion, hors jeu. Ensuite, Scorpion subit 8 [par joueur] dégâts.

### Armure Caudale — SCORPION (8/24)

- Attachement — 2 icônes de boost
- Traits : **ARMURE. QUEUE. TECH.**

Déplacez 5 dégâts de la Queue du Scorpion vers Scorpion. Attachez cette carte à la Queue du Scorpion. Si vous ne pouvez pas, cette carte gagne Renfort.

**Interruption forcée** : quand des dégâts sont censés être placés sur la Queue du Scorpion, placez-les sur cette carte à la place. S'il y a au moins 8 dégâts sur cette carte, défaussez l'Armure Caudale.

### Dard Affûté — SCORPION (9/24)

- Attachement — ★ et 1 icône de boost
- Traits : **QUEUE. TECH.**

Déplacez 5 dégâts de la Queue du Scorpion vers Scorpion. Attachez cette carte à la Queue du Scorpion. Si vous ne pouvez pas, cette carte gagne Renfort.

**Interruption forcée** : quand Scorpion attaque, il gagne +1 ATQ pour cette attaque et cette attaque gagne Perçant.

★ **Boost** : mélangez cette carte dans le deck Rencontre.

### Laser Caudal — SCORPION (10/24)

- Attachement — ★ et 1 icône de boost
- Traits : **QUEUE. TECH.**

Déplacez 5 dégâts de la Queue du Scorpion vers Scorpion. Attachez cette carte à la Queue du Scorpion. Si vous ne pouvez pas, cette carte gagne Renfort.

**Interruption forcée** : quand Scorpion attaque, cette attaque gagne À Distance et Déferlement.

★ **Boost** : mélangez cette carte dans le deck Rencontre.

### Enserré — SCORPION (11/24 et 12/24), 2 exemplaires

- Attachement — CTR −1, ATQ −1, DÉF −1, aucune icône de boost
- Trait : **CONDITION.**

Déplacez 5 dégâts de la Queue du Scorpion vers Scorpion. Si la Queue du Scorpion est attachée à Scorpion, attachez Enserré à votre identité. Si vous ne pouvez pas, cette carte gagne Renfort.

**Interruption forcée** : quand la Queue du Scorpion est mise de côté, défaussez Enserré.

*« Du travail d'amateur ! » – Scorpion*

## Sbires

### Mouche Humaine — SCORPION (13/24 et 14/24), 2 exemplaires

- Sbire — MNG 0, ATQ 2, PV 2
- Boost : ★ (aucune icône de boost)
- Traits : **AÉRIEN. ALTÉRÉ.**

**Interruption forcée** : quand la Mouche Humaine est censée subir n'importe quelle quantité de dégâts d'une attaque, prévenez tous ces dégâts. (Limite d'une fois par round.)

★ **Boost** : après la fin de cette activation, attribuez-vous cette carte comme carte Rencontre face cachée.

### Grizzly — SCORPION (15/24)

- Sbire unique — MNG 1, ATQ 3★, PV 6
- Boost : ★ et 1 icône de boost
- Traits : **CRIMINEL. ALTÉRÉ.**

★ **Interruption forcée** : quand Grizzly attaque, cette attaque gagne Perçant.

★ **Boost** : cette attaque gagne Perçant.

*« Qu'est-ce que t'as à me regarder ?! »*

### Hippo — SCORPION (16/24)

- Sbire unique — MNG 1, ATQ 3, PV 6
- Boost : ★ et 1 icône de boost
- Traits : **CRIMINEL. ALTÉRÉ.**

Ténacité.

★ **Boost** : cette attaque gagne Déferlement.

*« Pousse-toi de là ! »*

## Manigances annexes

### Attirer la Proie — SCORPION (17/24)

- Manigance annexe — menace de départ 2
- Icône de crise — 1 icône de boost

*Scorpion a provoqué un accident de voiture pour attirer votre attention et se rapprocher de J. Jonah Jameson.*

**Une fois révélée** : placez 1 [par joueur] menace supplémentaire sur cette carte.

### Un Immense Gâchis — SCORPION (18/24)

- Manigance annexe — menace de départ 2
- Icône d'accélération — 3 icônes de boost

*Scorpion sème autant de chaos que possible.*

**Une fois révélée** : placez 2 menaces supplémentaires sur cette carte pour chaque personnage ami sonné.

## Traîtrises

### Modifications de la Queue — SCORPION (19/24 et 20/24), 2 exemplaires

- Traîtrise — boost ★ (aucune icône de boost)

**Une fois révélée** : défaussez des cartes du deck Rencontre jusqu'à ce qu'un attachement **QUEUE** soit défaussé. Révélez cet attachement.

★ **Boost** : cette carte gagne +1 icône de boost pour chaque attachement **QUEUE** attaché à Scorpion.

*« Tu te crois bien plus malin que moi, hein ? » – Scorpion*

### Coup de Dard — SCORPION (21/24 et 22/24), 2 exemplaires

- Traîtrise — 1 icône de boost

**Une fois révélée (alter ego)** : Scorpion manigance. Si vous êtes sonné, Scorpion gagne +2 MNG pour cette activation.

**Une fois révélée (héros)** : Scorpion vous attaque. Après cette activation, si vous êtes sonné, vous êtes désorienté.

*« AHAHA ! » – Scorpion*

### Pinces Entravantes — SCORPION (23/24 et 24/24), 2 exemplaires

- Traîtrise — boost ★ (aucune icône de boost)

**Une fois révélée** : choisissez : soit vous dépensez les ressources [physique] [physique], soit vous sonnez votre identité. Si vous ne pouvez pas, cette carte gagne Renfort.

★ **Boost** : si cette activation vous inflige des dégâts, inclinez votre héros.

*« T'as peur ? » – Scorpion*

## Remarques sur les cartes d'origine

- **Soif de Vengeance (1A)** : la carte anglaise dit « Scorpion's Tail upgrade », alors que la Queue du Scorpion est un attachement. La traduction ne donne pas de type : « Mettez en jeu la Queue du Scorpion ».
- **Traque Vengeresse (2B)** : « remove all threat from this scheme and any upgrades and attachments » est ambigu. On l'a compris comme les améliorations et attachements de cette manigance, d'où « retirez toutes les menaces de cette manigance et des améliorations et attachements qui y sont attachés ».
- **Queue du Scorpion** : la capacité est une Interruption, pas une Interruption forcée. Le joueur peut donc choisir de placer les dégâts sur la Queue ou sur Scorpion, d'où « ces dégâts peuvent être placés sur cette carte à la place ».
- **Modifications de la Queue** : « Tail Enhancements » n'est pas traduit par « Améliorations », pour ne pas le confondre avec le type de carte Amélioration. « Reveal that card » vise l'attachement défaussé, d'où « Révélez cet attachement », comme « Révélez cette manigance annexe » dans la VF officielle.
- **Queue** : le trait « Tail » n'existe pas dans la VF officielle. Il est traduit « Queue ».
- **J. Jonah Jameson** : « wound counter » est traduit « jeton Blessure ». « Persona » est traduit « Individu », comme dans la VF officielle.
- Les citations « JJJ » des manigances 2A et 2B gardent le surnom de J. Jonah Jameson.
