# Schéma Supabase BookingCi — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implémenter et vérifier, contre un projet Supabase distant réel, le schéma décrit dans `docs/superpowers/specs/2026-07-31-supabase-schema-design.md` (profiles, businesses, services, staff, service_staff, business_hours, staff_time_off, bookings, payments, cancellations) avec ses contraintes et ses policies RLS.

**Architecture:** Migrations SQL versionnées sous `supabase/migrations/`, appliquées à un projet Supabase cloud via `supabase db push` (pas de Docker disponible sur cette machine → pas d'instance locale). Vérification par des tests d'intégration Node (`node --test`) : assertions structurelles via connexion Postgres directe (`pg`), assertions RLS via `@supabase/supabase-js` (client anonyme + clients utilisateurs authentifiés créés à la volée avec l'API admin).

**Tech Stack:** Supabase CLI (`npx supabase`), PostgreSQL (extensions `pgcrypto`, `btree_gist`), Node.js 22 (`node --test`, `node --env-file`), `pg`, `@supabase/supabase-js`.

## Global Constraints

- Toutes les définitions de tables/colonnes/contraintes doivent être conformes verbatim à `docs/superpowers/specs/2026-07-31-supabase-schema-design.md` sections 4 à 7.
- RLS activé sur chaque table dès sa création (pas de fenêtre où une table est publique par défaut).
- Aucun secret (mot de passe DB, clé service_role) ne doit être committé : tout passe par `.env` (gitignored), jamais en dur dans le code ou les migrations.
- Gestionnaire de paquets : npm (déjà disponible, pas de dépendance à installer côté utilisateur).
- Chaque tâche se termine par une migration appliquée avec `supabase db push --linked` et une suite de tests qui passe contre le projet distant réel — pas de simulation.

---

### Task 1: Provisionner et lier le projet Supabase (prérequis manuel)

Cette tâche contient des étapes que **l'utilisateur doit exécuter lui-même** (authentification navigateur, création de projet) — elles ne peuvent pas être automatisées par l'agent.

**Files:**
- Create: `supabase/config.toml` (généré par `supabase init`)

- [ ] **Step 1: Créer un projet Supabase**

Sur https://supabase.com/dashboard, créer un nouveau projet (nom : `bookingci`, région proche de la Côte d'Ivoire si disponible, ex. `eu-west-3`). Noter le **project ref** (visible dans l'URL du dashboard et dans Project Settings → General) et le **mot de passe de la base** choisi à la création.

- [ ] **Step 2: S'authentifier avec le CLI Supabase (à lancer par l'utilisateur, pas par l'agent)**

Cette commande ouvre un navigateur pour l'authentification — à exécuter soi-même dans le terminal (ou via `! npx supabase login` depuis Claude Code) :

```bash
npx supabase login
```

- [ ] **Step 3: Initialiser le projet local**

```bash
npx supabase init --yes
```

Vérifier que `supabase/config.toml` a été créé.

- [ ] **Step 4: Lier le repo au projet distant**

```bash
npx supabase link --project-ref <PROJECT_REF>
```

Le CLI demande le mot de passe DB si nécessaire ; le fournir. Vérifier :

```bash
npx supabase projects list
```

Expected: le projet `bookingci` apparaît, avec `Linked` = `●` en face de son ref.

- [ ] **Step 5: Récupérer les clés API et la chaîne de connexion**

Dans Project Settings → API : copier `Project URL`, `anon public key`, `service_role key`.
Dans Project Settings → Database → Connection string → onglet `URI` (mode `Session pooler` ou direct) : copier la chaîne complète.

Ces valeurs sont nécessaires pour la Task 2 (fichier `.env`) — ne pas les coller dans le chat ni dans un fichier suivi par git.

---

### Task 2: Bootstrap de l'outillage de test

**Files:**
- Create: `package.json`
- Create: `.gitignore`
- Create: `.env.example`
- Create: `tests/helpers/db.mjs`
- Create: `tests/helpers/supabaseClients.mjs`
- Create: `tests/smoke.test.mjs`

**Interfaces:**
- Produces: `query(sql, params?) → Promise<pg.QueryResult>` from `tests/helpers/db.mjs`; `anonClient() → SupabaseClient` and `serviceClient() → SupabaseClient` from `tests/helpers/supabaseClients.mjs`. Every later task's tests import these.

- [ ] **Step 1: Initialiser package.json et installer les dépendances**

```bash
npm init -y
npm pkg set type="module"
npm pkg set scripts.test="node --env-file=.env --test tests/"
npm install pg @supabase/supabase-js
```

- [ ] **Step 2: Créer `.gitignore`**

```
node_modules/
.env
```

- [ ] **Step 3: Créer `.env.example`**

```
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
DATABASE_URL=postgresql://postgres:<password>@<host>:<port>/postgres
```

- [ ] **Step 4: Créer `.env` à partir des valeurs récupérées en Task 1**

Copier `.env.example` vers `.env` et remplir les 4 valeurs réelles. Ce fichier ne doit jamais être commité (déjà couvert par `.gitignore`).

- [ ] **Step 5: Écrire le helper de connexion Postgres directe**

`tests/helpers/db.mjs`:

```js
import pg from 'pg';

const { Pool } = pg;

let pool;

export function getPool() {
  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false },
    });
  }
  return pool;
}

export async function query(sql, params = []) {
  const client = await getPool().connect();
  try {
    return await client.query(sql, params);
  } finally {
    client.release();
  }
}

export async function closePool() {
  if (pool) {
    await pool.end();
    pool = undefined;
  }
}
```

- [ ] **Step 6: Écrire le helper de clients Supabase**

`tests/helpers/supabaseClients.mjs`:

```js
import { createClient } from '@supabase/supabase-js';

export function anonClient() {
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY);
}

export function serviceClient() {
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
```

- [ ] **Step 7: Écrire un test de fumée**

`tests/smoke.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { query, closePool } from './helpers/db.mjs';
import { anonClient } from './helpers/supabaseClients.mjs';

test('direct Postgres connection works', async () => {
  const result = await query('select 1 as value');
  assert.equal(result.rows[0].value, 1);
  await closePool();
});

test('Supabase anon client can reach the project', async () => {
  const client = anonClient();
  const { error } = await client.auth.getSession();
  assert.equal(error, null);
});
```

- [ ] **Step 8: Lancer les tests**

```bash
npm test
```

Expected: `# pass 2`, `# fail 0`.

- [ ] **Step 9: Commit**

```bash
git add package.json package-lock.json .gitignore .env.example tests/helpers/db.mjs tests/helpers/supabaseClients.mjs tests/smoke.test.mjs
git commit -m "chore: bootstrap Supabase project link and Node integration test harness"
```

---

### Task 3: Extensions PostgreSQL et types énumérés

**Files:**
- Create: `supabase/migrations/<timestamp>_extensions_and_enums.sql`
- Create: `tests/schema-foundations.test.mjs`

**Interfaces:**
- Produces: Postgres types `user_role`, `business_status`, `booking_status`, `payment_type`, `payment_provider`, `payment_aggregator`, `payment_status`, `cancelled_by_actor`, `deposit_outcome`, all usable by every later migration.

- [ ] **Step 1: Créer la migration**

```bash
npx supabase migration new extensions_and_enums
```

Ouvrir le fichier généré (`supabase/migrations/<timestamp>_extensions_and_enums.sql`) et écrire :

```sql
create extension if not exists pgcrypto;
create extension if not exists btree_gist;

create type user_role as enum ('client', 'business_owner', 'staff', 'super_admin');
create type business_status as enum ('pending', 'active', 'suspended');
create type booking_status as enum ('pending_payment', 'confirmed', 'cancelled', 'completed', 'no_show');
create type payment_type as enum ('deposit', 'balance', 'refund');
create type payment_provider as enum ('wave', 'orange_money', 'mtn_momo', 'moov_money');
create type payment_aggregator as enum ('paystack', 'cinetpay', 'bizao');
create type payment_status as enum ('pending', 'succeeded', 'failed', 'refunded');
create type cancelled_by_actor as enum ('client', 'business', 'system');
create type deposit_outcome as enum ('refunded', 'forfeited', 'voucher');
```

- [ ] **Step 2: Écrire le test avant de pousser la migration**

`tests/schema-foundations.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { query, closePool } from './helpers/db.mjs';

test('pgcrypto and btree_gist extensions are installed', async () => {
  const result = await query(
    `select extname from pg_extension where extname in ('pgcrypto', 'btree_gist') order by extname`
  );
  assert.deepEqual(result.rows.map((r) => r.extname), ['btree_gist', 'pgcrypto']);
});

test('gen_random_uuid() works', async () => {
  const result = await query('select gen_random_uuid() as id');
  assert.match(result.rows[0].id, /^[0-9a-f-]{36}$/);
});

test('user_role enum accepts valid values and rejects invalid ones', async () => {
  const ok = await query(`select 'super_admin'::user_role as role`);
  assert.equal(ok.rows[0].role, 'super_admin');

  await assert.rejects(
    () => query(`select 'bogus'::user_role`),
    /invalid input value for enum user_role/
  );
});

test.after(async () => {
  await closePool();
});
```

- [ ] **Step 3: Lancer les tests, vérifier qu'ils échouent (migration pas encore poussée)**

```bash
npm test
```

Expected: échecs sur `schema-foundations.test.mjs` (`type "user_role" does not exist` ou extension absente).

- [ ] **Step 4: Pousser la migration**

```bash
npx supabase db push --linked
```

- [ ] **Step 5: Relancer les tests**

```bash
npm test
```

Expected: tous les tests passent, y compris `schema-foundations.test.mjs`.

- [ ] **Step 6: Commit**

```bash
git add supabase/migrations tests/schema-foundations.test.mjs
git commit -m "feat(db): add pgcrypto/btree_gist extensions and domain enum types"
```

---

### Task 4: Table `profiles` (identité, rôle, trigger de création automatique, RLS)

**Files:**
- Create: `supabase/migrations/<timestamp>_profiles.sql`
- Create: `tests/helpers/fixtures.mjs`
- Create: `tests/profiles.test.mjs`

**Interfaces:**
- Consumes: `query`/`closePool` from `tests/helpers/db.mjs`; `anonClient`/`serviceClient` from `tests/helpers/supabaseClients.mjs`; enum `user_role` from Task 3.
- Produces: table `profiles(id, role, full_name, phone, email, avatar_url, created_at, updated_at)`; SQL function `public.current_user_role() returns user_role`; `tests/helpers/fixtures.mjs` exporting `createTestUser({ role?, fullName? }) → Promise<{ userId, phone, client }>` and `deleteTestUser(userId) → Promise<void>`, used by every later test file that needs an authenticated user.

- [ ] **Step 1: Créer la migration**

```bash
npx supabase migration new profiles
```

Écrire dans le fichier généré :

```sql
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role user_role not null default 'client',
  full_name text not null,
  phone text not null unique,
  email text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table profiles enable row level security;

create or replace function public.current_user_role()
returns user_role
language sql
stable
security definer
set search_path = public
as $$
  select role from profiles where id = auth.uid()
$$;

create policy profiles_select_own_or_admin on profiles
  for select
  using (auth.uid() = id or current_user_role() = 'super_admin');

create policy profiles_update_own on profiles
  for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.phone, new.email, new.id::text)
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();
```

- [ ] **Step 2: Écrire les fixtures de test (nécessaires dès ce test)**

`tests/helpers/fixtures.mjs`:

```js
import { createClient } from '@supabase/supabase-js';
import { serviceClient } from './supabaseClients.mjs';

const TEST_PASSWORD = 'TestPass123!';

export async function createTestUser({ role = 'client', fullName = 'Test User' } = {}) {
  const admin = serviceClient();
  const phone = `+225${Math.floor(1000000000 + Math.random() * 8999999999)}`;

  const { data, error } = await admin.auth.admin.createUser({
    phone,
    phone_confirm: true,
    password: TEST_PASSWORD,
    user_metadata: { full_name: fullName },
  });
  if (error) throw error;

  const userId = data.user.id;

  if (role !== 'client') {
    const { error: updateError } = await admin.from('profiles').update({ role }).eq('id', userId);
    if (updateError) throw updateError;
  }

  const client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY);
  const { error: signInError } = await client.auth.signInWithPassword({ phone, password: TEST_PASSWORD });
  if (signInError) throw signInError;

  return { userId, phone, client };
}

export async function deleteTestUser(userId) {
  const admin = serviceClient();
  await admin.auth.admin.deleteUser(userId);
}
```

- [ ] **Step 3: Écrire le test**

`tests/profiles.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { closePool } from './helpers/db.mjs';
import { anonClient, serviceClient } from './helpers/supabaseClients.mjs';
import { createTestUser, deleteTestUser } from './helpers/fixtures.mjs';

test('auth signup auto-creates a matching profiles row via trigger', async () => {
  const { userId } = await createTestUser({ fullName: 'Aïcha Koné' });
  try {
    const admin = serviceClient();
    const { data, error } = await admin.from('profiles').select('id, role, full_name').eq('id', userId).single();
    assert.equal(error, null);
    assert.equal(data.role, 'client');
    assert.equal(data.full_name, 'Aïcha Koné');
  } finally {
    await deleteTestUser(userId);
  }
});

test('anonymous users cannot read any profiles', async () => {
  const { userId } = await createTestUser();
  try {
    const anon = anonClient();
    const { data, error } = await anon.from('profiles').select('id');
    assert.equal(error, null);
    assert.deepEqual(data, []);
  } finally {
    await deleteTestUser(userId);
  }
});

test('a user reads their own profile but not someone else\'s', async () => {
  const userA = await createTestUser({ fullName: 'User A' });
  const userB = await createTestUser({ fullName: 'User B' });
  try {
    const own = await userA.client.from('profiles').select('id').eq('id', userA.userId).single();
    assert.equal(own.error, null);
    assert.equal(own.data.id, userA.userId);

    const other = await userA.client.from('profiles').select('id').eq('id', userB.userId).maybeSingle();
    assert.equal(other.error, null);
    assert.equal(other.data, null);
  } finally {
    await deleteTestUser(userA.userId);
    await deleteTestUser(userB.userId);
  }
});

test.after(async () => {
  await closePool();
});
```

- [ ] **Step 4: Vérifier que les tests échouent avant la migration**

```bash
npm test
```

Expected: échecs sur `profiles.test.mjs` (`relation "profiles" does not exist` ou équivalent).

- [ ] **Step 5: Pousser la migration**

```bash
npx supabase db push --linked
```

- [ ] **Step 6: Relancer les tests**

```bash
npm test
```

Expected: tous les tests passent.

- [ ] **Step 7: Commit**

```bash
git add supabase/migrations tests/helpers/fixtures.mjs tests/profiles.test.mjs
git commit -m "feat(db): add profiles table with auto-provisioning trigger and RLS"
```

---

### Task 5: Table `businesses`

**Files:**
- Create: `supabase/migrations/<timestamp>_businesses.sql`
- Create: `tests/businesses.test.mjs`

**Interfaces:**
- Consumes: `current_user_role()` from Task 4; `createTestUser`/`deleteTestUser` from Task 4.
- Produces: table `businesses(id, owner_id, slug, name, category, description, neighborhood, address, phone, status, default_deposit_percentage, cancellation_policy_hours, created_at, updated_at)`; SQL function `public.is_business_owner(target_business_id uuid) returns boolean`, reused by every later task.

- [ ] **Step 1: Créer la migration**

```bash
npx supabase migration new businesses
```

```sql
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
```

- [ ] **Step 2: Écrire le test**

`tests/businesses.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { query, closePool } from './helpers/db.mjs';
import { anonClient, serviceClient } from './helpers/supabaseClients.mjs';
import { createTestUser, deleteTestUser } from './helpers/fixtures.mjs';

test('default_deposit_percentage rejects values above 100', async () => {
  const owner = await createTestUser({ role: 'business_owner' });
  try {
    await assert.rejects(
      () =>
        query(
          `insert into businesses (owner_id, slug, name, category, default_deposit_percentage)
           values ($1, 'salon-test', 'Salon Test', 'beauty', 150)`,
          [owner.userId]
        ),
      /violates check constraint/
    );
  } finally {
    await deleteTestUser(owner.userId);
  }
});

test('pending businesses are hidden from the public but visible to their owner', async () => {
  const owner = await createTestUser({ role: 'business_owner' });
  try {
    const admin = serviceClient();
    const slug = `salon-${Date.now()}`;
    const { data: business, error: insertError } = await admin
      .from('businesses')
      .insert({ owner_id: owner.userId, slug, name: 'Salon Pending', category: 'beauty' })
      .select()
      .single();
    assert.equal(insertError, null);

    const anon = anonClient();
    const publicView = await anon.from('businesses').select('id').eq('id', business.id).maybeSingle();
    assert.equal(publicView.error, null);
    assert.equal(publicView.data, null);

    const ownerView = await owner.client.from('businesses').select('id').eq('id', business.id).maybeSingle();
    assert.equal(ownerView.error, null);
    assert.equal(ownerView.data.id, business.id);
  } finally {
    await deleteTestUser(owner.userId);
  }
});

test.after(async () => {
  await closePool();
});
```

- [ ] **Step 3: Vérifier l'échec pré-migration, pousser, revérifier**

```bash
npm test
npx supabase db push --linked
npm test
```

Expected: échec avant push (`relation "businesses" does not exist`), succès après.

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations tests/businesses.test.mjs
git commit -m "feat(db): add businesses table with ownership RLS"
```

---

### Task 6: Table `staff`

**Files:**
- Create: `supabase/migrations/<timestamp>_staff.sql`
- Create: `tests/staff.test.mjs`

**Interfaces:**
- Consumes: `is_business_owner`, `current_user_role` from Tasks 4-5.
- Produces: table `staff(id, business_id, profile_id, display_name, is_active, created_at)`; SQL function `public.is_business_staff(target_business_id uuid) returns boolean`, reused by services/business_hours/staff_time_off/bookings/payments/cancellations.

- [ ] **Step 1: Créer la migration**

```bash
npx supabase migration new staff
```

```sql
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
```

- [ ] **Step 2: Écrire le test**

`tests/staff.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { closePool } from './helpers/db.mjs';
import { anonClient, serviceClient } from './helpers/supabaseClients.mjs';
import { createTestUser, deleteTestUser } from './helpers/fixtures.mjs';

async function createBusiness(admin, ownerId) {
  const { data, error } = await admin
    .from('businesses')
    .insert({ owner_id: ownerId, slug: `biz-${Date.now()}`, name: 'Biz', category: 'beauty' })
    .select()
    .single();
  assert.equal(error, null);
  return data;
}

test('only the business owner can add staff', async () => {
  const owner = await createTestUser({ role: 'business_owner' });
  const stranger = await createTestUser({ role: 'business_owner' });
  try {
    const admin = serviceClient();
    const business = await createBusiness(admin, owner.userId);

    const forbidden = await stranger.client
      .from('staff')
      .insert({ business_id: business.id, display_name: 'Intru' });
    assert.notEqual(forbidden.error, null);

    const allowed = await owner.client
      .from('staff')
      .insert({ business_id: business.id, display_name: 'Employée' })
      .select()
      .single();
    assert.equal(allowed.error, null);
    assert.equal(allowed.data.display_name, 'Employée');
  } finally {
    await deleteTestUser(owner.userId);
    await deleteTestUser(stranger.userId);
  }
});

test('active staff is publicly readable', async () => {
  const owner = await createTestUser({ role: 'business_owner' });
  try {
    const admin = serviceClient();
    const business = await createBusiness(admin, owner.userId);
    const { data: staffRow, error } = await admin
      .from('staff')
      .insert({ business_id: business.id, display_name: 'Visible' })
      .select()
      .single();
    assert.equal(error, null);

    const anon = anonClient();
    const publicView = await anon.from('staff').select('id').eq('id', staffRow.id).maybeSingle();
    assert.equal(publicView.error, null);
    assert.equal(publicView.data.id, staffRow.id);
  } finally {
    await deleteTestUser(owner.userId);
  }
});

test.after(async () => {
  await closePool();
});
```

- [ ] **Step 3: Vérifier l'échec pré-migration, pousser, revérifier**

```bash
npm test
npx supabase db push --linked
npm test
```

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations tests/staff.test.mjs
git commit -m "feat(db): add staff table with ownership RLS"
```

---

### Task 7: Table `services`

**Files:**
- Create: `supabase/migrations/<timestamp>_services.sql`
- Create: `tests/services.test.mjs`

**Interfaces:**
- Consumes: `is_business_owner`, `is_business_staff`, `current_user_role` from Tasks 4-6.
- Produces: table `services(id, business_id, name, description, price_amount, duration_minutes, deposit_percentage, is_active, created_at, updated_at)`.

- [ ] **Step 1: Créer la migration**

```bash
npx supabase migration new services
```

```sql
create table services (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  name text not null,
  description text,
  price_amount numeric(12,2) not null check (price_amount >= 0),
  duration_minutes integer not null check (duration_minutes > 0),
  deposit_percentage numeric(5,2) check (deposit_percentage >= 0 and deposit_percentage <= 100),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index services_business_id_idx on services(business_id);

alter table services enable row level security;

create policy services_select_public_or_staff on services
  for select
  using (
    (
      is_active = true
      and exists (select 1 from businesses b where b.id = services.business_id and b.status = 'active')
    )
    or is_business_owner(business_id)
    or is_business_staff(business_id)
    or current_user_role() = 'super_admin'
  );

create policy services_insert_owner on services
  for insert
  with check (is_business_owner(business_id) or current_user_role() = 'super_admin');

create policy services_update_owner on services
  for update
  using (is_business_owner(business_id) or current_user_role() = 'super_admin')
  with check (is_business_owner(business_id) or current_user_role() = 'super_admin');

create policy services_delete_owner on services
  for delete
  using (is_business_owner(business_id) or current_user_role() = 'super_admin');
```

- [ ] **Step 2: Écrire le test**

`tests/services.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { query, closePool } from './helpers/db.mjs';
import { anonClient, serviceClient } from './helpers/supabaseClients.mjs';
import { createTestUser, deleteTestUser } from './helpers/fixtures.mjs';

test('duration_minutes must be strictly positive', async () => {
  const owner = await createTestUser({ role: 'business_owner' });
  try {
    const admin = serviceClient();
    const { data: business } = await admin
      .from('businesses')
      .insert({ owner_id: owner.userId, slug: `biz-${Date.now()}`, name: 'Biz', category: 'beauty' })
      .select()
      .single();

    await assert.rejects(
      () =>
        query(
          `insert into services (business_id, name, price_amount, duration_minutes) values ($1, 'Coupe', 5000, 0)`,
          [business.id]
        ),
      /violates check constraint/
    );
  } finally {
    await deleteTestUser(owner.userId);
  }
});

test('services of an inactive business are not publicly visible', async () => {
  const owner = await createTestUser({ role: 'business_owner' });
  try {
    const admin = serviceClient();
    const { data: business } = await admin
      .from('businesses')
      .insert({ owner_id: owner.userId, slug: `biz-${Date.now()}`, name: 'Biz', category: 'beauty' })
      .select()
      .single();
    const { data: service } = await admin
      .from('services')
      .insert({ business_id: business.id, name: 'Coupe', price_amount: 5000, duration_minutes: 30 })
      .select()
      .single();

    const anon = anonClient();
    const publicView = await anon.from('services').select('id').eq('id', service.id).maybeSingle();
    assert.equal(publicView.error, null);
    assert.equal(publicView.data, null);
  } finally {
    await deleteTestUser(owner.userId);
  }
});

test.after(async () => {
  await closePool();
});
```

- [ ] **Step 3: Vérifier l'échec pré-migration, pousser, revérifier**

```bash
npm test
npx supabase db push --linked
npm test
```

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations tests/services.test.mjs
git commit -m "feat(db): add services table with catalog visibility RLS"
```

---

### Task 8: Table de liaison `service_staff`

**Files:**
- Create: `supabase/migrations/<timestamp>_service_staff.sql`
- Create: `tests/service-staff.test.mjs`

**Interfaces:**
- Consumes: `is_business_owner`, `current_user_role` from Tasks 4-5; tables `services` (Task 7), `staff` (Task 6).
- Produces: table `service_staff(service_id, staff_id)` (clé primaire composite).

- [ ] **Step 1: Créer la migration**

```bash
npx supabase migration new service_staff
```

```sql
create table service_staff (
  service_id uuid not null references services(id) on delete cascade,
  staff_id uuid not null references staff(id) on delete cascade,
  primary key (service_id, staff_id)
);

alter table service_staff enable row level security;

create policy service_staff_select_public on service_staff
  for select
  using (true);

create policy service_staff_insert_owner on service_staff
  for insert
  with check (
    exists (
      select 1 from services s
      where s.id = service_id and (is_business_owner(s.business_id) or current_user_role() = 'super_admin')
    )
  );

create policy service_staff_delete_owner on service_staff
  for delete
  using (
    exists (
      select 1 from services s
      where s.id = service_staff.service_id and (is_business_owner(s.business_id) or current_user_role() = 'super_admin')
    )
  );
```

- [ ] **Step 2: Écrire le test**

`tests/service-staff.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { closePool } from './helpers/db.mjs';
import { serviceClient } from './helpers/supabaseClients.mjs';
import { createTestUser, deleteTestUser } from './helpers/fixtures.mjs';

test('assigning a staff member to a service is restricted to the business owner', async () => {
  const owner = await createTestUser({ role: 'business_owner' });
  const stranger = await createTestUser({ role: 'business_owner' });
  try {
    const admin = serviceClient();
    const { data: business } = await admin
      .from('businesses')
      .insert({ owner_id: owner.userId, slug: `biz-${Date.now()}`, name: 'Biz', category: 'beauty' })
      .select()
      .single();
    const { data: service } = await admin
      .from('services')
      .insert({ business_id: business.id, name: 'Coupe', price_amount: 5000, duration_minutes: 30 })
      .select()
      .single();
    const { data: staffRow } = await admin
      .from('staff')
      .insert({ business_id: business.id, display_name: 'Employée' })
      .select()
      .single();

    const forbidden = await stranger.client
      .from('service_staff')
      .insert({ service_id: service.id, staff_id: staffRow.id });
    assert.notEqual(forbidden.error, null);

    const allowed = await owner.client
      .from('service_staff')
      .insert({ service_id: service.id, staff_id: staffRow.id });
    assert.equal(allowed.error, null);
  } finally {
    await deleteTestUser(owner.userId);
    await deleteTestUser(stranger.userId);
  }
});

test.after(async () => {
  await closePool();
});
```

- [ ] **Step 3: Vérifier l'échec pré-migration, pousser, revérifier**

```bash
npm test
npx supabase db push --linked
npm test
```

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations tests/service-staff.test.mjs
git commit -m "feat(db): add service_staff join table with ownership RLS"
```

---

### Task 9: Table `business_hours`

**Files:**
- Create: `supabase/migrations/<timestamp>_business_hours.sql`
- Create: `tests/business-hours.test.mjs`

**Interfaces:**
- Consumes: `is_business_owner`, `current_user_role` from Tasks 4-5.
- Produces: table `business_hours(id, business_id, day_of_week, open_time, close_time, is_closed)`.

- [ ] **Step 1: Créer la migration**

```bash
npx supabase migration new business_hours
```

```sql
create table business_hours (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  open_time time not null,
  close_time time not null check (close_time > open_time),
  is_closed boolean not null default false
);

create index business_hours_business_id_idx on business_hours(business_id);

alter table business_hours enable row level security;

create policy business_hours_select_public on business_hours
  for select using (true);

create policy business_hours_insert_owner on business_hours
  for insert with check (is_business_owner(business_id) or current_user_role() = 'super_admin');

create policy business_hours_update_owner on business_hours
  for update using (is_business_owner(business_id) or current_user_role() = 'super_admin')
  with check (is_business_owner(business_id) or current_user_role() = 'super_admin');

create policy business_hours_delete_owner on business_hours
  for delete using (is_business_owner(business_id) or current_user_role() = 'super_admin');
```

- [ ] **Step 2: Écrire le test**

`tests/business-hours.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { query, closePool } from './helpers/db.mjs';
import { serviceClient } from './helpers/supabaseClients.mjs';
import { createTestUser, deleteTestUser } from './helpers/fixtures.mjs';

test('close_time must be strictly after open_time', async () => {
  const owner = await createTestUser({ role: 'business_owner' });
  try {
    const admin = serviceClient();
    const { data: business } = await admin
      .from('businesses')
      .insert({ owner_id: owner.userId, slug: `biz-${Date.now()}`, name: 'Biz', category: 'beauty' })
      .select()
      .single();

    await assert.rejects(
      () =>
        query(
          `insert into business_hours (business_id, day_of_week, open_time, close_time) values ($1, 1, '18:00', '09:00')`,
          [business.id]
        ),
      /violates check constraint/
    );
  } finally {
    await deleteTestUser(owner.userId);
  }
});

test('a stranger cannot set another business\'s hours', async () => {
  const owner = await createTestUser({ role: 'business_owner' });
  const stranger = await createTestUser({ role: 'business_owner' });
  try {
    const admin = serviceClient();
    const { data: business } = await admin
      .from('businesses')
      .insert({ owner_id: owner.userId, slug: `biz-${Date.now()}`, name: 'Biz', category: 'beauty' })
      .select()
      .single();

    const forbidden = await stranger.client
      .from('business_hours')
      .insert({ business_id: business.id, day_of_week: 1, open_time: '09:00', close_time: '18:00' });
    assert.notEqual(forbidden.error, null);
  } finally {
    await deleteTestUser(owner.userId);
    await deleteTestUser(stranger.userId);
  }
});

test.after(async () => {
  await closePool();
});
```

- [ ] **Step 3: Vérifier l'échec pré-migration, pousser, revérifier**

```bash
npm test
npx supabase db push --linked
npm test
```

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations tests/business-hours.test.mjs
git commit -m "feat(db): add business_hours table with ownership RLS"
```

---

### Task 10: Table `staff_time_off`

**Files:**
- Create: `supabase/migrations/<timestamp>_staff_time_off.sql`
- Create: `tests/staff-time-off.test.mjs`

**Interfaces:**
- Consumes: `is_business_owner`, `is_business_staff`, `current_user_role` from Tasks 4-6.
- Produces: table `staff_time_off(id, staff_id, start_at, end_at, reason)`.

- [ ] **Step 1: Créer la migration**

```bash
npx supabase migration new staff_time_off
```

```sql
create table staff_time_off (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references staff(id) on delete cascade,
  start_at timestamptz not null,
  end_at timestamptz not null check (end_at > start_at),
  reason text
);

create index staff_time_off_staff_id_idx on staff_time_off(staff_id);

alter table staff_time_off enable row level security;

create policy staff_time_off_select_business on staff_time_off
  for select using (
    exists (
      select 1 from staff s
      where s.id = staff_time_off.staff_id
        and (is_business_owner(s.business_id) or is_business_staff(s.business_id) or current_user_role() = 'super_admin')
    )
  );

create policy staff_time_off_insert_business on staff_time_off
  for insert with check (
    exists (
      select 1 from staff s
      where s.id = staff_id
        and (is_business_owner(s.business_id) or is_business_staff(s.business_id) or current_user_role() = 'super_admin')
    )
  );

create policy staff_time_off_delete_business on staff_time_off
  for delete using (
    exists (
      select 1 from staff s
      where s.id = staff_time_off.staff_id
        and (is_business_owner(s.business_id) or is_business_staff(s.business_id) or current_user_role() = 'super_admin')
    )
  );
```

- [ ] **Step 2: Écrire le test**

`tests/staff-time-off.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { query, closePool } from './helpers/db.mjs';
import { anonClient, serviceClient } from './helpers/supabaseClients.mjs';
import { createTestUser, deleteTestUser } from './helpers/fixtures.mjs';

test('end_at must be after start_at', async () => {
  const owner = await createTestUser({ role: 'business_owner' });
  try {
    const admin = serviceClient();
    const { data: business } = await admin
      .from('businesses')
      .insert({ owner_id: owner.userId, slug: `biz-${Date.now()}`, name: 'Biz', category: 'beauty' })
      .select()
      .single();
    const { data: staffRow } = await admin
      .from('staff')
      .insert({ business_id: business.id, display_name: 'Employée' })
      .select()
      .single();

    await assert.rejects(
      () =>
        query(
          `insert into staff_time_off (staff_id, start_at, end_at) values ($1, now(), now() - interval '1 hour')`,
          [staffRow.id]
        ),
      /violates check constraint/
    );
  } finally {
    await deleteTestUser(owner.userId);
  }
});

test('staff_time_off is not publicly readable', async () => {
  const owner = await createTestUser({ role: 'business_owner' });
  try {
    const admin = serviceClient();
    const { data: business } = await admin
      .from('businesses')
      .insert({ owner_id: owner.userId, slug: `biz-${Date.now()}`, name: 'Biz', category: 'beauty' })
      .select()
      .single();
    const { data: staffRow } = await admin
      .from('staff')
      .insert({ business_id: business.id, display_name: 'Employée' })
      .select()
      .single();
    const { data: timeOff } = await admin
      .from('staff_time_off')
      .insert({ staff_id: staffRow.id, start_at: new Date().toISOString(), end_at: new Date(Date.now() + 3600_000).toISOString() })
      .select()
      .single();

    const anon = anonClient();
    const publicView = await anon.from('staff_time_off').select('id').eq('id', timeOff.id).maybeSingle();
    assert.equal(publicView.error, null);
    assert.equal(publicView.data, null);
  } finally {
    await deleteTestUser(owner.userId);
  }
});

test.after(async () => {
  await closePool();
});
```

- [ ] **Step 3: Vérifier l'échec pré-migration, pousser, revérifier**

```bash
npm test
npx supabase db push --linked
npm test
```

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations tests/staff-time-off.test.mjs
git commit -m "feat(db): add staff_time_off table with business-scoped RLS"
```

---

### Task 11: Table `bookings` (contrainte anti-chevauchement incluse)

**Files:**
- Create: `supabase/migrations/<timestamp>_bookings.sql`
- Create: `tests/bookings.test.mjs`

**Interfaces:**
- Consumes: `is_business_owner`, `is_business_staff`, `current_user_role` from Tasks 4-6; tables `services` (Task 7), `staff` (Task 6).
- Produces: table `bookings(id, business_id, service_id, staff_id, client_id, start_at, end_at, status, total_amount, deposit_amount, notes, created_at, updated_at)`.

- [ ] **Step 1: Créer la migration**

```bash
npx supabase migration new bookings
```

```sql
create table bookings (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete restrict,
  service_id uuid not null references services(id) on delete restrict,
  staff_id uuid references staff(id) on delete set null,
  client_id uuid not null references profiles(id) on delete restrict,
  start_at timestamptz not null,
  end_at timestamptz not null check (end_at > start_at),
  status booking_status not null default 'pending_payment',
  total_amount numeric(12,2) not null check (total_amount >= 0),
  deposit_amount numeric(12,2) not null check (deposit_amount >= 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  exclude using gist (
    staff_id with =,
    tsrange(start_at, end_at) with &&
  ) where (staff_id is not null and status in ('pending_payment', 'confirmed'))
);

create index bookings_business_id_idx on bookings(business_id);
create index bookings_client_id_idx on bookings(client_id);
create index bookings_staff_id_idx on bookings(staff_id);
create index bookings_start_at_idx on bookings(start_at);

alter table bookings enable row level security;

create policy bookings_select_related on bookings
  for select using (
    client_id = auth.uid()
    or is_business_owner(business_id)
    or is_business_staff(business_id)
    or current_user_role() = 'super_admin'
  );

create policy bookings_insert_related on bookings
  for insert with check (
    client_id = auth.uid()
    or is_business_owner(business_id)
    or is_business_staff(business_id)
    or current_user_role() = 'super_admin'
  );

create policy bookings_update_related on bookings
  for update using (
    client_id = auth.uid()
    or is_business_owner(business_id)
    or is_business_staff(business_id)
    or current_user_role() = 'super_admin'
  )
  with check (
    client_id = auth.uid()
    or is_business_owner(business_id)
    or is_business_staff(business_id)
    or current_user_role() = 'super_admin'
  );
```

Note : pas de policy `delete` — une réservation ne se supprime jamais, elle change de `status` (`cancelled`, `no_show`, ...). Sans policy, `delete` est refusé par défaut.

- [ ] **Step 2: Écrire le test**

`tests/bookings.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { query, closePool } from './helpers/db.mjs';
import { serviceClient } from './helpers/supabaseClients.mjs';
import { createTestUser, deleteTestUser } from './helpers/fixtures.mjs';

async function setupBusiness(admin, ownerId) {
  const { data: business } = await admin
    .from('businesses')
    .insert({ owner_id: ownerId, slug: `biz-${Date.now()}`, name: 'Biz', category: 'beauty' })
    .select()
    .single();
  const { data: service } = await admin
    .from('services')
    .insert({ business_id: business.id, name: 'Coupe', price_amount: 10000, duration_minutes: 30 })
    .select()
    .single();
  const { data: staffRow } = await admin
    .from('staff')
    .insert({ business_id: business.id, display_name: 'Employée' })
    .select()
    .single();
  return { business, service, staffRow };
}

test('two overlapping bookings for the same staff member are rejected', async () => {
  const owner = await createTestUser({ role: 'business_owner' });
  const client = await createTestUser();
  try {
    const admin = serviceClient();
    const { business, service, staffRow } = await setupBusiness(admin, owner.userId);
    const start = new Date(Date.now() + 24 * 3600_000);
    const end = new Date(start.getTime() + 30 * 60_000);

    const first = await admin.from('bookings').insert({
      business_id: business.id,
      service_id: service.id,
      staff_id: staffRow.id,
      client_id: client.userId,
      start_at: start.toISOString(),
      end_at: end.toISOString(),
      total_amount: 10000,
      deposit_amount: 3000,
    });
    assert.equal(first.error, null);

    const overlapStart = new Date(start.getTime() + 10 * 60_000);
    const overlapEnd = new Date(overlapStart.getTime() + 30 * 60_000);

    await assert.rejects(
      () =>
        query(
          `insert into bookings (business_id, service_id, staff_id, client_id, start_at, end_at, total_amount, deposit_amount)
           values ($1, $2, $3, $4, $5, $6, 10000, 3000)`,
          [business.id, service.id, staffRow.id, client.userId, overlapStart.toISOString(), overlapEnd.toISOString()]
        ),
      /conflicting key value violates exclusion constraint/
    );
  } finally {
    await deleteTestUser(owner.userId);
    await deleteTestUser(client.userId);
  }
});

test('a client sees their own booking but not another client\'s', async () => {
  const owner = await createTestUser({ role: 'business_owner' });
  const clientA = await createTestUser();
  const clientB = await createTestUser();
  try {
    const admin = serviceClient();
    const { business, service, staffRow } = await setupBusiness(admin, owner.userId);
    const start = new Date(Date.now() + 48 * 3600_000);
    const end = new Date(start.getTime() + 30 * 60_000);

    const { data: booking } = await admin
      .from('bookings')
      .insert({
        business_id: business.id,
        service_id: service.id,
        staff_id: staffRow.id,
        client_id: clientA.userId,
        start_at: start.toISOString(),
        end_at: end.toISOString(),
        total_amount: 10000,
        deposit_amount: 3000,
      })
      .select()
      .single();

    const ownView = await clientA.client.from('bookings').select('id').eq('id', booking.id).maybeSingle();
    assert.equal(ownView.data.id, booking.id);

    const otherView = await clientB.client.from('bookings').select('id').eq('id', booking.id).maybeSingle();
    assert.equal(otherView.data, null);
  } finally {
    await deleteTestUser(owner.userId);
    await deleteTestUser(clientA.userId);
    await deleteTestUser(clientB.userId);
  }
});

test.after(async () => {
  await closePool();
});
```

- [ ] **Step 3: Vérifier l'échec pré-migration, pousser, revérifier**

```bash
npm test
npx supabase db push --linked
npm test
```

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations tests/bookings.test.mjs
git commit -m "feat(db): add bookings table with overlap exclusion constraint and RLS"
```

---

### Task 12: Table `payments`

**Files:**
- Create: `supabase/migrations/<timestamp>_payments.sql`
- Create: `tests/payments.test.mjs`

**Interfaces:**
- Consumes: `is_business_owner`, `is_business_staff`, `current_user_role` from Tasks 4-6; table `bookings` (Task 11).
- Produces: table `payments(id, booking_id, type, provider, aggregator, provider_reference, amount, currency, status, paid_at, created_at)`.

- [ ] **Step 1: Créer la migration**

```bash
npx supabase migration new payments
```

```sql
create table payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings(id) on delete cascade,
  type payment_type not null,
  provider payment_provider not null,
  aggregator payment_aggregator not null,
  provider_reference text,
  amount numeric(12,2) not null check (amount >= 0),
  currency text not null default 'XOF',
  status payment_status not null default 'pending',
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

create index payments_booking_id_idx on payments(booking_id);
create unique index payments_provider_reference_idx on payments(provider_reference) where provider_reference is not null;

alter table payments enable row level security;

create policy payments_select_related on payments
  for select using (
    exists (
      select 1 from bookings b
      where b.id = payments.booking_id
        and (b.client_id = auth.uid() or is_business_owner(b.business_id) or is_business_staff(b.business_id))
    )
    or current_user_role() = 'super_admin'
  );
```

Note : aucune policy `insert`/`update`/`delete` pour `anon`/`authenticated` — ces écritures passent exclusivement par la clé `service_role` (webhook de l'agrégateur de paiement), qui contourne RLS par défaut sur Supabase.

- [ ] **Step 2: Écrire le test**

`tests/payments.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { closePool } from './helpers/db.mjs';
import { anonClient, serviceClient } from './helpers/supabaseClients.mjs';
import { createTestUser, deleteTestUser } from './helpers/fixtures.mjs';

async function setupBookingWithPayment(admin, ownerId, clientId) {
  const { data: business } = await admin
    .from('businesses')
    .insert({ owner_id: ownerId, slug: `biz-${Date.now()}`, name: 'Biz', category: 'beauty' })
    .select()
    .single();
  const { data: service } = await admin
    .from('services')
    .insert({ business_id: business.id, name: 'Coupe', price_amount: 10000, duration_minutes: 30 })
    .select()
    .single();
  const start = new Date(Date.now() + 72 * 3600_000);
  const end = new Date(start.getTime() + 30 * 60_000);
  const { data: booking } = await admin
    .from('bookings')
    .insert({
      business_id: business.id,
      service_id: service.id,
      client_id: clientId,
      start_at: start.toISOString(),
      end_at: end.toISOString(),
      total_amount: 10000,
      deposit_amount: 3000,
    })
    .select()
    .single();
  const { data: payment } = await admin
    .from('payments')
    .insert({
      booking_id: booking.id,
      type: 'deposit',
      provider: 'wave',
      aggregator: 'cinetpay',
      amount: 3000,
      status: 'succeeded',
    })
    .select()
    .single();
  return { booking, payment };
}

test('a client can read the payment attached to their own booking', async () => {
  const owner = await createTestUser({ role: 'business_owner' });
  const client = await createTestUser();
  try {
    const admin = serviceClient();
    const { payment } = await setupBookingWithPayment(admin, owner.userId, client.userId);

    const view = await client.client.from('payments').select('id').eq('id', payment.id).maybeSingle();
    assert.equal(view.error, null);
    assert.equal(view.data.id, payment.id);
  } finally {
    await deleteTestUser(owner.userId);
    await deleteTestUser(client.userId);
  }
});

test('anonymous users cannot read or write payments', async () => {
  const owner = await createTestUser({ role: 'business_owner' });
  const client = await createTestUser();
  try {
    const admin = serviceClient();
    const { booking, payment } = await setupBookingWithPayment(admin, owner.userId, client.userId);

    const anon = anonClient();
    const read = await anon.from('payments').select('id').eq('id', payment.id).maybeSingle();
    assert.equal(read.data, null);

    const write = await anon
      .from('payments')
      .insert({ booking_id: booking.id, type: 'deposit', provider: 'wave', aggregator: 'cinetpay', amount: 1 });
    assert.notEqual(write.error, null);
  } finally {
    await deleteTestUser(owner.userId);
    await deleteTestUser(client.userId);
  }
});

test.after(async () => {
  await closePool();
});
```

- [ ] **Step 3: Vérifier l'échec pré-migration, pousser, revérifier**

```bash
npm test
npx supabase db push --linked
npm test
```

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations tests/payments.test.mjs
git commit -m "feat(db): add payments table, writes restricted to service_role"
```

---

### Task 13: Table `cancellations`

**Files:**
- Create: `supabase/migrations/<timestamp>_cancellations.sql`
- Create: `tests/cancellations.test.mjs`

**Interfaces:**
- Consumes: `is_business_owner`, `is_business_staff`, `current_user_role` from Tasks 4-6; tables `bookings` (Task 11), `payments` (Task 12).
- Produces: table `cancellations(id, booking_id, cancelled_by, reason, hours_before_appointment, deposit_outcome, refund_payment_id, cancelled_at)`.

- [ ] **Step 1: Créer la migration**

```bash
npx supabase migration new cancellations
```

```sql
create table cancellations (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references bookings(id) on delete cascade,
  cancelled_by cancelled_by_actor not null,
  reason text,
  hours_before_appointment numeric(6,2),
  deposit_outcome deposit_outcome not null,
  refund_payment_id uuid references payments(id) on delete set null,
  cancelled_at timestamptz not null default now()
);

create index cancellations_booking_id_idx on cancellations(booking_id);

alter table cancellations enable row level security;

create policy cancellations_select_related on cancellations
  for select using (
    exists (
      select 1 from bookings b
      where b.id = cancellations.booking_id
        and (b.client_id = auth.uid() or is_business_owner(b.business_id) or is_business_staff(b.business_id))
    )
    or current_user_role() = 'super_admin'
  );

create policy cancellations_insert_related on cancellations
  for insert with check (
    exists (
      select 1 from bookings b
      where b.id = booking_id
        and (b.client_id = auth.uid() or is_business_owner(b.business_id) or is_business_staff(b.business_id))
    )
    or current_user_role() = 'super_admin'
  );
```

- [ ] **Step 2: Écrire le test**

`tests/cancellations.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { closePool } from './helpers/db.mjs';
import { serviceClient } from './helpers/supabaseClients.mjs';
import { createTestUser, deleteTestUser } from './helpers/fixtures.mjs';

async function setupBooking(admin, ownerId, clientId) {
  const { data: business } = await admin
    .from('businesses')
    .insert({ owner_id: ownerId, slug: `biz-${Date.now()}`, name: 'Biz', category: 'beauty' })
    .select()
    .single();
  const { data: service } = await admin
    .from('services')
    .insert({ business_id: business.id, name: 'Coupe', price_amount: 10000, duration_minutes: 30 })
    .select()
    .single();
  const start = new Date(Date.now() + 96 * 3600_000);
  const end = new Date(start.getTime() + 30 * 60_000);
  const { data: booking } = await admin
    .from('bookings')
    .insert({
      business_id: business.id,
      service_id: service.id,
      client_id: clientId,
      start_at: start.toISOString(),
      end_at: end.toISOString(),
      total_amount: 10000,
      deposit_amount: 3000,
    })
    .select()
    .single();
  return booking;
}

test('a client can cancel their own booking and the record is scoped to it', async () => {
  const owner = await createTestUser({ role: 'business_owner' });
  const client = await createTestUser();
  try {
    const admin = serviceClient();
    const booking = await setupBooking(admin, owner.userId, client.userId);

    const cancel = await client.client
      .from('cancellations')
      .insert({
        booking_id: booking.id,
        cancelled_by: 'client',
        hours_before_appointment: 48,
        deposit_outcome: 'refunded',
      })
      .select()
      .single();
    assert.equal(cancel.error, null);
    assert.equal(cancel.data.booking_id, booking.id);
  } finally {
    await deleteTestUser(owner.userId);
    await deleteTestUser(client.userId);
  }
});

test('a stranger cannot cancel someone else\'s booking', async () => {
  const owner = await createTestUser({ role: 'business_owner' });
  const client = await createTestUser();
  const stranger = await createTestUser();
  try {
    const admin = serviceClient();
    const booking = await setupBooking(admin, owner.userId, client.userId);

    const forbidden = await stranger.client
      .from('cancellations')
      .insert({
        booking_id: booking.id,
        cancelled_by: 'client',
        hours_before_appointment: 48,
        deposit_outcome: 'refunded',
      });
    assert.notEqual(forbidden.error, null);
  } finally {
    await deleteTestUser(owner.userId);
    await deleteTestUser(client.userId);
    await deleteTestUser(stranger.userId);
  }
});

test.after(async () => {
  await closePool();
});
```

- [ ] **Step 3: Vérifier l'échec pré-migration, pousser, revérifier**

```bash
npm test
npx supabase db push --linked
npm test
```

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations tests/cancellations.test.mjs
git commit -m "feat(db): add cancellations table with booking-scoped RLS"
```

---

## Definition of Done

- [ ] `npx supabase migration list --linked` montre les 11 migrations (Tasks 3-13) appliquées côté distant sans divergence.
- [ ] `npm test` passe intégralement en une seule exécution (toutes les suites de tests, Tasks 2-13).
- [ ] Les 10 tables de la section 6 du spec existent avec RLS activé (`select relname from pg_tables where schemaname = 'public'` recoupé avec `select relname from pg_class where relrowsecurity`).
- [ ] Aucun secret n'apparaît dans l'historique git (`git log -p -- .env` ne doit renvoyer aucun résultat).
