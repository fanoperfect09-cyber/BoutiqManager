# BOUTIQMANAGER

SaaS bilingue (FR/EN), multidevise (référence euro), pour créer, gérer et vendre des produits numériques (Chariow, Shopify).

> **État : lots 1 à 3 assemblés ; mise en production non certifiée.** Les 52 tests unitaires et l'analyse syntaxique TypeScript/TSX passent, mais l'installation des dépendances a expiré : le typage complet et `next build` restent à exécuter. Consultez `docs/STATUS-2026-12-10.md`.

## Stack
Next.js (App Router) · React · TypeScript · Tailwind CSS · next-intl · Supabase (Postgres, Auth, Storage, RLS) · Recharts · Vercel.

## Lancer en local
```bash
cp .env.example .env.local     # puis remplir (voir docs/DEPLOYMENT.md)
npm install
npm run typecheck              # à lancer en premier : le projet n'a jamais été compilé
npm run dev                    # http://localhost:3000  → redirigé vers /fr
npm test                       # 52 tests unitaires (Node 22+ natif)
```
Prérequis : Node ≥ 22.6, un projet Supabase avec les migrations `supabase/migrations/*.sql` exécutées dans l'ordre.

## Documentation
- `docs/DEPLOYMENT.md` : Supabase, GitHub, Vercel, sauvegardes, limites des offres gratuites.
- `docs/CHARIOW.md` : paiements d'abonnement, Pulse (webhook), connexion de boutiques.
- `TESTING.md` : état des tests.

## Architecture
```
messages/{fr,en}.json          traductions (parité vérifiée par test)
supabase/migrations/           schéma, fonctions/quotas, RLS, storage, contact, livraison sécurisée
src/i18n/                      routage /fr /en
src/middleware.ts              i18n + session + protection /app et /admin
src/lib/plans.ts               plans, limites, liens Chariow (source TS)
src/lib/entitlements.ts        droits et quotas (serveur) ; triggers SQL = 2e barrière
src/lib/chariow/               client API + vérification des Pulses
src/lib/billing/               cycle d'abonnement, traitement des Pulses
src/lib/{currency,fx}.ts       conversion indicative, cache 24 h, repli
src/lib/auth/session.ts        session, espace actif, rôle, admin plateforme (serveur)
src/app/[locale]/(marketing)   accueil, fonctionnalités, tarifs, contact, légal
src/app/[locale]/(auth)        connexion, inscription, mot de passe
src/app/[locale]/app           application privée (layout, tableau de bord, abonnement)
src/app/api/                   webhooks Chariow, facturation, recherche, notifications, contact
```

## Sécurité en bref
RLS sur toutes les tables ; écritures sensibles (paiements, abonnements, identifiants) réservées au serveur ; plan appliqué côté serveur **et** par triggers SQL ; rôle administrateur lu dans une table inaccessible au client ; secrets uniquement en variables d'environnement ; clés de boutiques et clés IA chiffrées AES-256-GCM ; webhooks vérifiés par signature et dédupliqués.

## Modules livrés dans le lot 3
- Gestion du catalogue produit (création, modification, archivage) avec quotas.
- Connexion Chariow par clé API chiffrée, import paginé produits/ventes/clients/codes promo.
- Shopify OAuth avec `state`, HMAC, jetons offline expirants et renouvellement, synchronisation GraphQL des produits/commandes.
- Bibliothèque privée Storage, liens de téléchargement signés à durée courte et quota atomique de téléchargements par lien.
- Commandes, clients, avis, codes promo, Ebook Creator TipTap et export PDF.
- Automatisations configurables, invitations d'équipe, paramètres de profil et coffre de clés IA BYOK.

Certaines fonctions sont des écrans de consultation/configuration : les avis individuels Chariow ne sont pas exposés par l'API documentée ; l'exécution planifiée des automatisations et la génération IA ne sont pas activées dans ce lot.

## Textes légaux
Les pages Confidentialité, Conditions et Cookies sont des **modèles** à compléter (éditeur, adresse, droit applicable) et à faire relire par un juriste.
