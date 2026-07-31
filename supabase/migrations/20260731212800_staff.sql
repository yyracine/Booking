create table staff (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  profile_id uuid references profiles(id) on delete set null,
  display_name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index staff_business_id_idx on staff(business_id);
create index staff_profile_id_idx on staff(profile_id);

alter table staff enable row level security;

create or replace function public.is_business_staff(target_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from staff
    where business_id = target_business_id and profile_id = auth.uid() and is_active = true
  )
$$;

create policy staff_select_active_or_owner on staff
  for select
  using (is_active = true or is_business_owner(business_id) or current_user_role() = 'super_admin');

create policy staff_insert_owner on staff
  for insert
  with check (is_business_owner(business_id) or current_user_role() = 'super_admin');

create policy staff_update_owner on staff
  for update
  using (is_business_owner(business_id) or current_user_role() = 'super_admin')
  with check (is_business_owner(business_id) or current_user_role() = 'super_admin');

create policy staff_delete_owner on staff
  for delete
  using (is_business_owner(business_id) or current_user_role() = 'super_admin');
