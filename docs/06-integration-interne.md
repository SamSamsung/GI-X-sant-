# 6. Intégration dans le système d'information interne

> La base de données et l'authentification sont **hébergées et gérées en interne** par l'entreprise. L'application fournit deux points de branchement simples ; le reste du code n'a pas à changer.

## 6.1 Stockage (`apps/api/src/persistence.ts`)

L'API travaille sur un objet `DataStore` (structure dans `packages/core/src/store.ts` et `types.ts`). Il suffit d'un adaptateur :

```ts
interface StoreAdapter {
  load(): Promise<DataStore | null>; // au démarrage
  save(store: DataStore): Promise<void>; // après chaque écriture (regroupées toutes les 300 ms)
}
```

- **Fourni** : `JsonFileStore`, un fichier JSON écrit de façon atomique, activé par `GIX_DATA_FILE=/chemin/donnees.json`. Il sert de référence et de test.
- **À écrire** : l'adaptateur de la base interne (PostgreSQL, SQL Server…). Une table par entité (`users`, `profiles`, `devices`, `sleeps`, `dailies`, `activities`, `meals`, `hydration`, `checkins`, `injuries`, `plans`, `completions`, `events`, `calendar`, `audit`, `access_log`, `normalization`), avec les colonnes des types de `types.ts`. Les champs complexes (phases du sommeil, aliments d'un repas) peuvent rester en JSON.
- **Pour aller plus loin** : remplacer le `DataStore` en mémoire par des requêtes directes. Toutes les lectures passent déjà par quelques fonctions (`buildContext`, `getHistory`…), ce qui délimite le travail.

**Règles à conserver côté base :**
- les mesures des capteurs sont stockées **brutes**, une ligne par appareil (voir `docs/05`) ;
- le journal des actions (`audit`) et le journal des accès (`access_log`) sont en **écriture seule** ;
- chiffrement au repos des données de santé, et sauvegardes.

## 6.2 Authentification (`apps/api/src/auth.ts`)

Deux modes, choisis par `GIX_AUTH` :
- **`demo`** (défaut) : choix d'un profil de démonstration, jetons signés.
- **`proxy`** : l'authentification est faite **en amont par le SSO interne** (Keycloak, ADFS, LDAP, carte agent…), placé en reverse proxy devant l'API. Le proxy transmet l'identité dans deux en-têtes de confiance :
  - `X-Auth-User` : identifiant interne, qui doit correspondre à `users.id` ;
  - `X-Auth-Role` : `operator`, `doc` ou `chief`.
  - Les noms se règlent avec `GIX_AUTH_USER_HEADER` et `GIX_AUTH_ROLE_HEADER`. La connexion de démonstration est alors désactivée.

**Impératif en mode `proxy`** : l'API ne doit être joignable **que** par le proxy (réseau interne, pare-feu), sinon n'importe qui pourrait forger les en-têtes. L'authentification forte (MFA) du staff santé se configure dans le SSO.

**Contrôle d'accès** : il reste dans l'application (`packages/core/src/access.ts`), quel que soit le mode.
- Un opérateur ne voit que ses données.
- Le Doc ne voit que les opérateurs qui lui sont rattachés, et seulement si leur consentement est actif. Chaque consultation est journalisée.

## 6.3 Services externes restants
- **IA repas** : API Claude, appelée par le serveur. À valider avec la sécurité : accord de traitement des données (DPA), et seules les photos d'assiette sont envoyées.
- **Capteurs** : accès partenaires Garmin, WHOOP et Oura, et l'app compagnon iOS/Android pour Apple Santé et Health Connect (voir `docs/05`).
- **Notifications app fermée** : serveur Web Push interne (clés VAPID).
