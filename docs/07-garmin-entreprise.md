# Garmin entreprise : mise en service

Tout est en place dans le code. Il reste **deux étapes**, toutes les deux de votre côté :
1. le serveur ;
2. les clés Garmin de l'entreprise.

Le mode « personnel » (clé `GCDC_…` d'un opérateur, comme Zev) continue de fonctionner en parallèle, en attendant.

## Ce qui est déjà prêt

| Élément | Où |
|---|---|
| Connexion d'un opérateur à son compte Garmin (OAuth 2.0 + PKCE, consentement chez Garmin) | `apps/api/src/garmin-enterprise.ts` |
| Réception des données envoyées par Garmin (webhooks *push* et *ping*), file avec reprise | idem + `apps/api/src/queue.ts` |
| Renouvellement automatique des jetons (24 h), rotation du jeton de renouvellement | idem |
| Historique des 30 derniers jours demandé à la connexion (*backfill*) | idem (`GARMIN_BACKFILL_DAYS`) |
| Déconnexion depuis l'app (Garmin est prévenu) ou depuis Garmin Connect (*deregistration*) | idem |
| Jetons chiffrés AES-256-GCM dans un coffre séparé des données de santé | `apps/api/src/vault.ts` |
| Conversion des données Garmin au format de l'app (sommeil, VFC, stress, Body Battery, pas, séances) | `packages/core/src/providers/garmin.ts` |
| Bouton « Connecter ma montre Garmin » (inscription + Profil → Mes appareils) | `apps/web` |
| Une seule image Docker : API + application web | `Dockerfile`, `docker-compose.yml`, `.env.example` |
| Test de bout en bout contre un faux serveur Garmin | `npm run test:garmin` |

## Étape 1 · Le serveur

**Il faut :**
- une machine Linux avec Docker, hébergée en interne (HDS recommandé pour des données de santé) ;
- un nom de domaine en HTTPS, par exemple `https://sante.entreprise.fr`.

Garmin doit pouvoir joindre deux adresses depuis Internet :
- `https://<domaine>/api/garmin/oauth/callback` : retour de l'opérateur après son consentement ;
- `https://<domaine>/api/garmin/webhooks/<GARMIN_WEBHOOK_TOKEN>` : envoi des données.

```bash
cp .env.example .env
```

Remplir le bloc « Étape 1 » de `.env` :

```bash
openssl rand -base64 32
```

Mettre le résultat dans `GIX_ENCRYPTION_KEY`, puis lancer l'application :

```bash
docker compose up -d
```

**Reverse proxy (Nginx, Traefik…) devant le port 8787 :**
- Tout passe par le **SSO de l'entreprise**, qui pose les en-têtes `x-auth-user` (identifiant) et `x-auth-role` (`operator` ou `doc`). C'est le mode `GIX_AUTH=proxy`.
- **Exception obligatoire :** `/api/garmin/oauth/callback` et `/api/garmin/webhooks/` ne passent **pas** par le SSO, car c'est Garmin qui les appelle. Ils restent protégés par le secret dans l'URL et par le `state` à usage unique.
- Le proxy **efface** tout en-tête `x-auth-*` envoyé par le navigateur. Le port 8787 n'est joignable que par le proxy.

Exemple Nginx (extrait) :

```nginx
location /api/garmin/oauth/callback { proxy_set_header x-auth-user ""; proxy_set_header x-auth-role ""; proxy_pass http://127.0.0.1:8787; }
location /api/garmin/webhooks/      { proxy_set_header x-auth-user ""; proxy_set_header x-auth-role ""; proxy_pass http://127.0.0.1:8787; client_max_body_size 20m; }
location / {
  auth_request /sso/verifier;                      # votre SSO (oauth2-proxy, Keycloak…)
  auth_request_set $u $upstream_http_x_auth_user;  auth_request_set $r $upstream_http_x_auth_role;
  proxy_set_header x-auth-user $u; proxy_set_header x-auth-role $r;
  proxy_pass http://127.0.0.1:8787;
}
```

Les identifiants transmis par le SSO doivent correspondre aux utilisateurs de la base interne : voir `docs/06-integration-interne.md`.

## Étape 2 · Les clés Garmin de l'entreprise

1. Demander l'accès au **Garmin Connect Developer Program** (offre *business*). Prévoir la validation de Garmin et le contrat.
   - Pour un historique à la connexion, il faut le niveau qui inclut les données historiques (*Enterprise*).
2. Dans le portail Garmin, créer l'application et récupérer :
   - `GARMIN_CLIENT_ID` (consumer key) ;
   - `GARMIN_CLIENT_SECRET`.
3. Déclarer l'**URL de retour** `https://<domaine>/api/garmin/oauth/callback`. Elle doit être identique au caractère près.
4. Dans l'outil *Endpoints* de Garmin, déclarer pour **tous** les types (Dailies, Sleeps, HRV, Stress Details, Activities, Deregistrations, User Permissions) la même URL : `https://<domaine>/api/garmin/webhooks/<GARMIN_WEBHOOK_TOKEN>`.
   - Le secret se génère avec la commande ci-dessous.
   - *Push* ou *ping* : les deux sont gérés.

   ```bash
   openssl rand -hex 24
   ```
5. Remplir le bloc « Étape 2 » de `.env`, puis redémarrer :

   ```bash
   docker compose up -d
   ```

   Au démarrage, le journal affiche les deux URL à déclarer.

**Vérification :**
- `GET /api/health` doit afficher `"garmin":{"enterprise":true}` ;
- un opérateur clique « Connecter ma montre Garmin », accepte chez Garmin et revient sur l'app avec « Montre Garmin connectée » ;
- les données arrivent à la synchro suivante de sa montre.

**Si votre contrat Garmin indique d'autres adresses**, elles se changent sans toucher au code avec `GARMIN_AUTH_URL`, `GARMIN_TOKEN_URL` et `GARMIN_API_BASE`. Les valeurs par défaut viennent des intégrations publiques connues ; la spécification officielle n'est accessible qu'aux partenaires validés.

## Sécurité, en bref

- Les jetons Garmin sont chiffrés et rangés dans un fichier séparé (`/data/gix-vault.json`). Ils n'apparaissent jamais dans le navigateur, la base de santé ou les journaux.
- Webhooks : secret dans l'URL, comparé en temps constant. Les rappels *ping* ne vont que vers le domaine API de Garmin.
- Seul l'opérateur peut connecter son compte : le Doc ne le peut pas.
- La déconnexion supprime les jetons et prévient Garmin. L'historique déjà reçu reste dans l'app.
- Chaque connexion est tracée dans le journal, avec les autorisations accordées.
