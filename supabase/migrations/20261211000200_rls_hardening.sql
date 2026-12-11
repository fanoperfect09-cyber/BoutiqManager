-- BOUTIQMANAGER RLS hardening — review against live schema before applying.
-- This migration intentionally removes browser-side privilege escalation paths.

alter table public.workspaces enable row level security;
drop policy if exists workspace_member_read on public.workspaces;
create policy workspace_member_read on public.workspaces for select to authenticated
  using (public.is_workspace_member(id));

alter table public.workspace_members enable row level security;
drop policy if exists members_read on public.workspace_members;
create policy members_read on public.workspace_members for select to authenticated
  using (public.is_workspace_member(workspace_id));
drop policy if exists members_insert on public.workspace_members;
drop policy if exists members_update on public.workspace_members;
drop policy if exists members_delete on public.workspace_members;

-- Only trusted server code may change subscription plan/status/provider fields.
alter table public.subscriptions enable row level security;
drop policy if exists workspace_read on public.subscriptions;
drop policy if exists workspace_insert on public.subscriptions;
drop policy if exists workspace_update on public.subscriptions;
drop policy if exists workspace_delete on public.subscriptions;
create policy subscriptions_member_read on public.subscriptions for select to authenticated
  using (public.is_workspace_member(workspace_id));

-- Provider credentials must not be readable or writable by browser sessions.
alter table public.store_connections enable row level security;
drop policy if exists workspace_read on public.store_connections;
drop policy if exists workspace_insert on public.store_connections;
drop policy if exists workspace_update on public.store_connections;
drop policy if exists workspace_delete on public.store_connections;

-- Child records inherit authorization from their parent record's workspace.
alter table public.order_items enable row level security;
drop policy if exists order_items_member_all on public.order_items;
create policy order_items_member_all on public.order_items for all to authenticated
  using (exists (select 1 from public.orders o where o.id=order_id and public.is_workspace_member(o.workspace_id)))
  with check (exists (select 1 from public.orders o where o.id=order_id and public.is_workspace_member(o.workspace_id)));

alter table public.product_files enable row level security;
drop policy if exists product_files_member_all on public.product_files;
create policy product_files_member_all on public.product_files for all to authenticated
  using (exists (select 1 from public.products p join public.files f on f.id=file_id where p.id=product_id and p.workspace_id=f.workspace_id and public.is_workspace_member(p.workspace_id)))
  with check (exists (select 1 from public.products p join public.files f on f.id=file_id where p.id=product_id and p.workspace_id=f.workspace_id and public.is_workspace_member(p.workspace_id)));

-- Notifications are private to the addressed user.
drop policy if exists workspace_read on public.notifications;
create policy notifications_own_read on public.notifications for select to authenticated
  using (user_id=auth.uid() and public.is_workspace_member(workspace_id));
drop policy if exists workspace_insert on public.notifications;
drop policy if exists workspace_update on public.notifications;
drop policy if exists workspace_delete on public.notifications;
