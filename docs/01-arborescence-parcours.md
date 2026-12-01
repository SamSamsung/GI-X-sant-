# 1. Arborescence des écrans et parcours utilisateur

> Vocabulaire côté opérateur : **Récupération / Récup** (jamais « pathologie »), **Plan de retour** (jamais « traitement »), **Check-up** / **Séance staff** (jamais « consultation »). Aucun pictogramme médical.

## 1.1 Opérateur : PWA mobile, « volet SPORT »

```
Onboarding (premier lancement, ~2 min, une seule fois)
├── 1. Bienvenue : promesse « performance », 3 écrans max
├── 2. Partage avec le staff santé : explication claire + consentement explicite (cases par catégorie)
│      → révocable à tout moment depuis Profil
├── 3. Appairage montre : Garmin / Polar / Suunto / Apple Santé / Health Connect (OAuth officiel)
│      └── Capteur glycémie (optionnel) : FreeStyle Libre / Dexcom
├── 4. Calibration : « Calibration en cours : jour 1/7 », scores marqués provisoires
├── 5. Réglages express : contenance de la gourde (une fois), objectifs pré-remplis
└── 6. Choix des modules : cocher / ordonner les widgets du tableau de bord

Navigation principale (barre du bas, zone du pouce)
├── ACCUEIL : tableau de bord rouge ★ (livré)
│   ├── En-tête : salut + date · série de jours 🔥 · badges · personnaliser · profil
│   ├── Bandeaux de statut : sync montre · calibration X/7 · « pas de sync depuis 48 h » (ton neutre)
│   ├── Widgets (ordre et visibilité au choix, glisser-déposer)
│   │   ├── Scores (5 anneaux + tendance 7 j + fiabilité) ──tap──► Détail d'un score (écran sombre)
│   │   │                                                         ├── 30 jours
│   │   │                                                         ├── Facteurs qui font monter / baisser
│   │   │                                                         └── Explication en langage simple
│   │   ├── Check-in du matin (facultatif) : 5 emojis ─► « Une douleur ? » silhouette + intensité 1-5
│   │   ├── Glycémie : courbe capteur g/L + zone cible, ou « impact estimé » en niveaux + badge Estimation
│   │   ├── Sommeil : hypnogramme, durée, score
│   │   ├── Protéines : % de l'objectif, gros chiffre cerclé
│   │   ├── Apports du jour : protéines, glucides, lipides, kcal, hydratation (besoin estimé)
│   │   ├── Historique : événements + « Doc / Toi / Auto »
│   │   ├── Calendrier : semaine / mois, abonnement ICS téléphone
│   │   └── Mon équipe : défi + classement pas / séries / régularité (sport uniquement)
│   ├── Dock pouce : [ +1 gourde ] [ Photo repas ] ─► Photo repas IA (livrable 3)
│   └── Feuilles : Personnaliser les modules · Série & badges
├── RÉCUP (livrable 3)
│   ├── Ma Récupération : blessures actives (ajoutées par moi ou par le staff)
│   ├── Plan de retour : phases, dates cibles, progression
│   └── Séance du jour : exercices guidés (animation, séries × répétitions) ─► valider + ressenti 0-5
├── AGENDA : calendrier plein écran (livrable 3)
├── ÉQUIPE : défis, classements détaillés (livrable 3)
└── PROFIL (livrable 3)
    ├── Mes appareils : montre, capteur, recalibration, dernière synchro
    ├── Gourde, objectifs, notifications (3/jour max par défaut)
    ├── Partage avec le staff : consentement, révocation
    ├── Journal des accès du staff (qui a consulté quoi, quand)
    └── Mes données : export (JSON), suppression du compte
```

### Parcours opérateur clés

| # | Parcours | Taps | Détail |
|---|---|---|---|
| P1 | **Matin, rien à faire** | 0 | La montre synchronise la nuit : sommeil, VFC, FC, énergie. Les scores se calculent tout seuls. |
| P2 | Check-in express | 2 à 4 | Tap sur l'emoji, puis « Non, rien à signaler » (2 taps) ou zone + intensité + Valider (4 taps). Moins de 10 s. |
| P3 | Boire | 1 | « +1 gourde » dans le dock, retour haptique, toast « Annuler ». |
| P4 | Manger | 2 à 4 | Photo repas, aliments et macros détectés par l'IA, corrections d'un tap, puis Valider. |
| P5 | Comprendre un score | 1 | Tap sur l'anneau : 30 jours, facteurs, explication. |
| P6 | Personnaliser | 2 et plus | Icône réglages, glisser les poignées, interrupteurs, Enregistrer. |
| P7 | Exercice de Récup | 2 | Séance du jour, puis Valider avec le ressenti (1 tap). |
| P8 | Pas de saisie pendant des jours | 0 | L'app reste utilisable : scores calculés avec ce qui existe, fiabilité affichée, « — » au lieu de 0. Aucun reproche. |

## 1.2 Médecin (rôle « Doc ») : espace web, pensé pour ordinateur

```
Connexion forte (IdP + MFA)
├── TABLEAU DES OPÉRATEURS (accueil)
│   ├── Liste triée par niveau d'alerte : À traiter > À surveiller > Info > RAS
│   ├── Colonnes : opérateur · alertes · 5 scores + tendance · dernière sync · Récup active · prochain RDV
│   └── Filtres : équipe, alerte, Récup en cours
├── FICHE OPÉRATEUR
│   ├── Synthèse : scores 30 j, fiabilité, période sans données
│   ├── Alertes (avec « pris en compte »)
│   ├── Récupération ─► + Ajouter une blessure (zone, sévérité, date)
│   │                    └─► Plan de retour généré automatiquement ─► Modifier phases / dates / exercices
│   ├── Consignes ─► + Ajouter (visible dans l'historique de l'opérateur, badge « Doc »)
│   ├── Événements ─► + Ajouter
│   ├── Rendez-vous ─► + Check-up / Séance staff (poussé dans le calendrier de l'opérateur)
│   └── Données détaillées : sommeil, charge, nutrition, glycémie, douleurs (lecture, journalisée)
└── ALERTES (boîte de réception) : absence de données, score en chute, douleur persistante, Récup non suivie
```

### Parcours médecin clés

| # | Parcours |
|---|---|
| M1 | Ouvrir l'espace : les opérateurs avec une alerte « À traiter » sont en tête (ex. GHOST, sans données depuis 3 jours). |
| M2 | Ajouter une blessure : le Plan de retour (4 phases) est généré, ses jalons partent dans le calendrier de l'opérateur, une entrée « Doc » apparaît dans son historique. |
| M3 | Ajuster le Plan de retour : décaler une phase, changer un exercice. |
| M4 | Programmer un Check-up : l'opérateur est notifié la veille et 1 h avant. |
| M5 | Chaque consultation de fiche est écrite dans le journal des accès, visible par l'opérateur. |

## 1.3 Chef (v2, architecture seulement)

- Rôle `chief` et permission `team:trends:read` déjà déclarés (`packages/core/src/access.ts`).
- Endpoint réservé `GET /api/chief/teams/:teamId/trends`, qui répond 501 pour l'instant.
- Ne verra que des agrégats (forme globale, disponibilité) sur des groupes d'au moins 5 personnes. Aucune donnée individuelle, aucune donnée médicale.
