-- =============================================================================
-- AutoSavdo — security layer
--   * helper functions (role checks)
--   * triggers (profiles bootstrap, guards, counters, search vectors)
--   * explicit table/column privileges for anon/authenticated
--   * Row Level Security policies
--   * storage buckets + policies
--   * realtime publication
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Helper functions
-- -----------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
--> statement-breakpoint

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.role in ('moderator', 'admin')
      and p.status = 'active'
  );
$$;
--> statement-breakpoint

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'admin'
      and p.status = 'active'
  );
$$;
--> statement-breakpoint

create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.status = 'active'
  );
$$;
--> statement-breakpoint

-- True when the statement runs as a regular end user (not a staff member and
-- not a privileged server connection such as postgres / service_role).
create or replace function public.is_end_user_request()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select auth.role()), '') in ('authenticated', 'anon')
     and not public.is_staff();
$$;
--> statement-breakpoint

revoke execute on function public.is_end_user_request() from public, anon;
--> statement-breakpoint

-- -----------------------------------------------------------------------------
-- Profiles bootstrap: every auth user gets a profile row
-- -----------------------------------------------------------------------------

create or replace function public.normalize_auth_phone(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when p is null or p = '' then null else '+' || ltrim(p, '+') end;
$$;
--> statement-breakpoint

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, phone, email, full_name)
  values (
    new.id,
    public.normalize_auth_phone(new.phone),
    nullif(new.email, ''),
    nullif(left(trim(new.raw_user_meta_data ->> 'full_name'), 80), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
--> statement-breakpoint

create or replace function public.handle_auth_user_updated()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.phone is distinct from old.phone or new.email is distinct from old.email then
    update public.profiles
       set phone = public.normalize_auth_phone(new.phone),
           email = nullif(new.email, ''),
           updated_at = now()
     where id = new.id;
  end if;
  return new;
end;
$$;
--> statement-breakpoint

drop trigger if exists on_auth_user_created on auth.users;
--> statement-breakpoint
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
--> statement-breakpoint

drop trigger if exists on_auth_user_updated on auth.users;
--> statement-breakpoint
create trigger on_auth_user_updated
  after update of phone, email on auth.users
  for each row execute function public.handle_auth_user_updated();
--> statement-breakpoint

-- -----------------------------------------------------------------------------
-- updated_at triggers
-- -----------------------------------------------------------------------------

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
--> statement-breakpoint
create trigger vehicles_updated_at before update on public.vehicles
  for each row execute function public.set_updated_at();
--> statement-breakpoint
create trigger dealerships_updated_at before update on public.dealerships
  for each row execute function public.set_updated_at();
--> statement-breakpoint
create trigger payments_updated_at before update on public.payments
  for each row execute function public.set_updated_at();
--> statement-breakpoint
create trigger promotion_plans_updated_at before update on public.promotion_plans
  for each row execute function public.set_updated_at();
--> statement-breakpoint

-- -----------------------------------------------------------------------------
-- Vehicles: search vector + brand/model consistency
-- -----------------------------------------------------------------------------

create or replace function public.vehicles_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_brand text;
  v_model text;
begin
  select b.name, m.name into v_brand, v_model
    from public.models m
    join public.brands b on b.id = m.brand_id
   where m.id = new.model_id and b.id = new.brand_id;

  if not found then
    raise exception 'Model % does not belong to brand %', new.model_id, new.brand_id
      using errcode = '23514';
  end if;

  if new.vin is not null then
    new.vin := upper(new.vin);
  end if;

  new.search_vector :=
       setweight(to_tsvector('simple', v_brand || ' ' || v_model), 'A')
    || setweight(to_tsvector('simple', coalesce(new.trim, '') || ' ' || new.year::text), 'B')
    || setweight(to_tsvector('simple', coalesce(new.city, '')), 'C')
    || setweight(to_tsvector('simple', coalesce(new.description, '')), 'D');

  return new;
end;
$$;
--> statement-breakpoint

create trigger vehicles_before_write
  before insert or update of brand_id, model_id, trim, year, city, description, vin on public.vehicles
  for each row execute function public.vehicles_before_write();
--> statement-breakpoint

-- -----------------------------------------------------------------------------
-- Vehicles: status workflow guard for end users
--   Users can never publish directly; moderation moves listings to 'active'.
-- -----------------------------------------------------------------------------

create or replace function public.vehicles_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_end_user_request() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.status not in ('draft', 'pending') then
      raise exception 'New listings must start as draft or pending' using errcode = '42501';
    end if;
    if new.owner_id is distinct from (select auth.uid()) then
      raise exception 'Owner mismatch' using errcode = '42501';
    end if;
    -- server-controlled columns can never be chosen by the client
    new.rejection_reason := null;
    new.cover_image_url := null;
    new.images_count := 0;
    new.views_count := 0;
    new.favorites_count := 0;
    new.phone_reveals_count := 0;
    new.featured_until := null;
    new.top_until := null;
    new.urgent_until := null;
    new.bumped_at := null;
    new.published_at := null;
    new.expires_at := null;
    new.sold_at := null;
    new.deleted_at := null;
    new.fingerprint := null;
    new.created_at := now();
    new.updated_at := now();
    new.submitted_at := case when new.status = 'pending' then now() else null end;
    return new;
  end if;

  -- UPDATE
  if new.owner_id is distinct from old.owner_id then
    raise exception 'Listing owner cannot be changed' using errcode = '42501';
  end if;

  if old.deleted_at is not null then
    raise exception 'Deleted listings cannot be modified' using errcode = '42501';
  end if;

  if new.status is distinct from old.status then
    if not (
         (old.status = 'draft'    and new.status in ('pending', 'archived'))
      or (old.status = 'pending'  and new.status in ('draft', 'archived'))
      or (old.status = 'rejected' and new.status in ('draft', 'pending', 'archived'))
      or (old.status = 'active'   and new.status in ('paused', 'sold', 'pending', 'archived'))
      or (old.status = 'paused'   and new.status in ('active', 'sold', 'pending', 'archived'))
      or (old.status = 'expired'  and new.status in ('pending', 'sold', 'archived'))
      or (old.status = 'sold'     and new.status in ('archived'))
    ) then
      raise exception 'Invalid status transition % -> %', old.status, new.status
        using errcode = '42501';
    end if;

    -- resuming a paused listing is only allowed while it is still within its
    -- approved publication window
    if old.status = 'paused' and new.status = 'active'
       and (old.published_at is null or old.expires_at is null or old.expires_at < now()) then
      raise exception 'Listing must be re-submitted for moderation' using errcode = '42501';
    end if;
  end if;

  -- material content changes on a live listing require re-moderation
  if old.status in ('active', 'paused') and new.status in ('active', 'paused') and (
       new.brand_id is distinct from old.brand_id
    or new.model_id is distinct from old.model_id
    or new.year is distinct from old.year
    or new.trim is distinct from old.trim
    or new.vin is distinct from old.vin
    or new.description is distinct from old.description
    or new.condition is distinct from old.condition
  ) then
    new.status := 'pending';
  end if;

  if new.status = 'pending' and old.status is distinct from 'pending' then
    new.submitted_at := now();
    new.rejection_reason := null;
  end if;

  if new.status = 'sold' and old.status is distinct from 'sold' then
    new.sold_at := now();
  end if;

  if new.status = 'archived' then
    new.deleted_at := coalesce(new.deleted_at, now());
  end if;

  return new;
end;
$$;
--> statement-breakpoint

create trigger vehicles_guard
  before insert or update on public.vehicles
  for each row execute function public.vehicles_guard();
--> statement-breakpoint

-- -----------------------------------------------------------------------------
-- Dealerships: material changes after verification require re-verification
-- -----------------------------------------------------------------------------

create or replace function public.dealerships_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_end_user_request() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.owner_id is distinct from (select auth.uid()) then
      raise exception 'Owner mismatch' using errcode = '42501';
    end if;
    new.status := 'pending';
    new.verified_at := null;
    new.status_reason := null;
    new.created_at := now();
    new.updated_at := now();
    return new;
  end if;

  if new.owner_id is distinct from old.owner_id then
    raise exception 'Dealership owner cannot be changed' using errcode = '42501';
  end if;

  if old.status = 'suspended' then
    raise exception 'Suspended dealerships cannot be modified' using errcode = '42501';
  end if;

  if old.status in ('verified', 'rejected') and (
       new.name is distinct from old.name
    or new.legal_name is distinct from old.legal_name
    or new.tin is distinct from old.tin
  ) then
    new.status := 'pending';
    new.verified_at := null;
    new.status_reason := null;
  end if;

  return new;
end;
$$;
--> statement-breakpoint

create trigger dealerships_guard
  before insert or update on public.dealerships
  for each row execute function public.dealerships_guard();
--> statement-breakpoint

-- -----------------------------------------------------------------------------
-- Daily statistics + counters
-- -----------------------------------------------------------------------------

create or replace function public.record_vehicle_event(p_vehicle_id uuid, p_kind text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_kind = 'view' then
    insert into public.vehicle_daily_stats (vehicle_id, day, views)
    values (p_vehicle_id, current_date, 1)
    on conflict (vehicle_id, day) do update set views = public.vehicle_daily_stats.views + 1;
    update public.vehicles set views_count = views_count + 1 where id = p_vehicle_id;
  elsif p_kind = 'phone_reveal' then
    insert into public.vehicle_daily_stats (vehicle_id, day, phone_reveals)
    values (p_vehicle_id, current_date, 1)
    on conflict (vehicle_id, day) do update set phone_reveals = public.vehicle_daily_stats.phone_reveals + 1;
    update public.vehicles set phone_reveals_count = phone_reveals_count + 1 where id = p_vehicle_id;
  elsif p_kind = 'message' then
    insert into public.vehicle_daily_stats (vehicle_id, day, messages)
    values (p_vehicle_id, current_date, 1)
    on conflict (vehicle_id, day) do update set messages = public.vehicle_daily_stats.messages + 1;
  elsif p_kind = 'favorite' then
    insert into public.vehicle_daily_stats (vehicle_id, day, favorites)
    values (p_vehicle_id, current_date, 1)
    on conflict (vehicle_id, day) do update set favorites = public.vehicle_daily_stats.favorites + 1;
  else
    raise exception 'Unknown vehicle event %', p_kind;
  end if;
end;
$$;
--> statement-breakpoint

-- only trusted server code may record events (prevents stat inflation)
revoke execute on function public.record_vehicle_event(uuid, text) from public, anon, authenticated;
--> statement-breakpoint

create or replace function public.favorites_counter()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.vehicles set favorites_count = favorites_count + 1 where id = new.vehicle_id;
    perform public.record_vehicle_event(new.vehicle_id, 'favorite');
    return new;
  else
    update public.vehicles set favorites_count = greatest(favorites_count - 1, 0) where id = old.vehicle_id;
    return old;
  end if;
end;
$$;
--> statement-breakpoint

create trigger favorites_counter
  after insert or delete on public.favorites
  for each row execute function public.favorites_counter();
--> statement-breakpoint

-- -----------------------------------------------------------------------------
-- Messaging
-- -----------------------------------------------------------------------------

create or replace function public.messages_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.conversations c
     set last_message_at = new.created_at,
         last_message_preview = left(new.body, 140),
         last_sender_id = new.sender_id,
         buyer_last_read_at = case when c.buyer_id = new.sender_id then new.created_at else c.buyer_last_read_at end,
         seller_last_read_at = case when c.seller_id = new.sender_id then new.created_at else c.seller_last_read_at end
   where c.id = new.conversation_id;
  return new;
end;
$$;
--> statement-breakpoint

create trigger messages_after_insert
  after insert on public.messages
  for each row execute function public.messages_after_insert();
--> statement-breakpoint

create or replace function public.mark_conversation_read(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;
  update public.conversations
     set buyer_last_read_at = case when buyer_id = v_uid then now() else buyer_last_read_at end,
         seller_last_read_at = case when seller_id = v_uid then now() else seller_last_read_at end
   where id = p_conversation_id
     and v_uid in (buyer_id, seller_id);
end;
$$;
--> statement-breakpoint

revoke execute on function public.mark_conversation_read(uuid) from public, anon;
--> statement-breakpoint
grant execute on function public.mark_conversation_read(uuid) to authenticated;
--> statement-breakpoint

create or replace function public.unread_message_count()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
    from public.messages m
    join public.conversations c on c.id = m.conversation_id
   where (select auth.uid()) in (c.buyer_id, c.seller_id)
     and m.sender_id <> (select auth.uid())
     and m.created_at > coalesce(
       case when c.buyer_id = (select auth.uid()) then c.buyer_last_read_at else c.seller_last_read_at end,
       '-infinity'::timestamptz
     );
$$;
--> statement-breakpoint

revoke execute on function public.unread_message_count() from public, anon;
--> statement-breakpoint
grant execute on function public.unread_message_count() to authenticated;
--> statement-breakpoint

-- -----------------------------------------------------------------------------
-- Duplicate detection: perceptual image hash (dHash) hamming distance search
-- -----------------------------------------------------------------------------

create or replace function public.find_similar_vehicle_images(
  p_hashes bigint[],
  p_exclude_owner uuid,
  p_max_distance integer default 6
)
returns table (vehicle_id uuid, owner_id uuid, distance integer)
language sql
stable
security definer
set search_path = ''
as $$
  select distinct on (vi.vehicle_id)
         vi.vehicle_id,
         vi.owner_id,
         bit_count((vi.dhash # h)::bit(64))::integer as distance
    from public.vehicle_images vi
    join public.vehicles v on v.id = vi.vehicle_id
    cross join unnest(p_hashes) as h
   where vi.dhash is not null
     and vi.owner_id <> p_exclude_owner
     and v.status in ('active', 'pending', 'paused')
     and v.deleted_at is null
     and bit_count((vi.dhash # h)::bit(64)) <= p_max_distance
   order by vi.vehicle_id, distance asc
   limit 20;
$$;
--> statement-breakpoint

revoke execute on function public.find_similar_vehicle_images(bigint[], uuid, integer) from public, anon, authenticated;
--> statement-breakpoint

-- -----------------------------------------------------------------------------
-- Insert guards: end users may only choose "content" columns. Server-managed
-- columns are forced to safe values (table-level INSERT is granted because
-- PostgreSQL checks privileges on every column named in an INSERT statement).
-- -----------------------------------------------------------------------------

create or replace function public.insert_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_end_user_request() then
    return new;
  end if;

  if tg_table_name = 'conversations' then
    new.last_message_at := null;
    new.last_message_preview := null;
    new.last_sender_id := null;
    new.buyer_last_read_at := now();
    new.seller_last_read_at := null;
    new.created_at := now();
  elsif tg_table_name = 'messages' then
    new.created_at := now();
  elsif tg_table_name = 'reports' then
    new.status := 'open';
    new.handled_by := null;
    new.handled_at := null;
    new.resolution_note := null;
    new.created_at := now();
  elsif tg_table_name = 'payments' then
    new.status := 'pending';
    new.provider_transaction_id := null;
    new.provider_state := null;
    new.provider_create_time := null;
    new.provider_perform_time := null;
    new.provider_cancel_time := null;
    new.cancel_reason := null;
    new.metadata := '{}'::jsonb;
    new.paid_at := null;
    new.created_at := now();
    new.updated_at := now();
  elsif tg_table_name = 'vehicle_images' then
    new.created_at := now();
  elsif tg_table_name = 'favorites' then
    new.created_at := now();
  end if;
  return new;
end;
$$;
--> statement-breakpoint

create trigger conversations_insert_guard before insert on public.conversations
  for each row execute function public.insert_guard();
--> statement-breakpoint
create trigger messages_insert_guard before insert on public.messages
  for each row execute function public.insert_guard();
--> statement-breakpoint
create trigger reports_insert_guard before insert on public.reports
  for each row execute function public.insert_guard();
--> statement-breakpoint
create trigger payments_insert_guard before insert on public.payments
  for each row execute function public.insert_guard();
--> statement-breakpoint
create trigger vehicle_images_insert_guard before insert on public.vehicle_images
  for each row execute function public.insert_guard();
--> statement-breakpoint
create trigger favorites_insert_guard before insert on public.favorites
  for each row execute function public.insert_guard();
--> statement-breakpoint

-- -----------------------------------------------------------------------------
-- Public profile view: only non-sensitive columns (no phone / email)
-- -----------------------------------------------------------------------------

create or replace view public.public_profiles
with (security_invoker = false) as
  select p.id, p.full_name, p.avatar_url, p.region_code, p.city, p.created_at, p.last_seen_at
    from public.profiles p
   where p.status = 'active';
--> statement-breakpoint

-- =============================================================================
-- Privileges: start from zero, then grant exactly what each role needs.
-- =============================================================================

revoke all on all tables in schema public from anon, authenticated;
--> statement-breakpoint
revoke all on all sequences in schema public from anon, authenticated;
--> statement-breakpoint
alter default privileges in schema public revoke all on tables from anon, authenticated;
--> statement-breakpoint
alter default privileges in schema public revoke all on sequences from anon, authenticated;
--> statement-breakpoint
alter default privileges in schema public revoke execute on functions from anon, authenticated, public;
--> statement-breakpoint

-- reference data: readable by everyone
grant select on public.regions, public.brands, public.models, public.promotion_plans to anon, authenticated;
--> statement-breakpoint
grant select (key, value, is_public, description, updated_at) on public.platform_settings to anon, authenticated;
--> statement-breakpoint
grant select on public.public_profiles to anon, authenticated;
--> statement-breakpoint

-- vehicles: contact phone, VIN and fingerprint are never readable through the
-- public Data API; trusted server code reveals the phone with rate limits.
grant select (
  id, number, owner_id, dealership_id, brand_id, model_id, trim, year, mileage_km, price, currency,
  price_usd, is_negotiable, exchange_possible, credit_available, body_type, fuel_type, transmission,
  drive_type, condition, paint_condition, engine_volume, power_hp, color, owners_count,
  customs_cleared, description, features, region_code, city, show_phone, status, rejection_reason,
  cover_image_url, images_count, views_count, favorites_count, phone_reveals_count, featured_until,
  top_until, urgent_until, bumped_at, submitted_at, published_at, expires_at, sold_at, deleted_at,
  search_vector, created_at, updated_at
) on public.vehicles to anon, authenticated;
--> statement-breakpoint
grant insert on public.vehicles to authenticated;
--> statement-breakpoint
grant update (
  dealership_id, brand_id, model_id, trim, year, mileage_km, price, currency, price_usd,
  is_negotiable, exchange_possible, credit_available, body_type, fuel_type, transmission, drive_type,
  condition, paint_condition, engine_volume, power_hp, color, owners_count, vin, customs_cleared,
  description, features, region_code, city, contact_phone, show_phone, status, cover_image_url,
  images_count, deleted_at
) on public.vehicles to authenticated;
--> statement-breakpoint

grant select on public.vehicle_images to anon, authenticated;
--> statement-breakpoint
grant insert on public.vehicle_images to authenticated;
--> statement-breakpoint
grant update (position) on public.vehicle_images to authenticated;
--> statement-breakpoint
grant delete on public.vehicle_images to authenticated;
--> statement-breakpoint

-- dealerships: TIN is visible to its owner and staff only (via server)
grant select (
  id, owner_id, slug, name, legal_name, description, logo_url, cover_url, phone, email, website,
  telegram, region_code, city, address, working_hours, status, status_reason, verified_at,
  created_at, updated_at
) on public.dealerships to anon, authenticated;
--> statement-breakpoint
grant insert on public.dealerships to authenticated;
--> statement-breakpoint
grant update (
  name, legal_name, tin, description, logo_url, cover_url, phone, email, website, telegram,
  region_code, city, address, working_hours
) on public.dealerships to authenticated;
--> statement-breakpoint

-- profiles: own row only (see policies); role/status are never user-editable
grant select on public.profiles to authenticated;
--> statement-breakpoint
grant update (full_name, avatar_url, bio, telegram, region_code, city, locale, email_notifications, last_seen_at)
  on public.profiles to authenticated;
--> statement-breakpoint

grant select, insert, delete on public.favorites to authenticated;
--> statement-breakpoint

grant select on public.conversations to authenticated;
--> statement-breakpoint
grant insert on public.conversations to authenticated;
--> statement-breakpoint
grant select on public.messages to authenticated;
--> statement-breakpoint
grant insert on public.messages to authenticated;
--> statement-breakpoint

grant select, delete on public.notifications to authenticated;
--> statement-breakpoint
grant update (read_at) on public.notifications to authenticated;
--> statement-breakpoint

grant select on public.reports to authenticated;
--> statement-breakpoint
grant insert on public.reports to authenticated;
--> statement-breakpoint

grant select on public.payments to authenticated;
--> statement-breakpoint
grant insert on public.payments to authenticated;
--> statement-breakpoint

grant select on public.vehicle_promotions to authenticated;
--> statement-breakpoint
grant select on public.vehicle_daily_stats to authenticated;
--> statement-breakpoint
grant select on public.moderation_actions, public.moderation_flags to authenticated;
--> statement-breakpoint
grant select on public.admin_audit_logs to authenticated;
--> statement-breakpoint

-- =============================================================================
-- Row Level Security
-- =============================================================================

alter table public.regions enable row level security;
--> statement-breakpoint
alter table public.profiles enable row level security;
--> statement-breakpoint
alter table public.brands enable row level security;
--> statement-breakpoint
alter table public.models enable row level security;
--> statement-breakpoint
alter table public.dealerships enable row level security;
--> statement-breakpoint
alter table public.vehicles enable row level security;
--> statement-breakpoint
alter table public.vehicle_images enable row level security;
--> statement-breakpoint
alter table public.vehicle_daily_stats enable row level security;
--> statement-breakpoint
alter table public.favorites enable row level security;
--> statement-breakpoint
alter table public.conversations enable row level security;
--> statement-breakpoint
alter table public.messages enable row level security;
--> statement-breakpoint
alter table public.notifications enable row level security;
--> statement-breakpoint
alter table public.reports enable row level security;
--> statement-breakpoint
alter table public.moderation_actions enable row level security;
--> statement-breakpoint
alter table public.moderation_flags enable row level security;
--> statement-breakpoint
alter table public.promotion_plans enable row level security;
--> statement-breakpoint
alter table public.payments enable row level security;
--> statement-breakpoint
alter table public.vehicle_promotions enable row level security;
--> statement-breakpoint
alter table public.admin_audit_logs enable row level security;
--> statement-breakpoint
alter table public.platform_settings enable row level security;
--> statement-breakpoint

-- reference data ---------------------------------------------------------------
create policy "regions are public" on public.regions for select to anon, authenticated using (true);
--> statement-breakpoint
create policy "brands are public" on public.brands for select to anon, authenticated using (true);
--> statement-breakpoint
create policy "models are public" on public.models for select to anon, authenticated using (true);
--> statement-breakpoint
create policy "active plans are public" on public.promotion_plans for select to anon, authenticated
  using (is_active or (select public.is_admin()));
--> statement-breakpoint
create policy "public settings are readable" on public.platform_settings for select to anon, authenticated
  using (is_public or (select public.is_admin()));
--> statement-breakpoint

-- profiles -----------------------------------------------------------------------
create policy "users read own profile" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_staff()));
--> statement-breakpoint
create policy "users update own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));
--> statement-breakpoint

-- dealerships --------------------------------------------------------------------
create policy "verified dealerships are public" on public.dealerships for select to anon, authenticated
  using (status = 'verified' or owner_id = (select auth.uid()) or (select public.is_staff()));
--> statement-breakpoint
create policy "users create own dealership" on public.dealerships for insert to authenticated
  with check (owner_id = (select auth.uid()) and (select public.is_active_user()));
--> statement-breakpoint
create policy "owners update dealership" on public.dealerships for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
--> statement-breakpoint

-- vehicles -----------------------------------------------------------------------
create policy "published vehicles are public" on public.vehicles for select to anon, authenticated
  using (
    (status in ('active', 'sold') and deleted_at is null)
    or owner_id = (select auth.uid())
    or (select public.is_staff())
  );
--> statement-breakpoint
create policy "users create own vehicles" on public.vehicles for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and (select public.is_active_user())
    and status in ('draft', 'pending')
    and (
      dealership_id is null
      or exists (
        select 1 from public.dealerships d
        where d.id = dealership_id and d.owner_id = (select auth.uid()) and d.status = 'verified'
      )
    )
  );
--> statement-breakpoint
create policy "owners update vehicles" on public.vehicles for update to authenticated
  using (owner_id = (select auth.uid()) and deleted_at is null)
  with check (
    owner_id = (select auth.uid())
    and (select public.is_active_user())
    and (
      dealership_id is null
      or exists (
        select 1 from public.dealerships d
        where d.id = dealership_id and d.owner_id = (select auth.uid()) and d.status = 'verified'
      )
    )
  );
--> statement-breakpoint

-- vehicle images -----------------------------------------------------------------
create policy "images follow vehicle visibility" on public.vehicle_images for select to anon, authenticated
  using (
    exists (
      select 1 from public.vehicles v
      where v.id = vehicle_id
        and (
          (v.status in ('active', 'sold') and v.deleted_at is null)
          or v.owner_id = (select auth.uid())
          or (select public.is_staff())
        )
    )
  );
--> statement-breakpoint
create policy "owners add images" on public.vehicle_images for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and exists (
      select 1 from public.vehicles v
      where v.id = vehicle_id and v.owner_id = (select auth.uid()) and v.deleted_at is null
    )
  );
--> statement-breakpoint
create policy "owners reorder images" on public.vehicle_images for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
--> statement-breakpoint
create policy "owners delete images" on public.vehicle_images for delete to authenticated
  using (owner_id = (select auth.uid()));
--> statement-breakpoint

-- statistics ---------------------------------------------------------------------
create policy "owners read vehicle stats" on public.vehicle_daily_stats for select to authenticated
  using (
    exists (select 1 from public.vehicles v where v.id = vehicle_id and v.owner_id = (select auth.uid()))
    or (select public.is_staff())
  );
--> statement-breakpoint

-- favorites ----------------------------------------------------------------------
create policy "users read own favorites" on public.favorites for select to authenticated
  using (user_id = (select auth.uid()));
--> statement-breakpoint
create policy "users add favorites" on public.favorites for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.vehicles v
      where v.id = vehicle_id and v.status = 'active' and v.deleted_at is null
    )
  );
--> statement-breakpoint
create policy "users remove favorites" on public.favorites for delete to authenticated
  using (user_id = (select auth.uid()));
--> statement-breakpoint

-- conversations & messages ---------------------------------------------------------
create policy "participants read conversations" on public.conversations for select to authenticated
  using ((select auth.uid()) in (buyer_id, seller_id) or (select public.is_admin()));
--> statement-breakpoint
create policy "buyers start conversations" on public.conversations for insert to authenticated
  with check (
    buyer_id = (select auth.uid())
    and buyer_id <> seller_id
    and (select public.is_active_user())
    and exists (
      select 1 from public.vehicles v
      where v.id = vehicle_id
        and v.owner_id = seller_id
        and v.status = 'active'
        and v.deleted_at is null
    )
  );
--> statement-breakpoint
create policy "participants read messages" on public.messages for select to authenticated
  using (
    exists (
      select 1 from public.conversations c
      where c.id = conversation_id
        and ((select auth.uid()) in (c.buyer_id, c.seller_id) or (select public.is_admin()))
    )
  );
--> statement-breakpoint
create policy "participants send messages" on public.messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and (select public.is_active_user())
    and exists (
      select 1 from public.conversations c
      where c.id = conversation_id and (select auth.uid()) in (c.buyer_id, c.seller_id)
    )
  );
--> statement-breakpoint

-- notifications ----------------------------------------------------------------------
create policy "users read own notifications" on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
--> statement-breakpoint
create policy "users mark own notifications" on public.notifications for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
--> statement-breakpoint
create policy "users delete own notifications" on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));
--> statement-breakpoint

-- reports ------------------------------------------------------------------------------
create policy "users read own reports" on public.reports for select to authenticated
  using (reporter_id = (select auth.uid()) or (select public.is_staff()));
--> statement-breakpoint
create policy "users file reports" on public.reports for insert to authenticated
  with check (reporter_id = (select auth.uid()) and (select public.is_active_user()));
--> statement-breakpoint

-- moderation ---------------------------------------------------------------------------
create policy "staff read moderation actions" on public.moderation_actions for select to authenticated
  using ((select public.is_staff()));
--> statement-breakpoint
create policy "staff read moderation flags" on public.moderation_flags for select to authenticated
  using ((select public.is_staff()));
--> statement-breakpoint

-- payments & promotions ----------------------------------------------------------------
create policy "users read own payments" on public.payments for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
--> statement-breakpoint
create policy "users create own payments" on public.payments for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (select public.is_active_user())
    and (
      vehicle_id is null
      or exists (select 1 from public.vehicles v where v.id = vehicle_id and v.owner_id = (select auth.uid()))
    )
  );
--> statement-breakpoint
create policy "owners read promotions" on public.vehicle_promotions for select to authenticated
  using (
    exists (select 1 from public.vehicles v where v.id = vehicle_id and v.owner_id = (select auth.uid()))
    or (select public.is_staff())
  );
--> statement-breakpoint

-- audit logs: administrators only, append-only (no update/delete grants at all) ----------
create policy "admins read audit logs" on public.admin_audit_logs for select to authenticated
  using ((select public.is_admin()));
--> statement-breakpoint

-- =============================================================================
-- Storage
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('vehicle-images', 'vehicle-images', true, 5242880, array['image/webp', 'image/jpeg']),
  ('avatars', 'avatars', true, 2097152, array['image/webp', 'image/jpeg', 'image/png']),
  ('dealership-media', 'dealership-media', true, 5242880, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
--> statement-breakpoint

create policy "users upload into own folder" on storage.objects for insert to authenticated
  with check (
    bucket_id in ('vehicle-images', 'avatars', 'dealership-media')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
--> statement-breakpoint
create policy "users update own objects" on storage.objects for update to authenticated
  using (
    bucket_id in ('vehicle-images', 'avatars', 'dealership-media')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
--> statement-breakpoint
create policy "users delete own objects" on storage.objects for delete to authenticated
  using (
    bucket_id in ('vehicle-images', 'avatars', 'dealership-media')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
--> statement-breakpoint
create policy "users list own objects" on storage.objects for select to authenticated
  using (
    bucket_id in ('vehicle-images', 'avatars', 'dealership-media')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
--> statement-breakpoint

-- =============================================================================
-- Realtime: chat + notifications (RLS is enforced for subscribers)
-- =============================================================================

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages, public.notifications, public.conversations;
  end if;
end;
$$;
