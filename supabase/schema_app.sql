-- ============================================================================
-- Al Haseeb Electric Store - app-owned Supabase schema
--
-- Run this once in the SAME Supabase project as supabase/schema.sql (SQL
-- Editor -> New query -> paste -> Run). It is separate on purpose.
--
-- WHY THIS FILE EXISTS
-- Previously the store app stored its *entire* state (every user's password
-- hash, every sale, every customer's balance, every order) as a single
-- JSONB blob inside a row of public.synced_records, under a fake
-- table_name of '__al_haseeb_app_state__'. That table's RLS policies
-- (see schema.sql) intentionally grant the ANON key full read/write access,
-- because sync_agent2's whole design assumes "ANON key = shipped publicly
-- inside the app". That means the store's own password hashes and sales
-- data were sitting in a table that was readable by anyone who extracted
-- the anon key from the published Flutter app. That is the bug this file
-- fixes.
--
-- public.synced_records remains exactly as-is and is still used, but ONLY
-- for what it was designed for: the generic Access-table mirror that
-- sync_agent2 pushes/pulls (Pro, Stock, Customer, etc). The store app's own
-- data now lives in the tables below instead, which have NO anon/
-- authenticated policies at all - only the server's SERVICE ROLE key
-- (used exclusively by server.ts, never shipped to any client) can read or
-- write them, because the service role bypasses RLS entirely.
-- ============================================================================

-- Single-row store settings (shop name, address, currency, etc).
create table if not exists public.app_store_config (
    id         int         primary key default 1,
    data       jsonb       not null default '{}'::jsonb,
    updated_at timestamptz not null default now(),
    constraint app_store_config_singleton check (id = 1)
);

-- One row per entity below, keyed by the same string id the app already
-- generates (e.g. "user-...", "prod-...", "sale-..."). Fields stay as JSONB
-- rather than being split into typed columns for every one of the many
-- optional fields each entity has - this keeps the migration focused and
-- low-risk. Splitting further into typed columns (and, for orders/sales,
-- normalized line-item tables) is a reasonable follow-up once this is
-- running, not something this pass needs to do.
create table if not exists public.app_users (
    id         text        primary key,
    data       jsonb       not null default '{}'::jsonb,
    updated_at timestamptz not null default now()
);

create table if not exists public.app_products (
    id         text        primary key,
    data       jsonb       not null default '{}'::jsonb,
    updated_at timestamptz not null default now()
);

create table if not exists public.app_sales (
    id         text        primary key,
    data       jsonb       not null default '{}'::jsonb,
    updated_at timestamptz not null default now()
);

create table if not exists public.app_customers (
    id         text        primary key,
    data       jsonb       not null default '{}'::jsonb,
    updated_at timestamptz not null default now()
);

create table if not exists public.app_suppliers (
    id         text        primary key,
    data       jsonb       not null default '{}'::jsonb,
    updated_at timestamptz not null default now()
);

create table if not exists public.app_purchases (
    id         text        primary key,
    data       jsonb       not null default '{}'::jsonb,
    updated_at timestamptz not null default now()
);

create table if not exists public.app_orders (
    id         text        primary key,
    data       jsonb       not null default '{}'::jsonb,
    updated_at timestamptz not null default now()
);

create table if not exists public.app_sync_logs (
    id         text        primary key,
    data       jsonb       not null default '{}'::jsonb,
    updated_at timestamptz not null default now()
);

-- Revoked/issued session ids, so logout and "revoke all other sessions"
-- survive across the server's serverless instances (sessions themselves are
-- stateless signed tokens; this table only needs to answer "has this one
-- been revoked?").
create table if not exists public.app_sessions (
    id         text        primary key, -- sessionId
    data       jsonb       not null default '{}'::jsonb, -- { userId, expiresAt, revoked }
    updated_at timestamptz not null default now()
);

create index if not exists idx_app_sales_updated_at on public.app_sales (updated_at desc);
create index if not exists idx_app_orders_updated_at on public.app_orders (updated_at desc);
create index if not exists idx_app_sync_logs_updated_at on public.app_sync_logs (updated_at desc);
create index if not exists idx_app_sessions_user on public.app_sessions ((data->>'userId'));

-- updated_at is always set server-side, same approach as schema.sql.
create or replace function public.set_app_table_updated_at()
returns trigger
language plpgsql
as $$
begin
    new.updated_at := now();
    return new;
end;
$$;

do $$
declare
    t text;
begin
    for t in select unnest(array[
        'app_store_config', 'app_users', 'app_products', 'app_sales',
        'app_customers', 'app_suppliers', 'app_purchases', 'app_orders',
        'app_sync_logs', 'app_sessions'
    ])
    loop
        execute format(
            'drop trigger if exists trg_%1$s_updated_at on public.%1$s;
             create trigger trg_%1$s_updated_at
                 before insert or update on public.%1$s
                 for each row execute function public.set_app_table_updated_at();',
            t
        );
    end loop;
end $$;

-- Row Level Security: enabled on every table below with NO policies added.
-- That means the anon key and any authenticated-user key get zero access
-- (default deny) - only the service_role key (used solely by server.ts,
-- on the server, never sent to a browser or bundled into the Flutter app)
-- can read or write these tables, because service_role bypasses RLS.
-- Do not add "anon can read/write" policies here the way schema.sql does
-- for synced_records - that permissive pattern is correct for the Access
-- mirror table but would reintroduce the exact leak this file fixes.
alter table public.app_store_config enable row level security;
alter table public.app_users        enable row level security;
alter table public.app_products     enable row level security;
alter table public.app_sales        enable row level security;
alter table public.app_customers    enable row level security;
alter table public.app_suppliers    enable row level security;
alter table public.app_purchases    enable row level security;
alter table public.app_orders       enable row level security;
alter table public.app_sync_logs    enable row level security;
alter table public.app_sessions     enable row level security;
