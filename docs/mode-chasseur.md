# Mode Chasseur — traduction des environnements de campagne fan-made

Traduction française des 5 environnements « Campaign - Hunter Mode » (fan-made, Marvel Champions Custom Project, cycle 2, par Nugget). Il y en a un par méchant de la campagne : Vermine, Scorpion, le Lézard, le Vautour et Kraven. Les cartes françaises sont faites dans le même style que celles de Vermine et de Scorpion (`docs/vermine.md`, `docs/scorpion.md`).

Les images françaises sont rendues par `python scripts/fan-made-cards.py mode-chasseur ../mode-chasseur/en ../mode-chasseur/fr`. Elles vont dans `mode-chasseur/fr/`, à côté du dépôt : `chs-01.png` à `chs-05.png`, dans l'ordre des scans (`1.png` à `5.png` dans `mode-chasseur/en/`). Deux scans (Cold-Blooded et Master Trapper) font 1453 × 2081 px au lieu de 1500 × 2150 : le script les remet d'abord à cette taille.

Le vocabulaire suit la VF officielle (`docs/textes-des-cartes.json`) et les traductions déjà faites :

| Anglais | Français |
|---|---|
| Environment | Environnement |
| Campaign - Hunter Mode | Campagne - Mode Chasseur |
| Hunter Mode Only. | Mode Chasseur uniquement. |
| Forced Response / Forced Interrupt | Réponse forcée / Interruption forcée |
| After the villain phase ends | après la fin de la phase du Méchant (VF : Lucia von Bardas) |
| After step one of the villain phase | après l'étape 1 de la phase du Méchant |
| the first player chooses | le premier joueur choisit |
| enters play | est entré en jeu |
| target threat value of the main scheme | seuil de menace de la manigance principale |
| discard cards from the encounter deck until an attachment is discarded | défaussez des cartes du deck Rencontre jusqu'à défausser un attachement |
| deal yourself 1 facedown encounter card | attribuez-vous 1 carte Rencontre face cachée |
| deal each player 1 facedown TRAP card | attribuez à chaque joueur 1 carte PIÈGE face cachée |
| TRAP deck / TRAP discard pile | deck PIÈGE / pile de défausse PIÈGE (le set Piège du scénario Kraven le Chasseur, `pge-`) |
| shuffled back into | remélangée dans |
| indirect damage | dégâts indirects |
| wound counter | jeton Blessure |
| RAT / AERIAL / TRAP (traits) | RAT / AÉRIEN / PIÈGE |
| Vermin (Clone) | les Clones de Vermine (le sbire Clone de Vermine, 3 exemplaires) |

Comme sur les cartes d'origine, « Mode Chasseur uniquement. » est en gras italique, et les traits sont écrits dans la police des traits (Komika Title Axis), un peu plus petits que les capitales du texte. Dans les textes ci-dessous, « [par joueur] » marque l'icône par joueur.

## Noms des cartes

| N° | Anglais | Français | Méchant | Image |
|---|---|---|---|---|
| 1 | Rabid Rodents | Rongeurs Enragés | Vermine | `chs-01.png` |
| 2 | Sting of the Scorpion | La Piqûre du Scorpion | Scorpion | `chs-02.png` |
| 3 | Cold-Blooded | Sang-Froid | le Lézard (Curtis Connors) | `chs-03.png` |
| 4 | Aerial Excellence | Excellence Aérienne | le Vautour | `chs-04.png` |
| 5 | Master Trapper | Maître des Pièges | Kraven | `chs-05.png` |

Chaque carte est un environnement. Son pied dit « CAMPAGNE - MODE CHASSEUR », et ses textes commencent tous par « *Mode Chasseur uniquement.* ».

## Textes

### Rongeurs Enragés

***Mode Chasseur uniquement.***

Vermine et les Clones de Vermine gagnent +1 ATQ.

**Réponse forcée** : après qu'un sbire **RAT** est entré en jeu, placez 1 menace sur lui.

### La Piqûre du Scorpion

***Mode Chasseur uniquement.***

**Réponse forcée** : après la fin de la phase du Méchant, le premier joueur choisit :

- Placez 1 jeton Blessure sur J. Jonah Jameson.
- Défaussez des cartes du deck Rencontre jusqu'à défausser un attachement. Révélez cette carte.

### Sang-Froid

***Mode Chasseur uniquement.***

Le seuil de menace de la manigance principale est réduit de 1 [par joueur].

**Réponse forcée** : après que Curtis Connors s'est activé contre votre héros, attribuez-vous 1 carte Rencontre face cachée.

### Excellence Aérienne

***Mode Chasseur uniquement.***

**Réponse forcée** : après l'étape 1 de la phase du Méchant, placez 1 menace sur la manigance principale pour chaque identité qui n'a pas le trait **AÉRIEN**. Chaque identité qui a le trait **AÉRIEN** subit 2 dégâts indirects.

### Maître des Pièges

***Mode Chasseur uniquement.***

**Réponse forcée** : après l'étape 1 de la phase du Méchant, attribuez à chaque joueur 1 carte **PIÈGE** face cachée.

**Interruption forcée** : quand la pile de défausse **PIÈGE** est remélangée dans le deck **PIÈGE**, attribuez au premier joueur 1 carte Rencontre face cachée.

## Choix de traduction

- **Titres** : « Sang-Froid » garde le double sens de *Cold-Blooded* (le Lézard est un animal à sang froid). « La Piqûre du Scorpion » évite « Dard », déjà pris par Dard Affûté et Coup de Dard. « Maître des Pièges » plutôt que « Maître Trappeur », qui fait penser au chasseur de fourrures.
- **Rongeurs Enragés** : l'anglais dit « Vermin and Vermin (Clone) gets +1 ATK » ; la traduction vise le méchant et tous les exemplaires du sbire Clone de Vermine.
- **Sang-Froid** : *Curtis Connors* est gardé tel quel, comme sur la carte d'origine.
