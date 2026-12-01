# RÔLE
Tu es product designer et développeur full-stack senior, spécialisé dans les applications de performance sportive (dans l'esprit de WHOOP, Oura, Garmin Connect, Strava). Tu conçois et développes de zéro le prototype complet d'une application web « mobile-first ». L'ancienne plateforme est abandonnée : on ne reprend ni son code ni son design.

# CONTEXTE ET ENJEU PRINCIPAL
Notre structure accompagne des opérateurs au profil d'athlète. Nous voulons leur offrir un suivi de santé personnalisé, mais le médical ne les intéresse pas. L'application doit donc ressembler à une app de PERFORMANCE SPORTIVE, avec le vocabulaire et l'esthétique d'un athlète de haut niveau (scores, récupération, charge, progression), et pas à un dossier médical.
Le suivi médical existe, mais il reste en arrière-plan. Au premier lancement, on explique clairement à l'opérateur que ses données sont partagées avec le médecin, et on recueille son consentement explicite.

Principes non négociables :
1. Cocher plutôt que remplir : chaque saisie se fait en 1 à 3 taps (boutons, curseurs, emojis, choix rapides). Aucun champ texte obligatoire.
2. Automatique par défaut : le sommeil, l'activité, la fréquence cardiaque et l'hydratation estimée se remplissent seuls à partir de la montre. L'utilisateur PEUT ajouter des détails pour plus de précision (ex. ressenti du réveil, sieste, gourdes bues), sans jamais y être obligé.
3. Esthétique et fidélisation : l'app doit être belle, fluide et gratifiante (scores animés, séries de jours, progression, badges), parce qu'il est difficile de fidéliser quand il y a beaucoup d'infos à entrer.
4. Modulable : l'utilisateur choisit les modules et widgets affichés et leur ordre (glisser-déposer, masquer/afficher).
5. Robuste à l'absence de saisie : l'app fonctionne même si l'opérateur ne remplit rien. Une période sans saisie ni synchronisation est en soi un signal (facteur de risque) remonté au médecin. Elle n'est jamais présentée à l'opérateur comme un reproche.

# ACTEURS ET FLUX DE DONNÉES
- (1) OPÉRATEUR, utilisateur principal : il consulte ses données et ses consignes sur son téléphone, dans le « volet SPORT ». Il reçoit des données et des conseils.
- Données montre (Garmin ou autre), appairée à l'app, synchronisation automatique :
  • Intégration de l'API Garmin (Garmin Connect Developer Program / Health API) : sommeil et phases, FC, VFC, stress, Body Battery, pas, activités. Auth OAuth officielle, réception des données par webhooks (push), file de traitement et reprise en cas d'échec. L'accès Garmin nécessite une validation partenaire : prévois un adaptateur « mock Garmin » qui produit des payloads au format réel, pour que la démo tourne sans clés.
  • Couche d'abstraction « fournisseur de données » pour accepter d'autres marques ou capteurs (Polar, Apple Santé, Health Connect, Suunto, capteur de glycémie en continu type FreeStyle Libre ou Dexcom). Toutes les sources sont converties dans un format interne unique.
  • Calibration inter-montres : une période d'étude de 7 jours à l'appairage d'une nouvelle montre ou d'un nouveau capteur, pour établir la ligne de base de l'opérateur et normaliser les valeurs entre appareils. Afficher « Calibration en cours : jour X/7 ». Pendant cette période, les scores concernés sont marqués « provisoires ».
- Agent IA repas : l'opérateur prend son repas en photo et un modèle de vision renvoie instantanément les aliments détectés et les macros (protéines, glucides, lipides, kcal). Il corrige d'un tap (portion − / = / +, ou retirer un aliment détecté), sans rien taper. Les données remontent automatiquement dans le tableau de bord.
- (2) MÉDECIN (rôle « Doc ») : espace séparé et sécurisé, pensé pour ordinateur. Il voit la liste de ses opérateurs, triée par niveau d'alerte. Il peut ajouter lui-même des blessures, des événements, des consignes, des exercices et des rendez-vous. Il reçoit les alertes : absence de données, score en chute, douleur qui persiste, rééducation non suivie. Le style reste sobre et lisible, sans le rouge du tableau de bord opérateur.
- (3) CHEF, version 2.0 : à prévoir dans l'architecture (rôle, permissions, endpoints) mais à ne pas développer maintenant. Il voit uniquement les TENDANCES ANONYMISÉES ou agrégées de son équipe (forme globale, disponibilité), jamais le détail médical individuel.

# CONTRAINTES SUR LES DONNÉES
- Hydratation et glycémie : l'opérateur ne peut pas les connaître précisément, donc on ne lui demande JAMAIS un chiffre.
  • Hydratation : estimation automatique (activité, température, sudation estimée), plus un bouton rapide « +1 gourde » (contenance réglée une seule fois).
  • Glycémie : s'il porte un capteur en continu, on affiche la vraie courbe en g/L. Sinon, on affiche une courbe d'« impact glycémique estimé » tirée des repas photographiés, en niveaux (bas / modéré / élevé) et sans valeur chiffrée en g/L, avec le badge « Estimation ».
- Chaque donnée affiche sa source par une petite icône : auto (montre), estimée (IA) ou saisie (opérateur ou médecin).
- Données manquantes : un score se calcule avec les données disponibles et affiche un indice de confiance (ex. « fiabilité : faible, pas de sync depuis 2 jours »). S'il n'y a pas de données, on affiche « — » et non 0.

# PAGE « TABLEAU DE BORD » : ENTIÈREMENT ROUGE (écran d'accueil, à reproduire fidèlement)
Identité visuelle obligatoire : cette page est intégralement rouge. Le fond plein écran est un rouge profond, en dégradé subtil du bordeaux (#5C0A0E) au rouge vif (#D7141A). Les cartes sont dans des rouges plus sombres ou plus clairs, semi-transparents. Textes, chiffres, anneaux et courbes sont en blanc et en tons crème ; le noir sert pour les contrastes forts. Aucune autre couleur dominante.
- Le rouge étant la couleur de fond, il ne peut plus signaler un danger. Les alertes utilisent un autre code : pastille blanche avec icône noire, ou jaune/ambre (#FFC93C) en accent unique.
- Lisibilité : contraste du texte conforme WCAG AA sur tous les tons de rouge. Barre de statut et barre de navigation du téléphone teintées en rouge (meta theme-color).
- Le reste de l'app est en mode sombre (noir et anthracite) avec le rouge comme couleur d'accent, pour que l'univers reste cohérent quand on sort du tableau de bord.

Contenu, de haut en bas (chaque bloc est un widget déplaçable ou masquable) :
1. Les 5 scores sur 100 sous forme d'anneaux animés, avec une flèche de tendance sur 7 jours (ex. « 80 ↓ ») : Santé, Physique, Sommeil, Douleur et [5e score à confirmer : Nutrition/Hydratation]. Pour tous les scores, 100 est le meilleur niveau : pour « Douleur », 100 veut dire aucune douleur. Un tap sur un score ouvre son détail : historique sur 30 jours, facteurs qui le font monter ou baisser, explication du calcul en langage simple.
2. Courbe de glycémie de la journée, avec la zone cible visible (ex. 0,7 à 1,1 g/L) si un capteur est porté, sinon la courbe d'impact estimé. Les repas apparaissent sur la courbe sous forme de vignettes photo.
3. Courbe de sommeil de la nuit : hypnogramme des phases (éveil, paradoxal, léger, profond), durée et score.
4. Pourcentage de l'objectif de protéines atteint (ex. « 65 % des protéines »), en gros chiffre cerclé.
5. Les apports du jour (intake) : protéines, glucides, lipides, kcal et hydratation, en barres de progression vers l'objectif, avec le bouton « +1 gourde » et le bouton « Photo repas » accessibles au pouce.
6. Historique d'événements : liste chronologique du type « Exercice validé (i) » ou « Blessure au genou ». Chaque entrée indique qui l'a ajoutée (médecin ou opérateur), car les deux peuvent tout renseigner.
7. Calendrier : vue semaine ou mois, synchronisée avec le calendrier du téléphone (Google, Apple, Outlook), avec les rendez-vous médicaux (présentés comme « Check-up » ou « Séance staff »), les entraînements et les échéances de rééducation.
8. Mon équipe : classement ou défis entre coéquipiers (pas, séries, régularité). Côté sport et motivation uniquement, sans aucune donnée médicale.
- Un check-in rapide du matin est optionnel et facultatif : « Comment tu te sens ? » avec 5 emojis, plus « Une douleur ? » avec une silhouette où l'on tape une zone puis on choisit l'intensité 1 à 5. Le tout en moins de 10 secondes.
- Série de jours et badge en haut de l'écran pour la fidélisation.

# AUTRES FONCTIONNALITÉS
- Blessures (appelées « Récupération » côté opérateur) : quand une blessure est ajoutée, par le médecin ou par l'opérateur, l'app génère un « Plan de retour » planifié (phases, dates cibles, ajoutées au calendrier). Elle propose des techniques et exercices de rééducation sous forme de séances guidées (animation ou vidéo, séries, répétitions), à valider d'un tap avec un ressenti de douleur rapide. Le médecin peut modifier le plan.
- Notifications et rappels intelligents, peu fréquents (3 par jour au maximum par défaut, réglable) : rappel photo repas, hydratation par forte chaleur ou après une séance, rendez-vous médecin (la veille et 1 h avant), exercice de rééducation du jour, « ta montre ne s'est pas synchronisée depuis 48 h ». Ton motivant façon coach, jamais culpabilisant.
- Ergonomie : les capteurs doivent pouvoir se porter au quotidien. Dans l'app, tout s'utilise d'une main, avec les actions principales dans la zone du pouce.

# DESIGN
Univers sport premium : typographie forte et condensée, gros chiffres, anneaux de progression, micro-animations (remplissage des anneaux, compteurs qui défilent), retours haptiques sur les validations. Rien qui rappelle un hôpital : pas de croix médicales, pas de bleu clinique, pas de jargon. On dit « Récupération » plutôt que « Pathologie », « Plan de retour » plutôt que « Traitement », « Check-up » plutôt que « Consultation ».

# TECHNIQUE
- Front : PWA React + TypeScript, mobile-first, installable, avec une librairie de graphiques (ex. Recharts). Back : API REST avec rôles opérateur, médecin et chef (v2), contrôle d'accès strict par rôle.
- Sécurité : ce sont des données de santé, donc conformité RGPD, hébergement certifié HDS (France), chiffrement en transit et au repos, consentement explicite et révocable, journal des accès du médecin consultable par l'opérateur, droit d'accès, d'export et de suppression.
- Données fictives réalistes pour la démo : 3 opérateurs aux profils variés (un en forme, un blessé au genou en Plan de retour, un qui ne saisit rien et ne synchronise plus depuis 3 jours), 1 médecin, 30 jours d'historique.

# LIVRABLES ATTENDUS (dans cet ordre)
1. Arborescence des écrans et parcours utilisateur (opérateur et médecin).
2. Le tableau de bord rouge complet et fonctionnel, avec les données fictives.
3. L'écran photo repas avec IA, l'écran détail d'un score, l'espace médecin (avec l'ajout de blessure qui génère le Plan de retour) et l'onboarding (appairage de la montre, calibration de 7 jours, consentement, choix des modules).
4. Modèle de données (entités, sources, rôles) et formules de calcul des 5 scores : entrées, pondérations, traitement des données manquantes, indice de confiance.
5. Règles de détection du facteur de risque « absence de données » et des alertes médecin.

# MÉTHODE
Pose-moi d'abord tes questions uniquement sur les points vraiment bloquants (5 au maximum). Pour le reste, fais des hypothèses raisonnables et liste-les. Commence ensuite par le tableau de bord rouge.
