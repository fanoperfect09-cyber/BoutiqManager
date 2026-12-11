# BOUTIQMANAGER — HTML, CSS et JavaScript

Application web sans framework : HTML natif, CSS et JavaScript ES modules. Supabase fournit l’authentification, PostgreSQL et Storage. Déploiement prévu sur Vercel (site statique + fonctions Node.js).

## État réel de cette livraison

Cette archive est une base de travail intégrée, pas une version SaaS prête à encaisser des abonnements en production. Le code comprend les pages publiques, inscription/connexion/réinitialisation, création de l’espace par trigger, tableau de bord avec requêtes Supabase, gestion basique du catalogue, paramètres, vues de consultation et création de fiches ebook. Les chiffres visibles dans l’aperçu marketing sont illustratifs, pas des données réelles.

À finaliser avant commercialisation : webhook Chariow signé et idempotent, synchronisations Chariow/Shopify, quotas contrôlés côté serveur, rôles d’équipe complets, éditeur ebook complet et PDF, automatisations exécutées, notifications, admin sécurisé, stockage/téléchargement avec URLs temporaires et tests de sécurité. Les routes non terminées renvoient une erreur explicite au lieu de simuler une réussite.

## Configuration

1. Vérifier `assets/js/config.js`. La clé `sb_publishable_...` est une clé publique destinée au navigateur ; ne jamais y mettre une clé `service_role`, un mot de passe ou un secret fournisseur.
2. Dans Supabase Authentication → URL Configuration, configurer le Site URL et les Redirect URLs de votre domaine Vercel (`/login.html` et `/app.html`).
3. Examiner les migrations SQL dans `supabase/migrations/` avant exécution. **Ne pas les appliquer aveuglément à une base existante** : comparer d’abord tables, colonnes, triggers et policies. Faire une sauvegarde.
4. Vérifier le bucket privé `workspace-files` et ses policies Storage avant d’y déposer des fichiers réels.
5. Dans Vercel, importer le dépôt, Framework Preset `Other`, Build Command vide, Output Directory `.`. Les fonctions dans `api/` sont des fonctions serveur Vercel.
6. Copier `.env.example` dans les variables d’environnement Vercel et renseigner uniquement les secrets serveur nécessaires. Ne jamais committer `.env`.

## Arborescence

- `index.html`, `login.html`, `app.html` : pages publiques, authentification et application.
- `assets/css/` et `assets/js/` : styles et logique navigateur.
- `api/` : fonctions serveur Vercel (certaines volontairement non activées).
- `supabase/migrations/` : schéma initial et durcissement RLS proposé.
- `docs/` : intégrations et procédure de test.

## Intégrations et sécurité

- Chariow : les liens de paiement PRO et BUSINESS ouvrent le checkout mais ne changent pas le plan. Il faut encore implémenter la vérification serveur d’un webhook officiel signé ou une vérification API fiable, la validation du produit, l’idempotence et le cycle d’abonnement.
- Shopify : les routes OAuth présentes sont une base incomplète ; ne pas annoncer une boutique synchronisée tant que le retour OAuth n’est pas lié au workspace, que le jeton n’est pas stocké chiffré côté serveur et que les scopes/API ne sont pas validés.
- Ne jamais exposer les secrets dans `assets/js/`. Les contrôles d’accès reposent sur RLS et des validations serveur, pas sur le masquage de boutons.
- Les fonctions PDF et administration non implémentées répondent explicitement `501`.

## Tests

Consulter `docs/TESTS.md`. Tester création de compte, confirmation email, connexion, création de produit, isolation avec un second compte, policies et redirections. Les tests automatisés ne remplacent pas ces tests d’intégration. Servir le dossier avec un serveur HTTP local, pas `file://`. Aucun bundler n’est nécessaire.
