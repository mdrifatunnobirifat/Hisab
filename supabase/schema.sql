-- ============================================================================
-- HISAB (হিসাব) — Multi-Project Safe Supabase PostgreSQL Schema & RPC API
-- ============================================================================
-- SAFE FOR SHARED SUPABASE PROJECTS:
--   1. Every table, index, RLS policy, and function is strictly prefixed with `hisab_` / `idx_hisab_`.
--   2. Uses its own `hisab_users` & `hisab_sessions` tables (never modifies `auth.users` or other apps).
--   3. 100% idempotent (`IF NOT EXISTS`, `CREATE OR REPLACE`) — safe to run inside an existing project
--      alongside 3+ other running applications without any table or policy collisions.
-- ============================================================================

create extension if not exists pgcrypto with schema extensions;

-- 1. TABLES (All strictly prefixed with hisab_)
create table if not exists public.hisab_users (
  id bigserial primary key,
  name text not null,
  phone text unique not null,
  password_hash text not null,
  preferred_lang text not null default 'en',
  created_at timestamptz not null default now()
);

create table if not exists public.hisab_sessions (
  token text primary key,
  user_id bigint not null references public.hisab_users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.hisab_templates (
  id bigserial primary key,
  title text not null,
  title_bn text not null default '',
  description text not null default '',
  description_bn text not null default '',
  meal_mode text not null default 'lunch_dinner' check (meal_mode in ('lunch_dinner', 'lunch_only', 'dinner_only')),
  default_house_rent numeric not null default 0,
  default_utilities numeric not null default 0,
  split_mode text not null default 'equal' check (split_mode in ('equal', 'custom_rent')),
  creator_name text not null default 'Hisab',
  created_by_user_id bigint references public.hisab_users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.hisab_rooms (
  id bigserial primary key,
  name text not null,
  room_password_hash text not null,
  address text not null default '',
  description text not null default '',
  room_code text unique not null,
  meal_mode text not null default 'lunch_dinner' check (meal_mode in ('lunch_dinner', 'lunch_only', 'dinner_only')),
  template_id bigint references public.hisab_templates(id) on delete set null,
  whatsapp_group_url text not null default '',
  is_public_listed boolean not null default true,
  admin_user_id bigint not null references public.hisab_users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.hisab_room_members (
  id bigserial primary key,
  room_id bigint not null references public.hisab_rooms(id) on delete cascade,
  user_id bigint not null references public.hisab_users(id) on delete cascade,
  role text not null check (role in ('admin', 'member')),
  status text not null check (status in ('pending', 'approved', 'rejected')),
  note text not null default '',
  joined_at timestamptz not null default now(),
  unique (room_id, user_id)
);

create table if not exists public.hisab_bazar_entries (
  id bigserial primary key,
  room_id bigint not null references public.hisab_rooms(id) on delete cascade,
  buyer_user_id bigint not null references public.hisab_users(id),
  added_by_user_id bigint not null references public.hisab_users(id),
  date date not null,
  month text not null,
  items text not null,
  amount numeric not null check (amount >= 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_hisab_bazar_room_month on public.hisab_bazar_entries (room_id, month);

create table if not exists public.hisab_meals (
  id bigserial primary key,
  room_id bigint not null references public.hisab_rooms(id) on delete cascade,
  user_id bigint not null references public.hisab_users(id) on delete cascade,
  date date not null,
  month text not null,
  lunch numeric not null default 0 check (lunch >= 0),
  dinner numeric not null default 0 check (dinner >= 0),
  updated_by_user_id bigint not null references public.hisab_users(id),
  updated_at timestamptz not null default now(),
  unique (room_id, user_id, date)
);

create index if not exists idx_hisab_meals_room_month on public.hisab_meals (room_id, month);

create table if not exists public.hisab_basa_vara (
  id bigserial primary key,
  room_id bigint not null references public.hisab_rooms(id) on delete cascade,
  month text not null,
  house_rent numeric not null default 0,
  electricity numeric not null default 0,
  gas numeric not null default 0,
  water numeric not null default 0,
  internet numeric not null default 0,
  maid numeric not null default 0,
  service_charge numeric not null default 0,
  other_cost numeric not null default 0,
  other_label text not null default '',
  split_mode text not null default 'equal' check (split_mode in ('equal', 'custom_rent')),
  updated_by_user_id bigint not null references public.hisab_users(id),
  updated_at timestamptz not null default now(),
  unique (room_id, month)
);

create table if not exists public.hisab_basa_vara_shares (
  id bigserial primary key,
  room_id bigint not null references public.hisab_rooms(id) on delete cascade,
  month text not null,
  user_id bigint not null references public.hisab_users(id) on delete cascade,
  custom_rent numeric not null default 0,
  paid_amount numeric not null default 0,
  is_settled boolean not null default false,
  unique (room_id, month, user_id)
);

-- Enable RLS on all hisab_ tables (mutations happen safely via SECURITY DEFINER hisab_* RPCs)
alter table public.hisab_users enable row level security;
alter table public.hisab_sessions enable row level security;
alter table public.hisab_templates enable row level security;
alter table public.hisab_rooms enable row level security;
alter table public.hisab_room_members enable row level security;
alter table public.hisab_bazar_entries enable row level security;
alter table public.hisab_meals enable row level security;
alter table public.hisab_basa_vara enable row level security;
alter table public.hisab_basa_vara_shares enable row level security;

drop policy if exists "hisab_public_templates_select" on public.hisab_templates;
create policy "hisab_public_templates_select" on public.hisab_templates for select using (true);

drop policy if exists "hisab_public_rooms_select" on public.hisab_rooms;
create policy "hisab_public_rooms_select" on public.hisab_rooms for select using (is_public_listed = true);

-- 2. IDEMPOTENT STARTER TEMPLATES
insert into public.hisab_templates (title, title_bn, description, description_bn, meal_mode, default_house_rent, default_utilities, split_mode, creator_name)
select 'Bachelor Mess (Lunch + Dinner + Basa Vara)',
       'ব্যাচেলর মেস (দুপুর + রাত + বাসা ভাড়া)',
       'Standard 8-person apartment sheet with daily Lunch & Dinner and equal rent/utility split.',
       '৮ জনের ব্যাচেলর ফ্ল্যাটের জন্য দুপুর ও রাতের মিল এবং সমান বাসা ভাড়া হিসাবের টেমপ্লেট।',
       'lunch_dinner', 24000, 5600, 'equal', 'Sharif'
where not exists (select 1 from public.hisab_templates where title = 'Bachelor Mess (Lunch + Dinner + Basa Vara)');

insert into public.hisab_templates (title, title_bn, description, description_bn, meal_mode, default_house_rent, default_utilities, split_mode, creator_name)
select 'Daily Meal & Bazar Sheet Only',
       'শুধুমাত্র মিল ও বাজার শীট',
       'Minimal Excel sheet for tracking daily meals and bazar without Basa Vara.',
       'বাসা ভাড়া ছাড়া শুধু প্রতিদিনের মিল এবং বাজারের হিসাব রাখার সহজ টেমপ্লেট।',
       'lunch_dinner', 0, 0, 'equal', 'Mehedi'
where not exists (select 1 from public.hisab_templates where title = 'Daily Meal & Bazar Sheet Only');

insert into public.hisab_templates (title, title_bn, description, description_bn, meal_mode, default_house_rent, default_utilities, split_mode, creator_name)
select 'Seat-Wise Rent + Dinner Only',
       'আলাদা সিট ভাড়া + শুধুমাত্র রাতের মিল',
       'For office bachelors who eat dinner at home and pay custom seat rent.',
       'চাকরিজীবী মেস যেখানে শুধু রাতের মিল চলে এবং আলাদা সিট ভাড়া দেওয়া হয়।',
       'dinner_only', 22000, 4200, 'custom_rent', 'Jakir'
where not exists (select 1 from public.hisab_templates where title = 'Seat-Wise Rent + Dinner Only');

-- 3. HELPER & API RPC FUNCTIONS (All prefixed with hisab_)
create or replace function public.hisab_normalize_phone(p_phone text)
returns text
language sql
immutable
as $$
  select regexp_replace(trim(coalesce(p_phone, '')), '[\s\-()]', '', 'g');
$$;

create or replace function public.hisab_require_user(p_token text)
returns bigint
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user_id bigint;
begin
  select user_id into v_user_id from public.hisab_sessions where token = trim(coalesce(p_token, ''));
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;
  return v_user_id;
end;
$$;

create or replace function public.hisab_public_home()
returns jsonb
language sql
security definer
set search_path = public, extensions
as $$
  select jsonb_build_object(
    'rooms', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id,
        'name', r.name,
        'room_code', r.room_code,
        'meal_mode', r.meal_mode,
        'address', r.address,
        'description', r.description,
        'admin_name', u.name,
        'member_count', (select count(*) from public.hisab_room_members rm where rm.room_id = r.id and rm.status = 'approved')
      ) order by r.id asc)
      from public.hisab_rooms r
      join public.hisab_users u on u.id = r.admin_user_id
      where r.is_public_listed = true
    ), '[]'::jsonb),
    'templates', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', t.id,
        'title', t.title,
        'title_bn', t.title_bn,
        'description', t.description,
        'description_bn', t.description_bn,
        'meal_mode', t.meal_mode,
        'default_house_rent', t.default_house_rent,
        'default_utilities', t.default_utilities,
        'split_mode', t.split_mode,
        'creator_name', t.creator_name,
        'created_at', t.created_at
      ) order by t.id asc)
      from public.hisab_templates t
    ), '[]'::jsonb)
  );
$$;

create or replace function public.hisab_register(p_name text, p_phone text, p_password text, p_lang text default 'en')
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_phone text := public.hisab_normalize_phone(p_phone);
  v_name text := trim(coalesce(p_name, ''));
  v_lang text := case when p_lang = 'bn' then 'bn' else 'en' end;
  v_user_id bigint;
  v_token text;
begin
  if v_name = '' or length(v_phone) < 6 or length(coalesce(p_password, '')) < 4 then
    raise exception 'Full name, valid phone number, and password (min 4 chars) are required';
  end if;

  if exists (select 1 from public.hisab_users where phone = v_phone) then
    raise exception 'An account with this phone number already exists';
  end if;

  insert into public.hisab_users (name, phone, password_hash, preferred_lang)
  values (v_name, v_phone, crypt(p_password, gen_salt('bf')), v_lang)
  returning id into v_user_id;

  v_token := encode(gen_random_bytes(32), 'hex');
  insert into public.hisab_sessions (token, user_id) values (v_token, v_user_id);

  return jsonb_build_object(
    'token', v_token,
    'user', jsonb_build_object('id', v_user_id, 'name', v_name, 'phone', v_phone, 'preferred_lang', v_lang)
  );
end;
$$;

create or replace function public.hisab_login(p_phone text, p_password text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_phone text := public.hisab_normalize_phone(p_phone);
  v_user record;
  v_token text;
begin
  select * into v_user from public.hisab_users where phone = v_phone;
  if v_user is null or v_user.password_hash <> crypt(coalesce(p_password, ''), v_user.password_hash) then
    raise exception 'Invalid phone number or password';
  end if;

  v_token := encode(gen_random_bytes(32), 'hex');
  insert into public.hisab_sessions (token, user_id) values (v_token, v_user.id);

  return jsonb_build_object(
    'token', v_token,
    'user', jsonb_build_object('id', v_user.id, 'name', v_user.name, 'phone', v_user.phone, 'preferred_lang', v_user.preferred_lang)
  );
end;
$$;

create or replace function public.hisab_logout(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  delete from public.hisab_sessions where token = trim(coalesce(p_token, ''));
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.hisab_me(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid bigint := public.hisab_require_user(p_token);
  v_user record;
begin
  select id, name, phone, preferred_lang into v_user from public.hisab_users where id = v_uid;
  return jsonb_build_object('user', to_jsonb(v_user));
end;
$$;

create or replace function public.hisab_set_lang(p_token text, p_lang text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid bigint := public.hisab_require_user(p_token);
  v_lang text := case when p_lang = 'bn' then 'bn' else 'en' end;
begin
  update public.hisab_users set preferred_lang = v_lang where id = v_uid;
  return jsonb_build_object('preferred_lang', v_lang);
end;
$$;

create or replace function public.hisab_create_template(
  p_token text,
  p_title text,
  p_meal_mode text default 'lunch_dinner',
  p_default_house_rent numeric default 0,
  p_default_utilities numeric default 0,
  p_split_mode text default 'equal',
  p_description text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid bigint := public.hisab_require_user(p_token);
  v_uname text;
  v_tpl record;
begin
  if trim(coalesce(p_title, '')) = '' then
    raise exception 'Template title is required';
  end if;
  select name into v_uname from public.hisab_users where id = v_uid;

  insert into public.hisab_templates (
    title, title_bn, description, description_bn, meal_mode, default_house_rent, default_utilities, split_mode, creator_name, created_by_user_id
  ) values (
    trim(p_title),
    trim(p_title),
    coalesce(p_description, ''),
    coalesce(p_description, ''),
    case when p_meal_mode in ('lunch_dinner','lunch_only','dinner_only') then p_meal_mode else 'lunch_dinner' end,
    greatest(0, coalesce(p_default_house_rent, 0)),
    greatest(0, coalesce(p_default_utilities, 0)),
    case when p_split_mode = 'custom_rent' then 'custom_rent' else 'equal' end,
    v_uname,
    v_uid
  ) returning * into v_tpl;

  return jsonb_build_object('template', to_jsonb(v_tpl));
end;
$$;

create or replace function public.hisab_get_rooms(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid bigint := public.hisab_require_user(p_token);
begin
  return jsonb_build_object(
    'myRooms', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id,
        'name', r.name,
        'address', r.address,
        'description', r.description,
        'room_code', r.room_code,
        'meal_mode', r.meal_mode,
        'whatsapp_group_url', r.whatsapp_group_url,
        'admin_user_id', r.admin_user_id,
        'created_at', r.created_at,
        'admin_name', u.name,
        'my_role', rm.role,
        'my_status', rm.status,
        'joined_at', rm.joined_at,
        'member_count', (select count(*) from public.hisab_room_members rm2 where rm2.room_id = r.id and rm2.status = 'approved'),
        'pending_count', (select count(*) from public.hisab_room_members rm3 where rm3.room_id = r.id and rm3.status = 'pending')
      ) order by case rm.status when 'approved' then 1 when 'pending' then 2 else 3 end, r.id desc)
      from public.hisab_room_members rm
      join public.hisab_rooms r on r.id = rm.room_id
      join public.hisab_users u on u.id = r.admin_user_id
      where rm.user_id = v_uid
    ), '[]'::jsonb),
    'discoverRooms', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id,
        'name', r.name,
        'address', r.address,
        'description', r.description,
        'room_code', r.room_code,
        'meal_mode', r.meal_mode,
        'admin_name', u.name,
        'member_count', (select count(*) from public.hisab_room_members rm2 where rm2.room_id = r.id and rm2.status = 'approved')
      ) order by r.id desc)
      from public.hisab_rooms r
      join public.hisab_users u on u.id = r.admin_user_id
      where r.id not in (select room_id from public.hisab_room_members where user_id = v_uid)
      limit 30
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.hisab_create_room(
  p_token text,
  p_name text,
  p_room_password text,
  p_meal_mode text default 'lunch_dinner',
  p_template_id bigint default null,
  p_address text default '',
  p_description text default '',
  p_whatsapp_url text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid bigint := public.hisab_require_user(p_token);
  v_name text := trim(coalesce(p_name, ''));
  v_tpl public.hisab_templates%ROWTYPE;
  v_meal_mode text;
  v_code text;
  v_room record;
begin
  if v_name = '' or length(coalesce(p_room_password, '')) < 3 then
    raise exception 'Room name and room password (min 3 chars) are required';
  end if;

  if p_template_id is not null then
    select * into v_tpl from public.hisab_templates where id = p_template_id;
  end if;

  v_meal_mode := case
    when p_meal_mode in ('lunch_dinner','lunch_only','dinner_only') then p_meal_mode
    when v_tpl.id is not null then v_tpl.meal_mode
    else 'lunch_dinner'
  end;

  loop
    v_code := 'HSB-' || upper(substr(encode(gen_random_bytes(3), 'hex'), 1, 4));
    exit when not exists (select 1 from public.hisab_rooms where room_code = v_code);
  end loop;

  insert into public.hisab_rooms (
    name, room_password_hash, address, description, room_code, meal_mode, template_id, whatsapp_group_url, admin_user_id
  ) values (
    v_name,
    crypt(p_room_password, gen_salt('bf')),
    coalesce(p_address, ''),
    coalesce(p_description, ''),
    v_code,
    v_meal_mode,
    v_tpl.id,
    coalesce(p_whatsapp_url, ''),
    v_uid
  ) returning id, name, address, description, room_code, meal_mode, template_id, whatsapp_group_url, admin_user_id, created_at into v_room;

  insert into public.hisab_room_members (room_id, user_id, role, status, note)
  values (v_room.id, v_uid, 'admin', 'approved', 'Room creator');

  if v_tpl.id is not null and (v_tpl.default_house_rent > 0 or v_tpl.default_utilities > 0) then
    insert into public.hisab_basa_vara (room_id, month, house_rent, other_cost, other_label, split_mode, updated_by_user_id)
    values (v_room.id, to_char(now(), 'YYYY-MM'), v_tpl.default_house_rent, v_tpl.default_utilities, 'Template Utilities', v_tpl.split_mode, v_uid);
  end if;

  return jsonb_build_object('room', to_jsonb(v_room));
end;
$$;

create or replace function public.hisab_update_room_settings(p_token text, p_room_id bigint, p_meal_mode text, p_whatsapp_url text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid bigint := public.hisab_require_user(p_token);
  v_room record;
begin
  select * into v_room from public.hisab_rooms where id = p_room_id;
  if v_room is null then raise exception 'Room not found'; end if;
  if v_room.admin_user_id <> v_uid then raise exception 'Only the room admin can perform this action'; end if;

  update public.hisab_rooms
  set meal_mode = case when p_meal_mode in ('lunch_dinner','lunch_only','dinner_only') then p_meal_mode else meal_mode end,
      whatsapp_group_url = coalesce(p_whatsapp_url, whatsapp_group_url)
  where id = p_room_id;

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.hisab_join_room(p_token text, p_identifier text, p_room_password text, p_note text default '')
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid bigint := public.hisab_require_user(p_token);
  v_ident text := trim(coalesce(p_identifier, ''));
  v_room record;
  v_existing record;
begin
  if v_ident = '' or coalesce(p_room_password, '') = '' then
    raise exception 'Room name/code and room password are required';
  end if;

  select * into v_room
  from public.hisab_rooms
  where (upper(room_code) = upper(v_ident) or lower(name) = lower(v_ident))
    and room_password_hash = crypt(p_room_password, room_password_hash)
  limit 1;

  if v_room is null then
    if exists (select 1 from public.hisab_rooms where upper(room_code) = upper(v_ident) or lower(name) = lower(v_ident)) then
      raise exception 'Incorrect room password';
    else
      raise exception 'No room found with this name or code';
    end if;
  end if;

  select * into v_existing from public.hisab_room_members where room_id = v_room.id and user_id = v_uid;
  if v_existing is not null then
    if v_existing.status = 'approved' then raise exception 'You are already a member of this room'; end if;
    if v_existing.status = 'pending' then raise exception 'Your join request is already pending approval'; end if;
    update public.hisab_room_members set status = 'pending', note = coalesce(p_note, ''), joined_at = now() where id = v_existing.id;
  else
    insert into public.hisab_room_members (room_id, user_id, role, status, note)
    values (v_room.id, v_uid, 'member', 'pending', coalesce(p_note, ''));
  end if;

  return jsonb_build_object(
    'status', 'pending',
    'room', jsonb_build_object('id', v_room.id, 'name', v_room.name, 'room_code', v_room.room_code)
  );
end;
$$;

create or replace function public.hisab_decide_request(p_token text, p_room_id bigint, p_member_id bigint, p_decision text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid bigint := public.hisab_require_user(p_token);
  v_room record;
begin
  if p_decision not in ('approved', 'rejected') then raise exception 'Invalid decision'; end if;
  select * into v_room from public.hisab_rooms where id = p_room_id;
  if v_room is null or v_room.admin_user_id <> v_uid then raise exception 'Only the room admin can perform this action'; end if;

  update public.hisab_room_members set status = p_decision where id = p_member_id and room_id = p_room_id and role <> 'admin';
  return jsonb_build_object('ok', true, 'status', p_decision);
end;
$$;

create or replace function public.hisab_remove_member(p_token text, p_room_id bigint, p_member_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid bigint := public.hisab_require_user(p_token);
  v_room record;
begin
  select * into v_room from public.hisab_rooms where id = p_room_id;
  if v_room is null or v_room.admin_user_id <> v_uid then raise exception 'Only the room admin can perform this action'; end if;

  delete from public.hisab_room_members where id = p_member_id and room_id = p_room_id and role <> 'admin';
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.hisab_room_summary(p_token text, p_room_id bigint, p_month text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid bigint := public.hisab_require_user(p_token);
  v_month text := case when p_month ~ '^\d{4}-\d{2}$' then p_month else to_char(now(), 'YYYY-MM') end;
  v_room record;
  v_member record;
  v_is_admin boolean;
  v_admin_name text;
  v_bv public.hisab_basa_vara%ROWTYPE;
  v_total_bazar numeric;
  v_total_lunch numeric;
  v_total_dinner numeric;
  v_total_meals numeric;
  v_meal_rate numeric;
  v_total_utilities numeric;
  v_total_rent numeric;
  v_total_bv numeric;
  v_member_count int;
  v_members_json jsonb;
  v_pending_json jsonb;
  v_bazar_json jsonb;
  v_meals_json jsonb;
  v_summaries_json jsonb;
begin
  select * into v_room from public.hisab_rooms where id = p_room_id;
  if v_room is null then raise exception 'Room not found'; end if;

  select * into v_member from public.hisab_room_members where room_id = p_room_id and user_id = v_uid and status = 'approved';
  if v_member is null then raise exception 'You are not an approved member of this room'; end if;

  v_is_admin := (v_member.role = 'admin' or v_room.admin_user_id = v_uid);
  select name into v_admin_name from public.hisab_users where id = v_room.admin_user_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'membership_id', rm.id, 'role', rm.role, 'status', rm.status, 'note', rm.note, 'joined_at', rm.joined_at,
    'user_id', u.id, 'name', u.name, 'phone', u.phone
  ) order by case rm.role when 'admin' then 0 else 1 end, u.name asc), '[]'::jsonb)
  into v_members_json
  from public.hisab_room_members rm
  join public.hisab_users u on u.id = rm.user_id
  where rm.room_id = p_room_id and rm.status = 'approved';

  v_member_count := greatest(1, jsonb_array_length(v_members_json));

  if v_is_admin then
    select coalesce(jsonb_agg(jsonb_build_object(
      'membership_id', rm.id, 'note', rm.note, 'joined_at', rm.joined_at,
      'user_id', u.id, 'name', u.name, 'phone', u.phone
    ) order by rm.joined_at asc), '[]'::jsonb)
    into v_pending_json
    from public.hisab_room_members rm
    join public.hisab_users u on u.id = rm.user_id
    where rm.room_id = p_room_id and rm.status = 'pending';
  else
    v_pending_json := '[]'::jsonb;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', b.id, 'room_id', b.room_id, 'buyer_user_id', b.buyer_user_id, 'added_by_user_id', b.added_by_user_id,
    'date', to_char(b.date, 'YYYY-MM-DD'), 'month', b.month, 'items', b.items, 'amount', b.amount,
    'created_at', b.created_at, 'buyer_name', buyer.name, 'added_by_name', adder.name
  ) order by b.date desc, b.id desc), '[]'::jsonb)
  into v_bazar_json
  from public.hisab_bazar_entries b
  join public.hisab_users buyer on buyer.id = b.buyer_user_id
  join public.hisab_users adder on adder.id = b.added_by_user_id
  where b.room_id = p_room_id and b.month = v_month;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', m.id, 'room_id', m.room_id, 'user_id', m.user_id, 'date', to_char(m.date, 'YYYY-MM-DD'),
    'month', m.month, 'lunch', m.lunch, 'dinner', m.dinner, 'user_name', u.name
  ) order by m.date asc), '[]'::jsonb)
  into v_meals_json
  from public.hisab_meals m
  join public.hisab_users u on u.id = m.user_id
  where m.room_id = p_room_id and m.month = v_month;

  select * into v_bv from public.hisab_basa_vara where room_id = p_room_id and month = v_month;

  select coalesce(sum(amount), 0) into v_total_bazar from public.hisab_bazar_entries where room_id = p_room_id and month = v_month;
  select coalesce(sum(lunch), 0), coalesce(sum(dinner), 0) into v_total_lunch, v_total_dinner from public.hisab_meals where room_id = p_room_id and month = v_month;
  v_total_meals := v_total_lunch + v_total_dinner;
  v_meal_rate := case when v_total_meals > 0 then round(v_total_bazar / v_total_meals, 2) else 0 end;

  v_total_rent := coalesce(v_bv.house_rent, 0);
  v_total_utilities := coalesce(v_bv.electricity, 0) + coalesce(v_bv.gas, 0) + coalesce(v_bv.water, 0) +
                       coalesce(v_bv.internet, 0) + coalesce(v_bv.maid, 0) + coalesce(v_bv.service_charge, 0) +
                       coalesce(v_bv.other_cost, 0);
  v_total_bv := v_total_rent + v_total_utilities;

  with calc as (
    select
      rm.id as membership_id, u.id as user_id, u.name, u.phone, rm.role,
      coalesce((select sum(b.amount) from public.hisab_bazar_entries b where b.room_id = p_room_id and b.month = v_month and b.buyer_user_id = u.id), 0) as bazar_spent,
      (select count(*) from public.hisab_bazar_entries b where b.room_id = p_room_id and b.month = v_month and b.buyer_user_id = u.id) as bazar_count,
      coalesce((select sum(ml.lunch) from public.hisab_meals ml where ml.room_id = p_room_id and ml.month = v_month and ml.user_id = u.id), 0) as lunch_count,
      coalesce((select sum(ml.dinner) from public.hisab_meals ml where ml.room_id = p_room_id and ml.month = v_month and ml.user_id = u.id), 0) as dinner_count,
      coalesce(s.custom_rent, 0) as custom_rent,
      coalesce(s.paid_amount, 0) as paid_amount,
      coalesce(s.is_settled, false) as is_settled
    from public.hisab_room_members rm
    join public.hisab_users u on u.id = rm.user_id
    left join public.hisab_basa_vara_shares s on s.room_id = p_room_id and s.month = v_month and s.user_id = u.id
    where rm.room_id = p_room_id and rm.status = 'approved'
    order by case rm.role when 'admin' then 0 else 1 end, u.name asc
  )
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'membershipId', c.membership_id,
      'userId', c.user_id,
      'name', c.name,
      'phone', c.phone,
      'role', c.role,
      'bazarSpent', round(c.bazar_spent, 2),
      'bazarCount', c.bazar_count,
      'lunchCount', round(c.lunch_count, 2),
      'dinnerCount', round(c.dinner_count, 2),
      'totalMeals', round(c.lunch_count + c.dinner_count, 2),
      'mealCost', round(case when v_total_meals > 0 then (c.lunch_count + c.dinner_count) * (v_total_bazar / v_total_meals) else 0 end, 2),
      'mealBalance', round(c.bazar_spent - (case when v_total_meals > 0 then (c.lunch_count + c.dinner_count) * (v_total_bazar / v_total_meals) else 0 end), 2),
      'rentShare', round(case when coalesce(v_bv.split_mode, 'equal') = 'custom_rent' then c.custom_rent else v_total_rent / v_member_count end, 2),
      'utilitiesShare', round(v_total_utilities / v_member_count, 2),
      'totalBasaVaraShare', round((case when coalesce(v_bv.split_mode, 'equal') = 'custom_rent' then c.custom_rent else v_total_rent / v_member_count end) + (v_total_utilities / v_member_count), 2),
      'customRent', round(c.custom_rent, 2),
      'paidAmount', round(c.paid_amount, 2),
      'isSettled', c.is_settled,
      'netTotalBalance', round(
        (c.bazar_spent - (case when v_total_meals > 0 then (c.lunch_count + c.dinner_count) * (v_total_bazar / v_total_meals) else 0 end))
        - ((case when coalesce(v_bv.split_mode, 'equal') = 'custom_rent' then c.custom_rent else v_total_rent / v_member_count end) + (v_total_utilities / v_member_count))
        + c.paid_amount,
        2
      )
    )
  ), '[]'::jsonb) into v_summaries_json
  from calc c;

  return jsonb_build_object(
    'month', v_month,
    'room', jsonb_build_object(
      'id', v_room.id, 'name', v_room.name, 'address', v_room.address, 'description', v_room.description,
      'room_code', v_room.room_code, 'meal_mode', v_room.meal_mode, 'whatsapp_group_url', v_room.whatsapp_group_url,
      'admin_user_id', v_room.admin_user_id, 'admin_name', v_admin_name, 'my_role', v_member.role, 'is_admin', v_is_admin
    ),
    'members', v_members_json,
    'pendingRequests', v_pending_json,
    'bazarEntries', v_bazar_json,
    'meals', v_meals_json,
    'basaVara', jsonb_build_object(
      'room_id', p_room_id, 'month', v_month,
      'house_rent', v_total_rent,
      'electricity', coalesce(v_bv.electricity, 0),
      'gas', coalesce(v_bv.gas, 0),
      'water', coalesce(v_bv.water, 0),
      'internet', coalesce(v_bv.internet, 0),
      'maid', coalesce(v_bv.maid, 0),
      'service_charge', coalesce(v_bv.service_charge, 0),
      'other_cost', coalesce(v_bv.other_cost, 0),
      'other_label', coalesce(v_bv.other_label, ''),
      'split_mode', coalesce(v_bv.split_mode, 'equal'),
      'total_utilities', round(v_total_utilities, 2),
      'total_basa_vara', round(v_total_bv, 2)
    ),
    'calculations', jsonb_build_object(
      'totalBazar', round(v_total_bazar, 2),
      'totalLunch', round(v_total_lunch, 2),
      'totalDinner', round(v_total_dinner, 2),
      'totalMeals', round(v_total_meals, 2),
      'mealRate', v_meal_rate,
      'totalHouseRent', round(v_total_rent, 2),
      'totalUtilities', round(v_total_utilities, 2),
      'totalBasaVara', round(v_total_bv, 2),
      'memberSummaries', v_summaries_json
    )
  );
end;
$$;

create or replace function public.hisab_add_bazar(p_token text, p_room_id bigint, p_buyer_user_id bigint, p_date text, p_items text, p_amount numeric)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid bigint := public.hisab_require_user(p_token);
  v_id bigint;
begin
  if not exists (select 1 from public.hisab_room_members where room_id = p_room_id and user_id = v_uid and status = 'approved') then
    raise exception 'You are not an approved member of this room';
  end if;

  insert into public.hisab_bazar_entries (room_id, buyer_user_id, added_by_user_id, date, month, items, amount)
  values (p_room_id, coalesce(p_buyer_user_id, v_uid), v_uid, p_date::date, substr(p_date, 1, 7), trim(p_items), round(greatest(0, p_amount), 2))
  returning id into v_id;

  return jsonb_build_object('id', v_id);
end;
$$;

create or replace function public.hisab_update_bazar(p_token text, p_room_id bigint, p_entry_id bigint, p_buyer_user_id bigint, p_date text, p_items text, p_amount numeric)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid bigint := public.hisab_require_user(p_token);
  v_entry record;
  v_is_admin boolean;
begin
  select * into v_entry from public.hisab_bazar_entries where id = p_entry_id and room_id = p_room_id;
  if v_entry is null then raise exception 'Bazar entry not found'; end if;
  select (admin_user_id = v_uid) into v_is_admin from public.hisab_rooms where id = p_room_id;
  if not v_is_admin and v_entry.added_by_user_id <> v_uid and v_entry.buyer_user_id <> v_uid then
    raise exception 'Permission denied';
  end if;

  update public.hisab_bazar_entries
  set buyer_user_id = coalesce(p_buyer_user_id, buyer_user_id),
      date = p_date::date,
      month = substr(p_date, 1, 7),
      items = trim(p_items),
      amount = round(greatest(0, p_amount), 2)
  where id = p_entry_id;

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.hisab_delete_bazar(p_token text, p_room_id bigint, p_entry_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid bigint := public.hisab_require_user(p_token);
  v_entry record;
  v_is_admin boolean;
begin
  select * into v_entry from public.hisab_bazar_entries where id = p_entry_id and room_id = p_room_id;
  if v_entry is null then raise exception 'Bazar entry not found'; end if;
  select (admin_user_id = v_uid) into v_is_admin from public.hisab_rooms where id = p_room_id;
  if not v_is_admin and v_entry.added_by_user_id <> v_uid and v_entry.buyer_user_id <> v_uid then
    raise exception 'Permission denied';
  end if;

  delete from public.hisab_bazar_entries where id = p_entry_id;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.hisab_save_meals(p_token text, p_room_id bigint, p_entries jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid bigint := public.hisab_require_user(p_token);
  v_item jsonb;
begin
  if not exists (select 1 from public.hisab_room_members where room_id = p_room_id and user_id = v_uid and status = 'approved') then
    raise exception 'You are not an approved member of this room';
  end if;

  for v_item in select * from jsonb_array_elements(coalesce(p_entries, '[]'::jsonb)) loop
    insert into public.hisab_meals (room_id, user_id, date, month, lunch, dinner, updated_by_user_id, updated_at)
    values (
      p_room_id,
      (v_item->>'userId')::bigint,
      (v_item->>'date')::date,
      substr(v_item->>'date', 1, 7),
      greatest(0, coalesce((v_item->>'lunch')::numeric, 0)),
      greatest(0, coalesce((v_item->>'dinner')::numeric, 0)),
      v_uid,
      now()
    )
    on conflict (room_id, user_id, date) do update set
      lunch = excluded.lunch,
      dinner = excluded.dinner,
      updated_by_user_id = excluded.updated_by_user_id,
      updated_at = now();
  end loop;

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.hisab_save_basa_vara(p_token text, p_room_id bigint, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid bigint := public.hisab_require_user(p_token);
  v_room record;
  v_month text := p_payload->>'month';
  v_share jsonb;
begin
  select * into v_room from public.hisab_rooms where id = p_room_id;
  if v_room is null or v_room.admin_user_id <> v_uid then
    raise exception 'Only the room admin can perform this action';
  end if;

  insert into public.hisab_basa_vara (
    room_id, month, house_rent, electricity, gas, water, internet, maid, service_charge, other_cost, other_label, split_mode, updated_by_user_id, updated_at
  ) values (
    p_room_id, v_month,
    greatest(0, coalesce((p_payload->>'house_rent')::numeric, 0)),
    greatest(0, coalesce((p_payload->>'electricity')::numeric, 0)),
    greatest(0, coalesce((p_payload->>'gas')::numeric, 0)),
    greatest(0, coalesce((p_payload->>'water')::numeric, 0)),
    greatest(0, coalesce((p_payload->>'internet')::numeric, 0)),
    greatest(0, coalesce((p_payload->>'maid')::numeric, 0)),
    greatest(0, coalesce((p_payload->>'service_charge')::numeric, 0)),
    greatest(0, coalesce((p_payload->>'other_cost')::numeric, 0)),
    coalesce(p_payload->>'other_label', ''),
    case when p_payload->>'split_mode' = 'custom_rent' then 'custom_rent' else 'equal' end,
    v_uid,
    now()
  )
  on conflict (room_id, month) do update set
    house_rent = excluded.house_rent,
    electricity = excluded.electricity,
    gas = excluded.gas,
    water = excluded.water,
    internet = excluded.internet,
    maid = excluded.maid,
    service_charge = excluded.service_charge,
    other_cost = excluded.other_cost,
    other_label = excluded.other_label,
    split_mode = excluded.split_mode,
    updated_by_user_id = excluded.updated_by_user_id,
    updated_at = now();

  if jsonb_typeof(p_payload->'memberShares') = 'array' then
    for v_share in select * from jsonb_array_elements(p_payload->'memberShares') loop
      insert into public.hisab_basa_vara_shares (room_id, month, user_id, custom_rent, paid_amount, is_settled)
      values (
        p_room_id,
        v_month,
        (v_share->>'userId')::bigint,
        greatest(0, coalesce((v_share->>'custom_rent')::numeric, 0)),
        greatest(0, coalesce((v_share->>'paid_amount')::numeric, 0)),
        coalesce((v_share->>'is_settled')::boolean, false)
      )
      on conflict (room_id, month, user_id) do update set
        custom_rent = excluded.custom_rent,
        paid_amount = excluded.paid_amount,
        is_settled = excluded.is_settled;
    end loop;
  end if;

  return jsonb_build_object('ok', true);
end;
$$;

-- Allow frontend anon/authenticated calls to invoke Hisab RPC functions
grant execute on function public.hisab_public_home() to anon, authenticated;
grant execute on function public.hisab_register(text, text, text, text) to anon, authenticated;
grant execute on function public.hisab_login(text, text) to anon, authenticated;
grant execute on function public.hisab_logout(text) to anon, authenticated;
grant execute on function public.hisab_me(text) to anon, authenticated;
grant execute on function public.hisab_set_lang(text, text) to anon, authenticated;
grant execute on function public.hisab_create_template(text, text, text, numeric, numeric, text, text) to anon, authenticated;
grant execute on function public.hisab_get_rooms(text) to anon, authenticated;
grant execute on function public.hisab_create_room(text, text, text, text, bigint, text, text, text) to anon, authenticated;
grant execute on function public.hisab_update_room_settings(text, bigint, text, text) to anon, authenticated;
grant execute on function public.hisab_join_room(text, text, text, text) to anon, authenticated;
grant execute on function public.hisab_decide_request(text, bigint, bigint, text) to anon, authenticated;
grant execute on function public.hisab_remove_member(text, bigint, bigint) to anon, authenticated;
grant execute on function public.hisab_room_summary(text, bigint, text) to anon, authenticated;
grant execute on function public.hisab_add_bazar(text, bigint, bigint, text, text, numeric) to anon, authenticated;
grant execute on function public.hisab_update_bazar(text, bigint, bigint, bigint, text, text, numeric) to anon, authenticated;
grant execute on function public.hisab_delete_bazar(text, bigint, bigint) to anon, authenticated;
grant execute on function public.hisab_save_meals(text, bigint, jsonb) to anon, authenticated;
grant execute on function public.hisab_save_basa_vara(text, bigint, jsonb) to anon, authenticated;
