-- =====================================================================
-- Row Level Security : toutes les tables du schéma public
-- Principe : refus par défaut. Les écritures sensibles (paiements, abonnements, identifiants,
-- commandes importées, journaux) ne passent QUE par le serveur (service role, qui contourne la RLS).
-- Rôles : owner > admin > editor > collaborator (lecture seule).
-- =====================================================================

-- Moins de privilèges par défaut : le rôle anonyme n'accède à rien dans le schéma public
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke execute on all functions in schema public from anon;

-- ---------- Protection des colonnes sensibles du profil ----------
create or replace function public.protect_profile_columns()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(auth.role(), 'service_role') <> 'service_role' then
    if new.suspended_at is distinct from old.suspended_at
       or new.suspended_reason is distinct from old.suspended_reason
       or new.email is distinct from old.email
       or new.id is distinct from old.id then
      raise exception 'PROFILE_COLUMN_PROTECTED' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
create trigger trg_protect_profile before update on public.profiles
  for each row execute function public.protect_profile_columns();

-- Activer une automatisation exige le plan correspondant (vérifié en base, pas seulement dans l'UI)
create or replace function public.enforce_automation_plan()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_plan plan_tier;
  v_feature text;
begin
  if new.enabled and (tg_op = 'INSERT' or old.enabled is distinct from true) then
    v_plan := public.effective_plan(new.workspace_id);
    v_feature := case when new.key in ('abandoned_cart_followup', 'review_request')
                      then 'automations_advanced' else 'automations' end;
    if not public.plan_has_feature(v_plan, v_feature) then
      raise exception 'PLAN_FEATURE:%', v_feature using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
create trigger trg_enforce_automation_plan before insert or update on public.automations
  for each row execute function public.enforce_automation_plan();

-- Colocataires : un membre peut voir les profils des membres de ses espaces
create or replace function public.shares_workspace_with(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.workspace_members a
    join public.workspace_members b on a.workspace_id = b.workspace_id
    where a.user_id = auth.uid() and b.user_id = p_user
  );
$$;

-- ---------- Activation de la RLS partout ----------
do $$
declare t text;
begin
  for t in
    select tablename from pg_tables where schemaname = 'public'
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

grant select, insert, update, delete on all tables in schema public to authenticated;

-- ---------- Tables sans aucune politique cliente (service role uniquement) ----------
-- platform_admins, store_connections, webhook_events, error_logs, app_settings, fx_rates,
-- rate_limits, ai_user_keys, checkout_intents (écriture), payments (écriture)
-- => RLS activée sans politique = refus total pour anon et authenticated.

-- ---------- profiles ----------
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_workspace_with(id));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- ---------- user_settings ----------
create policy user_settings_all on public.user_settings for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------- workspaces ----------
create policy workspaces_select on public.workspaces for select to authenticated
  using (public.is_member(id));
create policy workspaces_update on public.workspaces for update to authenticated
  using (public.has_role(id, array['owner', 'admin']::member_role[]))
  with check (public.has_role(id, array['owner', 'admin']::member_role[]));

-- ---------- workspace_members ----------
create policy members_select on public.workspace_members for select to authenticated
  using (public.is_member(workspace_id));
create policy members_update on public.workspace_members for update to authenticated
  using (public.has_role(workspace_id, array['owner', 'admin']::member_role[]) and public.is_not_suspended())
  with check (role <> 'owner');
create policy members_delete on public.workspace_members for delete to authenticated
  using (
    (public.has_role(workspace_id, array['owner', 'admin']::member_role[]) or user_id = auth.uid())
    and role <> 'owner'
  );
-- INSERT : uniquement côté serveur (acceptation d'invitation vérifiée par jeton)

-- ---------- workspace_invitations ----------
create policy invitations_select on public.workspace_invitations for select to authenticated
  using (public.has_role(workspace_id, array['owner', 'admin']::member_role[]));
create policy invitations_insert on public.workspace_invitations for insert to authenticated
  with check (
    public.has_role(workspace_id, array['owner', 'admin']::member_role[])
    and public.is_not_suspended()
    and public.plan_has_feature(public.effective_plan(workspace_id), 'team')
    and role <> 'owner'
  );
create policy invitations_delete on public.workspace_invitations for delete to authenticated
  using (public.has_role(workspace_id, array['owner', 'admin']::member_role[]));

-- ---------- Abonnements : lecture seule pour les membres ----------
create policy subscriptions_select on public.subscriptions for select to authenticated
  using (public.is_member(workspace_id));
create policy subscription_events_select on public.subscription_events for select to authenticated
  using (public.has_role(workspace_id, array['owner', 'admin']::member_role[]));
create policy payments_select on public.payments for select to authenticated
  using (workspace_id is not null and public.has_role(workspace_id, array['owner', 'admin']::member_role[]));
create policy checkout_intents_select on public.checkout_intents for select to authenticated
  using (user_id = auth.uid());

-- ---------- Boutiques ----------
create policy stores_select on public.stores for select to authenticated
  using (public.is_member(workspace_id));
create policy stores_update on public.stores for update to authenticated
  using (public.has_role(workspace_id, array['owner', 'admin']::member_role[]) and public.is_not_suspended())
  with check (public.has_role(workspace_id, array['owner', 'admin']::member_role[]));

-- ---------- Fichiers ----------
create policy folders_select on public.folders for select to authenticated
  using (public.is_member(workspace_id));
create policy folders_write on public.folders for all to authenticated
  using (public.has_role(workspace_id, array['owner', 'admin', 'editor']::member_role[]) and public.is_not_suspended())
  with check (public.has_role(workspace_id, array['owner', 'admin', 'editor']::member_role[]));

create policy files_select on public.files for select to authenticated
  using (public.is_member(workspace_id));
create policy files_insert on public.files for insert to authenticated
  with check (
    public.has_role(workspace_id, array['owner', 'admin', 'editor']::member_role[])
    and public.is_not_suspended()
    and storage_path like workspace_id::text || '/%'
    and created_by = auth.uid()
  );
create policy files_update on public.files for update to authenticated
  using (public.has_role(workspace_id, array['owner', 'admin', 'editor']::member_role[]) and public.is_not_suspended())
  with check (public.has_role(workspace_id, array['owner', 'admin', 'editor']::member_role[])
              and storage_path like workspace_id::text || '/%');
create policy files_delete on public.files for delete to authenticated
  using (public.has_role(workspace_id, array['owner', 'admin', 'editor']::member_role[]));

-- ---------- Produits ----------
create policy products_select on public.products for select to authenticated
  using (public.is_member(workspace_id));
create policy products_insert on public.products for insert to authenticated
  with check (
    public.has_role(workspace_id, array['owner', 'admin', 'editor']::member_role[])
    and public.is_not_suspended()
  );
create policy products_update on public.products for update to authenticated
  using (public.has_role(workspace_id, array['owner', 'admin', 'editor']::member_role[]) and public.is_not_suspended())
  with check (public.has_role(workspace_id, array['owner', 'admin', 'editor']::member_role[]));
create policy products_delete on public.products for delete to authenticated
  using (public.has_role(workspace_id, array['owner', 'admin', 'editor']::member_role[]));

create policy product_files_select on public.product_files for select to authenticated
  using (exists (select 1 from public.products p where p.id = product_id and public.is_member(p.workspace_id)));
create policy product_files_write on public.product_files for all to authenticated
  using (exists (select 1 from public.products p
                 where p.id = product_id
                   and public.has_role(p.workspace_id, array['owner', 'admin', 'editor']::member_role[])))
  with check (
    exists (select 1 from public.products p
            where p.id = product_id
              and public.has_role(p.workspace_id, array['owner', 'admin', 'editor']::member_role[]))
    and exists (select 1 from public.files f
                join public.products p2 on p2.id = product_id
                where f.id = file_id and f.workspace_id = p2.workspace_id)
  );

create policy product_links_select on public.product_links for select to authenticated
  using (exists (select 1 from public.products p where p.id = product_id and public.is_member(p.workspace_id)));
-- Écriture des liens : serveur uniquement (publication/synchronisation)

create policy sync_logs_select on public.sync_logs for select to authenticated
  using (public.is_member(workspace_id));

-- ---------- Données importées des plateformes : lecture seule côté client ----------
create policy customers_select on public.customers for select to authenticated
  using (public.is_member(workspace_id));
create policy orders_select on public.orders for select to authenticated
  using (public.is_member(workspace_id));
create policy order_items_select on public.order_items for select to authenticated
  using (public.is_member(workspace_id));
create policy reviews_select on public.reviews for select to authenticated
  using (public.is_member(workspace_id));
create policy discount_codes_select on public.discount_codes for select to authenticated
  using (public.is_member(workspace_id));

-- ---------- Notifications ----------
create policy notifications_select on public.notifications for select to authenticated
  using (public.is_member(workspace_id) and (user_id is null or user_id = auth.uid()));
create policy notifications_update on public.notifications for update to authenticated
  using (public.is_member(workspace_id) and (user_id is null or user_id = auth.uid()))
  with check (public.is_member(workspace_id) and (user_id is null or user_id = auth.uid()));

-- ---------- Journaux ----------
create policy activity_logs_select on public.activity_logs for select to authenticated
  using (workspace_id is not null and public.has_role(workspace_id, array['owner', 'admin']::member_role[]));

-- ---------- Quotas ----------
create policy usage_counters_select on public.usage_counters for select to authenticated
  using (public.is_member(workspace_id));

-- ---------- Ebooks ----------
create policy ebooks_select on public.ebooks for select to authenticated
  using (public.is_member(workspace_id));
create policy ebooks_insert on public.ebooks for insert to authenticated
  with check (
    public.has_role(workspace_id, array['owner', 'admin', 'editor']::member_role[])
    and public.is_not_suspended()
  );
create policy ebooks_update on public.ebooks for update to authenticated
  using (public.has_role(workspace_id, array['owner', 'admin', 'editor']::member_role[]) and public.is_not_suspended())
  with check (public.has_role(workspace_id, array['owner', 'admin', 'editor']::member_role[]));
create policy ebooks_delete on public.ebooks for delete to authenticated
  using (public.has_role(workspace_id, array['owner', 'admin', 'editor']::member_role[]));

create policy ebook_chapters_select on public.ebook_chapters for select to authenticated
  using (public.is_member(workspace_id));
create policy ebook_chapters_write on public.ebook_chapters for all to authenticated
  using (public.has_role(workspace_id, array['owner', 'admin', 'editor']::member_role[]) and public.is_not_suspended())
  with check (
    public.has_role(workspace_id, array['owner', 'admin', 'editor']::member_role[])
    and exists (select 1 from public.ebooks e where e.id = ebook_id and e.workspace_id = ebook_chapters.workspace_id)
  );

create policy ebook_exports_select on public.ebook_exports for select to authenticated
  using (public.is_member(workspace_id));

-- ---------- IA : lecture du solde et de l'historique ; jamais des clés ----------
create policy ai_credits_select on public.ai_credits for select to authenticated
  using (public.is_member(workspace_id));
create policy ai_usage_select on public.ai_usage_log for select to authenticated
  using (public.has_role(workspace_id, array['owner', 'admin']::member_role[]));

-- ---------- Automatisations ----------
create policy automations_select on public.automations for select to authenticated
  using (public.is_member(workspace_id));
create policy automations_update on public.automations for update to authenticated
  using (public.has_role(workspace_id, array['owner', 'admin']::member_role[]) and public.is_not_suspended())
  with check (public.has_role(workspace_id, array['owner', 'admin']::member_role[]));
create policy automation_runs_select on public.automation_runs for select to authenticated
  using (public.is_member(workspace_id));

-- ---------- Livraison sécurisée ----------
create policy download_links_select on public.download_links for select to authenticated
  using (public.has_role(workspace_id, array['owner', 'admin', 'editor']::member_role[]));
create policy download_logs_select on public.download_logs for select to authenticated
  using (public.has_role(workspace_id, array['owner', 'admin', 'editor']::member_role[]));
-- Création et usage des liens : serveur uniquement (le jeton n'est jamais stocké en clair)
