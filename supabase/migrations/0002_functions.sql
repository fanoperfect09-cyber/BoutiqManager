-- =====================================================================
-- Fonctions, triggers, quotas appliqués côté base de données
-- =====================================================================

-- ---------- Utilitaires ----------
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger trg_profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();
create trigger trg_products_touch before update on public.products
  for each row execute function public.touch_updated_at();
create trigger trg_ebooks_touch before update on public.ebooks
  for each row execute function public.touch_updated_at();
create trigger trg_chapters_touch before update on public.ebook_chapters
  for each row execute function public.touch_updated_at();
create trigger trg_subscriptions_touch before update on public.subscriptions
  for each row execute function public.touch_updated_at();

-- ---------- Appartenance et rôles (SECURITY DEFINER pour éviter la récursion RLS) ----------
create or replace function public.is_member(p_workspace uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = p_workspace and m.user_id = auth.uid()
  );
$$;

create or replace function public.has_role(p_workspace uuid, p_roles member_role[])
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = p_workspace and m.user_id = auth.uid() and m.role = any (p_roles)
  );
$$;

create or replace function public.is_platform_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.platform_admins a where a.user_id = auth.uid());
$$;

-- Un compte suspendu ne peut plus écrire (les lectures restent possibles pour exporter ses données).
create or replace function public.is_not_suspended()
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (select 1 from public.profiles p where p.id = auth.uid() and p.suspended_at is not null);
$$;

-- ---------- Plan effectif et limites ----------
-- Règles (cahier des charges, section 20) :
--  * active                      -> plan payé
--  * cancelled mais période payée -> plan payé jusqu'à current_period_end
--  * past_due pendant la grâce    -> plan payé jusqu'à grace_ends_at (7 jours)
--  * sinon (pending, expired, suspended, starter, grâce dépassée) -> starter
create or replace function public.effective_plan(p_workspace uuid)
returns plan_tier language sql stable security definer set search_path = public as $$
  select coalesce((
    select case
      when s.status = 'active'
           and (s.current_period_end is null or s.current_period_end + interval '1 day' > now()) then s.plan
      when s.status = 'cancelled' and s.current_period_end is not null and s.current_period_end > now() then s.plan
      when s.status = 'past_due' and s.grace_ends_at is not null and s.grace_ends_at > now() then s.plan
      else 'starter'::plan_tier
    end
    from public.subscriptions s where s.workspace_id = p_workspace
  ), 'starter'::plan_tier);
$$;

-- Retourne -1 pour « illimité ». Les valeurs marquées (hypothèse) ne figurent pas dans le cahier des charges : à valider.
create or replace function public.plan_limit(p_plan plan_tier, p_metric text)
returns bigint language sql immutable as $$
  select case p_metric
    when 'stores'        then case p_plan when 'starter' then 1   when 'pro' then 2    else 5 end
    when 'products'      then case p_plan when 'starter' then 5   when 'pro' then 100  else 500 end
    when 'orders_viewed' then case p_plan when 'starter' then 100 else -1 end
    when 'pdf_exports'   then case p_plan when 'starter' then 2   when 'pro' then 20   else 100 end
    when 'team_members'  then case p_plan when 'business' then 10 else 1 end                          -- (hypothèse) 10 pour Business
    when 'storage_bytes' then case p_plan when 'starter' then 50::bigint * 1024 * 1024                -- (hypothèse)
                                          when 'pro' then 300::bigint * 1024 * 1024                    -- (hypothèse)
                                          else 1024::bigint * 1024 * 1024 end                          -- (hypothèse)
    when 'ai_credits'    then case p_plan when 'starter' then 0 when 'pro' then 50 else 250 end        -- (hypothèse)
    else 0
  end;
$$;

-- Fonctionnalités booléennes
create or replace function public.plan_has_feature(p_plan plan_tier, p_feature text)
returns boolean language sql immutable as $$
  select case p_feature
    when 'sync'                then p_plan in ('pro', 'business')
    when 'advanced_orders'     then p_plan in ('pro', 'business')
    when 'advanced_stats'      then p_plan in ('pro', 'business')
    when 'ebook_pro'           then p_plan in ('pro', 'business')
    when 'premium_covers'      then p_plan in ('pro', 'business')
    when 'automations'         then p_plan in ('pro', 'business')
    when 'automations_advanced' then p_plan = 'business'
    when 'ai'                  then p_plan in ('pro', 'business')
    when 'team'                then p_plan = 'business'
    when 'advanced_reports'    then p_plan = 'business'
    else false
  end;
$$;

-- ---------- Application des quotas à l'insertion (côté base, indépendant de l'interface) ----------
create or replace function public.raise_limit(p_metric text, p_limit bigint)
returns void language plpgsql as $$
begin
  raise exception 'PLAN_LIMIT:%:%', p_metric, p_limit using errcode = 'P0001';
end $$;

create or replace function public.enforce_store_limit()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_limit bigint;
  v_count bigint;
begin
  v_limit := public.plan_limit(public.effective_plan(new.workspace_id), 'stores');
  select count(*) into v_count from public.stores where workspace_id = new.workspace_id;
  if v_limit >= 0 and v_count >= v_limit then
    perform public.raise_limit('stores', v_limit);
  end if;
  return new;
end $$;
create trigger trg_enforce_store_limit before insert on public.stores
  for each row execute function public.enforce_store_limit();

-- Les produits archivés ne comptent pas dans la limite. Une insertion qui dépasse est refusée ;
-- les produits déjà présents après une rétrogradation ne sont jamais supprimés.
create or replace function public.enforce_product_limit()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_limit bigint;
  v_count bigint;
begin
  if new.status = 'archived' then
    return new;
  end if;
  v_limit := public.plan_limit(public.effective_plan(new.workspace_id), 'products');
  select count(*) into v_count from public.products
    where workspace_id = new.workspace_id and status <> 'archived';
  if v_limit >= 0 and v_count >= v_limit then
    perform public.raise_limit('products', v_limit);
  end if;
  return new;
end $$;
create trigger trg_enforce_product_limit before insert on public.products
  for each row execute function public.enforce_product_limit();

-- Désarchiver un produit compte comme une création : même contrôle.
create or replace function public.enforce_product_unarchive_limit()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_limit bigint;
  v_count bigint;
begin
  if old.status = 'archived' and new.status <> 'archived' then
    v_limit := public.plan_limit(public.effective_plan(new.workspace_id), 'products');
    select count(*) into v_count from public.products
      where workspace_id = new.workspace_id and status <> 'archived' and id <> new.id;
    if v_limit >= 0 and v_count >= v_limit then
      perform public.raise_limit('products', v_limit);
    end if;
  end if;
  return new;
end $$;
create trigger trg_enforce_product_unarchive_limit before update of status on public.products
  for each row execute function public.enforce_product_unarchive_limit();

create or replace function public.enforce_storage_limit()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_limit bigint;
  v_used bigint;
begin
  v_limit := public.plan_limit(public.effective_plan(new.workspace_id), 'storage_bytes');
  select coalesce(sum(size_bytes), 0) into v_used from public.files where workspace_id = new.workspace_id;
  if v_limit >= 0 and v_used + new.size_bytes > v_limit then
    perform public.raise_limit('storage_bytes', v_limit);
  end if;
  return new;
end $$;
create trigger trg_enforce_storage_limit before insert on public.files
  for each row execute function public.enforce_storage_limit();

-- Équipe : membres + invitations en attente, plan Business uniquement au-delà du propriétaire
create or replace function public.enforce_team_limit()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_limit bigint;
  v_count bigint;
begin
  v_limit := public.plan_limit(public.effective_plan(new.workspace_id), 'team_members');
  select
    (select count(*) from public.workspace_members where workspace_id = new.workspace_id) +
    (select count(*) from public.workspace_invitations
       where workspace_id = new.workspace_id and accepted_at is null and expires_at > now())
  into v_count;
  if v_limit >= 0 and v_count >= v_limit then
    perform public.raise_limit('team_members', v_limit);
  end if;
  return new;
end $$;
create trigger trg_enforce_team_limit_inv before insert on public.workspace_invitations
  for each row execute function public.enforce_team_limit();

-- Le propriétaire est inséré par handle_new_user : on ne contrôle pas ce cas
create or replace function public.enforce_member_limit()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_limit bigint;
  v_count bigint;
begin
  if new.role = 'owner' then
    return new;
  end if;
  v_limit := public.plan_limit(public.effective_plan(new.workspace_id), 'team_members');
  select count(*) into v_count from public.workspace_members where workspace_id = new.workspace_id;
  if v_limit >= 0 and v_count >= v_limit then
    perform public.raise_limit('team_members', v_limit);
  end if;
  return new;
end $$;
create trigger trg_enforce_member_limit before insert on public.workspace_members
  for each row execute function public.enforce_member_limit();

-- Le rôle « owner » ne peut jamais être attribué ni retiré par un client
create or replace function public.protect_owner_membership()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if old.role = 'owner' and exists (select 1 from public.workspaces w where w.id = old.workspace_id) then
      raise exception 'OWNER_PROTECTED' using errcode = 'P0001';
    end if;
    return old;
  end if;
  if tg_op = 'UPDATE' and (old.role = 'owner' or new.role = 'owner') and old.role is distinct from new.role then
    raise exception 'OWNER_PROTECTED' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger trg_protect_owner_upd before update on public.workspace_members
  for each row execute function public.protect_owner_membership();
create trigger trg_protect_owner_del before delete on public.workspace_members
  for each row execute function public.protect_owner_membership();

-- ---------- Compteurs d'usage atomiques (appelés par le serveur uniquement) ----------
create or replace function public.consume_usage(
  p_workspace uuid, p_metric text, p_amount bigint, p_limit bigint
) returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_period text := to_char(now() at time zone 'utc', 'YYYY-MM');
  v_rows integer;
begin
  insert into public.usage_counters (workspace_id, metric, period, value)
  values (p_workspace, p_metric, v_period, 0)
  on conflict do nothing;

  update public.usage_counters
     set value = value + p_amount
   where workspace_id = p_workspace and metric = p_metric and period = v_period
     and (p_limit < 0 or value + p_amount <= p_limit);
  get diagnostics v_rows = row_count;
  return v_rows > 0;
end $$;

create or replace function public.release_usage(p_workspace uuid, p_metric text, p_amount bigint)
returns void language sql security definer set search_path = public as $$
  update public.usage_counters
     set value = greatest(0, value - p_amount)
   where workspace_id = p_workspace and metric = p_metric
     and period = to_char(now() at time zone 'utc', 'YYYY-MM');
$$;

-- Crédits IA : allocation mensuelle sans report, consommation atomique
create or replace function public.refresh_ai_credits(p_workspace uuid)
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_period text := to_char(now() at time zone 'utc', 'YYYY-MM');
  v_alloc integer := public.plan_limit(public.effective_plan(p_workspace), 'ai_credits');
  v_balance integer;
begin
  insert into public.ai_credits (workspace_id, balance, period) values (p_workspace, 0, null)
  on conflict do nothing;

  update public.ai_credits
     set balance = v_alloc, period = v_period, updated_at = now()
   where workspace_id = p_workspace and (period is distinct from v_period);

  select balance into v_balance from public.ai_credits where workspace_id = p_workspace;
  return v_balance;
end $$;

create or replace function public.consume_ai_credits(p_workspace uuid, p_amount integer)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_rows integer;
begin
  update public.ai_credits
     set balance = balance - p_amount, updated_at = now()
   where workspace_id = p_workspace and balance >= p_amount;
  get diagnostics v_rows = row_count;
  return v_rows > 0;
end $$;

-- Limitation de débit (fenêtre fixe) : retourne false si le plafond est dépassé
create or replace function public.hit_rate_limit(p_bucket text, p_window_seconds integer, p_max integer)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_start timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_count integer;
begin
  insert into public.rate_limits (bucket, window_start, count) values (p_bucket, v_start, 1)
  on conflict (bucket, window_start) do update set count = public.rate_limits.count + 1
  returning count into v_count;

  delete from public.rate_limits where window_start < now() - interval '1 day';
  return v_count <= p_max;
end $$;

-- Ces fonctions ne doivent être appelables que par le serveur (service role)
revoke all on function public.consume_usage(uuid, text, bigint, bigint) from public, anon, authenticated;
revoke all on function public.release_usage(uuid, text, bigint) from public, anon, authenticated;
revoke all on function public.refresh_ai_credits(uuid) from public, anon, authenticated;
revoke all on function public.consume_ai_credits(uuid, integer) from public, anon, authenticated;
revoke all on function public.hit_rate_limit(text, integer, integer) from public, anon, authenticated;

-- ---------- Création automatique à l'inscription ----------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_ws uuid;
  v_locale text := coalesce(nullif(new.raw_user_meta_data ->> 'locale', ''), 'fr');
  v_name text := nullif(new.raw_user_meta_data ->> 'full_name', '');
begin
  if v_locale not in ('fr', 'en') then
    v_locale := 'fr';
  end if;

  insert into public.profiles (id, email, full_name, locale)
  values (new.id, new.email, v_name, v_locale);

  insert into public.workspaces (name, owner_id)
  values (coalesce(v_name, split_part(new.email, '@', 1)), new.id)
  returning id into v_ws;

  insert into public.workspace_members (workspace_id, user_id, role) values (v_ws, new.id, 'owner');
  insert into public.subscriptions (workspace_id, plan, status) values (v_ws, 'starter', 'starter');
  insert into public.user_settings (user_id) values (new.id);
  insert into public.ai_credits (workspace_id, balance) values (v_ws, 0);

  insert into public.automations (workspace_id, key, enabled) values
    (v_ws, 'new_sale_notification', false),
    (v_ws, 'failed_payment_notification', false),
    (v_ws, 'abandoned_cart_followup', false),
    (v_ws, 'review_request', false),
    (v_ws, 'sync_alert', false),
    (v_ws, 'renewal_notification', false),
    (v_ws, 'storage_limit_alert', false);

  insert into public.activity_logs (workspace_id, user_id, action, entity, entity_id)
  values (v_ws, new.id, 'account.created', 'profile', new.id::text);

  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Rétrogradation automatique (appelée par la tâche planifiée) ----------
-- Ne supprime AUCUNE donnée : ne change que le statut de l'abonnement.
create or replace function public.process_subscription_lifecycle()
returns table (workspace_id uuid, change text) language plpgsql security definer set search_path = public as $$
begin
  -- actif mais période dépassée sans renouvellement -> past_due avec 7 jours de grâce
  return query
  with moved as (
    update public.subscriptions s
       set status = 'past_due', grace_ends_at = now() + interval '7 days'
     where s.status = 'active' and s.manual_override = false
       and s.current_period_end is not null
       and s.current_period_end + interval '1 day' < now()
    returning s.workspace_id
  )
  select m.workspace_id, 'active->past_due'::text from moved m;

  -- grâce dépassée -> expired (plan effectif = starter)
  return query
  with moved as (
    update public.subscriptions s
       set status = 'expired', plan = 'starter'
     where s.status = 'past_due' and s.grace_ends_at is not null and s.grace_ends_at < now()
    returning s.workspace_id
  )
  select m.workspace_id, 'past_due->expired'::text from moved m;

  -- annulé et période payée terminée -> starter
  return query
  with moved as (
    update public.subscriptions s
       set status = 'starter', plan = 'starter', cancel_at_period_end = false
     where s.status = 'cancelled' and s.current_period_end is not null and s.current_period_end < now()
    returning s.workspace_id
  )
  select m.workspace_id, 'cancelled->starter'::text from moved m;
end $$;
revoke all on function public.process_subscription_lifecycle() from public, anon, authenticated;
