-- =====================================================================================
-- ParkBnB — Supabase schema (Postgres). Run the whole file once in:
--   Supabase Dashboard → SQL Editor → New query → paste → Run
-- Safe to re-run (idempotent).
-- =====================================================================================
create extension if not exists btree_gist;

-- ---------- helpers ----------
create or replace function public.today_ist() returns date
language sql stable as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

-- ---------- profiles (one per auth user) ----------
create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  role       text not null default 'customer' check (role in ('customer','owner','admin')),
  name       text not null default '' check (char_length(name) <= 80),
  phone      text check (phone is null or phone ~ '^[0-9]{10}$'),
  created_at timestamptz not null default now()
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
$$;

-- Creates the profile when someone signs up. Only 'customer' and 'owner' can be self-selected;
-- admins are promoted manually (see README).
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.profiles (id, role, name, phone)
  values (
    new.id,
    case when m->>'role' = 'owner' then 'owner' else 'customer' end,
    left(coalesce(m->>'name', ''), 80),
    case when m->>'phone' ~ '^[0-9]{10}$' then m->>'phone' else null end
  );
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- listings ----------
-- rates = {"b":{"h":49,"d":99,"m":1999},"c":{"h":73,"d":148,"m":2998}}  (car <= bike + 50%)
create or replace function public.valid_rates(r jsonb) returns boolean
language plpgsql immutable as $$
declare k text; v numeric; b numeric; c numeric; has boolean := false;
begin
  if r is null or jsonb_typeof(r) <> 'object' then return false; end if;
  foreach k in array array['h','d','m'] loop
    b := (r->'b'->>k)::numeric; c := (r->'c'->>k)::numeric;
    if b is not null then has := true; if b <= 0 or b > 100000 then return false; end if; end if;
    if c is not null then has := true; if c <= 0 or c > 150000 then return false; end if; end if;
    if b is not null and c is not null and c > round(b * 1.5) then return false; end if;
  end loop;
  return has;
exception when others then return false;
end $$;

create table if not exists public.listings (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name        text not null check (char_length(name) between 2 and 120),
  area        text not null check (char_length(area) between 2 and 80),
  address     text not null default '' check (char_length(address) <= 300),
  lat         double precision check (lat between -90 and 90),
  lng         double precision check (lng between -180 and 180),
  rates       jsonb not null check (public.valid_rates(rates)),
  entry_time  text not null default '24×7' check (char_length(entry_time) <= 60),
  gate_rules  text not null default '' check (char_length(gate_rules) <= 300),
  cctv        boolean not null default false,
  security    text not null default 'none' check (char_length(security) <= 40),
  photo_path  text,
  video_path  text,
  noc_path    text,
  noc_status  text not null default 'none' check (noc_status in ('none','pending','verified','rejected')),
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);
create index if not exists listings_owner on public.listings(owner_id);
create index if not exists listings_area on public.listings(area);

create table if not exists public.slots (
  id           bigint generated always as identity primary key,
  listing_id   uuid not null references public.listings(id) on delete cascade,
  idx          int  not null check (idx between 0 and 39),
  vehicle_type text not null check (vehicle_type in ('car','bike')),
  photo_path   text,
  unique (listing_id, idx)
);

-- ---------- bookings ----------
create table if not exists public.bookings (
  id             uuid primary key default gen_random_uuid(),
  code           text not null unique,
  listing_id     uuid not null references public.listings(id) on delete cascade,
  slot_idx       int  not null,
  vehicle_type   text not null,
  customer_id    uuid not null references public.profiles(id) on delete cascade,
  customer_name  text not null default '',
  customer_phone text,
  listing_name   text not null,
  listing_area   text not null,
  vehicle_no     text not null,
  plan           text not null check (plan in ('h','d','m')),
  qty            int  not null check (qty between 1 and 60),
  start_date     date not null,
  end_date       date not null,
  amount         numeric(10,2) not null check (amount > 0),
  fee            numeric(10,2) not null default 10,
  status         text not null default 'active' check (status in ('active','cancelled')),
  created_at     timestamptz not null default now(),
  foreign key (listing_id, slot_idx) references public.slots(listing_id, idx) on delete cascade
);
create index if not exists bookings_customer on public.bookings(customer_id);
create index if not exists bookings_listing on public.bookings(listing_id);

-- Public availability table (no personal data). The exclusion constraint makes double booking
-- physically impossible, even under concurrent requests.
create table if not exists public.slot_busy (
  booking_id uuid primary key references public.bookings(id) on delete cascade,
  listing_id uuid not null,
  slot_idx   int  not null,
  start_date date not null,
  end_date   date not null,
  exclude using gist (listing_id with =, slot_idx with =, daterange(start_date, end_date, '[]') with &&)
);

-- ---------- RPC: book a slot (price is computed on the server, never trusted from the browser) ----------
create or replace function public.book_slot(
  p_listing uuid, p_slot_idx int, p_start date, p_plan text, p_qty int, p_vehicle text
) returns public.bookings
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid(); prof public.profiles; l public.listings; s public.slots;
  rate numeric; amt numeric; endd date; b public.bookings; veh text;
  today date := public.today_ist(); fee constant numeric := 10;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select * into prof from public.profiles where id = uid;
  if not found or prof.role <> 'customer' then raise exception 'customers_only'; end if;
  select * into l from public.listings where id = p_listing and active;
  if not found then raise exception 'listing_not_found'; end if;
  if l.noc_status <> 'verified' then raise exception 'listing_not_verified'; end if;
  select * into s from public.slots where listing_id = p_listing and idx = p_slot_idx;
  if not found then raise exception 'slot_not_found'; end if;
  if p_plan not in ('h','d','m') then raise exception 'bad_plan'; end if;
  if p_qty is null or p_qty < 1 or p_qty > (case p_plan when 'h' then 24 when 'd' then 31 else 12 end) then raise exception 'bad_quantity'; end if;
  if p_start is null or p_start < today or p_start > today + 90 then raise exception 'bad_date'; end if;
  veh := upper(regexp_replace(coalesce(p_vehicle,''), '[\s-]', '', 'g'));
  if veh !~ '^[A-Z0-9]{6,12}$' then raise exception 'bad_vehicle'; end if;
  rate := (l.rates -> (case s.vehicle_type when 'car' then 'c' else 'b' end) ->> p_plan)::numeric;
  if rate is null or rate <= 0 then raise exception 'rate_missing'; end if;
  amt := rate * p_qty;
  endd := case p_plan when 'h' then p_start
                      when 'd' then p_start + (p_qty - 1)
                      else (p_start + make_interval(months => p_qty))::date - 1 end;
  insert into public.bookings (code, listing_id, slot_idx, vehicle_type, customer_id, customer_name, customer_phone,
                               listing_name, listing_area, vehicle_no, plan, qty, start_date, end_date, amount, fee)
  values ('PB' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)), p_listing, p_slot_idx, s.vehicle_type,
          uid, prof.name, prof.phone, l.name, l.area, veh, p_plan, p_qty, p_start, endd, amt, fee)
  returning * into b;
  begin
    insert into public.slot_busy (booking_id, listing_id, slot_idx, start_date, end_date)
    values (b.id, p_listing, p_slot_idx, p_start, endd);
  exception when exclusion_violation then raise exception 'slot_taken';
  end;
  return b;
end $$;

create or replace function public.cancel_booking(p_booking uuid) returns public.bookings
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); b public.bookings; l public.listings;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select * into b from public.bookings where id = p_booking;
  if not found then raise exception 'booking_not_found'; end if;
  select * into l from public.listings where id = b.listing_id;
  if not (public.is_admin() or l.owner_id = uid or (b.customer_id = uid and b.start_date >= public.today_ist())) then
    raise exception 'not_allowed';
  end if;
  update public.bookings set status = 'cancelled' where id = p_booking returning * into b;
  delete from public.slot_busy where booking_id = p_booking;
  return b;
end $$;

-- Owner uploads an NOC document -> goes to the admin review queue.
create or replace function public.submit_noc(p_listing uuid, p_path text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.listings where id = p_listing and owner_id = auth.uid()) then raise exception 'not_allowed'; end if;
  if p_path is null or split_part(p_path, '/', 1) <> auth.uid()::text then raise exception 'bad_path'; end if;
  update public.listings set noc_path = p_path, noc_status = 'pending' where id = p_listing;
end $$;

create or replace function public.admin_set_noc(p_listing uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not_allowed'; end if;
  if p_status not in ('verified','rejected','none') then raise exception 'bad_status'; end if;
  update public.listings set noc_status = p_status where id = p_listing;
end $$;

-- ---------- privileges (column-level, so users can never self-verify a listing or change a role) ----------
revoke all on public.profiles, public.listings, public.slots, public.bookings, public.slot_busy from anon, authenticated;
grant select on public.listings, public.slots, public.slot_busy to anon, authenticated;
grant select on public.profiles, public.bookings to authenticated;
grant update (name, phone) on public.profiles to authenticated;
grant insert (id, name, area, address, lat, lng, rates, entry_time, gate_rules, cctv, security) on public.listings to authenticated;
grant update (name, area, address, lat, lng, rates, entry_time, gate_rules, cctv, security, photo_path, video_path, active) on public.listings to authenticated;
grant delete on public.listings to authenticated;
grant insert (listing_id, idx, vehicle_type) on public.slots to authenticated;
grant update (photo_path) on public.slots to authenticated;
revoke all on function public.book_slot, public.cancel_booking, public.submit_noc, public.admin_set_noc from public, anon;
grant execute on function public.book_slot, public.cancel_booking, public.submit_noc, public.admin_set_noc to authenticated;
grant execute on function public.is_admin, public.today_ist to anon, authenticated;

-- ---------- row level security ----------
alter table public.profiles  enable row level security;
alter table public.listings  enable row level security;
alter table public.slots     enable row level security;
alter table public.bookings  enable row level security;
alter table public.slot_busy enable row level security;

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated using (id = auth.uid() or public.is_admin());
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists listings_select on public.listings;
create policy listings_select on public.listings for select to anon, authenticated
  using ((noc_status = 'verified' and active) or owner_id = auth.uid() or public.is_admin());
drop policy if exists listings_insert on public.listings;
create policy listings_insert on public.listings for insert to authenticated
  with check (owner_id = auth.uid() and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'owner'));
drop policy if exists listings_update on public.listings;
create policy listings_update on public.listings for update to authenticated
  using (owner_id = auth.uid() or public.is_admin()) with check (owner_id = auth.uid() or public.is_admin());
drop policy if exists listings_delete on public.listings;
create policy listings_delete on public.listings for delete to authenticated using (owner_id = auth.uid() or public.is_admin());

drop policy if exists slots_select on public.slots;
create policy slots_select on public.slots for select to anon, authenticated
  using (exists (select 1 from public.listings l where l.id = slots.listing_id));
drop policy if exists slots_insert on public.slots;
create policy slots_insert on public.slots for insert to authenticated
  with check (exists (select 1 from public.listings l where l.id = slots.listing_id and l.owner_id = auth.uid()));
drop policy if exists slots_update on public.slots;
create policy slots_update on public.slots for update to authenticated
  using (exists (select 1 from public.listings l where l.id = slots.listing_id and l.owner_id = auth.uid()))
  with check (exists (select 1 from public.listings l where l.id = slots.listing_id and l.owner_id = auth.uid()));

drop policy if exists bookings_select on public.bookings;
create policy bookings_select on public.bookings for select to authenticated
  using (customer_id = auth.uid()
         or exists (select 1 from public.listings l where l.id = bookings.listing_id and l.owner_id = auth.uid())
         or public.is_admin());

drop policy if exists slot_busy_select on public.slot_busy;
create policy slot_busy_select on public.slot_busy for select to anon, authenticated using (true);

-- ---------- realtime ----------
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.slot_busy; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.bookings;  exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.listings;  exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.slots;     exception when duplicate_object then null; end;
  end if;
end $$;

-- ---------- storage ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('listing-media', 'listing-media', true, 52428800, array['image/jpeg','image/png','image/webp','video/mp4','video/webm','video/quicktime']),
  ('noc-docs',      'noc-docs',      false, 8388608, array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "media write own"  on storage.objects;
drop policy if exists "media update own" on storage.objects;
drop policy if exists "media delete own" on storage.objects;
create policy "media write own"  on storage.objects for insert to authenticated
  with check (bucket_id = 'listing-media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "media update own" on storage.objects for update to authenticated
  using (bucket_id = 'listing-media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "media delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'listing-media' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "noc write own"  on storage.objects;
drop policy if exists "noc update own" on storage.objects;
drop policy if exists "noc read"       on storage.objects;
create policy "noc write own"  on storage.objects for insert to authenticated
  with check (bucket_id = 'noc-docs' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "noc update own" on storage.objects for update to authenticated
  using (bucket_id = 'noc-docs' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "noc read"       on storage.objects for select to authenticated
  using (bucket_id = 'noc-docs' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
