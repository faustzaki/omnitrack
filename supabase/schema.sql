-- Skema lengkap OmniTrack untuk proyek Supabase baru.
-- Jalankan sekali di SQL Editor. Aman dijalankan ulang: tabel yang sudah ada tidak diubah.

create table if not exists transactions (
  id text primary key, user_id text not null, type text not null check (type in ('income', 'expense')),
  amount numeric not null default 0, category text not null, note text, date date not null,
  wallet_id text, created_at timestamptz default now()
);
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
create table if not exists saving_goals (
  id text primary key, user_id text not null, title text not null, target_amount numeric not null,
  source text not null, target_date text, frequency text, notes text, created_at timestamptz default now()
);
create table if not exists saving_records (
  id text primary key, user_id text not null, saving_goal_id text not null,
  amount numeric not null, date date not null, created_at timestamptz default now()
);
create table if not exists grab_logs (
  id text primary key, user_id text not null, date date not null, net_income numeric not null default 0,
  tips numeric default 0, fuel_cost numeric default 0, total_profit numeric default 0,
  note text, created_at timestamptz default now()
);
create table if not exists tasks (
  id text primary key, user_id text not null, title text not null, is_completed int default 0,
  expires_at text, notification_id text, created_at timestamptz default now()
);
create table if not exists settings (
  id text primary key, user_id text not null, daily_target numeric not null default 0,
  grab_target numeric not null default 0, haptic_enabled int default 1, created_at timestamptz default now()
);

-- OmniTrack tidak punya login, jadi siapa pun yang memegang alamat DAN kunci proyek ini bisa
-- membaca serta mengubah datanya. Pakai proyek khusus untuk dirimu sendiri dan jangan bagikan kuncinya.
do $$
declare t text;
begin
  foreach t in array array['transactions', 'wallets', 'transfers', 'budgets', 'recurring',
                           'saving_goals', 'saving_records', 'grab_logs', 'tasks', 'settings'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists omnitrack_pribadi on %I', t);
    execute format('create policy omnitrack_pribadi on %I for all to anon using (true) with check (true)', t);
    execute format('grant select, insert, update, delete on %I to anon', t);
  end loop;
end $$;

-- Supaya API langsung mengenali tabel baru.
notify pgrst, 'reload schema';
