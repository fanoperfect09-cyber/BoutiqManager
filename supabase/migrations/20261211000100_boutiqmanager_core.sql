-- BOUTIQMANAGER core schema. Review against any pre-existing schema before applying.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 email text, full_name text, locale text not null default 'fr' check(locale in ('fr','en')),
 display_currency text not null default 'EUR', created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.workspaces (
 id uuid primary key default gen_random_uuid(), name text not null default 'Mon espace', owner_id uuid not null references auth.users(id) on delete restrict,
 created_at timestamptz not null default now()
);
create table if not exists public.workspace_members (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade, role text not null default 'owner' check(role in ('owner','admin','editor','collaborator')),
 created_at timestamptz not null default now(), unique(workspace_id,user_id)
);
create table if not exists public.subscriptions (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null unique references public.workspaces(id) on delete cascade,
 plan text not null default 'starter' check(plan in ('starter','pro','business')),
 status text not null default 'starter' check(status in ('starter','pending','active','past_due','cancelled','expired','suspended')),
 provider text, provider_product_id text, provider_customer_id text, provider_subscription_id text,
 current_period_start timestamptz, current_period_end timestamptz, cancel_at_period_end boolean not null default false,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.stores (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces(id) on delete cascade,
 name text not null, platform text not null check(platform in ('chariow','shopify','manual')), status text not null default 'pending',
 external_store_id text, products_count integer not null default 0, orders_count integer not null default 0, created_at timestamptz not null default now()
);
create table if not exists public.store_connections (
 id uuid primary key default gen_random_uuid(), store_id uuid not null unique references public.stores(id) on delete cascade,
 workspace_id uuid not null references public.workspaces(id) on delete cascade, encrypted_credentials text, scopes text[], connected_at timestamptz,
 last_sync_at timestamptz, last_error text, created_at timestamptz not null default now()
);
create table if not exists public.products (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces(id) on delete cascade,
 created_by uuid references auth.users(id) on delete set null, name text not null, description text, type text not null default 'other',
 price numeric(12,2) not null default 0 check(price>=0), currency text not null default 'EUR', status text not null default 'draft' check(status in ('draft','published','archived')),
 external_id text, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.folders (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces(id) on delete cascade,
 parent_id uuid references public.folders(id) on delete set null, name text not null, created_at timestamptz not null default now()
);
create table if not exists public.files (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces(id) on delete cascade,
 folder_id uuid references public.folders(id) on delete set null, owner_id uuid references auth.users(id) on delete set null,
 name text not null, storage_path text not null, bucket text not null default 'workspace-files', mime_type text, size_bytes bigint not null default 0,
 created_at timestamptz not null default now()
);
create table if not exists public.product_files (
 id uuid primary key default gen_random_uuid(), product_id uuid not null references public.products(id) on delete cascade,
 file_id uuid not null references public.files(id) on delete cascade, position integer not null default 0, unique(product_id,file_id)
);
create table if not exists public.customers (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces(id) on delete cascade,
 external_id text, name text, email text, country text, orders_count integer not null default 0, total_spent numeric(12,2) not null default 0,
 currency text default 'EUR', created_at timestamptz not null default now(), unique(workspace_id,external_id)
);
create table if not exists public.orders (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces(id) on delete cascade,
 store_id uuid references public.stores(id) on delete set null, customer_id uuid references public.customers(id) on delete set null,
 number text, external_id text, amount numeric(12,2) not null default 0, currency text default 'EUR', payment_status text,
 ordered_at timestamptz, created_at timestamptz not null default now(), unique(workspace_id,external_id)
);
create table if not exists public.order_items (
 id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders(id) on delete cascade,
 product_id uuid references public.products(id) on delete set null, quantity integer not null default 1, unit_price numeric(12,2) not null default 0
);
create table if not exists public.reviews (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces(id) on delete cascade,
 product_id uuid references public.products(id) on delete set null, customer_id uuid references public.customers(id) on delete set null,
 rating integer check(rating between 1 and 5), body text, created_at timestamptz not null default now()
);
create table if not exists public.discount_codes (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces(id) on delete cascade,
 code text not null, discount_type text not null check(discount_type in ('percentage','fixed')), amount numeric(12,2) not null check(amount>0),
 starts_at timestamptz, expires_at timestamptz, active boolean not null default true, created_at timestamptz not null default now(), unique(workspace_id,code)
);
create table if not exists public.notifications (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces(id) on delete cascade,
 user_id uuid references auth.users(id) on delete cascade, title text not null, body text, read_at timestamptz, created_at timestamptz not null default now()
);
create table if not exists public.user_settings (
 user_id uuid primary key references auth.users(id) on delete cascade, locale text not null default 'fr', display_currency text not null default 'EUR',
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.activity_logs (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces(id) on delete cascade,
 actor_id uuid references auth.users(id) on delete set null, action text not null, entity text, entity_id text, metadata jsonb not null default '{}', created_at timestamptz not null default now()
);
create table if not exists public.ebooks (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces(id) on delete cascade,
 created_by uuid references auth.users(id) on delete set null, title text not null, author text, language text not null default 'fr',
 description text, cover_path text, content jsonb not null default '{"chapters":[]}', status text not null default 'draft',
 updated_at timestamptz not null default now(), created_at timestamptz not null default now()
);
create table if not exists public.automations (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces(id) on delete cascade,
 key text not null, enabled boolean not null default false, last_status text, last_run_at timestamptz, created_at timestamptz not null default now(), unique(workspace_id,key)
);
create table if not exists public.webhook_events (
 id uuid primary key default gen_random_uuid(), provider text not null, event_id text not null, processed_at timestamptz,
 payload jsonb not null default '{}', created_at timestamptz not null default now(), unique(provider,event_id)
);

create or replace function public.is_workspace_member(target_workspace uuid)
returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.workspace_members m where m.workspace_id=target_workspace and m.user_id=auth.uid());
$$;
revoke all on function public.is_workspace_member(uuid) from public;
grant execute on function public.is_workspace_member(uuid) to authenticated;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path=public as $$
declare wid uuid;
begin
 insert into public.profiles(id,email,full_name) values(new.id,new.email,coalesce(new.raw_user_meta_data->>'full_name','')) on conflict(id) do nothing;
 insert into public.workspaces(name,owner_id) values(coalesce(nullif(new.raw_user_meta_data->>'workspace_name',''),'Mon espace'),new.id) returning id into wid;
 insert into public.workspace_members(workspace_id,user_id,role) values(wid,new.id,'owner');
 insert into public.subscriptions(workspace_id,plan,status) values(wid,'starter','starter');
 insert into public.user_settings(user_id) values(new.id) on conflict(user_id) do nothing;
 return new;
end; $$;
drop trigger if exists on_auth_user_created_boutiqmanager on auth.users;
create trigger on_auth_user_created_boutiqmanager after insert on auth.users for each row execute function public.handle_new_user();

-- RLS: users only see rows belonging to a workspace they belong to.
do $$ declare t text; begin
 foreach t in array array['stores','store_connections','products','folders','files','customers','orders','reviews','discount_codes','notifications','activity_logs','ebooks','automations','subscriptions'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('drop policy if exists workspace_read on public.%I',t);
  execute format('create policy workspace_read on public.%I for select to authenticated using (public.is_workspace_member(workspace_id))',t);
  execute format('drop policy if exists workspace_insert on public.%I',t);
  execute format('create policy workspace_insert on public.%I for insert to authenticated with check (public.is_workspace_member(workspace_id))',t);
  execute format('drop policy if exists workspace_update on public.%I',t);
  execute format('create policy workspace_update on public.%I for update to authenticated using (public.is_workspace_member(workspace_id)) with check (public.is_workspace_member(workspace_id))',t);
  execute format('drop policy if exists workspace_delete on public.%I',t);
  execute format('create policy workspace_delete on public.%I for delete to authenticated using (public.is_workspace_member(workspace_id))',t);
 end loop;
end $$;
alter table public.profiles enable row level security;
drop policy if exists profile_self on public.profiles;
create policy profile_self on public.profiles for all to authenticated using(id=auth.uid()) with check(id=auth.uid());
alter table public.user_settings enable row level security;
drop policy if exists settings_self on public.user_settings;
create policy settings_self on public.user_settings for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
alter table public.workspace_members enable row level security;
drop policy if exists members_read on public.workspace_members;
create policy members_read on public.workspace_members for select to authenticated using(public.is_workspace_member(workspace_id));

create index if not exists idx_products_workspace_created on public.products(workspace_id,created_at desc);
create index if not exists idx_orders_workspace_date on public.orders(workspace_id,ordered_at desc);
create index if not exists idx_activity_workspace_date on public.activity_logs(workspace_id,created_at desc);
create index if not exists idx_notifications_user_date on public.notifications(user_id,created_at desc);

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('workspace-files','workspace-files',false,52428800,array['application/pdf','image/png','image/jpeg','image/webp','application/zip','text/plain','application/epub+zip'])
on conflict(id) do nothing;
drop policy if exists "workspace file read" on storage.objects;
drop policy if exists "workspace file insert" on storage.objects;
create policy "workspace file read" on storage.objects for select to authenticated using(bucket_id='workspace-files' and (storage.foldername(name))[1] in (select workspace_id::text from public.workspace_members where user_id=auth.uid()));
create policy "workspace file insert" on storage.objects for insert to authenticated with check(bucket_id='workspace-files' and (storage.foldername(name))[1] in (select workspace_id::text from public.workspace_members where user_id=auth.uid()));
