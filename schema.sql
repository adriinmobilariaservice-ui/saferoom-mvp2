-- ==============================================================================
-- SCHEMA COMPLETO SAFEROOM (Da incollare nel SQL Editor di Supabase)
-- ==============================================================================

create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  agency_name text,
  token text unique not null,
  expires_at timestamptz not null,
  created_at timestamptz default now()
);

create table if not exists public.folders (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  name text not null,
  pin_protected boolean not null default false,
  pin_code text,
  sort_order int default 0,
  created_at timestamptz default now()
);

create table if not exists public.room_files (
  id uuid primary key default gen_random_uuid(),
  folder_id uuid not null references public.folders(id) on delete cascade,
  file_name text not null,
  storage_path text not null,
  file_size bigint,
  uploader_role text default 'Ospite',
  created_at timestamptz default now()
);

alter table public.rooms enable row level security;
alter table public.folders enable row level security;
alter table public.room_files enable row level security;

create policy "Owner gestisce le proprie stanze"
  on public.rooms for all
  using (auth.uid() = owner_id);

create policy "Lettura pubblica stanza tramite token"
  on public.rooms for select
  using (true);

create policy "Owner gestisce cartelle delle proprie stanze"
  on public.folders for all
  using (
    exists (
      select 1 from public.rooms r
      where r.id = folders.room_id and r.owner_id = auth.uid()
    )
  );

create policy "Lettura pubblica metadati cartelle"
  on public.folders for select
  using (true);

create or replace function public.verify_folder_pin(p_folder_id uuid, p_pin text)
returns boolean
language plpgsql
security definer
as $$
declare
  v_valid boolean;
begin
  select (not pin_protected or pin_code = p_pin)
  into v_valid
  from public.folders
  where id = p_folder_id;

  return coalesce(v_valid, false);
end;
$$;

create or replace function public.get_folder_files(p_folder_id uuid, p_pin text default null)
returns setof public.room_files
language plpgsql
security definer
as $$
begin
  if not exists (
    select 1
    from public.folders f
    join public.rooms r on r.id = f.room_id
    where f.id = p_folder_id
      and r.expires_at > now()
      and (not f.pin_protected or f.pin_code = p_pin)
  ) then
    raise exception 'Accesso negato o pratica scaduta';
  end if;

  return query
  select * from public.room_files
  where folder_id = p_folder_id
  order by created_at desc;
end;
$$;

create or replace function public.register_uploaded_file(
  p_folder_id uuid,
  p_file_name text,
  p_storage_path text,
  p_file_size bigint,
  p_uploader_role text,
  p_pin text default null
)
returns uuid
language plpgsql
security definer
as $$
declare
  v_id uuid;
begin
  if not exists (
    select 1
    from public.folders f
    join public.rooms r on r.id = f.room_id
    where f.id = p_folder_id
      and r.expires_at > now()
      and (not f.pin_protected or f.pin_code = p_pin)
  ) then
    raise exception 'PIN errato o pratica scaduta';
  end if;

  insert into public.room_files (folder_id, file_name, storage_path, file_size, uploader_role)
  values (p_folder_id, p_file_name, p_storage_path, p_file_size, p_uploader_role)
  returning id into v_id;

  return v_id;
end;
$$;

insert into storage.buckets (id, name, public)
values ('documenti', 'documenti', false)
on conflict (id) do nothing;

create policy "Chiunque con link carica nel bucket documenti"
  on storage.objects for insert
  with check (bucket_id = 'documenti');

create policy "Lettura tramite Signed URL nel bucket documenti"
  on storage.objects for select
  using (bucket_id = 'documenti');

create or replace function public.cleanup_expired_rooms()
returns void
language plpgsql
security definer
as $$
begin
  delete from storage.objects
  where bucket_id = 'documenti'
    and split_part(name, '/', 1) in (
      select id::text from public.rooms where expires_at < now()
    );

  delete from public.rooms where expires_at < now();
end;
$$;
