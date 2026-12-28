-- Skema lengkap OmniTrack untuk proyek Supabase baru.
-- Jalankan sekali di SQL Editor. Aman dijalankan ulang, dan perlu diulang kalau dulu memakai SQL sebelum versi 1.7.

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
alter table wallets add column if not exists invest int;
alter table recurring add column if not exists days text;
alter table recurring add column if not exists to_wallet_id text;
alter table recurring add column if not exists fee numeric;
alter table recurring add column if not exists auto int;
create table if not exists wishlist (
  id text primary key, user_id text not null, title text not null, url text,
  price numeric not null default 0, old_price numeric, image text, note text,
  checked_at text, bought int not null default 0, created_at timestamptz default now()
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

-- Tiap akun hanya bisa membaca dan mengubah barisnya sendiri (user_id = id akun yang masuk).
-- Tanpa masuk, tidak ada satu baris pun yang terlihat meskipun orang memegang alamat dan kuncinya.
do $$
declare t text;
begin
  foreach t in array array['transactions', 'wallets', 'transfers', 'budgets', 'recurring',
                           'saving_goals', 'saving_records', 'grab_logs', 'tasks', 'settings', 'wishlist'] loop
    -- Kunci utama per akun, supaya dua akun di satu proyek tidak saling menabrak.
    execute format('alter table %I drop constraint if exists %I', t, t || '_pkey');
    execute format('alter table %I add constraint %I primary key (user_id, id)', t, t || '_pkey');
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists omnitrack_pribadi on %I', t);
    execute format('drop policy if exists omnitrack_milik_sendiri on %I', t);
    execute format('create policy omnitrack_milik_sendiri on %I for all to authenticated
                    using ((select auth.uid())::text = user_id) with check ((select auth.uid())::text = user_id)', t);
    execute format('revoke all on %I from anon', t);
    -- Hanya supaya tombol "Cek database" bisa memastikan tabelnya ada; hasilnya selalu kosong.
    execute format('grant select on %I to anon', t);
    execute format('grant select, insert, update, delete on %I to authenticated', t);
  end loop;
end $$;

-- Supaya API langsung mengenali tabel baru.
notify pgrst, 'reload schema';
