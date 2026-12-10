# Ce qui a été testé, et ce qui ne l'a pas été

Mis à jour le 10/12/2026. Règle : aucun résultat n'est inventé.

## Vérification de la livraison actuelle
- `npm test` exécuté le 10/12/2026 avec Node v22.16.0 : **52 tests réussis, 0 échec**.
- Analyse syntaxique TypeScript/TSX de 90 fichiers `src/` : **aucune erreur de syntaxe**.
- `npm install` : non terminé (expiration du délai d'exécution dans l'environnement).
- `tsc --noEmit` et `next build` : non exécutés avec les dépendances du projet ; le typage complet et le build ne sont donc pas certifiés.

## Exécuté et réussi (52 tests, `npm test`, Node natif, aucune dépendance externe)
| Domaine | Vérifié |
|---|---|
| Signature des Pulses Chariow | signature valide ; absente/fausse/secret vide refusées ; corps modifié refusé ; re-sérialisation JSON détectée ; extraction des champs de vente |
| Cycle d'abonnement (calcul) | première période, renouvellement en avance/en retard, changement de plan, grâce 7 jours, plan effectif pour active / annulé / échec / expiré / en attente |
| Devises | 5,34 € → 3 500 FCFA et 11,43 € → 7 500 FCFA (parité fixe 655,957), zone euro sans doublon, USD/GBP via taux, taux indisponible = euro seul, taux périmé signalé, détection du pays sans GPS |
| Chiffrement | AES-256-GCM aller-retour, IV aléatoire, altération et mauvaise clé refusées |
| Plans | limites du cahier des charges ; liens PRO/BUSINESS non inversés ; cohérence avec les limites SQL |
| i18n | `fr.json` et `en.json` ont les mêmes clés, mêmes variables et mêmes balises |
| Tableau de bord (calcul) | périodes, comparaison, devises séparées, états vides sans valeurs inventées |
| Syntaxe | les 58 fichiers `src/` et 7 fichiers `tests/` se compilent sans erreur de syntaxe |

## NON exécuté (aucune installation de paquets possible dans l'environnement de développement)
- `npm install`, `next build`, `tsc` : **le typage complet et le build n'ont jamais tourné**. Des erreurs de types ou d'API de bibliothèque sont possibles au premier `npm run typecheck`.
- Les migrations SQL n'ont **jamais été exécutées** sur une vraie base Postgres/Supabase ; les politiques RLS, triggers de quotas et fonctions ne sont donc pas validés.
- Aucun parcours dans un navigateur (inscription, connexion, réinitialisation, changement de langue, responsive).
- Aucun appel réel à Chariow, Shopify ou au service de taux de change.
- Aucun Pulse Chariow réel reçu ; l'activation automatique n'est **pas** démontrée.

## Pas encore développé (lots suivants)
Mes boutiques (connexion Chariow/Shopify, synchronisation), gestionnaire de produits, bibliothèque de fichiers, commandes, clients, avis et codes promo, Ebook Creator Pro et export PDF, IA, automatisations, livraison sécurisée, équipe, centre d'administration, paramètres, export de données personnelles.

## À tester en priorité une fois les paquets installés
1. `npm run typecheck` puis `npm run build`.
2. Migrations dans un projet Supabase vierge, puis : deux comptes, vérifier qu'aucun ne lit les lignes de l'autre ; insérer un 6e produit en Starter → erreur `PLAN_LIMIT` ; tenter `update profiles set suspended_at` depuis le client → refusé.
3. Pulse simulé (`scripts/send-test-pulse.mjs`) puis Pulse réel.


## Lot 3 — fonctions ajoutées, tests à faire sur services réels
- Produits, fichiers, ebooks, commandes, clients, avis, réductions, équipe, automatisations, paramètres et coffre BYOK ajoutés.
- Chariow : validation de clé et synchronisation via les endpoints documentés ; tester les scopes et les formes de réponses sur une boutique réelle.
- Shopify : OAuth code grant avec jetons offline expirants (`expiring=1`) et renouvellement ; synchronisation GraphQL à tester sur une application Shopify et une boutique autorisées. Les données clients protégées ne sont pas extraites ; l'historique des commandes peut être limité par Shopify sans accès `read_all_orders`.
- Export PDF : export texte/titres, pas encore une mise en page éditoriale avancée avec couverture et images.
- L'installation des dépendances et le build Next.js restent à valider.

- Livraison sécurisée : les liens sont hachés en base, expirent et sont consommés de façon atomique par une fonction SQL ; tester concurrence, expiration et limite sur Supabase.
