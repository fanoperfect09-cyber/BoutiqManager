# Guide de configuration Chariow

Sources : documentation officielle https://chariow.dev (consultée le 10/12/2026). Rien dans ce guide n'est déduit : les noms d'en-têtes, d'événements et de scopes viennent de cette documentation.

## 1. Abonnements BOUTIQMANAGER (paiement)

Les deux produits Chariow existants sont réutilisés :

| Plan | Lien de paiement | Identifiant de produit |
|---|---|---|
| PRO | https://ttzibtgw.mychariow.online/prd_r2bvxfio | `prd_r2bvxfio` |
| BUSINESS | https://ttzibtgw.mychariow.online/prd_jc2ebfpa | `prd_jc2ebfpa` |

À faire par le propriétaire dans Chariow, pour chacun des deux produits :
1. Nom : `BOUTIQMANAGER PRO` / `BOUTIQMANAGER BUSINESS`, description et bannière adaptées.
2. Prix : 5,34 € (PRO) et 11,43 € (BUSINESS), **abonnement mensuel récurrent**.
3. Ne créez pas d'offre annuelle : elle n'est pas activée dans l'application.

Les identifiants de produit sont aussi dans `.env` (`CHARIOW_PRO_PRODUCT_ID`, `CHARIOW_BUSINESS_PRODUCT_ID`). Le webhook s'en sert pour savoir **quel plan** a été acheté : un événement dont le produit n'est pas l'un des deux est ignoré.

## 2. Confirmation du paiement : Pulse (webhook)

Chariow appelle cela un **Pulse**. L'application ne renvoie jamais l'activation au simple retour de l'utilisateur sur le site : seul un Pulse signé active un plan.

Configuration dans Chariow :
1. **Automation → Pulses → Add Pulse**.
2. URL (HTTPS obligatoire) : `https://<votre-domaine>/api/webhooks/chariow`.
3. Événements à cocher : `successful.sale` et `failed.sale`.
4. Produits : sélectionnez les deux produits BOUTIQMANAGER (sinon vous recevrez aussi les ventes de vos autres produits ; elles seront ignorées mais journalisées).
5. Ouvrez le Pulse → onglet **Overview → Signing secret** (commence par `whsec_`) → copiez-le dans `CHARIOW_PULSE_SECRET`.
   Attention : « Rotate » invalide immédiatement l'ancien secret ; mettez à jour Vercel en même temps.

Ce que fait l'endpoint (`src/app/api/webhooks/chariow/route.ts`) :
- refuse tout si `CHARIOW_PULSE_SECRET` est absent (503) ;
- vérifie `x-chariow-signature` (`sha256=` + HMAC-SHA256 du **corps brut**, comparaison à temps constant) → sinon 401 ;
- déduplique sur `x-pulse-delivery-id` (contrainte unique en base) ;
- vérifie le produit (plan), le statut de vente (`completed` ou `settled`), puis, si `CHARIOW_OWNER_API_KEY` est renseignée, **revérifie la vente via `GET /v1/sales/{id}`** ;
- enregistre le paiement (contrainte unique : une vente ne peut activer qu'une fois) puis active/prolonge l'abonnement de 30 jours ;
- `failed.sale` sur un abonnement actif → `past_due` + 7 jours de grâce, puis retour à Starter.

### Rapprochement paiement ↔ compte (limite importante)
Le Pulse ne contient pas d'identifiant BOUTIQMANAGER. L'application rapproche par **l'email de l'acheteur** :
1. d'abord avec l'« intention de paiement » enregistrée quand l'utilisateur clique « Passer à Pro » (même email, même plan, valable 3 jours) ;
2. sinon avec le compte dont l'email est identique.

Si l'utilisateur paie avec un autre email, le paiement est enregistré comme **non rapproché** et n'active rien. Il apparaît dans le centre d'administration (paiements non rapprochés) pour correction manuelle. L'écran de paiement demande à l'utilisateur d'utiliser l'email de son compte.

### Annulation
L'API Chariow documentée ne permet pas d'arrêter un prélèvement récurrent depuis l'application. « Annuler » dans BOUTIQMANAGER conserve les avantages jusqu'à la fin de la période payée et l'interface demande à l'utilisateur d'annuler aussi côté Chariow.

## 3. Connexion de la boutique d'un utilisateur (module Mes boutiques)

L'utilisateur crée une clé API Chariow (`sk_…`) dans Chariow → Paramètres → API Keys, avec les scopes :
`store.read`, `products.read`, `sales.read`, `customers.pii.read` (ou `customers.read`), `discounts.read`.
Authentification : `Authorization: Bearer sk_…` sur `https://api.chariow.com/v1`. Limite : 100 requêtes/minute/clé.

Endpoints utilisés : `GET /store`, `/products`, `/sales`, `/sales/{id}`, `/customers`, `/discounts` (pagination par curseur).

Non disponibles car **absents de la documentation consultée** : création/modification de produits, avis individuels, création de réductions. L'interface les présente comme indisponibles sur Chariow (voir `CHARIOW_CAPABILITIES` dans `src/lib/chariow/client.ts`).

## 4. Tester

1. **Simulation locale signée** (vérifie signature, déduplication, activation, mais ce n'est pas un vrai événement Chariow) :
   ```bash
   CHARIOW_PULSE_SECRET=whsec_xxx node scripts/send-test-pulse.mjs http://localhost:3000/api/webhooks/chariow pro moi@example.com
   ```
   Relancez avec `DELIVERY_ID=<id affiché>` : la réponse doit contenir `"duplicate": true`.
2. **Test réel (à faire avant de promettre l'activation automatique)** : achetez le plan PRO avec un compte de test, vérifiez dans Supabase les tables `webhook_events` (ligne `processed`), `payments` et `subscriptions`. Les formats de payload de `license.*` ne sont pas détaillés par Chariow : seuls les événements de vente sont utilisés.


### Connecteur boutique Chariow (lot 3)
- L'utilisateur fournit une clé API depuis l'écran Mes boutiques ; elle est chiffrée avec `APP_ENCRYPTION_KEY` avant stockage.
- La synchronisation importe produits, ventes, clients et codes promo, avec pagination plafonnée à 10 pages de 100 éléments par catégorie et par exécution. Une réponse partielle est signalée dans le journal de synchronisation.
- Aucun endpoint d'écriture n'est simulé : la publication ou modification de produits, l'écriture de réductions et les avis individuels restent indisponibles si l'API ne les documente pas.
