-- Recipes v1 schema. Every row belongs to one user; row level security keeps
-- each person's recipes and folders private to them.

create table public.folders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  folder_id uuid references public.folders (id) on delete set null,
  title text not null check (char_length(title) between 1 and 200),
  source_type text not null default 'mine'
    check (source_type in ('tiktok', 'instagram', 'youtube', 'web', 'mine')),
  source_url text,
  source_author text,
  servings text,
  prep text,
  cook text,
  -- [{ "group": "the sauce" | null, "qty": "2 tbsp", "item": "honey" }]
  ingredients jsonb not null default '[]'::jsonb,
  -- [{ "text": "Air fry at 400°F…", "timer_minutes": 20 | null }]
  steps jsonb not null default '[]'::jsonb,
  times_made integer not null default 0 check (times_made >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index recipes_user_created_idx on public.recipes (user_id, created_at desc);
create index recipes_folder_idx on public.recipes (folder_id);
create index folders_user_idx on public.folders (user_id);

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger recipes_touch before update on public.recipes
for each row execute function public.touch_updated_at();

alter table public.folders enable row level security;
alter table public.recipes enable row level security;

create policy "own folders" on public.folders
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- A recipe can only be filed into a folder its owner also owns.
create policy "own recipes" on public.recipes
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (
      folder_id is null
      or exists (
        select 1 from public.folders f
        where f.id = folder_id and f.user_id = (select auth.uid())
      )
    )
  );
