# Vautour Rouge — traduction du set modulaire fan-made

Traduction française des 6 cartes du set modulaire « Red Vulture » (fan-made, Marvel Champions Custom Project, cycle 2, par Nugget), le set conseillé avec le Vautour (`docs/vautour.md`). Les cartes françaises sont faites dans le même style que celles du Vautour.

Les scans anglais sont extraits du PDF d'impression « PrintFiles-RedVulture » (6 images de 1500 × 2150 px, et le dos Rencontre). Ils sont rangés dans `vautour-rouge/en/`, à côté du dépôt : `1.png` à `6.png`, le numéro de la carte dans le set, et `dos-rencontre.png`. La manigance annexe, tournée d'un quart de tour dans le PDF, est remise à l'horizontale (2150 × 1500).

Les images françaises sont rendues par `python scripts/fan-made-cards.py vautour-rouge ../vautour-rouge/en ../vautour-rouge/fr`. Elles vont dans `vautour-rouge/fr/`, une image par carte différente : 4 images, `vro-01.png`, `vro-02.png`, `vro-03.png` et `vro-05.png`.

Le vocabulaire suit la VF officielle (`docs/textes-des-cartes.json`) et celui du Vautour :

| Anglais | Français |
|---|---|
| Quickstrike / Villainous | Coup Rapide / Vilenie |
| discard cards from the top of your deck equal to the amount of damage you took | défaussez du dessus de votre deck un nombre de cartes égal au nombre de dégâts que vous avez subis |
| the identity with the least amount of hit points left | l'identité qui a le moins de points de vie restants |
| discard the top 5 cards of the encounter deck | défaussez les 5 cartes du dessus du deck Rencontre |
| for each boost icon on the cards discarded this way | pour chaque icône de boost sur les cartes défaussées par cet effet |
| discard the top card of your deck | défaussez la carte du dessus de votre deck |
| did not attack you this way | ne vous a pas attaqué par cet effet |

## Noms des cartes

| N° | Anglais | Français | Type | Exemplaires |
|---|---|---|---|---|
| 1 | Vulture (James Natale) | Le Vautour (James Natale) | Sbire | 1 |
| 2 | The Red Vulture | Le Vautour Rouge | Manigance annexe | 1 |
| 3-4 | Acid Expulsion | Jet d'Acide | Traîtrise | 2 |
| 5-6 | Voracious Ambush | Embuscade Vorace | Traîtrise | 2 |

Le Vautour (James Natale) est unique (✦).

## Sbire

### ✦ Le Vautour (James Natale) — VAUTOUR ROUGE (1/6)

- Sbire — MNG 1, ATQ 1★, 4 points de vie — 3 icônes de boost
- Traits : **AÉRIEN. ALTÉRÉ.**

Coup Rapide. Vilenie.

★ **Réponse forcée** : après que le Vautour (James Natale) vous a attaqué et blessé, défaussez du dessus de votre deck un nombre de cartes égal au nombre de dégâts que vous avez subis.

*Cette version rouge sang du Vautour crache de l'acide sur ses proies avant de s'en repaître.*

## Manigance annexe

### Le Vautour Rouge — VAUTOUR ROUGE (2/6)

- Manigance annexe — menace de départ 3 par joueur
- Icône d'accélération — 3 icônes de boost

*Une créature rouge semblable à un vautour fond sur vous et interrompt brusquement votre combat.*

**Une fois révélée** : cherchez le Vautour (James Natale) dans le deck Rencontre et la pile de défausse Rencontre, et mettez-le en jeu, engagé avec l'identité qui a le moins de points de vie restants.

## Traîtrises

### Jet d'Acide — VAUTOUR ROUGE (3/6 et 4/6), 2 exemplaires

- Traîtrise — boost ★ et 1 icône de boost

**Une fois révélée** : défaussez les 5 cartes du dessus du deck Rencontre. Pour chaque icône de boost sur les cartes défaussées par cet effet, défaussez la carte du dessus de votre deck.

★ **Boost** : après cette attaque, défaussez la carte du dessus de votre deck pour chaque dégât que cette attaque vous a infligé.

### Embuscade Vorace — VAUTOUR ROUGE (5/6 et 6/6), 2 exemplaires

- Traîtrise — 2 icônes de boost

**Une fois révélée (héros)** : le Vautour (James Natale) attaque votre héros. S'il ne vous a pas attaqué par cet effet, défaussez les 6 cartes du dessus du deck Rencontre. Si le Vautour (James Natale) est dans la pile de défausse Rencontre, mettez-le en jeu, engagé avec vous.

## Remarques sur les cartes d'origine

- **Noms** : aucune de ces cartes n'existe en VF ; les noms sont des propositions. James Natale, un autre Vautour que celui du scénario (Adrian Toomes), garde son nom entre parenthèses : « le Vautour (James Natale) », comme « Kang (Le Maître du Temps) » dans la VF officielle. « Acid Expulsion » devient « Jet d'Acide », plus naturel qu'« Expulsion d'Acide ».
- **Embuscade Vorace** : la carte n'a qu'un « Une fois révélée (héros) » ; révélée sous forme d'alter ego, elle n'a pas d'effet.
- **Le Vautour Rouge** : « put it into play » désigne le sbire ; la traduction met « mettez-le en jeu ».
