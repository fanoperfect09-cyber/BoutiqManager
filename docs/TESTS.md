# Checklist de validation

## Automatisé
Depuis la racine : `npm run check` ou `bash tests/smoke-check.sh`.

## Manuel Supabase
1. Créer un compte test et confirmer l’e-mail.
2. Vérifier profil, workspace, membre owner, abonnement Starter et préférences.
3. Créer un produit et vérifier son workspace.
4. Avec un second compte, vérifier qu’aucune donnée du premier workspace n’est visible ou modifiable.
5. Vérifier qu’un membre ne peut pas modifier `subscriptions.plan/status`, `workspace_members.role` ni lire `store_connections`.
6. Vérifier qu’un utilisateur ne peut pas lire les fichiers Storage d’un autre workspace.

## Manuel Vercel
1. Vérifier les URL de redirection Supabase sur le domaine réel.
2. Vérifier `/api/health`.
3. Vérifier que les routes incomplètes retournent une erreur explicite.
4. Ne pas tester de vrais paiements avant validation du webhook signé et de l’idempotence.

Les tests automatisés ne prouvent pas la sécurité complète ni la conformité des intégrations externes.
