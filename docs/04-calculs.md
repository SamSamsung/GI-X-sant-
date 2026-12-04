# 4. Calculs : modèle de données, objectifs, scores, alertes

> Référence fonctionnelle de **tous** les calculs de l'application. Le code fait foi : chaque section indique le fichier correspondant dans `packages/core/src/`. Les valeurs sont arrondies à l'affichage, pas pendant le calcul.

---

## 4.1 Modèle de données (résumé)

Fichier : `types.ts`. Toutes les sources (Garmin, Polar, saisie, IA) sont converties dans ce format interne unique.

| Entité | Contenu principal | Origine |
|---|---|---|
| `User` | rôle (`operator`, `doc`, `chief` v2), nom, indicatif | — |
| `OperatorProfile` | `personal` (sexe, date de naissance, taille, poids, masse grasse, activité, séances/semaine, besoin de sommeil, alimentation), `goal` (type, rythme, poids visé), boissons, modules, rappels | saisie |
| `Device` + `CalibrationProfile` + `NormalizationConfig` | montre, bague, bracelet ou téléphone ; appairage, fin de calibration (+ 7 j), dernière synchro ; facteurs personnels ; modèle de référence et facteurs par modèle | auto |
| `SleepSession` | début, fin, phases (éveil, paradoxal, léger, profond), VFC, FC repos, ressenti au réveil | auto / saisie |
| `DailyMetrics` | pas, kcal actives, FC repos, stress, énergie (Body Battery / recharge), température | auto |
| `Activity` | type, durée, FC moyenne, kcal, charge, effort ressenti (RPE) | auto / saisie |
| `Meal` + `MealItem` | aliments, grammes, macros, index glycémique | IA / saisie |
| `HydrationLog` | volume, boisson, électrolytes | saisie |
| `CheckIn` | humeur, douleurs (zone + intensité 1-5), séance liée | saisie |
| `Injury`, `ReturnPlan`, `Exercise`, `ExerciseCompletion` | Récupération, phases, exercices, validations + douleur | Doc / opérateur |
| `TimelineEvent`, `CalendarItem` | historique, rendez-vous, entraînements | tous |
| `AuditEntry`, `AccessLogEntry` | qui a fait quoi, qui a consulté quoi | système |

Chaque donnée porte une **origine** (`auto` montre, `estimated` IA, `manual` saisie), affichée par une icône. Une donnée corrigée garde sa **valeur d'origine** (`edited.original`) et affiche un badge « Modifié ».

---

## 4.2 Objectifs personnels (cibles quotidiennes)

Fichier : `goals.ts`. Les cibles sont **recalculées à chaque lecture**, à partir du profil, de l'objectif et de l'entraînement réel. Elles ne sont jamais figées.

### Métabolisme de base (BMR)
- **Masse grasse connue → Katch-McArdle** : `BMR = 370 + 21,6 × masse maigre`, avec masse maigre = poids × (1 − masse grasse %).
- **Sinon → Mifflin-St Jeor** : `BMR = 10 × poids (kg) + 6,25 × taille (cm) − 5 × âge (ans) + 5` pour un homme, `− 161` pour une femme.

*Exemple : homme, 80 kg, 180 cm, 31 ans → 800 + 1125 − 155 + 5 = **1 775 kcal**.*

### Dépense totale (TDEE)
`TDEE = BMR × facteur d'activité hors entraînement + dépense d'entraînement moyenne`

| Activité hors entraînement | Facteur |
|---|---|
| Sédentaire (bureau) | 1,20 |
| Peu actif (bureau + marche) | 1,375 |
| Actif (debout une bonne partie de la journée) | 1,50 |
| Très actif (terrain, port de charge, gardes) | 1,65 |

**Dépense d'entraînement** :
- **Cas général** : moyenne quotidienne des kcal de séance sur les **14 derniers jours** (montre et séances saisies). Une séance sans kcal compte `durée × 8`, ou `durée × RPE × 1,2` si l'effort ressenti est connu.
- **Moins de 3 séances enregistrées sur 14 jours** : estimation `séances/semaine × 450 kcal ÷ 7`.

### Ajustement selon l'objectif

| Objectif | Énergie (douce / standard / rapide) | Protéines | Lipides | Pas/jour | Sommeil |
|---|---|---|---|---|---|
| Maintien & performance | × 1 | 1,6 g/kg | 1,0 g/kg | 10 000 | — |
| Prise de masse | × 1,05 / 1,10 / 1,15 | 1,8 g/kg | 1,0 g/kg | 8 000 | + 30 min |
| Sèche | × 0,88 / 0,80 / 0,75 | 2,2 g/kg (ou **2,5 g/kg de masse maigre** si connue) | 0,8 g/kg | 12 000 | — |
| Recomposition | × 0,97 / 0,95 / 0,92 | 2,0 g/kg | 0,9 g/kg | 10 000 | — |
| Endurance | × 1,03 / 1,05 / 1,08 | 1,6 g/kg | 1,0 g/kg | 10 000 | + 30 min |
| Reprise après blessure | × 1 | 2,0 g/kg | 1,0 g/kg | 7 000 | + 30 min |

Garde-fous :
- **Écart à la dépense** : un déficit est plafonné à **750 kcal/j**, un surplus à **500 kcal/j**.
- **Protéines** : arrondies à 5 g.
- **Lipides** : `max(g/kg × poids, 20 % de l'énergie)`.
- **Glucides** : le reste, soit `(kcal − 4 × protéines − 9 × lipides) ÷ 4`. S'il reste moins de 2 g/kg, on réduit les lipides jusqu'au plancher de 20 %.

### Sommeil, séances, eau
- **Besoin de sommeil** :
  - base selon l'âge : moins de 18 ans 9 h · 18-25 ans 8 h 30 · 26-64 ans 8 h · 65 ans et plus 7 h 30 ;
  - **+ 30 min** si 5 séances ou plus par semaine, + le bonus de l'objectif (voir tableau), avec un maximum de + 60 min ;
  - l'opérateur peut fixer lui-même la valeur (entre 6 h et 11 h).
- **Séances par semaine** : celles déclarées dans « Mon compte ».
- **Eau de base** : 35 mL/kg (hors effort et chaleur, voir 4.4).
- **Poids visé** : durée estimée = écart de poids ÷ (écart calorique quotidien × 7 ÷ 7 700), en partant du repère « 7 700 kcal ≈ 1 kg de masse grasse ».

---

## 4.3 Les 5 scores

Fichiers : `scoring/common.ts` (agrégation) et `scoring/index.ts` (composantes).

### Règle commune
Chaque score est la moyenne pondérée de composantes notées de 0 à 100. **100 est toujours le meilleur niveau**, y compris pour Douleur, où 100 veut dire aucune douleur.

```
score      = Σ(poids × note) ÷ Σ(poids des composantes disponibles)
couverture = Σ(poids disponibles) ÷ Σ(poids applicables)
fiabilité  = couverture × fraîcheur
```
- **Composante sans donnée** : elle est exclue de la moyenne et fait baisser la couverture.
- **Composante « non applicable »** (par exemple la rééducation sans Plan de retour) : elle sort aussi du dénominateur de la couverture.
- **Couverture < 35 %** : le score affiche **« — »**, jamais 0.
- **Fiabilité** : élevée à partir de 0,75 · moyenne à partir de 0,5 · faible en dessous.
- **Fraîcheur montre** (heures depuis la dernière synchro) : 30 h ou moins → 1 · 54 h ou moins → 0,7 · 78 h ou moins → 0,45 · au-delà → 0,25.
- **Donnée montre manquante aujourd'hui** : on reprend la plus récente des **3 derniers jours**. Sa fraîcheur vaut 1 si elle est du jour, 0,7 à 1 jour, 0,45 à 2 jours, 0,3 à 3 jours.
- **Score provisoire** : Sommeil, Forme et Santé sont marqués « provisoires » pendant la **calibration** (7 jours après l'appairage d'une montre).
- **Impact d'un facteur** (écran de détail) : `(note − 75) × poids ÷ Σpoids`. Positif, il fait monter le score ; négatif, il le fait baisser.
- **Tendance 7 jours** : écart = score du jour − moyenne des 7 jours précédents. Flèche ↑ au-delà de + 3, ↓ en dessous de − 3, → entre les deux. Il faut au moins 3 jours d'historique.

### Sommeil (nuit du jour)

| Composante | Poids | Note |
|---|---|---|
| Durée | 35 | 100 si le besoin est atteint, sinon `100 − (manque ÷ besoin) × 140`. Une sieste ajoute jusqu'à 30 min. |
| Profond & paradoxal | 25 | `50 × min(1, profond% ÷ 18 %) + 50 × min(1, paradoxal% ÷ 22 %)`. Inconnue si la nuit est saisie à la main. |
| Continuité | 15 | efficacité = sommeil ÷ (sommeil + éveil) ; note = `(efficacité − 0,75) ÷ 0,20 × 100` |
| Régularité | 15 | écart-type de l'heure de coucher sur 7 nuits : `100 − (écart-type en min − 15) × 1,5` (3 nuits minimum) |
| Ressenti au réveil | 10 | `(ressenti − 1) × 25`, facultatif |

Le besoin de sommeil vient de 4.2.

### Forme (capacité à encaisser de l'intensité aujourd'hui)

| Composante | Poids | Note |
|---|---|---|
| VFC vs ta base | 30 | `70 + (VFC nuit ÷ moyenne 28 j − 1) × 150` |
| FC au repos | 15 | `80 − (FC repos − moyenne 28 j) × 6` |
| Énergie au réveil | 15 | Body Battery (Garmin) ou recharge SNA convertie (Polar : `50 + charge × 4,5`) |
| Équilibre de charge | 20 | rapport charge 7 j ÷ charge 28 j (moyennes quotidiennes) : 100 entre 0,8 et 1,3 · en dessous `100 − (0,8 − r) × 120` · au-dessus `100 − (r − 1,3) × 200` |
| Activité d'hier | 10 | `100 × pas ÷ objectif de pas` (objectif de 4.2) |
| Séances vs objectif | 10 | `100 × séances des 7 derniers jours (≥ 20 min) ÷ séances visées par semaine`, plafonné à 100 |

Précisions :
- **Ligne de base** : moyenne des 28 jours précédents, au moins 5 valeurs.
- **Charge d'une séance (montre)** : TRIMP de Banister, `durée × x × 0,64 × e^(1,92 x)` avec `x = (FC moy. − 55) ÷ (190 − 55)`.
- **Charge d'une séance saisie** : sRPE, `durée × effort ressenti (1-10) ÷ 4`, ce qui la ramène à l'échelle du TRIMP.

### Douleur (100 = aucune douleur)

| Composante | Poids | Note |
|---|---|---|
| Douleurs signalées | 60 | Dernière intensité par zone sur 7 jours, atténuée selon l'âge de la déclaration (× 1 le jour même, × 0,85 à 1 jour, × 0,7 au-delà). Note = `100 − pire × 18 − 4 × (nombre de zones − 1)`. Un « Rien à signaler » efface les déclarations plus anciennes. |
| Récupération en cours | 25 | Aucune blessure : 100 · sévérité 1/2/3 : 70 / 45 / 20, + 30 × avancement du plan (phase terminée = 1, phase en cours = 0,5) |
| Ressenti après exercices | 15 | `100 − douleur moyenne après exercice (3 jours) × 18` ; non applicable sans Plan de retour |

Fraîcheur selon l'ancienneté du dernier ressenti : 1 jour ou moins → 1 · 3 jours ou moins → 0,7 · 7 jours ou moins → 0,45.

### Nutrition

| Composante | Poids | Note |
|---|---|---|
| Protéines | 30 | `100 × protéines ÷ (objectif × fraction de journée)` |
| Énergie | 20 | rapport = kcal ÷ (objectif × fraction). 100 dans la **fenêtre de l'objectif**, en dessous `100 − (bas − r) × 150`, au-dessus `100 − (r − haut) × 200` |
| Équilibre glucides / lipides | 20 | `100 − (|glucides% − cible%| + |lipides% − cible%|) × 200`, en part de l'énergie |
| Hydratation | 30 | `100 × bu ÷ (part à boire × fraction)` ; inconnue si aucune boisson n'est notée |

Précisions :
- **Fraction de journée** : `(heure − 7) ÷ 14`, bornée entre 0,15 et 1. Elle vaut 1 pour les jours passés, et sert à ne pas pénaliser le matin.
- **Fenêtre d'énergie** : maintien 90-110 % · prise de masse 95-115 % · sèche 88-103 % · recomposition 90-105 % · endurance 92-112 % · reprise 92-110 %.
- **Aucun repas noté** : les trois composantes alimentaires sont inconnues, pas nulles.

### Santé (état général)

| Composante | Poids | Note |
|---|---|---|
| Stress | 25 | `100 − stress moyen de la veille` (Garmin, 0-100) |
| Humeur | 15 | `(humeur − 1) × 25`, dernier ressenti des dernières 24 h |
| Sommeil | 20 | score Sommeil |
| Douleur | 15 | score Douleur |
| Nutrition | 10 | score Nutrition |
| Plan de retour suivi | 15 | `100 × exercices validés sur 7 jours ÷ (exercices/jour × 7)` ; non applicable sans plan |

Échelle d'humeur : 🪫 À plat (1) · 😮‍💨 Entamé (2) · 😐 RAS (3) · 👊 Opérationnel (4) · 💪 Au max (5).

### Couleur des notes
Le dégradé est continu : rouge 0, rouge doux 30, orange 45, orange-jaune 60, jaune 70, vert-jaune 80, vert 90, vert franc 100. On interpole entre deux paliers voisins. Le texte donne aussi la zone (verte ≥ 80, jaune ≥ 65, orange ≥ 45, rouge en dessous).

---

## 4.4 Hydratation et glycémie estimées

**Hydratation** (`hydration.ts`) :
- `besoin = 35 mL × poids + chaleur + eau perdue en séance` ;
- **eau perdue en séance**, séance par séance :
  - la valeur de la montre quand elle la donne (Garmin : « eau perdue estimée ») ;
  - sinon `kcal d'effort ÷ 700 × 1 000 mL × (1 + 0,04 × (T − 24))`, le facteur chaleur ne s'appliquant qu'au-delà de 24 °C ;
- `chaleur = (T − 26) × 70 mL` au-delà de 26 °C ;
- **à boire** = `80 % × (35 mL × poids + chaleur)` + **100 % de l'eau perdue en séance**. Les aliments apportent environ 20 % de l'eau de base, mais ne compensent pas la sueur : elle se boit en entier ;
- le tableau de bord affiche le détail : base, eau perdue par séance et son origine (montre ou estimation) ;
- la « forte chaleur » est signalée à partir de 27 °C.

**Glycémie estimée** (`nutrition.ts`) — sans capteur, la courbe donne des **valeurs estimées en g/L** (badge « Estimation ») pour montrer la *forme* de la journée ; ce n'est pas une mesure :
- **charge glycémique d'un repas** : `CG = Σ IG × glucides ÷ 100` ;
- **base à jeun** 0,88 g/L ; chaque repas ajoute une montée progressive en S : `CG × 0,014 × (t ÷ 45)² × e^(2 × (1 − t ÷ 45))` (pic ≈ 45 min après) ;
- après un repas chargé (CG > 15), **creux réactionnel** vers 2 h 30 : `− min(0,25 ; (CG − 15) × 0,012)` en cloche ;
- un point toutes les 10 min ; **zones** : bas < 0,70 · cible 0,70 – 1,40 · haut > 1,40 g/L ;
- **lissage de la journée** : « courbe lisse » (écart ≤ 0,30 g/L, dans la cible), « quelques vagues » (écart > 0,30), « pic marqué » (au-dessus de 1,40 ou sous 0,70), avec un conseil adapté. Le but expliqué à l'opérateur : une courbe la plus lisse possible ;
- **prévision** : trait plein jusqu'à « maintenant », puis **pointillés** jusqu'à 4 h après le dernier repas (« pic attendu vers 13h45 »). Calcul local, sans IA.

**Modifier un repas** (Historique › Nutrition) : on peut changer les quantités, retirer un aliment ou **ajouter un plat**. Les apports du plat ajouté sont calculés comme à la saisie (API Claude si une clé est configurée, sinon le référentiel interne). Le total du repas s'affiche en direct ; une fois enregistré, les apports du jour, le score Nutrition et la courbe glycémique sont recalculés.

---

## 4.5 Repas : agent IA en 2 étapes

Fichiers : `packages/ai/src/index.ts`, `meal-ai.ts`.
1. **Reconnaissance** : photo réduite à 1 280 px en JPEG, ou description texte. L'API Claude (`claude-opus-5-5`, sortie structurée) renvoie le plat et les aliments avec leurs grammes. L'opérateur corrige les noms et les quantités.
2. **Calcul** : la liste confirmée part à l'API Claude, qui renvoie protéines, glucides, lipides, kcal et IG par aliment. Le repas est ajouté à l'historique.

**Correction ultérieure** : macros recalculées **au prorata des grammes** (`scaleItem`).

**Sans clé API** : simulation avec le référentiel interne de 26 aliments.
- Les macros sont ramenées à 100 g.
- Un aliment inconnu reçoit une densité par défaut : 8 g de protéines, 15 g de glucides, 6 g de lipides et 150 kcal pour 100 g.

---

## 4.6 Référentiel capteurs et calibration

Fichiers : `normalization.ts`, `calibration.ts`, `sources.ts`. Détail complet dans `docs/05-capteurs-synchronisation.md`.
- **Conversion** : toutes les mesures sont ramenées au **modèle de référence** par `valeur × facteur (+ décalage)`. Un modèle qui mesure 20 % de sommeil en moins reçoit **× 1,25** (1 ÷ 0,8), pas × 1,2.
- **Ordre des facteurs** : personnels (appris en 7 jours) → modèle (table de l'organisation, saisie ou apprise sur la cohorte) → marque → aucun.
- **Apprentissage** : rapport des moyennes sur les jours portés en même temps qu'un autre capteur (au moins 3 paires), sinon comparaison à la ligne de base des 28 jours précédents. Pour la FC repos, différence des moyennes.
- **Données brutes conservées** : la conversion se fait à la lecture, et un facteur modifié recalcule tout l'historique.
- **Plusieurs capteurs** : arbitrage par catégorie (sommeil et cœur : bague → bracelet → montre ; pas : montre d'abord) ; les séances qui se chevauchent sur au moins 50 % sont fusionnées.

---

## 4.7 Série, badges, ressenti après séance

- **Jour actif** : il y a une synchro montre, un ressenti, un repas, une boisson ou un exercice. La série compte les jours actifs consécutifs. La journée en cours ne la casse jamais.
- **Badges** : séries de 7, 21, 50 et 100 jours ; « Semaine protéinée » (objectif de protéines atteint à 90 % ou plus, 5 jours sur 7) ; « Maître du sommeil » (5 nuits de 7 h 30 ou plus sur 7).
- **« Comment tu te sens ? »** : la carte s'affiche après la **dernière séance terminée** depuis moins de 12 h et sans ressenti noté.

---

## 4.8 Alertes médecin

Fichier : `alerts.ts`. Elles sont calculées à la volée et triées par niveau (« à traiter » > « à surveiller » > info). Elles ne sont jamais montrées à l'opérateur.

| Règle | Condition | Niveau |
|---|---|---|
| Absence de données | pas de synchro depuis 48 h ou plus | à traiter si aucune saisie non plus depuis 48 h, sinon à surveiller (info entre 30 et 48 h) |
| Score en chute | Santé du jour au moins 15 points sous sa moyenne 7 jours (4 jours minimum) | à surveiller |
| Douleur persistante | même zone à 3/5 ou plus, au moins 3 fois en 5 jours | à traiter sans blessure enregistrée, à surveiller sinon |
| Douleur récurrente | zone signalée sur plus de 6 jours, sans blessure | à surveiller |
| Rééducation non suivie | 2 jours consécutifs sans exercice pendant une phase en cours | à surveiller |
| Partage révoqué | consentement retiré | info |

---

## 4.9 Rappels

Fichier : `reminders.ts`. Il y a au plus **N rappels par jour** (3 par défaut, réglable de 1 à 6), jamais entre 22 h et 7 h, et chacun n'est notifié qu'une fois. Ordre de priorité :
1. Rendez-vous dans l'heure.
2. Montre non synchronisée depuis 48 h.
3. Ressenti après la dernière séance.
4. Séance de Récup du jour, à partir de 17 h, si rien n'est validé.
5. Rendez-vous le lendemain, à partir de 18 h.
6. Boisson : forte chaleur ou séance il y a moins de 2 h, et bu < 70 % de l'objectif à cette heure.
7. Photo du déjeuner, entre 13 h 30 et 16 h, si aucun repas n'est noté.

---

## 4.10 Plan de retour

Fichier : `rehab.ts`. Durée des 4 phases (Protéger → Remobiliser → Renforcer → Retour terrain) selon la sévérité :
- **Légère** : 2 / 5 / 7 / 7 jours.
- **Modérée** : 5 / 9 / 14 / 14 jours.
- **Sévère** : 10 / 18 / 24 / 21 jours.

Les exercices dépendent de la zone (genou, cheville, épaule, dos, hanche, poignet). Le statut de chaque phase est recalculé chaque jour à partir de ses dates.

Quand le Doc décale une phase (± jours), les phases suivantes glissent d'autant et les jalons du calendrier sont régénérés.
