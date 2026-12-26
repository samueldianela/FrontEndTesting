create table public.goals (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null check (char_length(title) between 1 and 100),
  milestones jsonb not null check (jsonb_typeof(milestones) = 'array' and pg_column_size(milestones) < 20000),
  share_id uuid not null unique default gen_random_uuid(),
  is_public boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.goals (user_id);
alter table public.goals enable row level security;
create policy "owner only" on public.goals for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.goals to authenticated;

create function public.get_shared_goal(p uuid)
returns table (title text, milestones jsonb)
language sql security definer set search_path = '' as $$
  select g.title, g.milestones from public.goals g where g.share_id = p and g.is_public
$$;
grant execute on function public.get_shared_goal(uuid) to anon, authenticated;
