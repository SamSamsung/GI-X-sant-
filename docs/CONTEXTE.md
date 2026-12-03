# Feuille de contexte — GIX Santé

> Résumé complet de la conversation de conception et de développement (1er au 3 décembre 2026). À donner en début de nouvelle session pour reprendre sans perte d'information.

## 1. Le projet en une phrase

Application web mobile (PWA) de **suivi santé** pour des opérateurs au profil sportif. Elle propose :
- **5 notes quotidiennes** sur 100 (Santé, Forme, Sommeil, Douleur, Nutrition) ;
- un **espace médecin (Doc)** séparé ;
- des données remplies **automatiquement par les montres et bagues connectées**, l'opérateur complétant en quelques taps.

Le suivi médical reste en arrière-plan, avec un consentement explicite.

## 2. Liens et accès

| Quoi | Où |
|---|---|
| Dépôt GitHub | `SamSamsung/GI-X-sant-` |
| **Branche principale (on travaille directement dessus)** | `claude/determined-shannon-4ibg1o` (c'est la branche par défaut du dépôt) |
| Ancienne branche de travail | `claude/happy-wright-vwbvgw` (fusionnée, ne plus l'utiliser) |
| Production Vercel | https://gixsante.vercel.app (projet Vercel **gixsante**, déploiement automatique à chaque push sur la branche principale) |
| Démo autonome | artifact Claude privé (lien dans la conversation) |
| Document de présentation à l'équipe | document Claude privé « GIX Santé · Présentation à l'équipe » (lien dans la conversation) |
| Brief initial | `PROMPT.md` à la racine du dépôt |

Vercel :
- **Configuration** : `vercel.json` (build `npm run build`, sortie `apps/web/dist`, fonctions `api/ai/*.ts` avec 60 s maximum).
- **Mail « Choose a project to deploy »** (apps/api, apps/web) : à ignorer, il proposerait des doublons.

## 3. Décisions prises par l'utilisateur (dans l'ordre)

1. **5e score** : à l'origine « Fuel » (nutrition + hydratation), **renommé « Nutrition »**. Les scores s'appellent Santé, **Forme** (ex-« Physique »), Sommeil, Douleur, Nutrition.
2. **Back-end** : API Node réelle, gratuite, en local.
3. **IA repas** : d'abord une simulation gratuite, puis l'**API Claude** demandée explicitement. Elle fonctionne en 2 étapes : (1) reconnaissance du plat et des quantités, modifiables par l'opérateur ; (2) après confirmation, calcul des macros, ajout à l'historique et affichage des apports. Sans clé, une simulation prend le relais.
4. **Style visuel** :
   - le rouge plein écran du brief a été abandonné, puis le beige ;
   - le style actuel, **sobre et orienté santé**, a un fond clair `#F5F7F5`, des cartes blanches, un texte ardoise `#1D2A2E` et une seule couleur de marque vert sauge `#2B7A6F` ;
   - **police Inter** seule, sans capitales ni police condensée, salutation « Bonjour {prénom} », nom de l'app **« GIX Santé »**.
5. **Anneaux de notes** : couleur selon la note, en **dégradé continu** vert → jaune → orange → rouge (vert ≥ 80, jaune ≈ 65-80, orange ≈ 45-65, rouge < 45).
6. **Travail sur la branche principale** : tout se fait directement sur `claude/determined-shannon-4ibg1o`.
7. **Pas de capteur de glycémie** : la courbe de glycémie est toujours un « impact estimé » à partir des repas.
8. **« Comment tu te sens ? »** : la carte apparaît **après chaque séance** terminée (12 h maximum), plus le matin.
9. **Douleurs** : on peut en ajouter à tout moment depuis l'onglet Douleur.
10. **Historiques modifiables** dans Forme, Sommeil, Douleur et Nutrition. Toute donnée est corrigeable (montre et IA comprises), la valeur d'origine est conservée et un badge « Modifié » s'affiche.
11. **Synchronisation Doc ↔ opérateur**, plus un journal de ses propres actions (« Mes actions »).
12. **Plus de compétition** : la coupe, l'onglet Équipe et le classement sont supprimés.
13. **« + Boisson »** remplace « +1 gourde ». On choisit parmi des boissons personnalisables, par exemple « Ma gourde : 1 L », « Un verre : 250 mL », « Verre + électrolytes : 500 mL ».
14. **Mon compte** : sexe, date de naissance, taille, poids, masse grasse (facultative), activité hors entraînement, séances par semaine, besoin de sommeil, alimentation.
15. **Mon objectif** : maintien, prise de masse, sèche, recomposition, endurance, reprise après blessure, avec un rythme et un poids visé. Il calcule kcal, protéines, glucides, lipides, sommeil, pas et séances, et les notes s'appuient dessus.
16. **Emojis de ressenti** : 🪫 À plat · 😮‍💨 Entamé · 😐 RAS · 👊 Opérationnel · 💪 Au max.
17. **Base de données et authentification gérées en interne** par l'entreprise. Il n'y a pas d'hébergeur tiers ; l'application fournit des points de branchement.
18. **Référentiel capteurs** : comparer des données issues de modèles différents. On choisit un modèle de référence A ; si un modèle B mesure 20 % de sommeil en moins, on le corrige. Correction exacte : **×1,25** (1 ÷ 0,8), et non +20 %.
19. **Nouveautés** : badge rouge « Nouveau » sur ce que le médecin ajoute, et compteurs rouges dans la barre du bas, effacés à l'ouverture de l'onglet.
20. **Présentation à l'équipe** : un texte sur ce qui est en place, ce qui manque et le budget mensuel a été produit (document Claude privé).

## 4. Architecture du code

```
packages/core   Moteur partagé (navigateur ET serveur), TypeScript
  types.ts          modèle de données interne unique
  providers/        adaptateurs Garmin, Polar, Apple Santé, WHOOP, Oura, Libre + mocks au format natif
  normalization.ts  référentiel capteurs (modèle de référence, facteurs, apprentissage)
  sources.ts        arbitrage entre plusieurs capteurs, fusion des séances en double
  calibration.ts    période de calibration de 7 jours
  goals.ts          BMR, dépense, cibles par objectif
  scoring/          5 scores, fiabilité, tendance
  hydration.ts, nutrition.ts, meal-ai.ts (simulation IA), rehab.ts (Plan de retour)
  services.ts       TOUTES les écritures (dispatch de commandes) + lectures + journal
  alerts.ts         alertes Doc ; reminders.ts rappels ; unread.ts nouveautés
  access.ts         contrôle d'accès par rôle ; seed.ts données fictives ; store.ts
packages/ai     Agent IA repas (API Claude, serveur uniquement)
api/ai          Fonctions Vercel recognize.ts / nutrition.ts
apps/api        API REST Fastify (auth, rôles, commandes, webhooks + file de reprise,
                persistence.ts = StoreAdapter, auth.ts = mode demo ou proxy SSO)
apps/web        PWA React + Vite + Recharts (écrans, widgets, mode démo hors-ligne)
docs/           documentation (voir § 9)
```

Principes techniques :
- **Toutes les écritures** passent par `dispatch(store, actor, operatorId, command)`, qui contrôle les droits et journalise. L'opérateur et le Doc partagent les mêmes commandes, ce qui assure la synchronisation.
- **Deux implémentations client** du même contrat :
  - `HttpApi` : l'API ;
  - `LocalApi` : le moteur tourne dans le navigateur, avec localStorage et BroadcastChannel pour synchroniser les onglets. Sur Vercel et dans l'artifact, c'est le mode LocalApi.
- **Données capteurs stockées BRUTES**, une entrée par appareil. La conversion au référentiel et l'arbitrage se font à la lecture : un facteur changé recalcule tout l'historique.
- **`STORE_VERSION` (actuellement 4)** : à incrémenter à chaque changement de structure. `isCompatibleStore` régénère alors les données locales obsolètes. Un oubli a provoqué l'erreur « can't access property "birthDate" », corrigée depuis.
- **Commandes** : `npm run dev` (API sur le port 8787 + PWA sur le port 5173), `npm run build:demo` (fichier unique `apps/web/dist-demo/index.html`, publié dans l'artifact), `npm test` (19 tests), `npm run typecheck`.
- **Variables d'environnement** : `ANTHROPIC_API_KEY` (IA repas), `GARMIN_KEY_OP_ZEV` (clé personnelle Garmin de Zev, synchro réelle), `GARMIN_CLIENT_ID` / `GARMIN_CLIENT_SECRET` / `GARMIN_WEBHOOK_TOKEN` / `GIX_PUBLIC_URL` / `GIX_ENCRYPTION_KEY` (Garmin entreprise, voir docs/07-garmin-entreprise.md), `GIX_DATA_FILE` (stockage fichier JSON), `GIX_AUTH=proxy` (+ `GIX_AUTH_USER_HEADER` / `GIX_AUTH_ROLE_HEADER`, par défaut `x-auth-user` / `x-auth-role`).
- **Modèle Claude utilisé** : `claude-opus-5-5`, sortie structurée (zod), fallback serveur `fallbacks: "default"`.

## 5. Profils de démonstration

| Profil | Rôle | Situation |
|---|---|---|
| **VIPER** (Lucas Martin) | opérateur | En forme, objectif maintien. Porte une Garmin Forerunner 965 (modèle de référence) **et** une bague Oura Ring 4 : le sommeil vient de la bague, les pas de la montre, les séances en double sont fusionnées |
| **ATLAS** (Karim Benali) | opérateur | Entorse du genou gauche, Plan de retour en phase « Remobiliser », objectif reprise. Nouvelle montre Polar en calibration (jour 5/7). Nouveautés à voir (Récup 1, Agenda 2) |
| **GHOST** (Thomas Leroy) | opérateur | Objectif sèche, ne saisit rien, pas de synchro depuis 3 jours (alerte « à traiter » côté Doc). Garmin Instinct 2X qui sous-estime le sommeil de 20 %, corrigé ×1,25 (5 h 24 brutes → 6 h 45) |
| **NOVA** (Hugo Petit) | opérateur | Nouvel arrivant : parcours d'inscription complet |
| **Doc** (Dr Claire Morel) | médecin | Espace Doc (onglets Opérateurs, Référentiel capteurs, Mes actions) |
| Marc Dubois | chef (v2) | Non développé |

## 6. Fonctionnalités en place

### Opérateur
- **Inscription** : consentement par catégorie, montre, compte, objectif, modules.
- **Tableau de bord** : 5 anneaux colorés, tendance 7 jours, fiabilité (« — » plutôt que 0), rappels, glycémie estimée, hypnogramme, % de protéines, apports du jour, historique, calendrier ; modules déplaçables et masquables.
- **Détail de chaque note** : 30 jours en barres colorées, facteurs, explication, historique modifiable.
- **Saisies** : ressenti après séance, douleurs (silhouette + intensité 1-5), « + Boisson », photo repas en 2 étapes (ou description, ou liste).
- **Récup** : Plan de retour en 4 phases, séance guidée avec minuteur, validation et douleur ressentie, signalement d'une blessure.
- **Agenda** : semaine ou mois, ajout d'entraînement, export ICS.
- **Profil** : mon compte, mon objectif (cibles et « Comment c'est calculé »), mes appareils, boissons, rappels (3 par jour maximum, réglable), journaux (« Mes actions », « Le staff et mes données »), partage révocable, export JSON, suppression.
- **Nouveautés** : badges « Nouveau » et compteurs dans la barre du bas.

### Doc
- Opérateurs triés par alerte.
- Synthèse : alertes, profil et objectif, Plan de retour (±2 jours par phase, clôture), ajout de blessure (Plan de retour généré automatiquement), consigne, rendez-vous, douleur.
- Historiques modifiables et journal de chaque opérateur.
- **Référentiel capteurs** : choix du modèle de référence, facteurs par modèle et par mesure, « Recalculer sur la cohorte ».
- Mes actions.

### Capteurs
- **Adaptateurs** : Garmin (webhooks), Polar (pull), Apple Santé (via une app compagnon, à développer), WHOOP et Oura (webhooks puis lecture). Health Connect, Suunto et Dexcom sont déclarés, non implémentés.
- **Arbitrage** : sommeil et cœur, bague → bracelet → montre → téléphone ; pas et activité, montre → téléphone → bague → bracelet. Les séances qui se chevauchent sur au moins 50 % sont fusionnées. Une saisie manuelle gagne toujours. Une source peut être forcée par catégorie.
- **Facteurs du référentiel**, dans l'ordre : personnels (appris en fin de calibration de 7 jours, par recouvrement avec un autre capteur ou par la ligne de base des 28 jours précédents) → modèle (saisis ou appris sur la cohorte) → a priori de la marque → aucun.

## 7. Formules clés (détail dans `docs/04-calculs.md`)
- **BMR** : Mifflin-St Jeor `10×poids + 6,25×taille − 5×âge + 5 (homme) / − 161 (femme)`, ou Katch-McArdle `370 + 21,6 × masse maigre` si la masse grasse est connue.
- **TDEE** : `BMR × facteur d'activité (1,2 / 1,375 / 1,5 / 1,65) + entraînement moyen sur 14 jours`.
- **Ajustement par objectif** :
  - prise de masse : ×1,05 / 1,10 / 1,15 selon le rythme ;
  - sèche : ×0,88 / 0,80 / 0,75 ;
  - déficit plafonné à 750 kcal, surplus à 500 kcal.
- **Macros** :
  - protéines : 1,6 à 2,2 g/kg (2,5 g/kg de masse maigre en sèche) ;
  - lipides : au moins 20 % de l'énergie ;
  - glucides : le reste.
- **Sommeil** : 8 h 30 (18-25 ans) ou 8 h (26-64 ans), + 30 min si la charge ou l'objectif le justifient.
- **Notes** : moyenne pondérée des composantes disponibles. Couverture sous 35 % → « — ». Fiabilité = couverture × fraîcheur.
- **Hydratation** : 35 mL/kg + sueur + chaleur ; 80 % du besoin est à boire.

## 8. Ce qui manque avant la mise en service (de votre côté)
1. **Base de données interne** : écrire l'adaptateur `StoreAdapter` (référence JSON fournie).
2. **SSO interne** devant l'API (mode `proxy`), avec MFA pour le staff santé. L'API ne doit être joignable que par le SSO.
3. **Hébergement interne**, avec un point d'entrée Internet réservé aux webhooks des marques.
4. **Accès partenaires** Garmin Health API (le délai le plus long), Oura, WHOOP, Polar.
5. **App compagnon iOS/Android** pour Apple Santé et Health Connect, avec les comptes Apple Developer et Google Play.
6. **Clé API Claude** (`ANTHROPIC_API_KEY`).
7. **RGPD** : analyse d'impact (AIPD), registre des traitements, textes de consentement, durées de conservation, DPA avec Anthropic.
8. **Validation médicale** des formules, seuils, Plans de retour et vidéos d'exercices.
9. **Choix du modèle de référence** et petite étude interne (volontaires portant 2 à 3 appareils pendant 2 semaines).
10. **Serveur Web Push interne**, pour les notifications app fermée.

Le **rôle Chef** est prévu pour la v2.

## 9. Budget estimé (ordres de grandeur, à confirmer)
- **Total pour 50 opérateurs** avec des montres sans abonnement : **≈ 300 € par mois, soit ≈ 6 € par opérateur**.
- **IA repas** : ≈ 0,04 € par repas avec Opus 5.5, soit ≈ 180 € par mois (≈ 90 € avec Sonnet 5.5).
- **Hébergement interne** : 50 à 150 € par mois.
- **Comptes développeur** : ≈ 8 € par mois.
- **Abonnements optionnels** : + ≈ 300 € par mois si tout le monde porte une Oura, + 1 000 à 1 500 € par mois avec WHOOP.
- **Coûts ponctuels** : achat des montres et bagues, développement (2 à 4 semaines pour la base et le SSO, 4 à 8 semaines pour l'app compagnon).

## 10. Documentation du dépôt
- `docs/00-hypotheses.md` : décisions et hypothèses.
- `docs/01-arborescence-parcours.md` : écrans et parcours.
- `docs/03-etat-des-lieux.md` : ce qui fonctionne, ce qui attend une API.
- `docs/04-calculs.md` : **tous les calculs**.
- `docs/05-capteurs-synchronisation.md` : capteurs, synchronisation, référentiel, arbitrage.
- `docs/06-integration-interne.md` : base de données et authentification internes.
- `docs/CONTEXTE.md` : cette feuille.

## 11. Pistes évoquées, non faites
- Des badges « Nouveau » **côté Doc**, pour ce que les opérateurs ajoutent.
- Des facteurs de référentiel **non linéaires** (par tranche), si une étude le justifie.
- Un **rôle Chef** (tendances anonymisées, groupes d'au moins 5 personnes).
