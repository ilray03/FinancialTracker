-- Schéma PostgreSQL pour Supabase (FinancialTracker)
-- Exécuter ce script dans : Supabase Dashboard > SQL Editor > New query

create extension if not exists "pgcrypto";

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  title text not null default '',
  amount numeric(12, 2) not null check (amount > 0),
  type text not null check (type in ('income', 'expense')),
  category text not null default 'Autre',
  merchant text,
  date timestamptz not null default now(),
  status text not null default 'completed' check (status in ('completed', 'pending')),
  source text not null default 'manual' check (source in ('manual', 'apple_pay')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Index pour accélérer le tri chronologique et le filtrage par statut
create index if not exists idx_transactions_date on public.transactions (date desc);
create index if not exists idx_transactions_status on public.transactions (status);

-- Mise à jour automatique de updated_at
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_transactions_updated_at on public.transactions;
create trigger trg_transactions_updated_at
  before update on public.transactions
  for each row
  execute function public.set_updated_at();

-- Sécurité : activer RLS sans accès anonyme public.
-- Le backend Next.js utilise SUPABASE_SERVICE_ROLE_KEY côté serveur uniquement.
alter table public.transactions enable row level security;
