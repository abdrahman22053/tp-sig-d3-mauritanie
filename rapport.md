# TP : Où sont les opportunités ?

- **Nom :** Abdrahman Haimeda (Matricule : 22053)
- **Date :** 5 décembre 2026
- **Dépôt GitHub :** https://github.com/abdrahman22053/tp-sig-d3-mauritanie
- **Site déployé (bonus E) :** https://abdrahman22053.github.io/tp-sig-d3-mauritanie/

## Captures

![Carte finale](captures/carte.png)
![Autre classification](captures/carte_methode2.png)
![Récit, ordinateur](captures/recit_ordinateur.png)
![Récit, téléphone](captures/recit_telephone.png)

## Ce que je remarque dans les données

1. **Présence d'une ligne agrégée et écarts de nommage (`data/dataset.csv`) :** Le fichier comporte **16 lignes** pour **15 wilayas** en Mauritanie, car la première ligne (`Total`, 4 927 532,31 habitants) est le total national. De plus, `Guidimakha` et les trois wilayas de Nouakchott (`Nouakchott-Nord`, `Nouakchott-Ouest`, `Nouakchott-Sud`) s'écrivent différemment dans `data/geographic_data.geojson` (`Guidimagha`, `Nouakchott Nord`, `Nouakchott Ouest`, `Nouakchott Sud`).
2. **Mélange d'unités et cellules vides :** Dans `dataset.csv`, `taux_scolarisation_6_11` et `taux_analphabetisme_15_plus` sont des proportions entre `0` et `1` (ex. `0,3069` au niveau national), tandis que `taux_chomage_14_64` et `taux_occupation_14_64` sont des pourcentages entre `0` et `100` (`26,43` et `36,22`). Les colonnes rurales (`population_rurale`, `taux_chomage_14_64_rural`) sont vides pour les trois wilayas de Nouakchott.
3. **Sources hétérogènes en dates et en granularité :** `dataset.csv` provient du recensement RGPH 2023 (mesuré), `eds_2019_2021_regions.csv` est une enquête par sondage de 2019–2021 découpée en **14 régions** (fusionnant Tiris Zemmour et Inchiri), `bac_2025_2026_wilaya.csv` couvre 2025 et 2026 (30 lignes), et `etablissements_enseignement_osm.geojson` est une donnée collaborative de 656 points.

## Thèse initiale

En 2023, les opportunités d'emploi mesurées par `taux_chomage_14_64` (RGPH 2023) sont plus favorables à Nouakchott et dans les wilayas urbaines (où se concentrent les diplômés et les établissements) que dans les wilayas rurales du sud-est.  
**Critère de réfutation :** Si la carte montre que les wilayas de Nouakchott affichent des taux de chômage supérieurs ou comparables à ceux du sud-est (Hodh Chargui, Hodh El Gharbi, Assaba, Guidimagha), cette thèse initiale sera réfutée.

## Jointures (prédictions, diagnostic, validation)

- **Prédictions avant code :** Entre `geographic_data.geojson` (15 polygones) et `dataset.csv` (16 lignes), 11 wilayas correspondent exactement, 4 diffèrent par l'orthographe ou un tiret, et `Total` n'a pas de polygone. Une jointure interne sans correction devait donc renvoyer **11 lignes**, et une jointure à gauche **15 lignes dont 4 vides**.
- **Diagnostic et correction :** Le diagnostic JS et `python3 tools/audit_join.py` ont confirmé les 4 écarts (`Guidimakha` → `Guidimagha`, `Nouakchott-*` → `Nouakchott *`) et la ligne `Total` (conservée à part comme référence nationale). La table [starter/table_correspondance.csv](starter/table_correspondance.csv) corrige ces 4 noms sans modifier les fichiers de `data/`.
- **Validation :** Avec `--table-de-correspondance starter/table_correspondance.csv`, l'audit donne **15 wilayas jointes**, **0 polygone sans donnée**, **0 doublon**.
- **Jointure spatiale (`d3.geoContains` + `rembobinerPourD3`) :** Aire maximale des polygones après rembobinage : `0,0198 < 0,1` stéradian (sans rembobinage, chaque polygone couvrirait presque tout le globe `~12,5` sr). Sur **656 points OSM**, **589** tombent dans une wilaya (dont 14 universités à Nouakchott Ouest, 4 à Nouakchott Sud, 1 à Hodh Chargui, 1 au Trarza, 0 dans les autres) et **67** sont hors polygone (`589 + 67 = 656`, identique à `audit_join.py`).

## Indicateur choisi

L'indicateur retenu est **`taux_chomage_14_64`** (taux de chômage déclaré des 14–64 ans en %, `dataset.csv`, 2023). Contrairement au nombre absolu de chômeurs (qui reflète surtout la taille démographique d'une wilaya), ce taux rapporte les chômeurs aux actifs de chaque wilaya et permet de comparer équitablement la tension sur le marché du travail entre wilayas peuplées et peu peuplées.

## Classification

| Méthode (5 classes) | Seuils (%) | Effectifs par classe |
|---|---|---|
| **Ruptures naturelles de Jenks (retenue)** | `21,72 ; 23,91 ; 28,87 ; 35,78` | `[5, 2, 3, 2, 3]` |
| **Quantiles** | `19,43 ; 23,09 ; 25,60 ; 35,78` | `[3, 3, 3, 3, 3]` |
| **Intervalles égaux** | `22,06 ; 26,01 ; 29,95 ; 33,90` | `[6, 4, 2, 0, 3]` (1 classe vide) |

**Justification :** La méthode de **Jenks** est retenue car elle minimise la variance intra-classe et évite la classe vide des intervalles égaux tout en respectant les discontinuités réelles des données. Par exemple, **Nouakchott Ouest (`21,72 %`)** passe de la 2e classe en Jenks à la 2e classe en Quantiles mais avec un saut visuel différent pour **Gorgol (`24,22 %`)** et **Tiris Zemmour (`25,60 %`)**, qui changent de classe entre Jenks (classe 3) et Quantiles (classe 3 vs 4).

## Choix de mise en page

- **Projection :** `d3.geoEqualEarth()` (aires égales) pour que les surfaces colorées respectent les superficies réelles.
- **Carton Nouakchott :** Zoom dédié dans le coin supérieur gauche pour rendre lisibles les 3 wilayas de la capitale, trop petites à l'échelle nationale.
- **Hiérarchie & accessibilité :** Palette séquentielle monochromatique `d3.schemeBlues[5]` lisible en niveaux de gris et par les personnes daltoniennes ; nombres formatés en français (`d3.formatLocale`) ; échelle et flèche du nord non affichées car la carte montre le pays entier, orienté nord en haut, avec une projection à échelle variable selon la latitude.

## Interprétation (Observation, Comparaison, Interprétation, Hypothèse, Preuve, Limite)

- **Observation :** En 2023, le taux de chômage déclaré des 14–64 ans culmine en Adrar (`37,8 %`), à Nouakchott-Sud (`36,0 %`) et à Nouakchott-Nord (`35,8 %`), tandis qu'il est le plus bas à Inchiri (`18,1 %`) et dans le Hodh Chargui (`18,9 %`).
- **Comparaison :** Le taux de Nouakchott-Sud (`36,0 %`) est supérieur de `17,1` points à celui du Hodh Chargui (`18,9 %`) et de `9,6` points à la moyenne nationale (`26,4 %`).
- **Interprétation :** Cela suggère que la recherche active d'emploi déclarée est nettement plus élevée dans les centres urbains et certaines wilayas du nord que dans les wilayas rurales du sud-est.
- **Hypothèse :** Une explication possible serait que l'économie rurale et informelle du sud-est absorbe les personnes dans des activités de subsistance ou les maintient hors de la population active (inactivité), alors qu'en ville les actifs se déclarent plus facilement au chômage ; il faudrait des données sur le sous-emploi et la qualité des emplois pour le tester.
- **Preuve :** Source : `data/dataset.csv` (RGPH 2023), colonnes `taux_chomage_14_64`, `taux_activite_14_64` et `taux_occupation_14_64`.
- **Limite :** Cette conclusion dépend de la définition déclarative du chômage au recensement (26,4 % au niveau national contre 14,04 % dans l'enquête emploi BIT T3 2026) et de l'agrégation par wilaya (MAUP) qui masque les écarts entre moughataas et entre milieux urbain et rural.

## Interactions justifiées

**Six étapes du récit :** (1) Question centrale sur la localisation des opportunités → (2) Contexte national (26,4 % de chômage, RGPH 2023) → (3) Première observation carte + barres → (4) Exploration taux vs effectifs et urbain vs rural → (5) Contre-exemple diplôme universitaire vs chômage → (6) Conclusion prudente.

| Interaction | Question du lecteur à laquelle elle répond | Ce qu'elle révèle | Ce qu'elle peut cacher ou fausser |
|---|---|---|---|
| **Survol / focus clavier (carte, barres, nuage)** | Quelle est la valeur exacte et le poids démographique d'une wilaya ? | La valeur précise, le niveau universitaire et la population exposée (`pop_14_64`). | Une lecture isolée sans comparaison directe avec les autres wilayas. |
| **Clic pour comparer 2 wilayas** | Comment se comparent deux wilayas en taux ET en volume ? | L'écart de taux et la différence d'échelle en effectifs (ex. Adrar vs Nouakchott-Sud). | Les disparités internes à chaque wilaya (urbain/rural). |
| **Bascule Taux / Effectifs (tâche 2.4)** | Où se concentrent physiquement les personnes sans emploi ? | Nouakchott Sud + Nord concentrent près de 149 000 chômeurs, bien plus que l'Adrar (7 230). | En effectifs bruts, masque la tension relative du marché du travail dans les petites wilayas. |
| **Filtre Milieu Urbain / Rural (tâche 2.4)** | Le chômage varie-t-il selon le milieu de résidence ? | Un chômage urbain souvent plus élevé que le rural, et l'absence de milieu rural à Nouakchott. | Des taux ruraux très bas (ex. 2,0 % à Tiris Zemmour) calculés sur de très petits effectifs (`10 720` hab.). |

## Ma thèse mise à l'épreuve

**Ce que je pensais :** Je pensais que Nouakchott et les wilayas urbaines offraient de meilleures opportunités et donc un chômage plus faible que le sud-est rural.  
**La vue qui l'a testée :** La carte, le classement en barres et le nuage de points (`part_universite_10_plus` vs `taux_chomage_14_64`) dans `partie2.html`.  
**Conclusion révisée (thèse abandonnée puis nuancée) :** En 2023 (`dataset.csv`), Nouakchott-Sud (`36,0 %`) et Nouakchott-Nord (`35,8 %`) affichent au contraire un chômage déclaré bien plus élevé que le Hodh Chargui (`18,9 %`) ou le Guidimagha (`19,4 %`). Seule Nouakchott-Ouest (`21,7 %`, `13,8 %` de niveau universitaire) fait exception au sein de la capitale. La concentration des diplômés et des emplois à Nouakchott s'accompagne donc d'un fort chômage déclaré, sans qu'on puisse conclure à un lien causal au niveau individuel (erreur écologique).

## Réponses Q1 à Q20

- **Q1.** Une jointure interne supprime silencieusement les 4 wilayas dont le nom diffère (`Guidimagha`, `Nouakchott Nord/Ouest/Sud`) : elles disparaissent de la carte (trous blancs) et sont exclues de toute moyenne calculée sur les données jointes. C'est plus dangereux qu'une erreur bloquante car le graphique semble fonctionner normalement tout en étant faux.
- **Q2.** Joindre `bac_2025_2026_wilaya.csv` aux 15 polygones donne **30 lignes** (cardinalité `n:1`, deux années 2025 et 2026 par wilaya). Sur une carte, chaque polygone est dessiné deux fois (l'une recouvre l'autre) et une somme sur les lignes jointes additionnerait 2025 et 2026. On rend la clé unique en filtrant sur une année (`d.annee === 2026`) ou en agrégeant/pivotant par année.
- **Q3.** `eds_2019_2021_regions.csv` compte 14 lignes car l'enquête regroupe `Tiris Zemmour` et `Inchiri` en une seule région (`Tiris Zemour et Inchiri`, cardinalité `1:n`). On n'a pas le droit d'attribuer cette moyenne commune à chaque wilaya séparément sans avertir, car leurs situations diffèrent. Deux solutions honnêtes : (a) fusionner géométriquement les deux polygones pour la carte EDS (coût : géométrie différente des autres cartes) ; (b) laisser les deux wilayas avec un symbole/légende explicite « valeur régionale groupée » (coût : lecture plus complexe).
- **Q4.** `dataset.csv` = 2023, `eds_2019_2021_regions.csv` = 2019–2021, `bac_2025_2026_wilaya.csv` = 2025 et 2026. Le sous-titre doit mentionner explicitement les trois sources et leurs années distinctes. Non, une population projetée de 2022 (`bonus/population_2022_codps.csv`) ne doit pas servir de dénominateur aux admis du bac 2025 : décalage temporel de 3 ans et population totale au lieu des inscrits/présents de 2025.
- **Q5.** Dans `dataset.csv`, `taux_chomage_14_64` est en pourcentage `0–100` (`26,43`) alors que `taux_analphabetisme_15_plus` est en proportion `0–1` (`0,3069` = 30,69 %). Les placer sur le même axe ou écrire « % » sans multiplier la proportion par 100 ferait apparaître l'analphabétisme autour de `0,3 %` au lieu de `30,7 %`, une erreur d'un facteur 100.
- **Q6.** Non, ce ne sont pas des zéros : pour OpenStreetMap (`amenity="university"`), `0` signifie « aucun établissement cartographié par les bénévoles » (absence de donnée collaborative, pas absence certaine d'université) ; pour Nouakchott (`taux_chomage_14_64_rural` = `null`), le milieu rural n'existe pas (100 % urbain). Sur la carte, on distingue ces cas par un motif hachuré ou une couleur dédiée hors palette (« Donnée absente / sans objet ») en testant `v == null` avant tout calcul.
- **Q7.** Non : **Nouakchott-Sud** a le plus grand nombre de personnes en emploi (`occupes_14_64` = `137 682,8`), mais son `taux_occupation_14_64` n'est que de `34,69 %`, contre `56,86 %` à **Inchiri** (qui n'a que `11 715,1` occupés).
- **Q8.** Sur une carte en aplats du nombre de chômeurs, une grande wilaya ou une wilaya très peuplée paraît plus foncée simplement parce que sa population totale est élevée (biais visuel de surface et de volume). Pour un nombre absolu, la représentation adaptée est la carte en **cercles proportionnels** (`d3.scaleSqrt`) ou en barres.
- **Q9.** Avec 15 wilayas et 5 classes, les quantiles placent **exactement 3 wilayas** dans la classe la plus foncée, quelles que soient les valeurs. Cela peut regrouper des valeurs éloignées ou séparer artificiellement des valeurs très proches (ex. `23,09 %` et `23,91 %`). À l'inverse, les intervalles égaux créent une classe vide (`[29,95 ; 33,90[`) à cause des valeurs extrêmes.
- **Q10.** Avec `taux_chomage_14_64` : des **intervalles égaux** (ou Jenks) avec un seuil haut isolent 3 wilayas en difficulté (`Adrar`, `Nouakchott-Sud`, `Nouakchott-Nord` ≥ 35,8 %), suggérant « quelques wilayas en difficulté ». Une classification en **2 classes** autour de la médiane (`23,9 %`) ou des quantiles coupe la carte en deux blocs (« un pays coupé en deux »). Aucune n'est mathématiquement « fausse », mais le choix des seuils oriente le message.
- **Q11.** Écarts au national (`taux_chomage_14_64` = `26,43 %`, `taux_occupation_14_64` = `36,22 %`) : `Hodh Chargui` = `-7,49` pts en chômage mais `+1,05` pt en occupation ; `Guidimagha` = `-7,06` pts en chômage mais `+0,97` pt en occupation. Le premier écart est grand parce que leur `taux_activite_14_64` est faible (`45,98 %` et `46,13 %` vs `49,24 %`) : beaucoup de personnes sont inactives. `Inchiri` fait exception (`-8,31` pts en chômage et `+20,64` pts en occupation = `56,86 %`) grâce à un taux d'activité très élevé (`69,44 %`). Un chômage faible ne suffit donc pas à prouver un marché du travail solide.
- **Q12.** Exemple du **Trarza** (`dataset.csv`) : chômage d'ensemble `23,09 %`, urbain `28,27 %`, rural `20,49 %` (ou **Inchiri** : ensemble `18,12 %`, urbain `37,34 %`, rural `3,62 %`). La valeur unique de la wilaya masque des écarts considérables entre ville et campagne ; une valeur unique nationale (`26,43 %`) masque toutes les disparités territoriales et sectorielles.
- **Q13.** L'infobulle doit afficher la population concernée pour éviter de mettre sur le même plan un taux sur une petite population et un taux sur un grand bassin d'emploi. Exemple : **Adrar** (`37,84 %` de chômage pour `7 230` chômeurs et `41 580` personnes de 14–64 ans) et **Nouakchott-Sud** (`35,99 %` pour `77 419` chômeurs et `396 872` personnes de 14–64 ans) ont des taux voisins mais des effectifs qui diffèrent d'un facteur **> 10** (`77 419 / 7 230 ≈ 10,7`).
- **Q14.** La page s'ouvre sur les **taux de chômage** (ensemble, palette séquentielle bleue). Si elle s'ouvrait par défaut sur les **effectifs**, le lecteur qui n'interagit pas retiendrait uniquement Nouakchott (`165 905` chômeurs sur les 3 wilayas) et ignorerait la tension relative en Adrar (`37,84 %`) ou au Tagant (`28,87 %`).
- **Q15.** En milieu rural, **Tiris Zemmour** a le taux le plus bas (`2,02 %`), mais sur seulement **`10 720,04` habitants ruraux** (suivi d'Inchiri : `3,62 %` sur `10 527,04` hab. ruraux). Il ne faut surtout pas le mettre en titre sans mentionner le faible effectif. De même, dans `eds_2019_2021_regions.csv`, les effectifs non pondérés sont faibles dans certaines régions (ex. `Dakhlet Nouadhibou` : 643 femmes, 344 hommes ; `Adrar` : 247 hommes), ce qui élargit la marge d'erreur.
- **Q16.** Non : les wilayas avec le plus fort niveau universitaire (`Nouakchott-Ouest` 13,80 %, `Nouakchott-Nord` 5,79 %, `Inchiri` 5,54 %, `Nouakchott-Sud` 4,55 %) n'ont pas toutes le chômage le plus bas (`Nouakchott-Sud` = 35,99 %, `Nouakchott-Nord` = 35,78 %). Même s'il y avait une corrélation négative, on ne pourrait pas dire que « former plus » réduit le chômage (erreur écologique) ; il faudrait des données individuelles longitudinales (taux de chômage par diplôme).
- **Q17.** Densité (`population / area_sqkm`) : `Nouakchott-Nord` (`2 809,9` hab/km²) et `Nouakchott-Sud` (`1 835,6` hab/km²) contre `0,32` hab/km² en Adrar et `3,43` au Hodh Chargui. Le fait d'être urbain et dense concentre à la fois les universités, l'accès à l'emploi formel (donc la déclaration active de chômage selon les normes) et les diplômés, jouant le rôle de facteur de confusion.
- **Q18.** On ne peut pas conclure directement à un lien causal entre l'usage d'internet (`eds_2019_2021_regions.csv`) et le taux d'occupation (`dataset.csv`) : (1) décalage d'années (2019–2021 vs 2023), (2) 14 régions EDS fusionnées vs 15 wilayas, (3) enquête par sondage vs recensement exhaustif, (4) populations différentes (femmes 15–49 ans / hommes 15–59 ans vs population 14–64 ans).
- **Q19.** Une interaction qui filtrerait uniquement les wilayas hors Nouakchott ou masquerait l'Adrar ne pourrait que confirmer une thèse simpliste. Une vraie interaction de test (comme le nuage de points complet ou la bascule taux/effectifs) affiche toutes les wilayas et permet d'observer les contre-exemples.
- **Q20.** Le titre cite **`26,4 %`** (issu de `dataset.csv`, RGPH 2023, 14–64 ans, déclaration au recensement). Le sous-titre doit préciser cette source, la population (14–64 ans) et l'année (2023). On ne peut pas comparer directement la carte aux autres taux nationaux (`14,04 %` enquête emploi BIT ANSADE T3 2026 ; `12,1 %` ILOSTAT 15+ 2025 ; `10,3 %` modèle Banque mondiale 15+ 2025) car les périodes, âges et méthodes (déclaratif vs BIT) diffèrent.

## Recommandation (250 à 350 mots)

Pour concentrer efficacement les efforts publics d'emploi et de formation en Mauritanie, l'organisme doit éviter de piloter son action sur un seul indicateur agrégé et combiner une approche par **volumes** et une approche par **taux**.

Premièrement, en termes de **volumes absolus**, la priorité démographique se situe à Nouakchott : selon le recensement RGPH 2023 (`data/dataset.csv`), **Nouakchott-Sud** (`77 419` chômeurs déclarés, taux de `36,0 %`) et **Nouakchott-Nord** (`71 672` chômeurs, taux de `35,8 %`) concentrent à elles deux près de `149 090` personnes sans emploi en recherche active, comme le montre la bascule en cercles proportionnels de la vue interactive (`partie2.html`). Des programmes d'insertion professionnelle, d'accompagnement vers l'emploi formel et de passerelles université-entreprise y touchent le plus grand nombre d'actifs.

Deuxièmement, en termes de **taux relatifs**, la carte choroplèthe (`partie1.html`) révèle une tension critique en **Adrar** (`37,8 %` de chômage déclaré et seulement `28,6 %` d'occupation des 14–64 ans) et au **Tagant** (`28,9 %` de chômage), mais sur des effectifs beaucoup plus modestes (`7 230` chômeurs en Adrar). À l'opposé, les wilayas du sud-est comme le **Hodh Chargui** (`18,9 %` de chômage) et le **Guidimagha** (`19,4 %`) présentent des taux de chômage plus bas, mais un taux d'activité faible (`46,0 %` et `46,1 %`) et une part de niveau universitaire très réduite (`0,39 %`).

**Limites et vérifications préalables :** Ces constats reposent sur les déclarations au RGPH 2023 (`26,4 %` de chômage national, contre `14,04 %` dans l'enquête emploi BIT T3 2026) et sont agrégés par wilaya (MAUP). De plus, aucune relation causale directe ne permet d'affirmer que « former plus » réduirait mécaniquement le chômage (erreur écologique). Avant d'allouer les budgets, il faudrait vérifier sur le terrain la part du sous-emploi rural, les taux de chômage **par niveau de diplôme** au niveau individuel, et la capacité d'absorption économique locale de chaque wilaya.

## Journal IA

| Tâche | Outil | Demande (résumée) | Gardé | Vérification | Modifié ou rejeté, et pourquoi |
|---|---|---|---|---|---|
| 1.2, 1.3 | Assistant IA | Vérifier la logique de jointure attributaire et spatiale D3 v7 (`d3.geoContains`, `rembobinerPourD3`) | Structure des fonctions de jointure à gauche et comptage OSM | Exécution de `tools/audit_join.py` et contrôle console (`589 + 67 = 656`, aire `< 0,1` sr) | Rejeté l'idée d'ignorer la ligne `Total` silencieusement : conservée explicitement pour la référence nationale. |
| 1.5, 1.6 | Assistant IA | Mise en page carte Equal Earth + carton Nouakchott + légende Jenks | Projection `geoEqualEarth`, carton zoomé, `d3.formatLocale` | Vérification visuelle dans le navigateur, contrôle des bornes exactes sur `dataset.csv` | Modifié le placement du carton pour qu'il ne chevauche aucune wilaya ni étiquette sur la côte ouest. |
| 2.2–2.5 | Assistant IA | Code D3 v7 pour vues liées (carte, barres `.join()`, nuage contre-exemple, bascule 2.4) | État partagé `etat`, fonction `mettreAJour()`, hachures `url(#hachures)` et accessibilité clavier | Test console sans erreur, test responsive à 375 px, vérification des chiffres affichés vs `dataset.csv` | Rejeté toute valeur par défaut sans avertissement en milieu rural : ajout d'un bandeau d'alerte explicite pour `< 15 000` hab. |
