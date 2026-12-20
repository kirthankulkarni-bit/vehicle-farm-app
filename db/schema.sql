-- PVF Vehicles: Supabase (Postgres) schema. Works on the free tier.
-- Run this whole file in Supabase: SQL Editor > New query > paste > Run.
-- Then run seed.sql the same way. Safe to run again.

create table if not exists locations (
  id text primary key,
  name text not null,
  short_name text,                  -- for narrow table cells, e.g. "Wheatland"
  kind text not null check (kind in ('farm','market','partner_farm','service','job_site','other')),
  address text,
  lat double precision,
  lng double precision,
  radius_m integer default 300,     -- geofence used to auto-name a GPS check-in
  market_day text,                  -- 'Sat' / 'Sun' for markets
  notes text
);

alter table locations add column if not exists short_name text;   -- for projects made before this column existed

create table if not exists vehicles (
  id text primary key,
  name text not null,
  type text,
  owner_group text not null default 'farm' check (owner_group in ('farm','shared-nephew')),
  roles text[] default '{}',        -- shuttle / market / construction
  capacity text check (capacity in ('small','medium','large','xlarge')),
  capacity_markets integer,         -- how many markets one load covers
  capacity_estimated boolean default false,
  walk_in boolean default false,
  has_trailer boolean default false,
  status text not null default 'ready'
    check (status in ('ready','in_use','needs_repair','dead_battery','out_of_service')),
  notes text
);

-- Every tap of "I moved this vehicle" adds one row. Latest row = current position.
create table if not exists check_ins (
  id bigint generated always as identity primary key,
  vehicle_id text not null references vehicles(id),
  created_by uuid default auth.uid() references auth.users(id),
  person_name text,
  lat double precision,
  lng double precision,
  accuracy_m double precision,
  location_id text references locations(id),   -- auto-matched geofence, if any
  heading_to text references locations(id),    -- where the driver says it's going
  cargo text[] default '{}',
  status text,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists check_ins_vehicle_time on check_ins(vehicle_id, created_at desc);

-- Plan board: where each vehicle should go over the next few days.
create table if not exists plans (
  id bigint generated always as identity primary key,
  vehicle_id text not null references vehicles(id),
  plan_date date not null,
  from_location text references locations(id),
  to_location text references locations(id),
  depart_time time,
  purpose text,
  created_by uuid default auth.uid() references auth.users(id),
  created_at timestamptz default now()
);
create index if not exists plans_date on plans(plan_date);

-- Latest check-in per vehicle.
create or replace view vehicle_current with (security_invoker = true) as
select v.*, c.lat, c.lng, c.location_id, c.heading_to, c.cargo,
       c.person_name as last_driver, c.created_at as last_seen
from vehicles v
left join lateral (
  select * from check_ins ci where ci.vehicle_id = v.id
  order by created_at desc limit 1
) c on true;

-- Row level security: only the signed-in farm login can read or write.
-- The farm uses ONE shared login, added in the Supabase dashboard. Public sign-up
-- must be turned off (Authentication > Sign In / Providers > Allow new users to sign up).
-- person_name on check_ins is the name each person types into the app.
alter table locations enable row level security;
alter table vehicles  enable row level security;
alter table check_ins enable row level security;
alter table plans     enable row level security;

drop policy if exists "team read locations" on locations;
drop policy if exists "team read vehicles" on vehicles;
drop policy if exists "team update vehicle status" on vehicles;
drop policy if exists "team fix place position" on locations;
drop policy if exists "team read check_ins" on check_ins;
drop policy if exists "team add check_ins" on check_ins;
drop policy if exists "team read plans" on plans;
drop policy if exists "team add plans" on plans;
drop policy if exists "team delete plans" on plans;

create policy "team read locations" on locations for select to authenticated using (true);
create policy "team read vehicles"  on vehicles  for select to authenticated using (true);
create policy "team fix place position" on locations for update to authenticated using (true) with check (true);
create policy "team update vehicle status" on vehicles for update to authenticated using (true) with check (true);
create policy "team read check_ins" on check_ins for select to authenticated using (true);
create policy "team add check_ins"  on check_ins for insert to authenticated with check (created_by = auth.uid());
create policy "team read plans"     on plans     for select to authenticated using (true);
create policy "team add plans"      on plans     for insert to authenticated with check (created_by = auth.uid());
create policy "team delete plans"   on plans     for delete to authenticated using (true);

-- Only the status column of vehicles may be changed from the app.
revoke update on vehicles from authenticated;
grant update (status) on vehicles to authenticated;
-- Only a place's position and circle size may be changed from the app ("Fix a place" on the map tab).
revoke update on locations from authenticated;
grant update (lat, lng, radius_m) on locations to authenticated;

-- Realtime: a check-in or plan change shows up on everyone's screen.
do $$
declare t text;
begin
  foreach t in array array['check_ins','vehicles','plans'] loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
