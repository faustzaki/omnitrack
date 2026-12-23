-- Hanya untuk proyek Supabase yang dibuat dengan versi paling awal (id bertipe uuid).
-- Jalankan sekali SEBELUM schema.sql. Tabel lama tidak dihapus, hanya dipindah ke skema "lama".
create schema if not exists lama;
alter table if exists public.transactions set schema lama;
alter table if exists public.grab_logs set schema lama;
alter table if exists public.settings set schema lama;

-- Pemicu pendaftaran dulu juga mengisi settings lama; tanpa ini, mendaftar akun akan gagal.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''), coalesce(new.raw_user_meta_data ->> 'avatar_url', ''));
  return new;
end;
$$;
