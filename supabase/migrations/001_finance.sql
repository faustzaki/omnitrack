-- Jalankan sekali di Supabase (SQL Editor) sebelum memakai versi redesign.
-- Tanpa ini data tetap aman di HP, hanya belum tersinkron ke cloud.
alter table transactions add column if not exists wallet_id text;

create table if not exists wallets (
  id text primary key, user_id text not null, name text not null,
  initial_balance numeric not null default 0, created_at timestamptz default now()
);
create table if not exists transfers (
  id text primary key, user_id text not null, from_wallet_id text not null,
  to_wallet_id text not null, amount numeric not null, date date not null,
  created_at timestamptz default now()
);
create table if not exists budgets (
  id text primary key, user_id text not null, category text not null,
  amount numeric not null, created_at timestamptz default now()
);
create table if not exists recurring (
  id text primary key, user_id text not null, type text not null, amount numeric not null,
  category text not null, note text, wallet_id text, frequency text not null,
  next_date date not null, anchor_day int not null, created_at timestamptz default now()
);
-- Atur Row Level Security tabel-tabel ini sama seperti tabel transactions milikmu.
