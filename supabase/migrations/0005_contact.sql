-- Messages de la page Contact. Écriture et lecture par le serveur uniquement (RLS activée, aucune politique cliente).
-- Aucun email n'est envoyé automatiquement : les messages sont consultables dans le centre d'administration.
create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  subject text,
  message text not null,
  locale text not null default 'fr',
  user_id uuid references public.profiles (id) on delete set null,
  ip inet,
  status text not null default 'new' check (status in ('new', 'read', 'done')),
  created_at timestamptz not null default now()
);
create index on public.contact_messages (status, created_at desc);

alter table public.contact_messages enable row level security;
revoke all on public.contact_messages from anon, authenticated;
