# Schéma de base de données Supabase — BookingCi

Date : 2026-07-31
Statut : Approuvé (voir section Historique)

## 1. Contexte & objectif

BookingCi est une plateforme SaaS de prise de rendez-vous avec acompte Mobile Money obligatoire, pour les professionnels de la beauté/santé/service en Côte d'Ivoire (voir `CC_Booking.md` et `Prompt_Booking.md` à la racine du repo).

Ce document spécifie le schéma PostgreSQL/Supabase qui sert de fondation aux trois espaces de l'application (Client, Professionnel, Super Admin). C'est la première étape technique du projet ("Étape 1" de `Prompt_Booking.md`), étendue par rapport à la liste initiale pour couvrir la gestion d'équipe (staff), décidée nécessaire dès ce premier passage (voir section 3).

## 2. Portée

**Inclus dans ce schéma :**
- Identité & rôles (`profiles`)
- Catalogue business (`businesses`, `services`, `staff`, `service_staff`)
- Disponibilité (`business_hours`, `staff_time_off`)
- Réservations (`bookings`)
- Paiements & annulations (`payments`, `cancellations`)
- Row Level Security de base sur toutes les tables ci-dessus

**Explicitement hors scope (à traiter dans un futur spec) :**
- Abonnements SaaS / facturation plateforme (section "Gestion des Abonnements" du Super Admin)
- Notifications & rappels (WhatsApp/SMS) — ce spec ne couvre pas de table `notifications`, seulement les données nécessaires pour déclencher les rappels (`bookings.start_at`)
- Système de "bon d'avoir" (voucher) au-delà d'un simple statut — pas de table de gestion de crédits réutilisables
- Table d'inventaire de créneaux (rejetée, voir section 3)

## 3. Décisions de conception

Ces décisions ont été validées en brainstorming avant rédaction de ce spec :

| Décision | Choix retenu | Alternative écartée |
|---|---|---|
| Gestion d'équipe | Incluse dès ce schéma (`staff`, `service_staff`) | Reportée à plus tard |
| Modèle de rôles | Un rôle unique par profil (`profiles.role` enum) | Table de liaison `business_members` multi-rôles |
| Disponibilité | Horaires récurrents + calcul à la volée | Table d'inventaire de créneaux pré-générés |
| Granularité des paiements | Plusieurs paiements par booking (`payments` 1-N) | Un seul paiement (acompte) par booking |
| Portée RLS | Policies de base incluses dans ce schéma | RLS différée à un spec séparé |
| Identité client | Compte léger auto-créé par téléphone (OTP), toujours un `profiles` | Réservation invité sans compte |

## 4. Extensions PostgreSQL requises

- `pgcrypto` — pour `gen_random_uuid()`
- `btree_gist` — pour la contrainte d'exclusion anti-double-réservation sur `bookings`

## 5. Types énumérés

```sql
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

## 6. Tables

### 6.1 `profiles`

Étend `auth.users` (id partagé, 1:1). Représente indifféremment un client, un propriétaire de business, un membre d'équipe avec accès de connexion, ou un super admin.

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
```

- `phone` est l'identifiant fonctionnel utilisé pour l'auth OTP et pour retrouver/creer un profil client lors d'une réservation.
- Un client réservant pour la première fois déclenche la création d'un `profiles` (role `client`) lié à son numéro, sans formulaire d'inscription visible côté UI.

### 6.2 `businesses`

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
```

- `slug` alimente la route publique `/booking/[businessSlug]`.
- `status = 'pending'` par défaut : un business n'apparaît pas publiquement tant que le Super Admin ne l'a pas activé.

### 6.3 `services`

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
```

- `deposit_percentage` nul → hérite de `businesses.default_deposit_percentage` (résolu côté application/RPC, pas de valeur dupliquée en base).

### 6.4 `staff`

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
```

- `profile_id` nullable : un employé peut exister dans le planning sans avoir de compte de connexion (le pro le crée manuellement).

### 6.5 `service_staff`

```sql
create table service_staff (
  service_id uuid not null references services(id) on delete cascade,
  staff_id uuid not null references staff(id) on delete cascade,
  primary key (service_id, staff_id)
);
```

### 6.6 `business_hours`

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
```

- Plusieurs lignes possibles pour un même `day_of_week` (ex: 09:00-12:00 et 14:00-19:00) pour représenter une pause déjeuner.

### 6.7 `staff_time_off`

```sql
create table staff_time_off (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references staff(id) on delete cascade,
  start_at timestamptz not null,
  end_at timestamptz not null check (end_at > start_at),
  reason text
);

create index staff_time_off_staff_id_idx on staff_time_off(staff_id);
```

### 6.8 `bookings`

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
```

**Limite connue :** la contrainte d'exclusion ne protège que les réservations avec `staff_id` renseigné. Si un client réserve sans choisir d'intervenant précis, la vérification de non-chevauchement (capacité du business) doit être faite côté application/RPC au moment de l'insertion. Documenté ici pour ne pas être perdu de vue lors de l'implémentation.

### 6.9 `payments`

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
```

### 6.10 `cancellations`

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
```

- `deposit_outcome` implémente directement les 3 règles métier du cahier des charges :
  - annulation client > `businesses.cancellation_policy_hours` → `refunded` (ou `voucher`)
  - annulation client ≤ policy ou no-show → `forfeited`
  - annulation par le pro → `refunded` (intégral, géré côté application)

## 7. Row Level Security (aperçu par table)

RLS activé sur toutes les tables (`alter table ... enable row level security`). Policies principales :

| Table | Lecture publique | Client | Business (owner/staff) | Super admin |
|---|---|---|---|---|
| `profiles` | non | lit/modifie sa propre ligne | non | tout |
| `businesses` | oui, si `status = 'active'` | non | owner : CRUD sur son business | tout |
| `services` | oui, si business actif et `is_active` | non | owner : CRUD sur ses services | tout |
| `staff` | oui (champs limités, pour le sélecteur d'intervenant) | non | owner : CRUD sur son staff | tout |
| `service_staff` | oui (dérivé) | non | owner : CRUD | tout |
| `business_hours` | oui | non | owner : CRUD | tout |
| `staff_time_off` | non | non | owner/staff concerné : CRUD | tout |
| `bookings` | non | lit/crée les siennes (`client_id = auth.uid()`) | owner/staff : lit/modifie celles de son business | tout |
| `payments` | non | lit celles liées à ses bookings | owner : lit celles de son business | tout ; écritures réservées au `service_role` (webhook agrégateur) |
| `cancellations` | non | lit celles liées à ses bookings | owner : lit/crée celles de son business | tout |

Le détail exact des policies SQL (`create policy ...`) sera écrit lors du plan d'implémentation, table par table, avec tests d'intégration pour chacune.

## 8. Diagramme de relations (résumé)

```
profiles ─┬─< businesses (owner_id)
          ├─< staff (profile_id, optionnel)
          └─< bookings (client_id)

businesses ─┬─< services
            ├─< staff
            ├─< business_hours
            └─< bookings

services ─┬─< bookings
          └─< service_staff >─ staff

staff ─┬─< service_staff
       ├─< staff_time_off
       └─< bookings (staff_id, optionnel)

bookings ─┬─< payments
          └─< cancellations (1-1)

payments ─< cancellations (refund_payment_id, optionnel)
```

## 9. Historique

- 2026-07-31 : Design validé en brainstorming avec l'utilisateur ; rédaction du spec complet.
