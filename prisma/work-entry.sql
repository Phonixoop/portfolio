-- Work log table for Supabase (Postgres).
-- Run in the Supabase dashboard → SQL Editor. The Prisma model in
-- prisma/schema.prisma is the source of truth; this file mirrors it so a
-- hand-built database agrees with it. `npm run db:push` applies the same
-- change to Supabase directly, which is the usual path.

create table if not exists "WorkEntry" (
  "id"        text primary key,
  "date"      timestamptz not null unique,
  "startMin"  integer not null,
  -- Null while the day is still open: entrance logged, exit not yet.
  "endMin"    integer,
  "brief"     text not null default '',
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);

-- Existing tables were created with a required exit. Dropping the constraint
-- is what lets a day be clocked in before it is clocked out; it is a no-op on
-- a column that is already nullable.
alter table "WorkEntry" alter column "endMin" drop not null;

-- Newest-first reads are the only query the page runs.
create index if not exists "WorkEntry_date_idx" on "WorkEntry" ("date" desc);

-- Keep "updatedAt" honest without relying on the app.
create or replace function "set_updated_at"()
returns trigger as $$
begin
  new."updatedAt" = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists "WorkEntry_set_updated_at" on "WorkEntry";
create trigger "WorkEntry_set_updated_at"
  before update on "WorkEntry"
  for each row execute function "set_updated_at"();

-- This page has no auth gate, so the table is reachable with the anon key if
-- you ever switch the page to the Supabase client. Tighten these to your
-- auth'd user before making the table public.
alter table "WorkEntry" enable row level security;

drop policy if exists "WorkEntry anon read" on "WorkEntry";
create policy "WorkEntry anon read"
  on "WorkEntry" for select
  using (true);

drop policy if exists "WorkEntry anon write" on "WorkEntry";
create policy "WorkEntry anon write"
  on "WorkEntry" for all
  using (true)
  with check (true);
