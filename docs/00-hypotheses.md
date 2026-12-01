# Décisions et hypothèses

## Décisions validées
| Sujet | Décision |
|---|---|
| 5e score | **Nutrition** = alimentation (70 %) + hydratation (30 %). Les scores s'appellent Santé, Forme, Sommeil, Douleur, Nutrition. |
| Back-end | API Node/TypeScript (Fastify) réelle, gratuite, qui tourne en local. Stockage en mémoire pour le prototype. |
| Style visuel | **Sobre, orienté santé** (remplace le style « sport » rouge et noir du brief, à la demande). Fond clair `#F5F7F5`, cartes blanches, texte ardoise `#1D2A2E`, une seule couleur de marque vert sauge `#2B7A6F` (pas de bleu clinique). Typographie Inter en graisses légères, titres en minuscules, plus de capitales ni de police condensée. Salutation par le prénom (« Bonjour Lucas »). Nom de l'app : GIX Santé. |
| Couleur des notes | Chaque anneau noté prend une couleur selon la note, en **dégradé continu** : vert (≥ 80), jaune (≈ 65-80), orange (≈ 45-65), rouge (< 45), dans des teintes adoucies. Ces anneaux sont les 5 scores, le % de protéines et le détail d'un score. La couleur suit le compteur animé. L'anneau protéines est coloré selon le rythme (objectif ramené à l'heure). La zone est aussi donnée en texte pour les lecteurs d'écran. |
| IA repas | **API Claude** (modèle `claude-opus-5-5`), côté serveur uniquement, en 2 étapes : 1) reconnaissance du plat et des quantités, corrigeables par l'opérateur ; 2) après confirmation, calcul des macros, ajout à l'historique et affichage des apports. La clé `ANTHROPIC_API_KEY` se règle dans Vercel ; sans clé, une simulation prend le relais. Seule la photo de l'assiette (ou le texte du plat) est envoyée, sans identité. L'API est facturée à l'usage. |
| Glycémie | **Pas de capteur** : la courbe est toujours un « impact estimé » calculé à partir des repas (photo ou saisie manuelle), en niveaux bas / modéré / élevé. |
| « Comment tu te sens ? » | Apparaît **après chaque séance** (montre ou saisie), dès qu'elle est terminée, tant que le ressenti n'est pas noté, pendant 12 h au plus. Sans séance, la carte n'apparaît pas. Les douleurs peuvent aussi être ajoutées à tout moment depuis l'onglet Douleur. |
| Hydratation | Bouton **« + Boisson »** : choix entre des boissons enregistrées et personnalisables (« Ma gourde : 1 L », « Un verre : 250 mL », « Verre + électrolytes : 500 mL »). Le volume bu reste corrigeable dans l'historique. |
| Données modifiables | Toutes les données, y compris celles de la montre et de l'IA, se corrigent dans l'historique des onglets Forme, Sommeil, Douleur et Nutrition : séances, pas, nuits, siestes, douleurs, repas, boissons. La valeur d'origine est conservée dans le journal, et un badge « Modifié » s'affiche. Les mesures physiologiques brutes (VFC, FC repos) ne sont pas modifiables : l'opérateur ne peut pas les connaître. |
| Doc ↔ opérateur | Mêmes données et mêmes commandes : ce que le Doc ajoute ou corrige apparaît chez l'opérateur, et inversement, en direct. Chaque action est tracée : « Mes actions » pour chacun, « Le staff et mes données » côté opérateur, « Journal » par opérateur côté Doc. |
| Objectifs personnels | « Mon compte » (sexe, âge, taille, poids, masse grasse, activité, séances, sommeil, alimentation) et « Mon objectif » (maintien, prise de masse, sèche, recomposition, endurance, reprise) déterminent les cibles : kcal, macros, sommeil, pas, séances, eau. Elles servent à noter Nutrition, Sommeil et Forme. Détail dans `docs/04-calculs.md`. |
| Emojis | Échelle de ressenti « militaire » : 🪫 À plat · 😮‍💨 Entamé · 😐 RAS · 👊 Opérationnel · 💪 Au max. |
| Nouveautés | Ce que le staff (ou l'app) ajoute ou modifie depuis la dernière visite est marqué « Nouveau » en rouge : historique, Récup, Agenda, journal du staff, entrées corrigées par le Doc. La barre du bas affiche le nombre de nouveautés par onglet, remis à zéro dès qu'on l'ouvre. La dernière visite est enregistrée côté serveur, donc elle suit l'opérateur d'un appareil à l'autre. |
| Compétition | Supprimés : la coupe, l'onglet Équipe et le classement. La série de jours reste, sans comparaison avec les autres. |

## Hypothèses (modifiables)
1. **Langue** : interface en français uniquement, tutoiement, ton « coach ».
2. **Tableau de bord** : le score **Santé** est mis en avant (grand anneau). Les 4 autres sont alignés dessous. Les 5 restent cliquables.
3. **Tendance 7 jours** : écart entre le score du jour et la moyenne des 7 jours précédents. Au-delà de +3 points, flèche ↑. En dessous de −3 points, flèche ↓. Entre les deux, flèche →.
4. **Fiabilité** : couverture des données × fraîcheur. Elle est représentée par 3 barres (élevée, moyenne ou faible). En dessous de 35 % de couverture, le score affiche « — ».
5. **Données montre manquantes** : on reprend la dernière valeur reçue pendant 3 jours au plus, avec une fiabilité dégressive. Au-delà, la composante est considérée comme manquante.
6. **Douleur** : seuls les check-ins des 7 derniers jours comptent, et une douleur ancienne pèse de moins en moins. Une blessure active saisie par le staff compte même sans check-in.
7. **Objectifs nutrition du jour** : ils sont rapportés à l'heure (fenêtre 7 h-21 h), pour qu'un score Nutrition ne soit pas mauvais à 10 h du matin. Un trait noir sur les barres matérialise « l'objectif à cette heure-ci ».
8. **Hydratation** : 35 mL/kg + sueur estimée (≈ 1 L pour 700 kcal d'effort, majorée par la chaleur) + supplément au-delà de 26 °C. Environ 80 % du besoin est à boire, le reste vient des aliments. Sans boisson notée, la composante est « inconnue », pas 0.
9. **Série de jours** : un jour compte s'il y a une synchro montre, un ressenti, un repas, une boisson ou un exercice. La journée en cours ne casse jamais la série.
10. **Glycémie** : pas de capteur. La courbe est un « impact estimé » en 3 niveaux, sans aucune valeur en g/L. L'adaptateur capteur reste dans le code si un capteur est ajouté un jour.
11. **Données fictives** : contexte de déploiement en zone chaude (21-33 °C), pour faire ressortir le besoin d'hydratation. Le prototype ne couvre que 30 jours d'historique, donc les séries plafonnent à 30.
12. **Calendrier du téléphone** : la synchronisation passe par un abonnement ICS privé (Google, Apple et Outlook savent tous s'abonner). Les rappels sont fixés la veille et 1 h avant les Check-up et Séances staff.
13. **Couleurs** : le vert sauge est réservé à la marque (boutons, barres, navigation). Le dégradé vert → rouge ne sert qu'aux notes. Une alerte s'affiche dans un encart ambre doux avec icône ambre. Barre de statut du téléphone : fond clair (`theme-color`).
14. **Mode démo hors-ligne** : la PWA embarque le même moteur que l'API. Sans serveur, elle tourne seule dans le navigateur, avec un stockage local de commodité.
15. **Police** : Inter seule, auto-hébergée (pas de Google Fonts), pour qu'aucune donnée de navigation ne parte vers un tiers.
16. **Séance saisie à la main** : la charge vaut durée × effort ressenti (1-10) ÷ 4. C'est la méthode sRPE, ramenée à l'échelle de la charge montre.
17. **Nuit corrigée** : si l'opérateur change ses horaires, les phases sont remises à l'échelle de la nouvelle durée. Une nuit saisie à la main n'a pas de phases : la composante « phases » du score Sommeil est alors inconnue.
18. **Alertes Doc** :
    - **absence de données** : pas de synchro depuis 48 h ou plus → « à traiter » si aucune saisie non plus, sinon « à surveiller » ;
    - **score Santé en chute** : 15 points ou plus sous sa moyenne 7 jours ;
    - **douleur persistante** : même zone à 3/5 ou plus, 3 fois en 5 jours ;
    - **rééducation non suivie** : 2 jours sans exercice pendant une phase en cours.
19. **Confidentialité IA** : avant la mise en production, il faut un accord de traitement des données (DPA) avec Anthropic, et une mention dans le consentement, car les photos de repas sortent du système interne. Base de données et authentification : gérées en interne par l'entreprise (`docs/06`).
