# Cartes au mot-clé Victoire

Toutes les cartes de Marvel Champions qui ont le mot-clé **Victoire X** (« Victory X. ») : vaincue, déjouée ou
défaussée depuis le jeu, la carte va dans la pile de victoire au lieu de la défausse. Relevé le 21/12/2026 sur
MarvelCDB (`/api/public/cards/?encounter=1`, texte anglais, et texte français quand il existe), jusqu'à la boîte
Iron Fist. Les noms sont ceux de MarvelCDB en français, en anglais quand il n'y en a pas.

En tout : 131 cartes (34 cartes de joueur, 15 cartes de campagne, 82 cartes
Rencontre), plus 4 réimpressions de cartes de joueur.

## Dans la table

- **Cartes de joueur** (premier tableau) : la table les reconnaît (fiche `victory`, lue à l'import de MarvelCDB,
  révision 10 ; une fiche plus ancienne par son code, `VICTORY_CODES` de `src/game/engine/state.js`). Quand le
  deck en a une, une pile **Victoire** s'ajoute à côté de la défausse du joueur ; une de ces cartes qui quitte le
  jeu pour la défausse (Suppr, menu « Défausser », glissée sur la défausse) y va à la place. Défaussée de la main
  ou du paquet (pour payer, au mulligan), elle va dans la défausse. Aucune n'est dans les boîtes de la table :
  elles arrivent toutes par un deck lu sur MarvelCDB.
- **Cartes de campagne et cartes Rencontre** (tableaux suivants) : quand la partie en a une, une pile
  **Victoire R.** s'ajoute à côté de la défausse Rencontre ; une de ces cartes vaincue ou déjouée (Suppr, menu
  « Défausser », glissée sur la défausse Rencontre) y va à la place, face visible. Révélée en boost, ou posée face
  cachée, elle n'était pas en jeu : elle va dans sa défausse. Seuls les Prélats de *L'Ère d'Apocalypse* sont dans
  les boîtes de la table (colonne « Table » ; leur fiche a `"victory": 3`) : la pile est là dès la mise en place du
  scénario. Les autres n'arrivent qu'avec une carte Rencontre lue sur MarvelCDB (l'obligation d'un héros importé :
  T'Challa's Shadow, Harlem's Protector).

## Cartes de joueur

| Code | Carte | Boîte | Type | Affinité | Victoire |
| --- | --- | --- | --- | --- | --- |
| 40006 | Purge du Technovirus (Technovirus Purge) | NeXt Evolution | manigance annexe de joueur | Héros | 0 |
| 40018 | Appeler des Renforts (Call for Backup) | NeXt Evolution | manigance annexe de joueur | Commandement | 0 |
| 40019 | Viser et Tirer (Lock and Load) | NeXt Evolution | manigance annexe de joueur | Agressivité | 0 |
| 40020 | Établir un Périmètre (Establish Perimeter) | NeXt Evolution | manigance annexe de joueur | Protection | 0 |
| 40027 | Construire un Soutien (Build Support) | NeXt Evolution | manigance annexe de joueur | Basique | 0 |
| 40054 | Assommer les Gardes (Take Out the Guards) | NeXt Evolution | manigance annexe de joueur | Justice | 0 |
| 40059 | Entraînement aux Superpouvoirs (Superpower Training) | NeXt Evolution | manigance annexe de joueur | Basique | 0 |
| 41016 | Tendre un Piège (Lay the Trap) | Psylocke | manigance annexe de joueur | Justice | 0 |
| 42017 | Assistance Médicale (Render Medical Aid) | Angel | manigance annexe de joueur | Protection | 0 |
| 43018 | Occupez-les (Keep Them Busy) | X-23 | manigance annexe de joueur | Agressivité | 0 |
| 43021 | Entraînement Spécialisé (Specialized Training) | X-23 | manigance annexe de joueur | Basique | 0 |
| 43039 | Mobiliser les Troupes (Rally the Troops) | X-23 | manigance annexe de joueur | Commandement | 0 |
| 44024 | Vivre Dangeureusement (Live Dangerously) | Deadpool | manigance annexe de joueur | 'Pool | 0 |
| 46018 | Maintenir la Pression (Keep Up the Pressure) | Iceberg | manigance annexe de joueur | Agressivité | 0 |
| 47016 | Génération X (Generation X) | Jubilé | manigance annexe de joueur | Justice | 0 |
| 48020 | Étonnants X-Men (Astonishing X-Men) | Diablo | manigance annexe de joueur | Protection | 0 |
| 49020 | New Recruits | Magneto | manigance annexe de joueur | Commandement | 0 |
| 51016 | Going Undercover | Black Panther | manigance annexe de joueur | Justice | 0 |
| 51017 | Show of Empathy | Black Panther | manigance annexe de joueur | Justice | 0 |
| 51036 | Redemption | Black Panther | amélioration | Justice | 0 |
| 55063 | Absorbing Man | Trickster Takeover | allié | Basique | 0 |
| 55064 | Titania | Trickster Takeover | allié | Basique | 0 |
| 55065 | Whirlwind | Trickster Takeover | allié | Basique | 0 |
| 55066 | Zzzax | Trickster Takeover | allié | Basique | 0 |
| 59002 | Defeat the Hydra | Hercules | attachement | Héros | 0 |
| 59003 | Embody Pathos | Hercules | attachement | Héros | 0 |
| 59004 | Protect Humanity | Hercules | obligation | Héros | 0 |
| 59028 | Evaluate Threat | Hercules | manigance annexe de joueur | Basique | 0 |
| 60024 | De-escalation | Fear No Evil | manigance annexe de joueur | Justice | 0 |
| 61020 | Run Them to Ground | Jessica Jones | manigance annexe de joueur | Justice | 0 |
| 61028 | Second Chance | Jessica Jones | manigance annexe de joueur | Basique | 0 |
| 61029 | Defend Our City | Jessica Jones | manigance annexe de joueur | Basique | 0 |
| 61039 | Lay Low | Jessica Jones | manigance annexe de joueur | Protection | 0 |
| 63034 | Double-Cross | Elektra | manigance annexe de joueur | Justice | 0 |

Réimpressions (même carte, autre boîte : la table les lit comme la carte d'origine) : 51026 (Construire un Soutien (Build Support), Black Panther, réimpression de 40027), 59022 (Appeler des Renforts (Call for Backup), Hercules, réimpression de 40018), 60056 (Entraînement aux Superpouvoirs (Superpower Training), Fear No Evil, réimpression de 40059), 61021 (Tendre un Piège (Lay the Trap), Jessica Jones, réimpression de 41016).

## Cartes de campagne

| Code | Carte | Boîte | Set | Type | Victoire |
| --- | --- | --- | --- | --- | --- |
| 21181 | Brèche de Sécurité (Security Breach) | L'Ombre du Titan Fou | mts_campaign | manigance annexe | 2 |
| 21182b | Le Cygne Noir (Black Swan) | L'Ombre du Titan Fou | mts_campaign | sbire | 2 |
| 21184b | Protocoles de défense (Defensive Protocols) | L'Ombre du Titan Fou | mts_campaign | manigance annexe | 2 |
| 21186b | Récupérer l'Armure d'Odin (Retrieve Odin's Armor) | L'Ombre du Titan Fou | mts_campaign | manigance annexe | 1 |
| 27174a | Indignation Populaire (Public Outcry) | Sinistres Motivations | bad_publicity | environnement | 1 |
| 27174b | Indignation Populaire (Public Outcry) | Sinistres Motivations | bad_publicity | environnement | 1 |
| 27176 | Vol dans une Ruelle (Back Alley Burglary) | Sinistres Motivations | community_service | manigance annexe | 1 |
| 27177 | Chat Coincé dans un Arbre (Cat in a Tree) | Sinistres Motivations | community_service | manigance annexe | 1 |
| 27178 | Simple Braquage (Henchmen Heist) | Sinistres Motivations | community_service | manigance annexe | 1 |
| 27179 | Déraillement (Off the Rails) | Sinistres Motivations | community_service | manigance annexe | 1 |
| 27180 | Sauver des Décombres (Rubble Rescue) | Sinistres Motivations | community_service | manigance annexe | 1 |
| 27181 | Mort au Mouchard (Snitches Get Stitches) | Sinistres Motivations | snitches_get_stitches | attachement | -1 |
| 32172b | Magnéto (Magneto) | La Genèse des Mutants | mut_gen_campaign | allié | 1 |
| 60210a | Typhoid Mary | Fear No Evil | fne_campaign | allié | -1 |
| 60210b | Bloody Mary | Fear No Evil | fne_campaign | allié | -1 |

## Cartes Rencontre

| Code | Carte | Boîte | Set | Type | Victoire | Table |
| --- | --- | --- | --- | --- | --- | --- |
| 16127 | Œuf de Monarque Hujahdarien (Hujahdarian Monarch Egg) | Convoitise Galactique | galactic_artifacts | manigance annexe | 0 |  |
| 16128 | Théière Magique (Magical Teapot) | Convoitise Galactique | galactic_artifacts | manigance annexe | 0 |  |
| 16129 | Pierre Philosophale (Philosopher's Stone) | Convoitise Galactique | galactic_artifacts | manigance annexe | 0 |  |
| 16130 | Boule de Cristal (Crystal Ball) | Convoitise Galactique | galactic_artifacts | manigance annexe | 0 |  |
| 16178a | Attaque Surprise des Badoon (Badoon Blitz) | Convoitise Galactique | challenge | manigance annexe | 1 |  |
| 16178b | Attaque Surprise des Badoon (Badoon Blitz) | Convoitise Galactique | challenge | manigance annexe | 1 |  |
| 16179a | Gallerie des Merveilles (Gallery of Splendor) | Convoitise Galactique | challenge | manigance annexe | 1 |  |
| 16179b | Gallerie des Merveilles (Gallery of Splendor) | Convoitise Galactique | challenge | manigance annexe | 1 |  |
| 16180a | "Il n'y a Aucune Issue" ("There is No Escape") | Convoitise Galactique | challenge | manigance annexe | 1 |  |
| 16180b | "Il n'y a Aucune Issue" ("There is No Escape") | Convoitise Galactique | challenge | manigance annexe | 1 |  |
| 16181a | Tactiques de Guérilla (Guerrilla Tactics) | Convoitise Galactique | challenge | manigance annexe | 1 |  |
| 16181b | Tactiques de Guérilla (Guerrilla Tactics) | Convoitise Galactique | challenge | manigance annexe | 1 |  |
| 16182a | supériorité Kree (Kree Supremacy) | Convoitise Galactique | challenge | manigance annexe | 1 |  |
| 16182b | Supériorité Kree (Kree Supremacy) | Convoitise Galactique | challenge | manigance annexe | 1 |  |
| 16183 | Traqueur Badoon (Badoon Headhunter) | Convoitise Galactique | badoon_headhunter | sbire | 2 |  |
| 21116 | Sanctuaire (Sanctuary) | L'Ombre du Titan Fou | thanos | manigance annexe | 1 |  |
| 21140 | Gnipahellir | L'Ombre du Titan Fou | hela | manigance annexe | 2 |  |
| 21141 | Forteresse de Nastrond (Hall of Nastrond) | L'Ombre du Titan Fou | hela | manigance annexe | 4 |  |
| 21142 | Gjallerbru | L'Ombre du Titan Fou | hela | manigance annexe | 3 |  |
| 21143 | Garm | L'Ombre du Titan Fou | hela | sbire | 2 |  |
| 21144 | Skurge | L'Ombre du Titan Fou | hela | sbire | 3 |  |
| 21145 | Nidhogg | L'Ombre du Titan Fou | hela | sbire | 4 |  |
| 21160 | Loki | L'Ombre du Titan Fou | loki | méchant | 1 |  |
| 21161 | Loki | L'Ombre du Titan Fou | loki | méchant | 1 |  |
| 21162 | Loki | L'Ombre du Titan Fou | loki | méchant | 1 |  |
| 21163 | Loki | L'Ombre du Titan Fou | loki | méchant | 1 |  |
| 21164 | Loki | L'Ombre du Titan Fou | loki | méchant | 1 |  |
| 27107 | Protection Brutale (Brute Force Barricade) | Sinistres Motivations | sinister_six | manigance annexe | 1 |  |
| 27155 | Paradis des Fous (Fool's Paradise) | Sinistres Motivations | personal_nightmare | manigance annexe | 1 |  |
| 32071 | Urgence Médicale (Medical Emergency) | La Genèse des Mutants | sabretooth | manigance annexe | 1 |  |
| 32088b | Jubilé (Jubilee) | La Genèse des Mutants | project_wideawake | allié | -1 |  |
| 32100 | Protocoles d'Enlèvement (Abduction Protocols) | La Genèse des Mutants | project_wideawake | manigance annexe | 2 |  |
| 32120 | Inoculer un Virus Informatique (Insert Virus Program) | La Genèse des Mutants | master_mold | manigance annexe | 1 |  |
| 32121a | Avalanche | La Genèse des Mutants | mansion_attack | méchant | 2 |  |
| 32121b | Avalanche | La Genèse des Mutants | mansion_attack | méchant | 2 |  |
| 32122a | Le Colosse (Blob) | La Genèse des Mutants | mansion_attack | méchant | 2 |  |
| 32122b | Le Colosse (Blob) | La Genèse des Mutants | mansion_attack | méchant | 2 |  |
| 32123a | Pyro | La Genèse des Mutants | mansion_attack | méchant | 2 |  |
| 32123b | Pyro | La Genèse des Mutants | mansion_attack | méchant | 2 |  |
| 32124a | Le Crapaud (Toad) | La Genèse des Mutants | mansion_attack | méchant | 2 |  |
| 32124b | Le Crapaud (Toad) | La Genèse des Mutants | mansion_attack | méchant | 2 |  |
| 32166 | Nemrod (Nimrod) | La Genèse des Mutants | future_past | sbire | 1 |  |
| 32167 | Bastion | La Genèse des Mutants | future_past | sbire | 1 |  |
| 32168 | Le Portail de Nemrod (Nimrod's Portal) | La Genèse des Mutants | future_past | manigance annexe | 1 |  |
| 32169 | Les Machinations de Bastion (Bastion's Machinations) | La Genèse des Mutants | future_past | manigance annexe | 1 |  |
| 32170 | Technologie Nano-Sentinelle (Nano-Sentinel Tech) | La Genèse des Mutants | future_past | attachement | 1 |  |
| 40079 | Morlock | NeXt Evolution | morlock_siege | allié | -1 |  |
| 40168b | Bombe Ambulante (Living Bomb) | NeXt Evolution | stryfe | manigance annexe | 1 |  |
| 45177 | Digue Nord-Américaine (North American Sea Wall) | L'Ère d'Apocalypse | aoa_campaign | manigance annexe | 2 |  |
| 45179a | Mister Sinistre (Mister Sinister) | L'Ère d'Apocalypse | overseer | sbire | 5 | oui |
| 45179b | Mister Sinistre (Mister Sinister) | L'Ère d'Apocalypse | prelates | sbire | 3 | oui |
| 45180a | Le Roi d'Ombre (The Shadow King) | L'Ère d'Apocalypse | overseer | sbire | 5 | oui |
| 45180b | Le Roi d'Ombre (The Shadow King) | L'Ère d'Apocalypse | prelates | sbire | 3 | oui |
| 45181a | Abyss | L'Ère d'Apocalypse | overseer | sbire | 5 | oui |
| 45181b | Abyss | L'Ère d'Apocalypse | prelates | sbire | 3 | oui |
| 45182a | Le Confiseur (Sugar Man) | L'Ère d'Apocalypse | overseer | sbire | 5 | oui |
| 45182b | Le Confiseur (Sugar Man) | L'Ère d'Apocalypse | prelates | sbire | 3 | oui |
| 45183a | Mikhail Rasputin | L'Ère d'Apocalypse | overseer | sbire | 5 | oui |
| 45183b | Mikhail Rasputin | L'Ère d'Apocalypse | prelates | sbire | 3 | oui |
| 50091 | Rescued Captive | Agents of S.H.I.E.L.D. | batroc | allié | -1 |  |
| 50125 | Scientist Supreme | Agents of S.H.I.E.L.D. | scientist_supreme | sbire | -1 |  |
| 50126 | Monica Rappaccini | Agents of S.H.I.E.L.D. | scientist_supreme | sbire | -1 |  |
| 50139 | Moonstone | Agents of S.H.I.E.L.D. | gravitational_pull | sbire | 1 |  |
| 50143 | Songbird | Agents of S.H.I.E.L.D. | hard_sound | sbire | 1 |  |
| 50148 | Black Widow | Agents of S.H.I.E.L.D. | pale_little_spider | sbire | 1 |  |
| 50152 | Radioactive Man | Agents of S.H.I.E.L.D. | power_of_the_atom | sbire | 1 |  |
| 50156 | MACH-IV | Agents of S.H.I.E.L.D. | supersonic | sbire | 1 |  |
| 50161 | Batroc | Agents of S.H.I.E.L.D. | the_leaper | sbire | 1 |  |
| 51031 | T'Challa's Shadow | Black Panther | black_panther_shuri | obligation | 0 |  |
| 51039 | Joystick | Black Panther | extreme_risk | sbire | 1 |  |
| 52035 | Atlas | Silk | growing_strong | sbire | 1 |  |
| 53029 | Harlem's Protector | Falcon | falcon | obligation | 0 |  |
| 53038 | Fixer | Falcon | techno | sbire | 1 |  |
| 54034 | Blizzard | Winter Soldier | whiteout | sbire | 1 |  |
| 55041 | The Mangog | Trickster Takeover | god_of_lies | sbire | 1 |  |
| 55046 | Door Between Worlds | Trickster Takeover | god_of_lies | manigance annexe | 1 |  |
| 55056 | Absorbing Man | Trickster Takeover | trickster_magic | sbire | 1 |  |
| 55057 | Titania | Trickster Takeover | trickster_magic | sbire | 1 |  |
| 55058 | Whirlwind | Trickster Takeover | trickster_magic | sbire | 1 |  |
| 55059 | Zzzax | Trickster Takeover | trickster_magic | sbire | 1 |  |
| 59043 | Kyknos | Hercules | all_versus_all | sbire | 0 |  |
| 59045 | Roving Mobs | Hercules | all_versus_all | manigance annexe | 0 |  |
