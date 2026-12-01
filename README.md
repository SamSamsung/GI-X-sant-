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

## Déploiement (Vercel)

`vercel.json` à la racine : `npm run build`, sortie dans `apps/web/dist`. Le site est statique, donc la PWA tourne en mode démo hors-ligne (pas d'API sur Vercel).

## Structure

```
packages/ai     Agent IA repas (API Claude, serveur uniquement)
api/ai          Fonctions Vercel de l'agent IA repas
packages/core   Moteur partagé (navigateur + serveur) :
  types.ts        modèle de données interne unique
  providers/      adaptateurs Garmin (Health API, push) / Polar (AccessLink) / Libre + mocks au format réel
  calibration.ts  période d'étude de 7 jours, normalisation inter-appareils
  scoring/        5 scores, fiabilité, tendance
  hydration.ts    besoin estimé (activité, chaleur, sueur)
  nutrition.ts    macros, impact glycémique estimé
  rehab.ts        génération du Plan de retour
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

## Avancement des livrables
1. ✅ Arborescence et parcours : `docs/01-arborescence-parcours.md`
2. ✅ Tableau de bord complet (style sobre « santé », notes colorées vert → rouge), avec données fictives (+ détail d'un score, check-in, personnalisation)
3. 🟡 Fait : photo repas IA en 2 étapes (API Claude), espace Doc synchronisé, historiques modifiables, boissons personnalisables, journal des actions. Reste à faire : onboarding (appairage, calibration, consentement, choix des modules), onglets Récup et Agenda.
4. ⏳ Document modèle de données et formules (le code de référence existe déjà dans `packages/core/src/scoring`)
5. 🟡 Règles d'alertes codées (`packages/core/src/alerts.ts`, résumées dans `docs/00-hypotheses.md`). Reste à faire : le document détaillé.
