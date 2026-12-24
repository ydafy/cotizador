-- Materials, their purchase prices, and mix designs (odd/tasks/costs-mix-designs.md,
-- S2 to S5).
--
-- Only an owner of the company reads and writes these tables (S2). A seller, a user of
-- another company, a user with no company and anon see and write nothing, and no script
-- needs them, so service_role gets nothing either.
--
-- A child row names its company and points to its parent through a composite foreign
-- key on (company_id, id), so a price or a mix design line never mixes two companies.
-- Foreign key checks skip RLS, and the composite key holds even then.
--
-- Rows are kept forever. Nobody deletes a material or a mix design: a price and a mix
-- design line point to a material, and a mix design is archived instead (S5). A price
-- is history and is never edited or deleted (S4). A mix design line is the one row an
-- owner deletes, because the owner edits a mix in place (S5).
--
-- A positive numeric is checked as `> 0 and < 'Infinity'`: numeric accepts 'NaN' and
-- 'Infinity', and NaN sorts above Infinity, so the upper bound rejects both.
--
-- Names of materials and mix designs ignore case and surrounding spaces (S11): a name is
-- stored trimmed, so a name with a leading or trailing space is refused and the app sends
-- it trimmed, and a unique index on (company_id, lower(name)) refuses a second name that
-- differs only in case. Refusing instead of trimming in a trigger keeps what the owner
-- saved equal to what the database stores, and it makes a spaced copy of an existing name
-- fail like any other duplicate.
--
-- "Spaces" are the characters JavaScript's String.prototype.trim() removes, which the
-- app's Zod `.trim()` uses: tab, line feed, vertical tab, form feed, carriage return,
-- space, no-break space, and the other Unicode spaces and line separators listed in the
-- btrim() calls below. A plain btrim(name) strips only U+0020, so a name ending in a tab
-- or a no-break space would pass as a look-alike of an existing one, and a name of only
-- a tab would pass as not blank.
--
-- Tests per role: supabase/tests/database/materials.test.sql,
-- material_prices.test.sql, mix_designs.test.sql and mix_design_lines.test.sql. Edge
-- cases: costs_mix_designs_edges.test.sql.

create type public.material_kind as enum (
  'cement', 'aggregate', 'water', 'admixture', 'fiber', 'other'
);

-- The unit a material's quantities take in a mix design line.
create type public.quantity_unit as enum ('kg', 'l');

-- The unit a material was bought in. A bag also says how many kg it holds.
create type public.purchase_unit as enum ('kg', 't', 'm3', 'l', 'bag');

-- Materials. Each company starts with none, and the owner adds every one (S3).
create table public.materials (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id),
  name text not null
    constraint materials_name_check check (
      btrim(name, E' \t\n\r\f\u000b\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff') <> ''
    )
    constraint materials_name_trimmed check (
      name = btrim(name, E' \t\n\r\f\u000b\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff')
    ),
  kind public.material_kind not null,
  quantity_unit public.quantity_unit not null,
  density_kg_per_m3 numeric check (density_kg_per_m3 > 0 and density_kg_per_m3 < 'Infinity'),
  created_at timestamptz not null default now(),
  -- The target of the composite foreign keys below.
  unique (company_id, id)
);

create unique index materials_company_id_lower_name_key
on public.materials (company_id, lower(name));

alter table public.materials enable row level security;

grant select on public.materials to authenticated;
grant insert (company_id, name, kind, quantity_unit, density_kg_per_m3)
on public.materials to authenticated;
grant update (name, kind, quantity_unit, density_kg_per_m3)
on public.materials to authenticated;

-- Material prices, appended with the date each takes effect (S4). A date, not a
-- timestamp: the owner enters the day a price starts, and one price per material and
-- day is enough. `created_at` and `created_by` record when and who entered it.
-- `price_before_iva_cents` is what the plant pays before IVA: the owner enters material
-- prices without it (maintainer's choice "Sin IVA (Recomendado)"). It may be zero, for a
-- material the plant gets for free, such as water from its own well; a fake one-cent
-- price would be an invented number.
create table public.material_prices (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id),
  material_id uuid not null,
  price_before_iva_cents bigint not null check (price_before_iva_cents >= 0),
  purchase_unit public.purchase_unit not null,
  bag_kg numeric check (bag_kg > 0 and bag_kg < 'Infinity'),
  valid_from date not null check (isfinite(valid_from)),
  created_at timestamptz not null default now(),
  -- Set by guard_material_price_change() to auth.uid(), as invitations.invited_by.
  created_by uuid not null references auth.users (id),
  check ((purchase_unit = 'bag') = (bag_kg is not null)),
  foreign key (company_id, material_id) references public.materials (company_id, id),
  unique (company_id, material_id, valid_from)
);

alter table public.material_prices enable row level security;

grant select on public.material_prices to authenticated;
grant insert (company_id, material_id, price_before_iva_cents, purchase_unit, bag_kg, valid_from)
on public.material_prices to authenticated;

-- The current price of each material: the row with the latest effective date that is
-- not in the future (S4). A material with only future prices has no row. `current_date`
-- follows the session time zone, UTC unless the client sets another. security_invoker,
-- so the RLS of material_prices applies and only an owner sees rows.
create view public.current_material_prices
with (security_invoker = true)
as
select distinct on (p.material_id)
  p.id,
  p.company_id,
  p.material_id,
  p.price_before_iva_cents,
  p.purchase_unit,
  p.bag_kg,
  p.valid_from,
  p.created_at,
  p.created_by
from public.material_prices p
where p.valid_from <= current_date
order by p.material_id, p.valid_from desc;

grant select on public.current_material_prices to authenticated;

-- Mix designs: the minimum header (S5, L5). f'c is a whole number of kg/cm², as Mexican
-- mix designs state it; bigint because `bun run db:lint:migrations` rejects integer. Slump and maximum aggregate size are exact numerics, because
-- sizes such as 9.5 mm (3/8") and slumps with half centimeters exist. The owner archives
-- a mix design instead of deleting it. The name stays unique among archived ones too,
-- ignoring case.
create table public.mix_designs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id),
  name text not null
    constraint mix_designs_name_check check (
      btrim(name, E' \t\n\r\f\u000b\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff') <> ''
    )
    constraint mix_designs_name_trimmed check (
      name = btrim(name, E' \t\n\r\f\u000b\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff')
    ),
  strength_kg_cm2 bigint not null check (strength_kg_cm2 > 0),
  slump_cm numeric not null check (slump_cm > 0 and slump_cm < 'Infinity'),
  max_aggregate_size_mm numeric not null
    check (max_aggregate_size_mm > 0 and max_aggregate_size_mm < 'Infinity'),
  -- Stamped by stamp_mix_design_archive(); null while the mix design is in use.
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  -- Counts the saves of the recipe, from 1 (odd/tasks/mix-design-save-conflict.md, S1).
  -- Raised by raise_mix_design_revision(); no role has a grant to write it.
  revision bigint not null default 1,
  -- The target of the composite foreign key below.
  unique (company_id, id)
);

create unique index mix_designs_company_id_lower_name_key
on public.mix_designs (company_id, lower(name));

alter table public.mix_designs enable row level security;

grant select on public.mix_designs to authenticated;
grant insert (company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm)
on public.mix_designs to authenticated;
grant update (name, strength_kg_cm2, slump_cm, max_aggregate_size_mm, archived_at)
on public.mix_designs to authenticated;

-- Mix design lines: one material of the same company and its quantity per m³ of
-- concrete, in the material's `quantity_unit` (S5). A line changes only its quantity.
-- To use another material, the owner deletes the line and adds another.
create table public.mix_design_lines (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id),
  mix_design_id uuid not null,
  material_id uuid not null,
  quantity_per_m3 numeric not null check (quantity_per_m3 > 0 and quantity_per_m3 < 'Infinity'),
  created_at timestamptz not null default now(),
  foreign key (company_id, mix_design_id) references public.mix_designs (company_id, id),
  foreign key (company_id, material_id) references public.materials (company_id, id),
  unique (company_id, mix_design_id, material_id)
);

-- guard_material_unit_change() and the material foreign key look lines up by material.
create index mix_design_lines_company_id_material_id_idx
on public.mix_design_lines (company_id, material_id);

alter table public.mix_design_lines enable row level security;

grant select, delete on public.mix_design_lines to authenticated;
grant insert (company_id, mix_design_id, material_id, quantity_per_m3)
on public.mix_design_lines to authenticated;
grant update (quantity_per_m3) on public.mix_design_lines to authenticated;

create policy owners_select_materials
on public.materials
for select
to authenticated
using (company_id in (select private.company_ids_with_role(array['owner']::public.company_role[])));

create policy owners_insert_materials
on public.materials
for insert
to authenticated
with check (company_id in (select private.company_ids_with_role(array['owner']::public.company_role[])));

create policy owners_update_materials
on public.materials
for update
to authenticated
using (company_id in (select private.company_ids_with_role(array['owner']::public.company_role[])))
with check (company_id in (select private.company_ids_with_role(array['owner']::public.company_role[])));

create policy owners_select_material_prices
on public.material_prices
for select
to authenticated
using (company_id in (select private.company_ids_with_role(array['owner']::public.company_role[])));

create policy owners_insert_material_prices
on public.material_prices
for insert
to authenticated
with check (
  company_id in (select private.company_ids_with_role(array['owner']::public.company_role[]))
  and created_by = (select auth.uid())
);

create policy owners_select_mix_designs
on public.mix_designs
for select
to authenticated
using (company_id in (select private.company_ids_with_role(array['owner']::public.company_role[])));

create policy owners_insert_mix_designs
on public.mix_designs
for insert
to authenticated
with check (company_id in (select private.company_ids_with_role(array['owner']::public.company_role[])));

create policy owners_update_mix_designs
on public.mix_designs
for update
to authenticated
using (company_id in (select private.company_ids_with_role(array['owner']::public.company_role[])))
with check (company_id in (select private.company_ids_with_role(array['owner']::public.company_role[])));

create policy owners_select_mix_design_lines
on public.mix_design_lines
for select
to authenticated
using (company_id in (select private.company_ids_with_role(array['owner']::public.company_role[])));

create policy owners_insert_mix_design_lines
on public.mix_design_lines
for insert
to authenticated
with check (company_id in (select private.company_ids_with_role(array['owner']::public.company_role[])));

create policy owners_update_mix_design_lines
on public.mix_design_lines
for update
to authenticated
using (company_id in (select private.company_ids_with_role(array['owner']::public.company_role[])))
with check (company_id in (select private.company_ids_with_role(array['owner']::public.company_role[])));

create policy owners_delete_mix_design_lines
on public.mix_design_lines
for delete
to authenticated
using (company_id in (select private.company_ids_with_role(array['owner']::public.company_role[])));

-- A line's quantity is in its material's unit, so the unit of a material that a line
-- uses never changes; the owner adds another material instead. The check runs after
-- the update has locked the material row, and add_mix_design_line_lock() makes a new
-- line wait for that lock, so a unit change and a new line run one at a time.
create function private.guard_material_unit_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.quantity_unit is distinct from old.quantity_unit and exists (
    select 1
    from public.mix_design_lines l
    where l.company_id = old.company_id
      and l.material_id = old.id
  ) then
    raise exception 'material_unit_in_use';
  end if;
  return new;
end;
$$;

create trigger materials_guard_unit_change
before update on public.materials
for each row
execute function private.guard_material_unit_change();

-- Locks the line's material until the transaction ends, so a concurrent unit change
-- waits and then sees the line. The caller is an owner of the line's company, whom RLS
-- already let insert it, and who may update that material.
create function private.add_mix_design_line_lock()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform 1
  from public.materials m
  where m.company_id = new.company_id
    and m.id = new.material_id
  for share;
  return new;
end;
$$;

create trigger mix_design_lines_lock_material
before insert on public.mix_design_lines
for each row
execute function private.add_mix_design_line_lock();

-- A price is history (S4): an update, a delete or a truncate is refused, also for the
-- table owner. A superuser can still bypass it by disabling triggers or using replica
-- mode. On insert it stamps `created_by` with auth.uid(), which no client can send (no column
-- grant). A column default would do the same, but pg-delta adds a column whose default
-- calls auth.uid() with a separate `alter table ... add column`, which
-- `bun run db:lint:migrations` rejects (see guard_invitation_change()).
create function private.guard_material_price_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
    return new;
  end if;
  raise exception 'material prices are append-only';
end;
$$;

create trigger material_prices_guard_change
before insert or update or delete on public.material_prices
for each row
execute function private.guard_material_price_change();

create trigger material_prices_refuse_truncate
before truncate on public.material_prices
for each statement
execute function private.guard_material_price_change();

-- The database stamps the archive time, so a client clock never sets it. Archiving
-- stamps now(), editing an archived mix design keeps its time, and null restores it.
create function private.stamp_mix_design_archive()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.archived_at is null then
    return new;
  end if;
  new.archived_at := coalesce(old.archived_at, now());
  return new;
end;
$$;

create trigger mix_designs_stamp_archive
before update on public.mix_designs
for each row
execute function private.stamp_mix_design_archive();

-- Raises the revision with each update that sets a header column of the recipe, whether
-- its value changes or not. save_mix_design() sets them all on every edit, so a save that
-- changes only lines raises it too. An archive or a restore sets none of them and leaves
-- it alone. A new header column of the recipe goes in the trigger's list.
create function private.raise_mix_design_revision()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.revision := old.revision + 1;
  return new;
end;
$$;

create trigger mix_designs_raise_revision
before update of name, strength_kg_cm2, slump_cm, max_aggregate_size_mm on public.mix_designs
for each row
execute function private.raise_mix_design_revision();

-- Saves a mix design and its lines in one transaction (S5, T4): with no id it creates
-- one, and with an id it edits that one in place, so a failure leaves neither a header
-- without its lines nor a half-edited recipe. A duplicate is a create with the lines of
-- another mix design. `lines` is a JSON array of {material_id, quantity_per_m3,
-- quantity_unit}: the quantity as exact text (ADR 0004), and the unit ('kg' or 'l') the
-- owner entered it in. It holds at most 50 lines, as the mixDesignInput contract in
-- packages/contracts, and each line is an object whose material_id, quantity_per_m3 and
-- quantity_unit are JSON strings. An empty array, too many lines, a malformed line (a
-- quantity sent as a JSON number included), or a repeated material is refused by name
-- before any write. A line whose unit is not its material's current quantity_unit is
-- refused with mix_design_line_unit_mismatch, also before any write: the owner entered
-- the quantity in a unit the material no longer uses. The materials are locked for share
-- before that check, as add_mix_design_line_lock() locks them for the insert, so a
-- concurrent unit change waits for this save and then sees its lines. A material_id that
-- is not a uuid, or a non-numeric or non-positive quantity fails on its cast or check
-- instead, and the save still writes nothing. An edit updates the quantity of a line it keeps,
-- adds a new material and deletes a line it no longer lists. Archiving stays a plain
-- update of archived_at, and an edit leaves archived_at as it is.
--
-- `expected_revision` is the revision an edit started from (odd/tasks/
-- mix-design-save-conflict.md, S2 and S3). When the stored one is another, the save
-- changes nothing and raises mix_design_changed. The check is in the `where` of the header
-- update: a save that waits for another one's row lock checks it again against the row
-- that one left, so of two saves from the same revision only one goes through. Null, or
-- not sent, as by an app from before the parameter, skips the check: the last save wins.
-- A create ignores it.
--
-- security invoker: the caller's RLS policies, column grants, foreign keys and triggers
-- decide every write, as if the app wrote each row itself. An edit of a mix design the
-- caller cannot see raises mix_design_not_found, whatever revision they send. Tests:
-- supabase/tests/database/save_mix_design.test.sql, mix_design_revision.test.sql, and
-- scripts/verify/mix-design-saves.harness.ts for two saves at once.
create function public.save_mix_design(
  company_id uuid,
  mix_design_id uuid,
  name text,
  strength_kg_cm2 bigint,
  slump_cm numeric,
  max_aggregate_size_mm numeric,
  lines jsonb,
  expected_revision bigint default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  saved_id uuid;
begin
  if jsonb_typeof(save_mix_design.lines) is distinct from 'array'
    or jsonb_array_length(save_mix_design.lines) = 0 then
    raise exception using errcode = '22023', message = 'mix_design_lines_empty';
  end if;

  if jsonb_array_length(save_mix_design.lines) > 50 then
    raise exception using errcode = '22023', message = 'mix_design_lines_too_many';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(save_mix_design.lines) line
    where jsonb_typeof(line) <> 'object'
      or jsonb_typeof(line -> 'material_id') is distinct from 'string'
      or jsonb_typeof(line -> 'quantity_per_m3') is distinct from 'string'
      or jsonb_typeof(line -> 'quantity_unit') is distinct from 'string'
  ) then
    raise exception using errcode = '22023', message = 'mix_design_line_invalid';
  end if;

  if (
    select count(*) <> count(distinct (line ->> 'material_id')::uuid)
    from jsonb_array_elements(save_mix_design.lines) line
  ) then
    raise exception using errcode = '22023', message = 'mix_design_duplicate_material';
  end if;

  -- Locked in id order, so two saves of the same materials never deadlock. A material
  -- the caller cannot see locks nothing here and fails on the line's foreign key below.
  perform 1
  from public.materials m
  where m.company_id = save_mix_design.company_id
    and m.id in (
      select (line ->> 'material_id')::uuid
      from jsonb_array_elements(save_mix_design.lines) line
    )
  order by m.id
  for share;

  if exists (
    select 1
    from jsonb_array_elements(save_mix_design.lines) line
    join public.materials m
      on m.company_id = save_mix_design.company_id
      and m.id = (line ->> 'material_id')::uuid
    where m.quantity_unit::text <> line ->> 'quantity_unit'
  ) then
    raise exception using errcode = '22023', message = 'mix_design_line_unit_mismatch';
  end if;

  if save_mix_design.mix_design_id is null then
    insert into public.mix_designs (company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm)
    values (
      save_mix_design.company_id,
      save_mix_design.name,
      save_mix_design.strength_kg_cm2,
      save_mix_design.slump_cm,
      save_mix_design.max_aggregate_size_mm
    )
    returning id into saved_id;
  else
    update public.mix_designs m
    set
      name = save_mix_design.name,
      strength_kg_cm2 = save_mix_design.strength_kg_cm2,
      slump_cm = save_mix_design.slump_cm,
      max_aggregate_size_mm = save_mix_design.max_aggregate_size_mm
    where m.company_id = save_mix_design.company_id
      and m.id = save_mix_design.mix_design_id
      and (
        save_mix_design.expected_revision is null
        or m.revision = save_mix_design.expected_revision
      )
    returning m.id into saved_id;

    if saved_id is null then
      -- Read through the caller's RLS, so only who can see the mix design learns that it
      -- changed.
      if save_mix_design.expected_revision is not null and exists (
        select 1
        from public.mix_designs m
        where m.company_id = save_mix_design.company_id
          and m.id = save_mix_design.mix_design_id
      ) then
        raise exception using errcode = 'P0001', message = 'mix_design_changed';
      end if;
      raise exception using errcode = 'P0002', message = 'mix_design_not_found';
    end if;

    delete from public.mix_design_lines l
    where l.company_id = save_mix_design.company_id
      and l.mix_design_id = saved_id
      and not exists (
        select 1
        from jsonb_array_elements(save_mix_design.lines) line
        where (line ->> 'material_id')::uuid = l.material_id
      );
  end if;

  insert into public.mix_design_lines (company_id, mix_design_id, material_id, quantity_per_m3)
  select
    save_mix_design.company_id,
    saved_id,
    (line ->> 'material_id')::uuid,
    (line ->> 'quantity_per_m3')::numeric
  from jsonb_array_elements(save_mix_design.lines) line
  -- Named, because the column names are also parameters of this function.
  on conflict on constraint mix_design_lines_company_id_mix_design_id_material_id_key
  do update set quantity_per_m3 = excluded.quantity_per_m3;

  return saved_id;
end;
$$;

revoke all on function public.save_mix_design(uuid, uuid, text, bigint, numeric, numeric, jsonb, bigint)
from public, anon, service_role;
grant execute on function public.save_mix_design(uuid, uuid, text, bigint, numeric, numeric, jsonb, bigint)
to authenticated;

-- The catalog a seller quotes from (issue #17, the seller's question from #19): the id,
-- name, f'c, slump and maximum aggregate size of each mix design in use (not archived)
-- of the caller's companies, for an active owner or seller. Never a line, material,
-- price, cost, archive time or archived mix design.
--
-- A function, not a view or a seller policy on mix_designs: owners and sellers are both
-- `authenticated`, so a column grant cannot give a seller fewer columns than an owner,
-- and a security_invoker view needs the seller to read mix_designs itself, `*` included.
-- SECURITY DEFINER reads the table past its owner-only policies, so the function checks
-- the company itself through company_ids_with_role(), from auth.uid() and never from an
-- argument. It is allowlisted in security_definer_functions.test.sql.
--
-- f'c, slump and aggregate size come as text, as Postgres stores them ("12.50" keeps its
-- zero): a JSON number becomes a float in the app (ADR 0004), and the contracts read
-- these fields as exact decimal strings.
--
-- Tests per role: supabase/tests/database/mix_design_catalog.test.sql.
create function public.mix_design_catalog()
returns table (
  id uuid,
  company_id uuid,
  name text,
  strength_kg_cm2 text,
  slump_cm text,
  max_aggregate_size_mm text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    m.id,
    m.company_id,
    m.name,
    m.strength_kg_cm2::text,
    m.slump_cm::text,
    m.max_aggregate_size_mm::text
  from public.mix_designs m
  where m.archived_at is null
    and m.company_id in (
      select private.company_ids_with_role(array['owner', 'seller']::public.company_role[])
    )
  order by m.name, m.id
$$;

revoke all on function public.mix_design_catalog() from public, anon, service_role;
grant execute on function public.mix_design_catalog() to authenticated;
