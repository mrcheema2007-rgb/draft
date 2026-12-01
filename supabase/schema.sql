-- =====================================================================
-- Al Haseeb Electric Store — Supabase schema
-- Run once in: Supabase Dashboard → SQL Editor → New query → Run
-- Safe to re-run (idempotent).
--
-- Design: every collection is a table with (id, data jsonb). The API owns
-- the full record in `data`; STORED generated columns expose the important
-- fields so you can browse/filter/export them in the Supabase Table Editor.
-- Row Level Security is ON with NO policies: the public/anon key can read
-- nothing. Only the server (service_role key) can access the data.
-- =====================================================================

create table if not exists public.users (
  id text primary key,
  data jsonb not null,
  username text generated always as (data->>'username') stored,
  full_name text generated always as (data->>'fullName') stored,
  role text generated always as (data->>'role') stored,
  is_active boolean generated always as ((data->>'isActive')::boolean) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists users_username_uidx on public.users (lower(data->>'username'));

create table if not exists public.products (
  id text primary key,
  data jsonb not null,
  sku text generated always as (data->>'sku') stored,
  name text generated always as (data->>'name') stored,
  brand text generated always as (data->>'brand') stored,
  quantity numeric generated always as ((data->>'quantity')::numeric) stored,
  cost_price numeric generated always as ((data->>'costPrice')::numeric) stored,
  sale_price numeric generated always as ((data->>'salePrice')::numeric) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.customers (
  id text primary key,
  data jsonb not null,
  name text generated always as (data->>'name') stored,
  phone text generated always as (data->>'phone') stored,
  balance_due numeric generated always as ((data->>'balanceDue')::numeric) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.suppliers (
  id text primary key,
  data jsonb not null,
  name text generated always as (data->>'name') stored,
  phone text generated always as (data->>'phone') stored,
  balance_payable numeric generated always as ((data->>'balancePayable')::numeric) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.sales (
  id text primary key,
  data jsonb not null,
  invoice_number text generated always as (data->>'invoiceNumber') stored,
  customer_name text generated always as (data->>'customerName') stored,
  total_amount numeric generated always as ((data->>'totalAmount')::numeric) stored,
  balance_due numeric generated always as ((data->>'balanceDue')::numeric) stored,
  sale_date text generated always as (data->>'date') stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists sales_date_idx on public.sales ((data->>'date'));

create table if not exists public.purchases (
  id text primary key,
  data jsonb not null,
  bill_number text generated always as (data->>'billNumber') stored,
  supplier_name text generated always as (data->>'supplierName') stored,
  total_amount numeric generated always as ((data->>'totalAmount')::numeric) stored,
  purchase_date text generated always as (data->>'date') stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.orders (
  id text primary key,
  data jsonb not null,
  order_number text generated always as (data->>'orderNumber') stored,
  status text generated always as (data->>'status') stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.sync_logs (
  id text primary key,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Extra data imported from the Access database (ledgers, expenses, accounts)
create table if not exists public.customer_ledger (
  id text primary key, data jsonb not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists customer_ledger_cust_idx on public.customer_ledger ((data->>'customerId'));

create table if not exists public.supplier_ledger (
  id text primary key, data jsonb not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists supplier_ledger_sup_idx on public.supplier_ledger ((data->>'supplierId'));

create table if not exists public.expenses (
  id text primary key, data jsonb not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table if not exists public.accounts (
  id text primary key, data jsonb not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table if not exists public.stock_movements (
  id text primary key, data jsonb not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

-- Single-row store configuration
create table if not exists public.store_config (
  id text primary key default 'main',
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- Login sessions (persist across server restarts / multiple instances)
create table if not exists public.app_sessions (
  id text primary key,
  user_id text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists app_sessions_user_idx on public.app_sessions (user_id);
create index if not exists app_sessions_exp_idx on public.app_sessions (expires_at);

-- ---------------------------------------------------------------------
-- Security: lock every table. No policies => anon/authenticated roles
-- get nothing; service_role (server + sync agent) bypasses RLS.
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['users','products','customers','suppliers','sales','purchases','orders',
    'sync_logs','customer_ledger','supplier_ledger','expenses','accounts','stock_movements',
    'store_config','app_sessions']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- keep updated_at fresh
create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

do $$
declare t text;
begin
  foreach t in array array['users','products','customers','suppliers','sales','purchases','orders',
    'sync_logs','customer_ledger','supplier_ledger','expenses','accounts','stock_movements','store_config']
  loop
    execute format('drop trigger if exists trg_touch on public.%I', t);
    execute format('create trigger trg_touch before update on public.%I for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;
