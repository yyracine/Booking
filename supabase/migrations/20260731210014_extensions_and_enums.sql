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
