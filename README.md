# GIX Santé (prototype)

Application web mobile-first de **suivi santé** pour opérateurs, au style sobre, partagé avec le staff médical après consentement explicite.

## Lancer

```bash
npm install
npm run dev          # API (port 8787) + PWA (http://localhost:5173)
npm run build:demo   # démo autonome en un seul fichier : apps/web/dist-demo/index.html
npm test             # tests du moteur (scores, profils de démo)
npm run typecheck
```

Sans API démarrée, la PWA bascule d'elle-même en **mode démo hors-ligne** : le même moteur tourne dans le navigateur.

Profils de démo :
- **VIPER** : en forme, montre Garmin, photographie ses repas.
- **ATLAS** : entorse du genou en Plan de retour, nouvelle montre Polar en calibration (jour 5/7).
- **GHOST** : ne saisit rien, pas de synchro depuis 3 jours.
- **NOVA** : nouvel arrivant, parcours d'inscription complet.
- **Doc** : espace staff (liste triée par alerte, blessure → Plan de retour, consignes, rendez-vous, historiques modifiables, journal).

## Branche

Tout le travail se fait directement sur la branche principale `claude/determined-shannon-4ibg1o`, déployée en production sur `gixsante.vercel.app`.

## Agent IA repas (API Claude)

La reconnaissance des repas et le calcul des macros passent par l'API Claude, côté serveur :
- `api/ai/recognize.ts` et `api/ai/nutrition.ts` sur Vercel ;
- `/api/ai/*` sur l'API locale.

Pour l'activer :
1. Crée une clé sur console.anthropic.com (facturation à l'usage).
2. Dans Vercel → projet **gixsante** → Settings → Environment Variables, ajoute `ANTHROPIC_API_KEY`.
3. Redéploie.

Sans clé, l'app utilise une simulation et l'indique à l'écran.

## Garmin entreprise (toute l'équipe)

Prêt dans le code : connexion de chaque opérateur à son compte Garmin, réception automatique des données, jetons chiffrés,
image Docker. **Restent deux étapes : le serveur et les clés Garmin de l'entreprise** → voir [docs/07-garmin-entreprise.md](docs/07-garmin-entreprise.md).
Test : `npm run test:garmin`.

## Synchro Garmin réelle (profil ZEV)

Le profil **ZEV** n'a aucune donnée fictive : sa montre est lue en direct via la « Personal API » de Garmin Connect
(clé personnelle `GCDC_…`, créée dans Garmin Connect → Paramètres → Personal API Key).
- La clé ne va **jamais** dans le dépôt ni dans le navigateur : variable d'environnement serveur `GARMIN_KEY_OP_ZEV`
  (nom général : `GARMIN_KEY_<ID_OPÉRATEUR>`). Vercel → Settings → Environment Variables, puis redéploie.
- Sur Vercel : `api/garmin/sync.ts` tire 30 jours (résumés quotidiens, nuits, VFC, séances) ; le navigateur les ingère
  avec la commande `device.sync`. Sur l'API locale : `POST /api/operators/:id/devices/:deviceId/sync`.
- Synchro à l'ouverture de l'app, à chaque retour au premier plan, toutes les 5 min, et via « Synchroniser » (Profil → Mes appareils). Le Doc la déclenche aussi.
- En local, Node doit passer par le proxy si besoin : `NODE_USE_ENV_PROXY=1`.
- État : `GARMIN_KEY_OP_ZEV` est configurée dans Vercel (production). Après tout changement de variable, il faut un nouveau déploiement (push ou « Redeploy »).
- Production : clés stockées chiffrées dans la base interne, et la route protégée par l'authentification interne
  (sur Vercel, le prototype n'a pas d'authentification : quiconque connaît l'URL peut lire les résumés de Zev).

## Déploiement (Vercel)

`vercel.json` à la racine : `npm run build`, sortie dans `apps/web/dist`. Le site est statique, donc la PWA tourne en mode démo hors-ligne (pas d'API sur Vercel).

## Structure

```
packages/ai     Agent IA repas (API Claude, serveur uniquement)
api/ai          Fonctions Vercel de l'agent IA repas
packages/core   Moteur partagé (navigateur + serveur) :
  types.ts        modèle de données interne unique
  providers/      adaptateurs Garmin, Polar, Apple Santé, WHOOP, Oura (+ Libre) avec mocks au format réel
  calibration.ts  période d'étude de 7 jours, normalisation inter-appareils
  scoring/        5 scores, fiabilité, tendance
  hydration.ts    besoin estimé (activité, chaleur, sueur)
  nutrition.ts    macros, impact glycémique estimé
  rehab.ts        génération du Plan de retour
  normalization.ts référentiel capteurs (modèle de référence, facteurs, apprentissage)
  sources.ts      arbitrage entre plusieurs capteurs, fusion des séances en double
  dashboard.ts    assemblage du tableau de bord
  services.ts     commandes (toutes les écritures, opérateur et Doc) + journal des actions + historiques
  alerts.ts       règles d'alertes et vue d'ensemble du Doc
  meal-ai.ts      contrat de l'agent repas + simulation hors-ligne
  access.ts       RBAC operator / doc / chief(v2)
  seed.ts         30 jours de données fictives
apps/api        API REST Fastify : auth, rôles, webhooks avec file de reprise, ICS, export, journal d'accès
apps/web        PWA React + TypeScript + Recharts
docs/           arborescence, parcours, hypothèses
```

## Documentation
- `docs/00-hypotheses.md` : décisions et hypothèses.
- `docs/01-arborescence-parcours.md` : écrans et parcours.
- `docs/03-etat-des-lieux.md` : ce qui fonctionne, ce qui attend une API.
- `docs/05-capteurs-synchronisation.md` : capteurs (Garmin, Apple Watch, WHOOP, Oura…), synchronisation, **référentiel** et arbitrage entre capteurs.
- `docs/06-integration-interne.md` : branchement de la **base de données** et de l'**authentification** internes.
- `docs/04-calculs.md` : **tous les calculs** (modèle de données, objectifs, 5 scores, hydratation, glycémie estimée, IA repas, calibration, alertes, rappels, Plan de retour).

## Avancement des livrables
1. ✅ Arborescence et parcours.
2. ✅ Tableau de bord (style sobre « santé », notes colorées vert → rouge).
3. ✅ Photo repas IA en 2 étapes (API Claude, simulation sans clé), espace Doc synchronisé, inscription au premier lancement, Récup, Agenda, Profil et objectif.
4. ✅ Modèle de données et formules : `docs/04-calculs.md`.
5. ✅ Règles d'absence de données, alertes Doc et rappels : `docs/04-calculs.md` § 4.8-4.9.
