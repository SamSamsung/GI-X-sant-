# 5. Capteurs, synchronisation et référentiel

> Objectif : **des données comparables**, quel que soit l'appareil porté. Toutes les mesures sont ramenées à un **modèle de référence** de l'organisation. Quand un opérateur porte plusieurs capteurs, on choisit la meilleure source pour chaque type de donnée.

Code :
- `packages/core/src/providers/` : un adaptateur par marque ;
- `normalization.ts` : le référentiel ;
- `sources.ts` : l'arbitrage entre capteurs ;
- `calibration.ts` : la période de 7 jours.

---

## 5.1 Intégration par marque

| Capteur | Accès aux données | Authentification | Réception | Données utilisées | État dans le prototype |
|---|---|---|---|---|---|
| **Garmin** (montres) | Garmin Health API (programme partenaire) | OAuth (jetons par utilisateur) | **Webhooks push** par type de résumé : `dailies`, `sleeps`, `hrv`, `stressDetails`, `activities` | sommeil et phases, VFC, FC repos, stress, Body Battery, pas, kcal, séances | Adaptateur ✅, mock au format réel ✅, accès réel 🔌 (validation partenaire) |
| **Apple Watch** | **Pas d'API cloud.** Lecture de HealthKit sur l'iPhone par une **petite app compagnon iOS** (« background delivery »), qui envoie des lots au serveur interne | autorisations HealthKit sur l'iPhone + compte interne | push depuis l'iPhone (à chaque nouvelle donnée, réseau disponible) | `sleepAnalysis` (core, deep, REM, awake), `heartRateVariabilitySDNN`, `restingHeartRate`, `stepCount`, `activeEnergyBurned`, séances (`HKWorkout`) | Adaptateur ✅, mock ✅, app iOS 🔌 (à développer) |
| **WHOOP** (bracelet) | WHOOP Developer API v2 | OAuth 2.0 | **Webhooks** (`recovery.updated`, `sleep.updated`, `workout.updated`) puis lecture `/v2/recovery`, `/v2/activity/sleep`, `/v2/activity/workout` | sommeil (totaux par phase), récupération %, VFC (RMSSD), FC repos, séances (strain, FC, kJ) · **pas de compteur de pas** | Adaptateur ✅, mock ✅, accès réel 🔌 (compte développeur) |
| **Oura Ring** (bague) | Oura API v2 | OAuth 2.0 | **Webhooks d'abonnement** (create/update/delete) puis lecture `/v2/usercollection/sleep`, `daily_readiness`, `daily_activity`, `workout` | sommeil (phases par tranche de 5 min), VFC et FC nocturnes, readiness, pas, séances auto-détectées | Adaptateur ✅, mock ✅, accès réel 🔌 (application Oura) |
| **Polar** | Polar AccessLink v3 | OAuth 2.0 | notification puis pull | sommeil (hypnogramme), recharge nocturne (VFC, SNA), pas | Adaptateur ✅, mock ✅ |
| **Android / autres bagues** (Samsung, Pixel, Galaxy Ring, Ultrahuman…) | Health Connect sur le téléphone, via la même app compagnon (version Android) | autorisations Health Connect | push depuis le téléphone | mêmes catégories qu'Apple | Déclaré, adaptateur à écrire (même contrat) |

**Ajouter une marque = écrire un adaptateur** (`normalize(payload)` → format interne). Rien d'autre ne change : arbitrage, référentiel, scores et écrans restent les mêmes.

---

## 5.2 Chaîne de synchronisation

```
Capteur → cloud de la marque ─webhook─► API interne : réponse 200 immédiate, mise en file
                                         │
                       file avec reprise (1 s, 4 s, 16 s, 64 s, 256 s) puis file d'échecs
                                         │
                       adaptateur de la marque → format interne, valeurs BRUTES conservées
                                         │
                       stockage interne (une entrée par capteur et par jour)
                                         │
                 lecture : référentiel (conversion) → arbitrage (meilleure source) → scores
```

- **Idempotence** : chaque entrée a une clé (opérateur, jour, nuit ou sieste, appareil). Un webhook rejoué ou une donnée recalculée par la marque (WHOOP « PENDING_SCORE » puis « SCORED ») **remplace** l'entrée au lieu de la dupliquer.
- **Données en retard** : une nuit arrivée le lendemain, ou un téléphone resté hors réseau, est simplement intégrée. Les scores des jours concernés se recalculent à la lecture.
- **Fuseaux horaires** : les horodatages sont stockés en UTC. La « date » d'une nuit est celle du réveil, en heure locale.
- **Rattrapage historique** : à l'appairage, on peut demander les 30 derniers jours (backfill, selon ce que la marque autorise).
- **Absence de synchro** : au-delà de 48 h, un rappel est envoyé à l'opérateur et une alerte au Doc (règles en 4.8 et 4.9).

---

## 5.3 Le référentiel : rendre les modèles comparables

On choisit un **modèle de référence** (dans la démo, Garmin Forerunner 965). Pour chaque autre modèle et chaque mesure, un **facteur** convertit la valeur « comme si » la référence l'avait mesurée :

```
valeur convertie = valeur mesurée × facteur (+ décalage pour la FC au repos)
```

**Exemple de ta demande.** Le modèle B mesure 20 % de sommeil en moins que le modèle A.
- On a alors B = 0,8 × A.
- Le facteur exact est `1 ÷ 0,8 = × 1,25`, soit **+25 %**. Avec +20 % (× 1,2), on obtiendrait 0,8 × 1,2 = 0,96 : on resterait 4 % en dessous de la référence.
- L'application calcule toujours le facteur exact.
- Dans la démo : la Garmin Instinct 2X de GHOST mesure 5 h 24 brutes, qui deviennent 6 h 45 dans le référentiel.

Mesures corrigées :
- **durée de sommeil**, **profond**, **paradoxal**, **éveils** (le sommeil léger = total corrigé − profond − paradoxal) ;
- **VFC**, **FC au repos** (décalage en bpm) ;
- **pas**, **calories actives** ;
- **énergie / récupération** (Body Battery, readiness Oura, récupération WHOOP, recharge Polar).

### D'où viennent les facteurs ?

Pour chaque mesure, on prend le premier disponible :
1. **Facteurs personnels de l'appareil**, appris sur l'opérateur à la fin de ses **7 jours de calibration**.
   - **Méthode préférée, le recouvrement** : les nuits et jours où il a porté le nouvel appareil **en même temps** qu'un autre capteur déjà calibré. Facteur = moyenne de l'autre capteur (convertie au référentiel) ÷ moyenne du nouveau. Pour la FC au repos : décalage = différence des moyennes.
   - **Sinon, la ligne de base** : on compare les 7 premiers jours du nouvel appareil aux 28 jours précédant l'appairage (moins précis, car la forme peut avoir changé).
   - Il faut au moins 3 paires. Seuls les écarts de plus de 2 % (ou d'au moins 1 bpm) sont retenus.
2. **Facteurs du modèle**, dans la table de l'organisation (Doc → « Référentiel capteurs ») :
   - **saisis** à partir d'une étude interne ou de données constructeur, ex. « Instinct 2X : sommeil × 1,25 ». Une valeur saisie n'est jamais écrasée par le calcul automatique ;
   - ou **appris sur la cohorte** : toutes les nuits où un opérateur portait ce modèle et le modèle de référence (5 paires minimum).
3. **A priori de la marque** (écarts connus) : Polar VFC × 0,91, Apple (SDNN) VFC × 1,2, WHOOP VFC × 0,91, Suunto VFC × 0,95.
4. Sinon, aucune correction.

**Les données brutes ne sont jamais modifiées.** La conversion se fait à la lecture. Changer un facteur, ou changer de modèle de référence, recalcule **tout l'historique** de façon cohérente. Chaque modification du référentiel est tracée dans le journal.

### Pendant la calibration
Les 7 premiers jours, on applique les facteurs du modèle ou de la marque, et les scores sont marqués **« provisoires »**. Le meilleur protocole : **porter l'ancien et le nouvel appareil en même temps** pendant ces 7 jours. « Recalibrer » relance 7 jours d'apprentissage.

---

## 5.4 Plusieurs capteurs à la fois : qui fait foi ?

Chaque capteur garde ses mesures, et l'arbitrage se fait **après conversion au référentiel**, par catégorie :

| Catégorie | Ordre automatique | Pourquoi |
|---|---|---|
| Sommeil (durée, phases) | bague → bracelet → montre → téléphone | une bague se porte sans gêne la nuit, son capteur au doigt est stable |
| Cœur et récupération (VFC, FC repos, énergie) | bague → bracelet → montre → téléphone | mesures nocturnes plus propres |
| Pas et activité (pas, kcal, stress) | montre → téléphone → bague → bracelet | poignet ou poche pour la marche ; WHOOP ne compte pas les pas |
| Séances | union de tous les capteurs | une séance vue deux fois est **fusionnée** (voir ci-dessous) |

- **Mélange de sources** : la VFC peut venir de la bague alors que la durée vient de la montre ; la nuit retenue combine les deux.
- **Séances en double** : deux séances qui se chevauchent sur au moins 50 % de la plus courte sont fusionnées, et on garde celle du capteur prioritaire (montre → bracelet → téléphone → bague). L'historique indique « vue par 2 capteurs ».
- **Saisie ou correction manuelle** : elle gagne toujours.
- **Source forcée** : l'opérateur (Profil → Mes appareils) peut imposer un appareil par catégorie.
- **Ancien appareil** : un appareil retiré garde son historique ; il n'est simplement plus utilisé pour les nouveaux jours.

---

## 5.5 Pistes à valider avec l'équipe
- Faire une **étude interne de référence** : quelques volontaires portent 2 ou 3 appareils pendant 2 semaines, pour remplir la table des modèles avec des facteurs mesurés.
- Décider du **modèle de référence** de l'organisation, idéalement le plus répandu dans les équipes.
- Les facteurs actuels sont **linéaires** (multiplication et décalage). Si une étude montre un écart non linéaire (par exemple un sous-comptage du sommeil surtout sur les nuits courtes), on pourra passer à une correction par tranche.
