create table businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete restrict,
  slug text not null unique,
  name text not null,
  category text not null,
  description text,
  neighborhood text,
  address text,
  phone text,
  status business_status not null default 'pending',
  default_deposit_percentage numeric(5,2) not null default 30.00
    check (default_deposit_percentage >= 0 and default_deposit_percentage <= 100),
  cancellation_policy_hours integer not null default 12 check (cancellation_policy_hours >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index businesses_owner_id_idx on businesses(owner_id);

alter table businesses enable row level security;

create or replace function public.is_business_owner(target_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from businesses
    where id = target_business_id and owner_id = auth.uid()
  )
$$;

create policy businesses_select_public_or_owner on businesses
  for select
  using (status = 'active' or is_business_owner(id) or current_user_role() = 'super_admin');

create policy businesses_insert_owner on businesses
  for insert
  with check (owner_id = auth.uid());

create policy businesses_update_owner on businesses
  for update
  using (is_business_owner(id) or current_user_role() = 'super_admin')
  with check (is_business_owner(id) or current_user_role() = 'super_admin');

create policy businesses_delete_super_admin on businesses
  for delete
  using (current_user_role() = 'super_admin');
