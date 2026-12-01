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
- **VIPER** : en forme, montre Garmin et capteur FreeStyle Libre.
- **ATLAS** : entorse du genou en Plan de retour, nouvelle montre Polar en calibration (jour 5/7).
- **GHOST** : ne saisit rien, pas de synchro depuis 3 jours.
- **Doc** : espace staff, à venir au livrable 3.

## Branche

Tout le travail se fait directement sur la branche principale `claude/determined-shannon-4ibg1o`, déployée en production sur `gixsante.vercel.app`.

## Déploiement (Vercel)

`vercel.json` à la racine : `npm run build`, sortie dans `apps/web/dist`. Le site est statique, donc la PWA tourne en mode démo hors-ligne (pas d'API sur Vercel).

## Structure

```
packages/core   Moteur partagé (navigateur + serveur) :
  types.ts        modèle de données interne unique
  providers/      adaptateurs Garmin (Health API, push) / Polar (AccessLink) / Libre + mocks au format réel
  calibration.ts  période d'étude de 7 jours, normalisation inter-appareils
  scoring/        5 scores, fiabilité, tendance
  hydration.ts    besoin estimé (activité, chaleur, sueur)
  nutrition.ts    macros, impact glycémique estimé
  rehab.ts        génération du Plan de retour
  dashboard.ts    assemblage du tableau de bord
  access.ts       RBAC operator / doc / chief(v2)
  seed.ts         30 jours de données fictives
apps/api        API REST Fastify : auth, rôles, webhooks avec file de reprise, ICS, export, journal d'accès
apps/web        PWA React + TypeScript + Recharts
docs/           arborescence, parcours, hypothèses
```

## Avancement des livrables
1. ✅ Arborescence et parcours : `docs/01-arborescence-parcours.md`
2. ✅ Tableau de bord complet (style sobre « santé », notes colorées vert → rouge), avec données fictives (+ détail d'un score, check-in, personnalisation)
3. ⏳ Photo repas IA, espace médecin, onboarding
4. ⏳ Document modèle de données et formules (le code de référence existe déjà dans `packages/core/src/scoring`)
5. ⏳ Règles « absence de données » et alertes médecin
