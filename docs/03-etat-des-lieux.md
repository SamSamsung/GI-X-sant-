# 3. État des lieux

Légende :
- ✅ fonctionnel ;
- 🔌 en attente d'une API ou d'un service externe, avec une simulation fonctionnelle en attendant ;
- ⛔ hors périmètre volontaire.

## Opérateur (PWA mobile)

| Fonction | État | Détail |
|---|---|---|
| Inscription au premier lancement | ✅ | Bienvenue, consentement par catégorie, montre, mon compte, objectif, modules (profil de démo **NOVA**) |
| Mon compte (sexe, âge, taille, poids, masse grasse, activité, séances, sommeil, alimentation) | ✅ | Modifiable à tout moment ; les cibles se recalculent |
| Mon objectif (maintien, prise de masse, sèche, recomposition, endurance, reprise) | ✅ | Calcul des kcal, macros, sommeil, pas, séances, eau ; explication « Comment c'est calculé » |
| Tableau de bord (5 scores, glycémie estimée, sommeil, protéines, apports, historique, calendrier) | ✅ | Notes colorées en dégradé, tendance, fiabilité, « — » si pas de données |
| Détail d'un score (30 jours, facteurs, explication) | ✅ | |
| Historiques modifiables (Forme, Sommeil, Douleur, Nutrition) | ✅ | Valeur d'origine conservée, badge « Modifié » |
| « Comment tu te sens ? » après chaque séance | ✅ | Échelle 🪫 → 💪, douleurs sur silhouette |
| Ajout de douleurs à tout moment | ✅ | Onglet Douleur |
| « + Boisson » avec boissons personnalisables | ✅ | Annuler, correction du volume |
| Photo repas en 2 étapes | 🔌 | Fonctionne de bout en bout ; l'analyse réelle demande la clé API Claude, sinon simulation signalée à l'écran |
| Ajout manuel d'un plat (texte ou liste) | ✅ / 🔌 | Même pipeline ; texte analysé par Claude si clé, sinon référentiel interne |
| Récup : Plan de retour, séance guidée, minuteur, validation + douleur | ✅ | Signalement d'une blessure → plan généré |
| Agenda plein écran, ajout d'entraînement | ✅ | |
| Export vers le calendrier du téléphone (.ics) | ✅ / 🔌 | Fichier .ics téléchargeable ; l'abonnement automatique (URL privée) demande l'API hébergée |
| Rappels intelligents (3/jour max, réglable) | ✅ | Affichés dans l'app ; notification du téléphone si autorisée et l'app ouverte |
| Notifications push app fermée | 🔌 | Demande un serveur Web Push interne |
| Série de jours, badges | ✅ | Sans aucune comparaison avec les autres |
| Personnalisation des modules (glisser-déposer) | ✅ | |
| Profil : partage (retirer / accorder), journal du staff, mes actions | ✅ | |
| Export de mes données (JSON) et suppression complète | ✅ | La suppression renvoie à l'inscription |

## Montres et capteurs

| Fonction | État | Détail |
|---|---|---|
| Format interne unique + adaptateurs Garmin, Polar, Apple Santé, WHOOP, Oura | ✅ | Les données de démo passent par les vrais adaptateurs |
| Plusieurs capteurs portés en même temps | ✅ | Arbitrage par catégorie, séances en double fusionnées, source forçable (Profil → Mes appareils) |
| Référentiel (modèle de référence + facteurs par modèle) | ✅ | Doc → « Référentiel capteurs » ; facteurs personnels appris en 7 jours ; recalcul de l'historique |
| Appairer, retirer, recalibrer un appareil | ✅ (simulé) | Première synchro simulée au format natif de la marque |
| Accès réels Garmin, WHOOP, Oura, Polar | 🔌 | Comptes et validations partenaires des marques |
| Apple Watch / Android (Health Connect) | 🔌 | App compagnon iOS/Android à développer (pas d'API cloud) |
| Capteur de glycémie | ⛔ | Retiré à la demande (adaptateur conservé pour plus tard) |

## Doc (espace staff)

| Fonction | État | Détail |
|---|---|---|
| Opérateurs triés par niveau d'alerte | ✅ | |
| Alertes (absence de données, chute, douleur, rééducation, partage) | ✅ | Règles en 4.8 |
| Profil & objectif de l'opérateur (lecture) | ✅ | |
| Ajouter une blessure → Plan de retour | ✅ | |
| Ajuster le Plan de retour (± jours par phase), clôturer | ✅ | Le calendrier de l'opérateur suit |
| Consignes, rendez-vous (rappel veille + 1 h avant), douleurs | ✅ | |
| Historiques modifiables (mêmes écrans que l'opérateur) | ✅ | |
| Journal par opérateur, « Mes actions » | ✅ | |
| Synchronisation Doc ↔ opérateur | ✅ / 🔌 | En direct entre onglets ; entre appareils, via l'API branchée sur la base interne |

## Plateforme

| Fonction | État | Détail |
|---|---|---|
| API REST avec rôles et contrôle d'accès | ✅ | `apps/api` en local ; toutes les écritures passent par le même moteur que l'app |
| Déploiement de la PWA (Vercel) | ✅ | Mode démo hors-ligne, données fictives |
| Base de données | 🔌 interne | Gérée en interne par l'entreprise : adaptateur `StoreAdapter` à brancher (référence JSON fournie), voir `docs/06` |
| Authentification | 🔌 interne | SSO interne en amont (mode `GIX_AUTH=proxy`, en-têtes de confiance) ; MFA côté SSO ; voir `docs/06` |
| Rôle Chef (tendances anonymisées) | ⛔ | v2 : rôle et endpoint réservés, non développés |

## Ce qu'il faut pour passer « 🔌 » à « ✅ »
1. **Clé API Claude** (`ANTHROPIC_API_KEY`) : analyse réelle des repas.
2. **Accès partenaires** Garmin, WHOOP, Oura (et Polar), plus l'**app compagnon** iOS/Android pour Apple Santé et Health Connect.
3. **Base et SSO internes** : écrire l'adaptateur de stockage, placer l'API derrière le SSO (`docs/06`). La synchronisation entre appareils, l'abonnement calendrier et le push suivent.
4. **DPA avec Anthropic** et mention dans le consentement : les photos de repas sortent du système interne.
