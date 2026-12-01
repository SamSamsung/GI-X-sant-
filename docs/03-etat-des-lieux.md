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
| Notifications push app fermée | 🔌 | Demande un serveur de push (Web Push) sur l'hébergement HDS |
| Série de jours, badges | ✅ | Sans aucune comparaison avec les autres |
| Personnalisation des modules (glisser-déposer) | ✅ | |
| Profil : partage (retirer / accorder), journal du staff, mes actions | ✅ | |
| Export de mes données (JSON) et suppression complète | ✅ | La suppression renvoie à l'inscription |

## Montres et capteurs

| Fonction | État | Détail |
|---|---|---|
| Format interne unique + adaptateurs Garmin et Polar | ✅ | Les données de démo passent par les vrais adaptateurs |
| Connexion Garmin réelle (OAuth + webhooks) | 🔌 | Demande la validation partenaire Garmin. Le point d'entrée webhook, la file avec reprise et le mock au format réel sont prêts |
| Polar, Suunto, Apple Santé, Health Connect réels | 🔌 | Polar : adaptateur prêt. Les autres sont déclarés, leur adaptateur reste à écrire |
| Calibration 7 jours, scores provisoires | ✅ | |
| Première synchro à l'inscription | ✅ (simulée) | Garmin et Polar : nuit simulée au format natif |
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
| Synchronisation Doc ↔ opérateur | ✅ / 🔌 | En direct entre onglets ; entre appareils, il faut l'API hébergée (Vercel n'a pas de base de données) |

## Plateforme

| Fonction | État | Détail |
|---|---|---|
| API REST avec rôles et contrôle d'accès | ✅ | `apps/api` en local ; toutes les écritures passent par le même moteur que l'app |
| Déploiement de la PWA (Vercel) | ✅ | Mode démo hors-ligne, données fictives |
| Hébergement HDS + base chiffrée | 🔌 | À choisir (hébergeur certifié HDS en France) ; requis pour de vraies données |
| Authentification forte (MFA Doc) | 🔌 | La démo choisit un profil ; production : fournisseur d'identité + MFA |
| Rôle Chef (tendances anonymisées) | ⛔ | v2 : rôle et endpoint réservés, non développés |

## Ce qu'il faut pour passer « 🔌 » à « ✅ »
1. **Clé API Claude**, dans `ANTHROPIC_API_KEY` sur Vercel : analyse réelle des repas.
2. **Accès partenaire Garmin Health API** : vraies données montre.
3. **Hébergeur HDS** : héberger `apps/api` avec PostgreSQL chiffré, pour la synchronisation entre appareils, le push, l'abonnement calendrier et l'authentification forte.
4. **DPA avec Anthropic** et mention dans le consentement : les photos de repas sortent de l'hébergement HDS.
