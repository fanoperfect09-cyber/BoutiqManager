# Intégrations — état et configuration

## Supabase
Le navigateur utilise uniquement l’URL et la clé publishable dans `assets/js/config.js`. Les migrations sont des propositions versionnées : comparez-les à la base existante et sauvegardez avant toute application.

## Chariow
Liens checkout PRO : `https://ttzibtgw.mychariow.online/prd_r2bvxfio` ; BUSINESS : `https://ttzibtgw.mychariow.online/prd_jc2ebfpa`. Ils n’activent pas un abonnement dans l’application. La route `api/chariow/store.js` est un point de départ à vérifier avec la documentation et les permissions du compte. Aucun webhook de paiement n’est activé : ne jamais accorder un plan sur une simple redirection navigateur.

## Shopify
`api/shopify/start.js` et `callback.js` sont une ébauche OAuth, pas une synchronisation complète. Il manque l’association sécurisée au workspace, le stockage chiffré du jeton, les contrôles state/nonce renforcés et les tâches de synchronisation. Ne pas activer en production sans revue.

## Ebook / PDF
La fiche ebook peut être créée. L’éditeur complet, la pagination, la table des matières et le rendu PDF ne sont pas livrés. `api/ebooks/export.js` répond `501` volontairement.
