# Cartes liées

Toutes les cartes de Marvel Champions qui ont le mot-clé **Liée** (« Linked (…) ») : elles n'entrent pas dans un
deck, elles accompagnent la carte à laquelle elles sont liées et commencent la partie mises de côté, jusqu'à ce
que cette carte les fasse jouer. Relevé le 21/12/2026 sur MarvelCDB (`/api/public/cards/?encounter=1`, texte
anglais, et texte français quand il existe), jusqu'à la boîte Iron Fist. Les noms sont ceux de MarvelCDB en
français, en anglais quand il n'y en a pas.

En tout : 17 cartes liées, à 9 cartes (5 cartes de joueur, 4 sbires Rencontre). Aucune
réimpression.

## Dans la table

- Quand le deck contient une carte de joueur qui en amène d'autres, ses cartes liées commencent dans la pile
  **De côté** du bandeau du joueur : celle de l'identité si elle en a une (Malicia, Iceberg), sinon une pile de
  plus (après le deck Climat de Tornade, le deck Ninja d'Elektra). Elles sont face visible ; clic sur la pile :
  y chercher ; clic droit ou appui long sur une carte : la poser sur la table ou la prendre en main.
- La liste est `LINKED_CARDS` de `src/game/rules.js` : la mise en place crée les exemplaires que le deck n'a pas,
  et l'import de MarvelCDB lit leurs fiches avec le deck (un deck gardé avant les fait lire au lancement de la
  partie).
- Les traîtrises de Double-Cross vont dans le paquet Rencontre : la table en fait des cartes Rencontre
  (`encounter: true`). Double-Cross vaincue, la table fait son « Une fois vaincue » (`LINKED_CARDS_ON_DEFEAT` de
  `rules.js`, `linkedCardsAfterDefeat` de `engine/moves.js`) : ses traîtrises encore de côté sont mélangées dans
  les 10 cartes du dessus du paquet Rencontre, et le journal le dit.
- Un héros qui a déjà deux piles dans son bandeau (Hercule : Travaux et Dons) en a une troisième pour ses cartes
  liées, « De côté » (zone `heroSetAside3`). Sur téléphone, les piles du bandeau rétrécissent pour toutes tenir
  dans la largeur de l'écran.
- Les alliés liés aux sbires de *Trickster Takeover* ne sont pas gérés : leur set Rencontre n'est pas dans la
  table.

## Par carte

| Carte | Code | Boîte | Type | Ses cartes liées | Dans la table |
| --- | --- | --- | --- | --- | --- |
| Entraînement Spécialisé (Specialized Training) | 43021 | X-23 | manigance annexe de joueur, Basique | Spécialiste du Combat (Combat Specialist) (43034), Spécialiste de la Défense (Defense Specialist) (43035), Spécialiste de la Première Ligne (Front Line Specialist) (43036), Spécialiste de la Surveillance (Surveillance Specialist) (43037) | De côté, face visible. Vaincue : la Spécialisation choisie, clic droit → Poser sur la table. |
| New Recruits | 49020 | Magneto | manigance annexe de joueur, Commandement | Surge (49033), Anole (49034), Bling! (49035), Indra (49036) | De côté, face visible. Vaincue : l'allié choisi, clic droit → Prendre en main. |
| Show of Empathy | 51017 | Black Panther | manigance annexe de joueur, Justice | Redemption (51036) | De côté, face visible. Déjouée sur un sbire : Redemption, clic droit → Poser sur la table, puis placée contre le sbire (la table ne l'y attache pas : son texte ne dit pas « Attach to »). |
| Captain America | 53023 | Falcon | amélioration, Commandement | Captain America's Shield (53034) | De côté, face visible. Sa capacité : le Bouclier, clic droit → Prendre en main. |
| Absorbing Man | 55056 | Trickster Takeover | sbire | Absorbing Man (55063) | Non : le set Rencontre Trickster Magic (Trickster Takeover) n'est pas dans la table. |
| Titania | 55057 | Trickster Takeover | sbire | Titania (55064) | Non : le set Rencontre Trickster Magic (Trickster Takeover) n'est pas dans la table. |
| Whirlwind | 55058 | Trickster Takeover | sbire | Whirlwind (55065) | Non : le set Rencontre Trickster Magic (Trickster Takeover) n'est pas dans la table. |
| Zzzax | 55059 | Trickster Takeover | sbire | Zzzax (55066) | Non : le set Rencontre Trickster Magic (Trickster Takeover) n'est pas dans la table. |
| Double-Cross | 63034 | Elektra | manigance annexe de joueur, Justice | Backstab (63035), Misdirect (63036), Sabotage (63037) | De côté, face visible, en cartes Rencontre (défaussées dans la défausse Rencontre). Vaincue (sortie du jeu pour la pile Victoire) : la table les mélange dans les 10 cartes du dessus du paquet Rencontre (dans tout le paquet s'il en a moins), sauf si une autre Double-Cross est déjà dans la pile Victoire. |

## Toutes les cartes liées

| Code | Carte liée | Boîte | Type | Affinité | Liée à |
| --- | --- | --- | --- | --- | --- |
| 43034 | Spécialiste du Combat (Combat Specialist) | X-23 | amélioration | Basique | Entraînement Spécialisé (Specialized Training) (43021, manigance annexe de joueur) |
| 43035 | Spécialiste de la Défense (Defense Specialist) | X-23 | amélioration | Basique | Entraînement Spécialisé (Specialized Training) (43021, manigance annexe de joueur) |
| 43036 | Spécialiste de la Première Ligne (Front Line Specialist) | X-23 | amélioration | Basique | Entraînement Spécialisé (Specialized Training) (43021, manigance annexe de joueur) |
| 43037 | Spécialiste de la Surveillance (Surveillance Specialist) | X-23 | amélioration | Basique | Entraînement Spécialisé (Specialized Training) (43021, manigance annexe de joueur) |
| 49033 | Surge | Magneto | allié | Basique | New Recruits (49020, manigance annexe de joueur) |
| 49034 | Anole | Magneto | allié | Basique | New Recruits (49020, manigance annexe de joueur) |
| 49035 | Bling! | Magneto | allié | Basique | New Recruits (49020, manigance annexe de joueur) |
| 49036 | Indra | Magneto | allié | Basique | New Recruits (49020, manigance annexe de joueur) |
| 51036 | Redemption | Black Panther | amélioration | Justice | Show of Empathy (51017, manigance annexe de joueur) |
| 53034 | Captain America's Shield | Falcon | amélioration | Commandement | Captain America (53023, amélioration) |
| 55063 | Absorbing Man | Trickster Takeover | allié | Basique | Absorbing Man (55056, sbire) |
| 55064 | Titania | Trickster Takeover | allié | Basique | Titania (55057, sbire) |
| 55065 | Whirlwind | Trickster Takeover | allié | Basique | Whirlwind (55058, sbire) |
| 55066 | Zzzax | Trickster Takeover | allié | Basique | Zzzax (55059, sbire) |
| 63035 | Backstab | Elektra | traîtrise | Justice | Double-Cross (63034, manigance annexe de joueur) |
| 63036 | Misdirect | Elektra | traîtrise | Justice | Double-Cross (63034, manigance annexe de joueur) |
| 63037 | Sabotage | Elektra | traîtrise | Justice | Double-Cross (63034, manigance annexe de joueur) |
