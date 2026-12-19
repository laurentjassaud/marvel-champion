# Le Pavillon de Chasse — traduction de la campagne fan-made « Hunting Season »

Traduction française des cartes du PDF d'impression « Hunting Season » (fan-made, Marvel Champions Custom Project, cycle 2, par Nugget) : les 36 cartes du Pavillon de Chasse (« Campaign - The Lodge »), les 4 alliés prédateurs, les 2 sbires de la campagne, les 4 sets de campagne Expert et la feuille de campagne. Les 5 dernières cartes du PDF sont les environnements du Mode Chasseur, déjà traduits dans `docs/mode-chasseur.md`. Les cartes françaises sont faites dans le même style que celles de Vermine et de Scorpion.

Les images françaises sont rendues par `python scripts/fan-made-cards.py pavillon-de-chasse ../pavillon-de-chasse/en ../pavillon-de-chasse/fr`. Elles vont dans `pavillon-de-chasse/fr/`, à côté du dépôt : `pdc-NN.png`, où NN est la place de la carte (de son premier exemplaire) dans le PDF, et `journal.png` pour la feuille de campagne. Les scans anglais, extraits du PDF, sont dans `pavillon-de-chasse/en/` : `NN.png` (même numérotation), `dos-joueur.png` (dos bleu), `dos-rencontre.png` (dos orange) et `journal.png`.

Dans la table, les quatre alliés prédateurs sont dans la boîte fan-made « Une saison de chasse » (`saison_de_chasse` de `PACKS`, `src/data/saison-de-chasse.json`, images réduites à 394 × 560 dans `public/cards/saison-de-chasse/`), avec les mêmes identifiants (`pdc-37` à `pdc-40`). Vermine y entre en jeu avec 3 jetons Rat. Rien ne les propose encore : ils attendent la campagne.

Ordre des cartes dans le PDF :

| Places | Cartes | Dos |
|---|---|---|
| 1-36 | Le Pavillon de Chasse (16 cartes différentes) | joueur |
| 37-40 | Alliés prédateurs (« Hunt Campaign / Basic ») | joueur |
| 41-42 | Sbires (« Hunt Campaign / Encounter ») | rencontre |
| 43-58 | Sets de campagne Expert #1 à #4, 4 cartes chacun | joueur |
| 59-63 | Mode Chasseur (`chs-01` à `chs-05`) | rencontre |

Le vocabulaire suit la VF officielle (`docs/textes-des-cartes.json`) et les traductions déjà faites :

| Anglais | Français |
|---|---|
| Campaign - The Lodge (1/36) | Campagne - Le Pavillon de Chasse (1/36) |
| Hunt Campaign / Basic | Campagne de Chasse / Basique |
| Hunt Campaign / Encounter | Campagne de Chasse / Rencontre |
| Expert Campaign Set #1 (1/4) | Set de Campagne Expert #1 (1/4) |
| Experience Cost 4. | Coût en expérience : 4. (sur le modèle officiel de « Coût en Crédits : 5. », *Unit Cost 5.*) |
| Ally / Event / Support / Upgrade / Minion / Obligation / Treachery | Allié / Événement / Soutien / Amélioration / Sbire / Obligation / Traîtrise |
| Restricted | Restreint |
| Uses (3 ammo counters) | Utilisations (3 jetons Munition) |
| Max 1 per player | 1 max par joueur |
| Ranged / Piercing / Overkill | À Distance / Perçant / Déferlement |
| Quickstrike / Retaliate 1 | Coup Rapide / Riposte 1 |
| Hero Action / Hero Interrupt / Alter-Ego Action | Action de héros / Interruption de héros / Action d'alter ego |
| When you would take any amount of damage | quand vous êtes censé subir n'importe quelle quantité de dégâts |
| consequential damage | dégâts consécutifs |
| the villain's stage number | le numéro du stade du méchant |
| facedown boost card | carte de boost face cachée |
| "When Revealed" effects | effets « Une fois révélée » |
| ready / exhaust | redressez / inclinez |
| until the end of the round / phase | jusqu'à la fin du round / de la phase |
| rat counter | jeton Rat |
| hero-specific cards (feuille) | cartes spécifiques au héros (VF : Réduit à l'Impuissance) |

Traits : Guardian → GARDIEN, Outlaw → HORS-LA-LOI, Mutant → MUTANT, X-Man → X-MEN (le trait officiel), Hero for Hire → HÉROS À LOUER, Hunter → CHASSEUR, Savage Land → TERRE SAUVAGE, Criminal → CRIMINEL, Defense → DÉFENSE, Skill → COMPÉTENCE, Tactic → TACTIQUE, Attack → ATTAQUE, Location → LIEU, Weapon → ARME, Robot → ROBOT, Preparation → PRÉPARATION, Mutate → ALTÉRÉ, Predator → PRÉDATEUR, Genius → GÉNIE, Aerial → AÉRIEN, Rat → RAT, Brute → BRUTE, Reptile → REPTILE, Mercenary → MERCENAIRE.

Dans les textes ci-dessous, « [mental] », « [physique] » et « [énergie] » marquent les icônes de ressource, et ★ l'icône étoile.

## Noms des cartes

| Places | Anglais | Français | Type | Ex. | XP | Image |
|---|---|---|---|---|---|---|
| 1 | Rocket Raccoon | Rocket Raccoon | Allié | 1 | 4 | `pdc-01.png` |
| 2 | Old Man Logan | Old Man Logan | Allié | 1 | 4 | `pdc-02.png` |
| 3 | Black Cat | Black Cat | Allié | 1 | 4 | `pdc-03.png` |
| 4 | Ka-Zar | Ka-Zar | Allié | 1 | 4 | `pdc-04.png` |
| 5 | Gibbon | Gibbon | Allié | 1 | 1 | `pdc-05.png` |
| 6-8 | Evade | Esquive | Événement | 3 | 2 | `pdc-06.png` |
| 9-11 | Taunt | Provocation | Événement | 3 | 1 | `pdc-09.png` |
| 12-14 | Steadfast | Inébranlable | Événement | 3 | 3 | `pdc-12.png` |
| 15-17 | Finish Them Off | Coup de Grâce | Événement | 3 | 2 | `pdc-15.png` |
| 18-20 | Fresh Tracks | Traces Fraîches | Événement | 3 | 2 | `pdc-18.png` |
| 21 | Savage Land | La Terre Sauvage | Soutien | 1 | 4 | `pdc-21.png` |
| 22-24 | Hunting Rifle | Fusil de Chasse | Amélioration | 3 | 2 | `pdc-22.png` |
| 25-27 | Hatchet | Hachette | Amélioration | 3 | 2 | `pdc-25.png` |
| 28-30 | Hunterbot | Robot Chasseur | Amélioration | 3 | 3 | `pdc-28.png` |
| 31-33 | Trap | Piège | Amélioration | 3 | 1 | `pdc-31.png` |
| 34-36 | In Hiding | À Couvert | Amélioration | 3 | 2 | `pdc-34.png` |
| 37 | Vermin | Vermine | Allié prédateur | 1 | — | `pdc-37.png` |
| 38 | Scorpion | Scorpion | Allié prédateur | 1 | — | `pdc-38.png` |
| 39 | Lizard | Le Lézard | Allié prédateur | 1 | — | `pdc-39.png` |
| 40 | Vulture | Le Vautour | Allié prédateur | 1 | — | `pdc-40.png` |
| 41 | Vermin | Vermine | Sbire | 1 | — | `pdc-41.png` |
| 42 | Lizard | Le Lézard | Sbire | 1 | — | `pdc-42.png` |
| 43, 47, 51, 55 | Son of Kraven | Fils de Kraven | Sbire | 4 | — | `pdc-43.png` |
| 44, 48, 52, 56 | Captured! | Capturé ! | Obligation | 4 | — | `pdc-44.png` |
| 45, 49, 53, 57 | Hunted! | Traqué ! | Obligation | 4 | — | `pdc-45.png` |
| 46, 50, 54, 58 | Poisoned! | Empoisonné ! | Traîtrise | 4 | — | `pdc-46.png` |

Les alliés, la Terre Sauvage, les prédateurs et les deux sbires de la campagne sont uniques (étoile devant le nom). Les cartes du Pavillon ont le pied « CAMPAGNE - LE PAVILLON DE CHASSE (n/36) » et commencent par leur coût en expérience ; les prédateurs ont le pied « CAMPAGNE DE CHASSE / BASIQUE », les deux sbires « CAMPAGNE DE CHASSE / RENCONTRE ».

## Le Pavillon de Chasse

### Rocket Raccoon — allié

**GARDIEN. HORS-LA-LOI.**

Coût en expérience : 4.

★ L'attaque de base de Rocket Raccoon gagne À Distance, Perçant et Déferlement.

*« Mais qu'est-ce que c'est que ce #%$@ de bazar ? Mes copains à fourrure paniquent sans raison ! »*

### Old Man Logan — allié

**MUTANT. X-MEN.**

Coût en expérience : 4.

**Interruption** : quand Old Man Logan défend contre une attaque, infligez à l'attaquant des dégâts égaux à l'ATQ d'Old Man Logan.

*« Je traquerai le coupable et je lui ferai payer. »*

### Black Cat — alliée

**HÉROS À LOUER.**

Coût en expérience : 4.

★ **Réponse forcée** : après que Black Cat a contré, défaussez la carte du dessus de votre deck. Si cette carte a une ressource [mental] imprimée, ajoutez-la à votre main.

*« Je me battrai pour vous… pour un bon prix, bien sûr. »*

### Ka-Zar — allié

**CHASSEUR. TERRE SAUVAGE.**

Coût en expérience : 4.

**Réponse** : après que Ka-Zar est entré en jeu, infligez au méchant des dégâts égaux au numéro du stade du méchant.

*« Aucune crapule ne peut se cacher du seigneur de la jungle ! »*

### Gibbon — allié

**CRIMINEL. MUTANT.**

Coût en expérience : 1.

**Interruption** : quand le Gibbon est censé subir n'importe quelle quantité de dégâts, prévenez 1 de ces dégâts. (Limite d'une fois par phase.)

*« Si même le Vautour accepte de travailler avec vous, alors je suis partant. »*

### Esquive — événement

**DÉFENSE. COMPÉTENCE.**

Coût en expérience : 2.

**Interruption** : quand vous êtes censé subir n'importe quelle quantité de dégâts d'une attaque, prévenez 3 de ces dégâts. Si vous n'avez subi aucun dégât de cette attaque, piochez 1 carte.

### Provocation — événement

**TACTIQUE.**

Coût en expérience : 1.

**Action de héros** : donnez au méchant jusqu'à trois cartes de boost face cachée. Piochez 1 carte pour chaque carte de boost face cachée ainsi donnée au méchant.

### Inébranlable — événement

Coût en expérience : 3.

**Interruption de héros** : quand vous révélez une carte Rencontre, dépensez une ressource [physique] → annulez les effets « **Une fois révélée** » de cette carte Rencontre.

### Coup de Grâce — événement

**ATTAQUE.**

Coût en expérience : 2.

**Action de héros** *(attaque)* : infligez 2 dégâts à un ennemi. Si cet ennemi est vaincu par cet effet, piochez 2 cartes.

### Traces Fraîches — événement

Coût en expérience : 2.

**Interruption** : quand vous contrez, augmentez de 2 la quantité de menace retirée par ce contre. Si ce contre retire la dernière menace d'une manigance, infligez 1 dégât à un ennemi et piochez 1 carte.

### La Terre Sauvage — soutien

**LIEU. TERRE SAUVAGE.**

Coût en expérience : 4.

**Action de héros** : inclinez la Terre Sauvage et infligez 1 dégât à un héros ou à un allié → ce personnage gagne +1 CTR et +1 ATQ jusqu'à la fin du round.

### Fusil de Chasse — amélioration

**ARME.**

Coût en expérience : 2.

Restreint. Utilisations (3 jetons Munition).

**Action de héros** *(attaque)* : retirez 1 jeton Munition du Fusil de Chasse et inclinez-le → infligez 2 dégâts à un ennemi. Cette attaque gagne À Distance.

### Hachette — amélioration

**ARME.**

Coût en expérience : 2.

Restreint.

**Interruption** : quand vous effectuez une attaque de base, inclinez la Hachette → vous gagnez +1 ATQ pour cette attaque.

### Robot Chasseur — amélioration

**ROBOT.**

Coût en expérience : 3.

1 max par joueur.

Votre héros gagne +1 ATQ.

**Interruption forcée** : quand vous êtes censé subir n'importe quelle quantité de dégâts, placez-les sur cette carte à la place. Ensuite, s'il y a au moins 3 dégâts sur cette carte, défaussez-la.

### Piège — amélioration

**PRÉPARATION.**

Coût en expérience : 1.

**Interruption** : quand un ennemi vous attaque, défaussez le Piège → infligez 2 dégâts à cet ennemi. Si cet ennemi est vaincu par cet effet, renvoyez le Piège dans votre main.

### À Couvert — amélioration

**PRÉPARATION.**

Coût en expérience : 2.

**Interruption de héros** : quand un ennemi est censé vous attaquer, défaussez À Couvert → cet ennemi manigance à la place, sans recevoir de carte de boost pour cette activation.

## Alliés prédateurs

### Vermine

**ALTÉRÉ. PRÉDATEUR.**

Vermine entre en jeu avec 3 jetons Rat.

★ **Interruption** : quand Vermine attaque, retirez 1 jeton Rat de cette carte → Vermine ne subit pas de dégâts consécutifs pour cette attaque.

*« Vermine en a assez d'être seul. Vermine veut des amis. »*

### Scorpion

**CRIMINEL. PRÉDATEUR.**

★ **Réponse** : après que Scorpion a attaqué et blessé un ennemi, infligez 1 dégât à Scorpion → sonnez cet ennemi et infligez-lui 1 dégât.

*« Il est temps de livrer ce malfaiteur à la police ! (Ou un truc du genre.) »*

### Le Lézard

**GÉNIE. PRÉDATEUR.**

★ Tant que vous êtes sous forme d'alter ego, le Lézard gagne +3 CTR.

★ Tant que vous êtes sous forme de héros, le Lézard gagne +3 ATQ.

*« On m'a donné une seconde chance. Je ne l'ai jamais méritée. Mais je vais la saisir. »*

### Le Vautour

**AÉRIEN. PRÉDATEUR. CRIMINEL.**

**Action** : inclinez le Vautour et infligez-lui 1 dégât → redressez un personnage ami. Ce personnage gagne le trait **AÉRIEN** jusqu'à la fin de la phase.

*« Personne ne déteste les héros plus que moi, mais ce ne sont pas nos ennemis pour l'instant. »*

## Sbires de la campagne

### Vermine — sbire

**ALTÉRÉ. RAT.**

Vermine entre en jeu avec 3 jetons Rat.

**Interruption forcée** : quand Vermine est censé subir n'importe quelle quantité de dégâts, retirez-lui 1 jeton Rat à la place.

*« Profanateur ! Envahisseur ! Faiseur de mal ! »*

### Le Lézard — sbire

**BRUTE. REPTILE.**

Coup Rapide. Riposte 1.

**Interruption forcée** : quand le Lézard attaque, l'attaque gagne Perçant.

*« BRISER MAMMIFÈRE : RENDRE IMMOBILE ! »*

## Sets de campagne Expert

Pied : « SET DE CAMPAGNE EXPERT #1 (1/4) » à « (4/4) ». Les sets #2 à #4 sont identiques, au numéro du set près.

### Fils de Kraven — sbire

**CHASSEUR. MERCENAIRE.**

Coup Rapide.

*Kraven a envoyé ses nombreux fils de par le monde pour qu'ils prouvent leur valeur en chassant des proies de choix.*

### Capturé ! — obligation

Vous ne pouvez pas changer de forme.

**Action** : inclinez votre identité → défaussez Capturé !

*« Je te tiens ! » – Fils de Kraven*

### Traqué ! — obligation

Chaque sbire engagé avec vous gagne Coup Rapide.

**Action d'alter ego** : défaussez une carte de votre main → défaussez Traqué !

*Vos ennemis ont flairé votre piste. Semez-les !*

### Empoisonné ! — traîtrise

**Une fois révélée** : choisissez : soit vous dépensez une ressource [énergie], soit vous subissez 2 dégâts.

*Vos ennemis vous ont empoisonné.*

## Feuille de campagne

« HUNTING SEASON / CAMPAIGN LOG » devient « SAISON DE CHASSE / JOURNAL DE CAMPAGNE », et « PLAYER #1 » à « #4 » deviennent « JOUEUR 1 » à « 4 ». Chaque colonne a les libellés suivants :

| Anglais | Français |
|---|---|
| Identity | Identité |
| Remaining hit points | Points de vie restants |
| Encounter cards in player deck | Cartes Rencontre dans le deck du joueur |
| Predator ally | Allié prédateur |
| Hero-specific cards removed from deck | Cartes spécifiques au héros retirées du deck |
| Experience | Expérience |
| Cards from The Lodge | Cartes du Pavillon de Chasse |
| Scenario notes | Notes de scénario |

## Choix de traduction

- **Noms** : Rocket Raccoon, Black Cat et Scorpion gardent leur nom, comme dans la VF officielle ; Old Man Logan, Ka-Zar et le Gibbon, absents de la VF officielle, gardent le nom qu'ils ont dans les comics en français. *Vermin*, *Lizard* et *Vulture* deviennent Vermine, le Lézard et le Vautour (VF officielle). Dans le texte, l'article suit l'usage français (« le Gibbon », « le Lézard »).
- **The Lodge** : « Le Pavillon de Chasse » ; ses cartes ont un coût en expérience, dépensée pendant la campagne (lignes « Expérience » et « Cartes du Pavillon de Chasse » de la feuille).
- **Titres** : *Evade* → « Esquive » ; *Steadfast* → « Inébranlable » ; *Finish Them Off* → « Coup de Grâce » ; *Fresh Tracks* → « Traces Fraîches » ; *In Hiding* → « À Couvert » ; *Hunterbot* → « Robot Chasseur ».
- **Coût en expérience** : il n'existe pas dans la VF officielle ; la tournure suit celle des cartes de campagne officielles achetées avec des crédits (« Coût en Crédits : 5. », *Unit Cost 5.*, Résolution Ardente).
- **X-Man** : écrit X-MEN, le trait officiel français.
- **Robot Chasseur** : la fin du texte reprend la tournure officielle courte « défaussez-la » (comme sur le Costume Blindé de Rhino) au lieu de répéter le nom de la carte ; le texte est en 53,5 px, un peu plus petit que sur les autres cartes, pour tenir dans l'encadré.
- **Sets de campagne Expert** : une seule image par carte, avec le pied du set #1. Les quatre sets ont un dos joueur (bleu) : leurs cartes vont dans le deck des joueurs, d'où la ligne « Cartes Rencontre dans le deck du joueur » de la feuille.
- **Pied des cartes** : « CAMPAGNE - LE PAVILLON DE CHASSE (n/36) » est plus long que l'anglais ; le bandeau noir en biais est prolongé vers la gauche, avec la même pente. Il en va de même, vers la droite, des pieds des cartes Rencontre.
- **Bandeau de type** : « AMÉLIORATION » est un peu plus petit que les autres types, pour tenir dans son bandeau.
- **Feuille de campagne** : deux libellés sont coupés en deux lignes (« Cartes spécifiques au / héros retirées du deck », « Cartes du Pavillon / de Chasse ») ; le bandeau de « JOURNAL DE CAMPAGNE », plus long que « CAMPAIGN LOG », est rallongé vers la gauche. Les libellés sont en Nunito Sans SemiBold, les titres en Nunito Sans Bold Italic épaissi.
