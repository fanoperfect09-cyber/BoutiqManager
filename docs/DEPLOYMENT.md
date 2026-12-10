# Guide de déploiement (GitHub + Supabase + Vercel)

## 0. Avertissement hébergement et budget (0 FCFA au départ)
- **Vercel Hobby** est destiné à un usage personnel non commercial. Avant de vendre des abonnements, relisez les conditions en vigueur sur https://vercel.com/legal/terms et prévoyez le passage à une offre payante pour l'exploitation commerciale.
- **Supabase Free** : projets mis en pause après une période d'inactivité, pas de sauvegardes quotidiennes automatiques incluses, quotas de stockage et de base limités. Vérifiez les limites actuelles sur https://supabase.com/pricing. Pour des clients payants, prévoyez l'offre Pro.
- Aucun service payant n'est **obligatoire** au démarrage. Facultatifs : email transactionnel (Resend), IA (clé plateforme).

## 1. Supabase
1. Créez un projet. Notez l'URL, la clé `anon` et la clé `service_role` (**secrète**).
2. SQL Editor : exécutez dans l'ordre `supabase/migrations/0001_schema.sql` → `0002_functions.sql` → `0003_rls.sql` → `0004_storage.sql` → `0005_contact.sql` → `0006_secure_downloads.sql`.
3. Authentication → URL Configuration : *Site URL* = votre domaine ; *Redirect URLs* : `https://<domaine>/auth/callback` et `http://localhost:3000/auth/callback`.
4. Authentication → Providers → Email : laissez **Confirm email** activé (vérification de l'adresse). Modèles d'email : à traduire/adapter (FR/EN) dans *Email Templates*.
5. Premier administrateur : après avoir créé votre compte dans l'application, exécutez dans le SQL Editor :
   ```sql
   insert into platform_admins (user_id) select id from auth.users where email = 'vous@example.com';
   ```
   Il n'existe volontairement aucune interface ni API cliente pour s'attribuer ce rôle.

## 2. Variables d'environnement
Copiez `.env.example` → `.env.local` (local) ou saisissez-les dans Vercel (Project → Settings → Environment Variables). Générer la clé de chiffrement : `openssl rand -base64 32`. Ne commitez jamais `.env.local`.

## 3. GitHub
```bash
git init && git add . && git commit -m "BOUTIQMANAGER"
git remote add origin https://github.com/<vous>/boutiqmanager.git && git push -u origin main
```

## 4. Vercel
1. *Add New → Project* → importez le dépôt (framework Next.js détecté).
2. Renseignez toutes les variables de `.env.example`.
3. Déployez, puis mettez `NEXT_PUBLIC_APP_URL` à l'URL définitive et redéployez.
4. Domaine personnalisé (facultatif) : Settings → Domains.
5. Configurez le Pulse Chariow (voir `docs/CHARIOW.md`) avec l'URL de production.

## 5. Sauvegarde et restauration
Supabase Free n'inclut pas de sauvegarde quotidienne gérée. Procédure minimale :
- Sauvegarde : `pg_dump "$SUPABASE_DB_URL" --no-owner -Fc -f backup-$(date +%F).dump` (chaîne de connexion dans Project Settings → Database), à planifier au moins chaque semaine ; les fichiers du Storage se sauvegardent séparément.
- Restauration : créer un projet vide, exécuter les migrations puis `pg_restore --no-owner -d "$NEW_DB_URL" backup.dump`.
Cette procédure n'a **pas** été testée de bout en bout.


## Shopify (lot 3)
- Créez une application dans le Shopify Dev Dashboard et configurez l'URL de redirection autorisée `https://<domaine>/api/integrations/shopify/callback`.
- Définissez `SHOPIFY_API_KEY`, `SHOPIFY_API_SECRET`, `SHOPIFY_SCOPES=read_products,read_orders,read_customers`, `SHOPIFY_API_VERSION` et `NEXT_PUBLIC_APP_URL`.
- Les nouveaux jetons offline expirants sont demandés avec `expiring=1`; le refresh token est stocké chiffré et renouvelé côté serveur. Si le refresh token expire ou est révoqué, reconnectez la boutique.
- Les données personnelles des clients Shopify peuvent nécessiter une approbation Protected Customer Data. Le connecteur synchronise uniquement les identifiants client, sans email/nom.

- L'application demande `expiring=1` pour les jetons offline. Shopify impose les jetons offline expirants aux nouvelles applications créées à partir du 1er décembre 2026 ; le connecteur renouvelle le jeton avant expiration et doit être retesté après toute rotation de secret.
- Shopify peut limiter les commandes accessibles aux 60 derniers jours sans approbation `read_all_orders`. Les données clients protégées requièrent des autorisations supplémentaires. Pour les installations hors de l'organisation du propriétaire, vérifier également les exigences d'IP allowlist de Shopify avant la distribution.
