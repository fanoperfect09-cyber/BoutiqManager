-- =====================================================================
-- BOUTIQMANAGER : schéma principal
-- Exécuter dans l'ordre : 0001 (schéma), 0002 (fonctions/triggers), 0003 (RLS), 0004 (storage)
-- Ces migrations n'ont PAS encore été exécutées sur une vraie base (voir TESTING.md).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Types ----------
create type plan_tier as enum ('starter', 'pro', 'business');
create type subscription_status as enum
  ('starter', 'pending', 'active', 'past_due', 'cancelled', 'expired', 'suspended');
create type member_role as enum ('owner', 'admin', 'editor', 'collaborator');
create type store_platform as enum ('chariow', 'shopify');
create type store_status as enum ('connected', 'error', 'expired', 'disconnected');
create type product_status as enum ('draft', 'published', 'archived');
create type product_type as enum (
  'ebook_pdf', 'video_course', 'audio_course', 'checklist', 'template',
  'word_doc', 'excel_file', 'file_pack', 'drive_link', 'other'
);

-- ---------- Profils et espaces de travail ----------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  avatar_path text,
  locale text not null default 'fr' check (locale in ('fr', 'en')),
  display_currency text not null default 'EUR' check (char_length(display_currency) = 3),
  country text check (country is null or char_length(country) = 2),
  suspended_at timestamptz,
  suspended_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Les administrateurs de la plateforme sont dans une table à part, sans aucune politique RLS cliente :
-- seul le service role (serveur) peut la lire ou l'écrire. Un utilisateur ne peut donc jamais s'élever lui-même.
create table public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  owner_id uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now()
);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role member_role not null default 'collaborator',
  invited_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index on public.workspace_members (user_id);

create table public.workspace_invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  email text not null,
  role member_role not null check (role <> 'owner'),
  token_hash text not null unique,
  invited_by uuid references public.profiles (id) on delete set null,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.workspace_invitations (workspace_id);

create table public.user_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  notify_in_app boolean not null default true,
  notify_email boolean not null default true,
  prefs jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ---------- Abonnements ----------
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null unique references public.workspaces (id) on delete cascade,
  plan plan_tier not null default 'starter',
  status subscription_status not null default 'starter',
  started_at timestamptz,
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  cancelled_at timestamptz,
  grace_ends_at timestamptz,
  provider text not null default 'chariow',
  provider_customer_email text,
  provider_last_sale_id text,
  manual_override boolean not null default false,
  updated_at timestamptz not null default now()
);

create table public.subscription_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  type text not null,
  from_plan plan_tier,
  to_plan plan_tier,
  from_status subscription_status,
  to_status subscription_status,
  source text not null default 'system',
  actor_id uuid references public.profiles (id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);
create index on public.subscription_events (workspace_id, created_at desc);

-- Intention de paiement : enregistrée quand l'utilisateur clique « Passer à Pro/Business ».
-- Sert à rapprocher un Pulse Chariow (identifié par l'email de l'acheteur) du bon espace de travail.
create table public.checkout_intents (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  plan plan_tier not null check (plan in ('pro', 'business')),
  email text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '3 days'),
  matched_payment_id uuid
);
create index on public.checkout_intents (lower(email), created_at desc);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces (id) on delete set null,
  provider text not null default 'chariow',
  provider_sale_id text not null,
  provider_product_id text,
  plan plan_tier,
  buyer_email text,
  amount numeric(14, 2),
  currency text,
  status text not null,               -- statut de vente Chariow (completed, failed, abandoned, ...)
  reconciliation text not null default 'matched' check (reconciliation in ('matched', 'unmatched', 'manual')),
  raw jsonb,
  created_at timestamptz not null default now(),
  unique (provider, provider_sale_id, status)
);
create index on public.payments (workspace_id, created_at desc);
create index on public.payments (reconciliation) where reconciliation <> 'matched';

-- Journal des webhooks : déduplication sur x-pulse-delivery-id.
create table public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  delivery_id text not null,
  event text,
  signature_valid boolean not null,
  status text not null default 'received' check (status in ('received', 'processed', 'ignored', 'failed')),
  payload jsonb,
  error text,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  unique (provider, delivery_id)
);

-- ---------- Boutiques ----------
create table public.stores (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  platform store_platform not null,
  name text not null,
  external_id text,
  domain text,
  status store_status not null default 'disconnected',
  last_sync_at timestamptz,
  last_error text,
  products_count integer not null default 0,
  orders_count integer not null default 0,
  created_at timestamptz not null default now(),
  unique (workspace_id, platform, external_id)
);
create index on public.stores (workspace_id);

-- Identifiants chiffrés (AES-256-GCM côté serveur). Aucune politique cliente : service role uniquement.
create table public.store_connections (
  store_id uuid primary key references public.stores (id) on delete cascade,
  credentials_encrypted text not null,
  scopes text[],
  token_expires_at timestamptz,
  webhook_secret_encrypted text,
  updated_at timestamptz not null default now()
);

-- ---------- Fichiers ----------
create table public.folders (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  parent_id uuid references public.folders (id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);
create index on public.folders (workspace_id, parent_id);

create table public.files (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  folder_id uuid references public.folders (id) on delete set null,
  name text not null,
  storage_path text not null unique,
  mime_type text,
  size_bytes bigint not null default 0 check (size_bytes >= 0),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.files (workspace_id, folder_id);

-- ---------- Produits ----------
create table public.products (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null,
  description text,
  cover_file_id uuid references public.files (id) on delete set null,
  category text,
  price numeric(14, 2) not null default 0 check (price >= 0),
  currency text not null default 'EUR',
  type product_type not null default 'other',
  status product_status not null default 'draft',
  delivery_url text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.products (workspace_id, status);

create table public.product_files (
  product_id uuid not null references public.products (id) on delete cascade,
  file_id uuid not null references public.files (id) on delete cascade,
  primary key (product_id, file_id)
);

-- Lien produit local <-> produit distant (une ligne par boutique cible)
create table public.product_links (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  store_id uuid not null references public.stores (id) on delete cascade,
  external_id text,
  external_url text,
  sync_state text not null default 'pending' check (sync_state in ('pending', 'synced', 'conflict', 'error')),
  local_hash text,
  remote_hash text,
  last_synced_at timestamptz,
  last_error text,
  unique (product_id, store_id)
);

create table public.sync_logs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  store_id uuid references public.stores (id) on delete set null,
  kind text not null,                -- products | orders | customers | publish | reviews | discounts
  status text not null check (status in ('running', 'success', 'partial', 'error')),
  stats jsonb,
  error text,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);
create index on public.sync_logs (workspace_id, started_at desc);

-- ---------- Clients, commandes ----------
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  store_id uuid not null references public.stores (id) on delete cascade,
  external_id text not null,
  name text,
  email text,
  country text,
  orders_count integer not null default 0,
  total_spent numeric(14, 2) not null default 0,
  currency text,
  last_order_at timestamptz,
  segment text,
  created_at timestamptz not null default now(),
  unique (store_id, external_id)
);
create index on public.customers (workspace_id, lower(email));

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  store_id uuid not null references public.stores (id) on delete cascade,
  external_id text not null,
  number text,
  customer_id uuid references public.customers (id) on delete set null,
  amount numeric(14, 2),
  currency text,
  payment_status text check (payment_status in ('paid', 'pending', 'failed', 'abandoned', 'refunded')),  -- normalisé à l'import ; null = indisponible chez la plateforme (valeur brute dans `raw`)
  delivery_status text check (delivery_status in ('delivered', 'pending', 'not_applicable')),           -- idem
  ordered_at timestamptz,
  raw jsonb,
  created_at timestamptz not null default now(),
  unique (store_id, external_id)
);
create index on public.orders (workspace_id, ordered_at desc);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  external_product_id text,
  name text,
  quantity integer not null default 1,
  unit_price numeric(14, 2)
);
create index on public.order_items (order_id);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  store_id uuid not null references public.stores (id) on delete cascade,
  external_id text not null,
  product_external_id text,
  rating numeric(3, 1),
  author text,
  body text,
  created_at timestamptz not null default now(),
  unique (store_id, external_id)
);

create table public.discount_codes (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  store_id uuid not null references public.stores (id) on delete cascade,
  external_id text not null,
  code text,
  kind text,
  value numeric(14, 2),
  active boolean,
  expires_at timestamptz,
  usage_count integer,
  unique (store_id, external_id)
);

-- ---------- Notifications, journaux ----------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete cascade,   -- null = tous les membres
  type text not null,
  title text not null,                 -- clé i18n ou texte
  body text,
  data jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.notifications (workspace_id, created_at desc);

create table public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces (id) on delete set null,
  user_id uuid references public.profiles (id) on delete set null,
  action text not null,
  entity text,
  entity_id text,
  meta jsonb,
  ip inet,
  created_at timestamptz not null default now()
);
create index on public.activity_logs (workspace_id, created_at desc);

create table public.error_logs (
  id uuid primary key default gen_random_uuid(),
  scope text not null,
  message text not null,
  stack text,
  context jsonb,
  workspace_id uuid references public.workspaces (id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------- Quotas ----------
create table public.usage_counters (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  metric text not null,                -- pdf_exports | orders_viewed | ai_credits
  period text not null,                -- 'YYYY-MM'
  value bigint not null default 0,
  primary key (workspace_id, metric, period)
);

-- ---------- Ebooks ----------
create table public.ebooks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  title text not null default 'Sans titre',
  subtitle text,
  author text,
  brand_name text,
  logo_file_id uuid references public.files (id) on delete set null,
  description text,
  category text,
  language text not null default 'fr' check (language in ('fr', 'en')),
  copyright text,
  cover jsonb not null default '{}'::jsonb,     -- {template, colors, imageFileId, ...}
  settings jsonb not null default '{"footer": true, "pageNumbers": true, "toc": true, "thanksPage": true, "margins": 56}'::jsonb,
  thanks_text text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.ebooks (workspace_id, updated_at desc);

create table public.ebook_chapters (
  id uuid primary key default gen_random_uuid(),
  ebook_id uuid not null references public.ebooks (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  position integer not null,
  title text not null default 'Nouveau chapitre',
  content jsonb not null default '{"type":"doc","content":[]}'::jsonb,   -- document ProseMirror/TipTap
  updated_at timestamptz not null default now()
);
create index on public.ebook_chapters (ebook_id, position);

create table public.ebook_exports (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  ebook_id uuid references public.ebooks (id) on delete set null,
  user_id uuid references public.profiles (id) on delete set null,
  file_id uuid references public.files (id) on delete set null,
  pages integer,
  created_at timestamptz not null default now()
);

-- ---------- IA ----------
create table public.ai_credits (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  balance integer not null default 0 check (balance >= 0),
  period text,                         -- dernière période d'allocation 'YYYY-MM'
  updated_at timestamptz not null default now()
);

create table public.ai_usage_log (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete set null,
  feature text not null,
  provider text not null,
  model text,
  key_source text not null check (key_source in ('platform', 'byok')),
  tokens_in integer,
  tokens_out integer,
  credits_used integer not null default 0,
  est_cost_usd numeric(10, 5),
  status text not null check (status in ('success', 'error', 'refused')),
  error text,
  created_at timestamptz not null default now()
);
create index on public.ai_usage_log (workspace_id, created_at desc);

-- Clé IA fournie par l'utilisateur (BYOK), chiffrée. Jamais relue par le client.
create table public.ai_user_keys (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  provider text not null,
  key_encrypted text not null,
  last4 text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (workspace_id, provider)
);

-- ---------- Automatisations ----------
create table public.automations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  key text not null,
  enabled boolean not null default false,
  config jsonb not null default '{}'::jsonb,
  last_run_at timestamptz,
  last_status text,
  unique (workspace_id, key)
);

create table public.automation_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  automation_key text not null,
  status text not null check (status in ('success', 'skipped', 'error')),
  message text,
  error text,
  created_at timestamptz not null default now()
);
create index on public.automation_runs (workspace_id, created_at desc);

-- ---------- Livraison sécurisée ----------
create table public.download_links (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  file_id uuid not null references public.files (id) on delete cascade,
  token_hash text not null unique,
  buyer_email text,
  expires_at timestamptz not null,
  max_downloads integer not null default 3,
  download_count integer not null default 0,
  watermark boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.download_logs (
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null references public.download_links (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  ip inet,
  user_agent text,
  success boolean not null,
  reason text,
  created_at timestamptz not null default now()
);

-- ---------- Paramètres globaux et cache ----------
create table public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

create table public.fx_rates (
  base text primary key,
  rates jsonb not null,
  fetched_at timestamptz not null default now()
);

-- Limitation de débit simple (fenêtre fixe) pour les endpoints sensibles
create table public.rate_limits (
  bucket text not null,
  window_start timestamptz not null,
  count integer not null default 1,
  primary key (bucket, window_start)
);
