# Décisions et hypothèses

## Décisions validées
| Sujet | Décision |
|---|---|
| 5e score | **Fuel** = nutrition (70 %) + hydratation (30 %). |
| Back-end | API Node/TypeScript (Fastify) réelle, gratuite, qui tourne en local. Stockage en mémoire pour le prototype. |
| Fond de l'app | **Beige sobre** (`#F3EEE6`), cartes blanches, texte presque noir, rouge `#D7141A` en accent : anneaux, barres, action « Photo repas ». Il remplace le fond « entièrement rouge » du brief initial, à la demande. Le même fond s'applique à toute l'app, par cohérence. |
| Couleur des notes | Chaque anneau noté prend une couleur selon la note, en **dégradé continu** : vert (≥ 80), jaune (≈ 65-80), orange (≈ 45-65), rouge (< 45). Ces anneaux sont les 5 scores, le % de protéines et le détail d'un score. La couleur suit le compteur animé. L'anneau protéines est coloré selon le rythme (objectif ramené à l'heure). La zone est aussi donnée en texte pour les lecteurs d'écran. |
| IA repas | **Mock gratuit** : un adaptateur « vision » renvoie des détections réalistes. L'interface est prête pour brancher un vrai modèle plus tard, payant ou auto-hébergé. |

## Hypothèses (modifiables)
1. **Langue** : interface en français uniquement, tutoiement, ton « coach ».
2. **Tableau de bord** : le score **Santé** est mis en avant (grand anneau). Les 4 autres sont alignés dessous. Les 5 restent cliquables.
3. **Tendance 7 jours** : écart entre le score du jour et la moyenne des 7 jours précédents. Au-delà de +3 points, flèche ↑. En dessous de −3 points, flèche ↓. Entre les deux, flèche →.
4. **Fiabilité** : couverture des données × fraîcheur. Elle est représentée par 3 barres (élevée, moyenne ou faible). En dessous de 35 % de couverture, le score affiche « — ».
5. **Données montre manquantes** : on reprend la dernière valeur reçue pendant 3 jours au plus, avec une fiabilité dégressive. Au-delà, la composante est considérée comme manquante.
6. **Douleur** : seuls les check-ins des 7 derniers jours comptent, et une douleur ancienne pèse de moins en moins. Une blessure active saisie par le staff compte même sans check-in.
7. **Objectifs nutrition du jour** : ils sont rapportés à l'heure (fenêtre 7 h-21 h), pour qu'un score Fuel ne soit pas mauvais à 10 h du matin. Un trait noir sur les barres matérialise « l'objectif à cette heure-ci ».
8. **Hydratation** : 33 mL/kg + sueur estimée (≈ 1 L pour 700 kcal d'effort, majorée par la chaleur) + supplément au-delà de 26 °C. Environ 80 % du besoin est à boire, le reste vient des aliments. Sans gourde notée, la composante est « inconnue », pas 0.
9. **Série de jours** : un jour compte s'il y a une synchro montre, un check-in, un repas, une gourde ou un exercice. La journée en cours ne casse jamais la série.
10. **Glycémie** : zone cible par défaut de 0,70 à 1,10 g/L, que le staff pourra régler. Sans capteur, la courbe est un « impact estimé » en 3 niveaux, sans aucune valeur en g/L.
11. **Données fictives** : contexte de déploiement en zone chaude (21-33 °C), pour faire ressortir le besoin d'hydratation. Le prototype ne couvre que 30 jours d'historique, donc les séries plafonnent à 30.
12. **Calendrier du téléphone** : la synchronisation passe par un abonnement ICS privé (Google, Apple et Outlook savent tous s'abonner). Les rappels sont fixés la veille et 1 h avant les Check-up et Séances staff.
13. **Couleurs** : le rouge est la couleur de marque, il ne signale jamais un danger. Une alerte s'affiche dans un encart ambre (`#FFC93C`) avec icône noire. Le petit texte rouge utilise `#A50F15` pour le contraste AA. Barre de statut du téléphone : beige (`theme-color`).
14. **Mode démo hors-ligne** : la PWA embarque le même moteur que l'API. Sans serveur, elle tourne seule dans le navigateur, avec un stockage local de commodité.
15. **Polices** : Barlow Condensed et Inter, auto-hébergées (pas de Google Fonts), pour qu'aucune donnée de navigation ne parte vers un tiers.
